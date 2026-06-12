"""
AgentRunner: executes a single agent against a real LLM endpoint.

- Calls the OpenAI-compatible chat completions API (works with Ollama, vLLM, any local endpoint)
- Streams tokens to SSE subscribers in real time
- Supports multi-turn tool use: agents call tools until they produce a final
  text response. Each tool invocation is published as a `tool_call` SSE event.
- Persists versioned step results into task_executions (matching schema_injection.js schema)
- Retries transient 5xx / connection errors up to MAX_RETRIES times with exponential backoff
"""
import asyncio
import json
import time
import uuid
import logging
from datetime import datetime, timezone

import httpx

from sse_manager import publish
from tool_registry import TOOL_DEFINITIONS, execute_tool
from api_utils import get_auth_headers

logger = logging.getLogger(__name__)

MAX_RETRIES = 5
RETRY_BASE_DELAY = 1.0   # seconds, doubles each attempt
MAX_TOOL_ROUNDS = 10     # safety cap on consecutive tool calls per agent turn


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ── Streaming response parser ──────────────────────────────────────────────────

async def _stream_llm_response(
    client: httpx.AsyncClient,
    endpoint: str,
    model_name: str,
    messages: list[dict],
    headers: dict = None,
) -> tuple[str, list[dict]]:
    """
    Stream one LLM completion turn.

    Returns:
        (text_content, tool_calls)
        Exactly one of these will be non-empty; when the model calls tools,
        text_content will be "" and tool_calls will be a list of
        {"id": str, "name": str, "arguments": str} dicts.
    """
    accumulated_text = ""
    # tool_call_index -> {"id", "name", "arguments"(str accumulator)}
    partial_tool_calls: dict[int, dict] = {}
    finish_reason = None

    async with client.stream(
        "POST",
        f"{endpoint}/chat/completions",
        json={
            "model": model_name,
            "messages": messages,
            "stream": True,
            "tools": TOOL_DEFINITIONS,
            "tool_choice": "auto",
        },
        headers=headers or {"Content-Type": "application/json"},
    ) as response:
        response.raise_for_status()

        async for line in response.aiter_lines():
            if not line.startswith("data:"):
                continue
            raw = line[5:].strip()
            if raw == "[DONE]":
                break

            try:
                chunk = json.loads(raw)
            except json.JSONDecodeError:
                continue

            choices = chunk.get("choices")
            if not choices:
                continue

            choice = choices[0]
            finish_reason = choice.get("finish_reason") or finish_reason
            delta = choice.get("delta", {})

            # ── Text content ──────────────────────────────────────────────────
            content_delta = delta.get("content") or ""
            accumulated_text += content_delta

            # ── Tool call deltas ──────────────────────────────────────────────
            for tc_delta in delta.get("tool_calls") or []:
                idx = tc_delta.get("index", 0)
                if idx not in partial_tool_calls:
                    partial_tool_calls[idx] = {"id": "", "name": "", "arguments": ""}

                entry = partial_tool_calls[idx]

                if tc_delta.get("id"):
                    entry["id"] += tc_delta["id"]

                fn = tc_delta.get("function") or {}
                if fn.get("name"):
                    entry["name"] += fn["name"]
                if fn.get("arguments"):
                    entry["arguments"] += fn["arguments"]

    # Finalise tool calls into a clean list
    tool_calls_out = []
    if finish_reason == "tool_calls" or partial_tool_calls:
        for idx in sorted(partial_tool_calls):
            entry = partial_tool_calls[idx]
            if entry["name"]:
                tool_calls_out.append({
                    "id": entry["id"] or str(uuid.uuid4()),
                    "name": entry["name"],
                    "arguments": entry["arguments"],
                })

    return accumulated_text, tool_calls_out


# ── Main agent runner ──────────────────────────────────────────────────────────

async def run_agent(
    *,
    run_id: str,
    agent: dict,
    model: dict,
    intent: str,
    context: str = "",       # output from prior agents (sequential/debate mode)
    db,                       # Motor AsyncIOMotorDatabase
    step_index: int = 0,
    memory_trace: dict = None,
) -> dict:
    """
    Execute one agent against its assigned LLM endpoint and return the step result dict.
    Publishes SSE events for step_start, token chunks, tool_call, and step_complete.
    Supports multi-turn tool use: the loop continues until the LLM produces a plain
    text response with no pending tool calls.
    """
    step_id = str(uuid.uuid4())
    endpoint = (model.get("endpoint_url") or "http://localhost:11434/v1").rstrip("/")
    model_name = model.get("name", "llama3.2:latest")

    # Signal start
    await publish(run_id, {
        "type": "step_start",
        "step_id": step_id,
        "agent_id": agent["id"],
        "agent_name": agent["name"],
        "role": agent["role"],
        "step_index": step_index,
    })

    # Publish memory recall trace if it exists
    if memory_trace:
        await publish(run_id, {
            "type": "memory_recall",
            "step_id": step_id,
            "agent_id": agent["id"],
            "trace": memory_trace,
        })

    # Mark agent as running in DB
    await db.agents.update_one({"id": agent["id"]}, {"$set": {"status": "running", "updated_at": _now()}})

    start_ms = time.monotonic()
    output_text = ""
    token_count = 0
    error_msg = None
    last_attempt = 0

    for attempt in range(MAX_RETRIES):
        last_attempt = attempt
        output_text = ""
        token_count = 0
        error_msg = None

        # Build initial message list freshly on each attempt to avoid carry-over failures
        messages: list[dict] = [{"role": "system", "content": agent["system_prompt"]}]
        if context:
            messages.append({
                "role": "user",
                "content": (
                    f"Prior context from upstream agents:\n{context}\n\nTask: {intent}"
                ),
            })
        else:
            messages.append({"role": "user", "content": intent})

        try:
            async with httpx.AsyncClient(timeout=120.0) as client:
                # ── Multi-turn tool loop ──────────────────────────────────────
                for tool_round in range(MAX_TOOL_ROUNDS):
                    headers = get_auth_headers(endpoint, model)
                    text_content, tool_calls = await _stream_llm_response(
                        client, endpoint, model_name, messages, headers=headers
                    )

                    if tool_calls:
                        # ── The model wants to call tools ─────────────────────
                        # Append the assistant message with tool_calls metadata
                        # (required by the OpenAI protocol so the model tracks
                        # which calls it issued before the tool results arrive)
                        assistant_msg: dict = {
                            "role": "assistant",
                            "content": text_content or None,
                            "tool_calls": [
                                {
                                    "id": tc["id"],
                                    "type": "function",
                                    "function": {
                                        "name": tc["name"],
                                        "arguments": tc["arguments"],
                                    },
                                }
                                for tc in tool_calls
                            ],
                        }
                        messages.append(assistant_msg)

                        # Execute each tool call and feed results back
                        for tc in tool_calls:
                            tool_name = tc["name"]
                            raw_args = tc["arguments"]

                            try:
                                args_dict = json.loads(raw_args) if raw_args else {}
                            except json.JSONDecodeError:
                                args_dict = {}

                            logger.info(
                                f"Agent {agent['id']} calling tool {tool_name!r} "
                                f"with args {args_dict}"
                            )

                            tool_result = await execute_tool(tool_name, args_dict)

                            # Publish tool_call SSE event so the UI can show it
                            await publish(run_id, {
                                "type": "tool_call",
                                "step_id": step_id,
                                "agent_id": agent["id"],
                                "tool": tool_name,
                                "arguments": args_dict,
                                "result_preview": tool_result[:300],
                            })

                            # Append tool result into the conversation
                            messages.append({
                                "role": "tool",
                                "tool_call_id": tc["id"],
                                "content": tool_result,
                            })

                        # Continue the loop: send the enriched conversation back
                        # to the LLM so it can reason over the tool results.
                        # Sleep 6 seconds to respect the 15 RPM rate limit of the Gemini free tier
                        await asyncio.sleep(6.0)
                        continue

                    else:
                        # ── Plain text response: final answer ─────────────────
                        output_text = text_content

                        # Stream tokens to SSE. We have the full text at this
                        # point (it was assembled from the stream). Emit it as
                        # one logical "token" event; callers concatenate chunks.
                        # For a richer UX the tokens could be replayed
                        # character-by-character, but for correctness we emit
                        # them wholesale.
                        if output_text:
                            # Count approximate tokens (≈ words for display)
                            token_count = len(output_text.split())
                            await publish(run_id, {
                                "type": "token",
                                "step_id": step_id,
                                "agent_id": agent["id"],
                                "token": output_text,
                            })

                        break  # exit the tool loop

                else:
                    # Exceeded MAX_TOOL_ROUNDS without a text answer
                    output_text = (
                        f"[WARN] Agent exhausted {MAX_TOOL_ROUNDS} tool rounds "
                        "without producing a final text response."
                    )

            break  # success — exit retry loop

        except (httpx.HTTPStatusError, httpx.ConnectError, httpx.ReadTimeout) as exc:
            error_msg = str(exc)
            logger.warning(
                f"Agent {agent['id']} attempt {attempt + 1} failed: {exc}"
            )
            if attempt < MAX_RETRIES - 1:
                # If we encounter a rate limit (429), back off for 20 seconds to allow the quota window to clear
                is_rate_limit = False
                if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 429:
                    is_rate_limit = True
                
                delay = 20.0 if is_rate_limit else RETRY_BASE_DELAY * (2 ** attempt)
                await asyncio.sleep(delay)

    elapsed_ms = int((time.monotonic() - start_ms) * 1000)
    status = "error" if error_msg else "complete"

    if not output_text and error_msg:
        output_text = (
            f"[ERROR] Agent failed after {MAX_RETRIES} attempts: {error_msg}"
        )

    step = {
        "id": step_id,
        "agent_id": agent["id"],
        "agent_name": agent["name"],
        "role": agent["role"],
        "model": model_name,
        "status": status,
        "elapsed_ms": elapsed_ms,
        "tokens": token_count,
        "summary": output_text[:500],
        "full_output": output_text,
        "memory_trace": memory_trace or {},
        "log": (
            f"Attempts: {last_attempt + 1}/{MAX_RETRIES}. "
            f"Endpoint: {endpoint}. "
            f"Intent snippet: {intent[:80]}"
        ),
        "created_at": _now(),
    }

    # Persist versioned execution record (matches schema_injection.js task_executions schema)
    await db.task_executions.insert_one({
        "task_id": run_id,
        "version": step_index + 1,
        "state": status,
        "log_payload": output_text,
        "step_meta": {k: v for k, v in step.items() if k != "full_output"},
    })

    # Reset agent status
    await db.agents.update_one({"id": agent["id"]}, {"$set": {"status": "ready", "updated_at": _now()}})

    # Signal completion
    await publish(run_id, {
        "type": "step_complete",
        "step_id": step_id,
        "agent_id": agent["id"],
        "status": status,
        "elapsed_ms": elapsed_ms,
        "tokens": token_count,
        "summary": step["summary"],
    })

    return step
