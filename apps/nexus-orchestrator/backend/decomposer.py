"""
decomposer.py — LLM-powered task decomposition engine for the Nexus swarm orchestrator.

Public API
----------
decompose(objective, agents, ollama_endpoint)
    Calls the local LLM to break an objective into a typed subtask plan.
    Auto-assigns each subtask to the best-matching agent based on capability.

execute_plan(db, plan, agents, model_map, run_id)
    Executes the plan respecting declared dependencies:
      - Subtasks with an empty `dependencies` list run in parallel as a wave.
      - Subtasks whose dependencies are all satisfied run next (with dep outputs
        injected as context), and so on until all subtasks complete.
    Publishes SSE events for every state transition.
    Returns the full list of completed step dicts.
"""

import asyncio
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Optional

import httpx

from agent_runner import run_agent
from sse_manager import publish
from api_utils import get_auth_headers

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _capability_score(subtask_capability: str, agent: dict) -> int:
    """
    Score how well *agent* can satisfy *subtask_capability*.
    Checks the agent's `tools` list and `role` string for keyword overlap.
    Higher is better; 0 means no match at all.
    """
    cap_tokens = set(re.split(r"[\s,_\-]+", subtask_capability.lower()))
    agent_tokens: set[str] = set()

    # Tokens from tools list
    for tool in agent.get("tools", []):
        agent_tokens.update(re.split(r"[\s,_\-]+", tool.lower()))

    # Tokens from role
    for tok in re.split(r"[\s,_\-]+", agent.get("role", "").lower()):
        agent_tokens.add(tok)

    # Tokens from system_prompt (lower weight, but still counts)
    prompt_tokens = set(
        re.split(r"[\s,_\-]+", agent.get("system_prompt", "").lower())
    )

    overlap_core = len(cap_tokens & agent_tokens) * 2
    overlap_prompt = len(cap_tokens & prompt_tokens)
    return overlap_core + overlap_prompt


def _assign_agent(subtask: dict, agents: list[dict]) -> Optional[str]:
    """Return the agent_id with the highest capability match, or None."""
    if not agents:
        return None
    scored = [
        (_capability_score(subtask.get("required_capability", ""), a), a["id"])
        for a in agents
    ]
    scored.sort(key=lambda x: x[0], reverse=True)
    best_score, best_id = scored[0]
    # Accept any non-zero match; fall back to index-0 agent if nothing matches
    return best_id if best_score > 0 else agents[0]["id"]


# ---------------------------------------------------------------------------
# decompose()
# ---------------------------------------------------------------------------

_SYSTEM_PROMPT = """\
You are a precision task decomposition engine for an autonomous AI swarm.

Given an objective and a list of available agents, break the objective into
the minimum viable set of concrete subtasks required to achieve it.

Rules:
1. Return ONLY a valid JSON array — no markdown fences, no commentary.
2. Each element must follow this exact schema:
   {
     "subtask_id": "<short unique slug, e.g. st-1>",
     "title": "<one-line action title>",
     "intent": "<clear, self-contained instruction for the executing agent>",
     "required_capability": "<one of the agent tools or roles best suited, e.g. 'code', 'review', 'strategy'>",
     "assigned_agent_id": null,
     "dependencies": [],
     "mode": "parallel"
   }
3. `dependencies` must be a list of subtask_id strings of subtasks that MUST
   complete before this one starts.  Use [] for tasks with no prerequisites.
4. `mode` must be either "parallel" (runs alongside its dependency-wave peers)
   or "sequential" (must wait for the previous in the wave).
5. Respect logical ordering: e.g., a verification subtask must depend on the
   subtask that produces the artifact it verifies.
6. Do NOT include more subtasks than necessary.
"""

async def decompose(
    objective: str,
    agents: list[dict],
    ollama_endpoint: str = "http://localhost:11434/v1",
) -> list[dict]:
    """
    Call the local LLM to decompose *objective* into a typed subtask plan,
    then auto-assign agents to each subtask.

    Parameters
    ----------
    objective:
        The high-level goal to decompose.
    agents:
        List of agent dicts (id, name, role, tools, model_id, …).
    ollama_endpoint:
        Base URL for the OpenAI-compatible local inference server.

    Returns
    -------
    Ordered list of subtask dicts, each with `assigned_agent_id` filled in.
    """
    endpoint = ollama_endpoint.rstrip("/")

    # Build an agent roster for the LLM so it can reason about capabilities
    agent_roster = "\n".join(
        f"  - id={a['id']} | role={a['role']} | tools={a.get('tools', [])}"
        for a in agents
    )

    user_message = (
        f"Objective:\n{objective}\n\n"
        f"Available agents:\n{agent_roster}\n\n"
        "Produce the decomposed subtask plan now."
    )

    messages = [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": user_message},
    ]

    raw_output = ""
    last_error: Optional[Exception] = None

    for attempt in range(3):
        try:
            headers = get_auth_headers(endpoint)
            async with httpx.AsyncClient(timeout=120.0) as client:
                async with client.stream(
                    "POST",
                    f"{endpoint}/chat/completions",
                    json={
                        "model": _pick_model(agents),
                        "messages": messages,
                        "stream": True,
                        "temperature": 0.2,
                    },
                    headers=headers,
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
                            delta = chunk["choices"][0]["delta"].get("content", "")
                            raw_output += delta
                        except (json.JSONDecodeError, KeyError):
                            continue
            last_error = None
            break
        except Exception as exc:
            last_error = exc
            logger.warning(f"decompose: attempt {attempt + 1} failed: {exc}")
            if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 429:
                logger.warning("decompose: 429 rate limit encountered. Breaking retry loop to trigger fallback immediately.")
                break
            if attempt < 2:
                delay = 2 ** attempt
                await asyncio.sleep(delay)

    if last_error:
        logger.warning(f"decompose: primary LLM call failed: {last_error}. Attempting fallback to local Ollama...")
        fallback_endpoint = "http://localhost:11434/v1"
        try:
            raw_output = ""
            async with httpx.AsyncClient(timeout=120.0) as client:
                async with client.stream(
                    "POST",
                    f"{fallback_endpoint}/chat/completions",
                    json={
                        "model": "qwen2.5:1.5b",
                        "messages": messages,
                        "stream": True,
                        "temperature": 0.2,
                    }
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
                            delta = chunk["choices"][0]["delta"].get("content", "")
                            raw_output += delta
                        except (json.JSONDecodeError, KeyError):
                            continue
            last_error = None
        except Exception as fallback_exc:
            logger.error(f"decompose: fallback to local Ollama failed: {fallback_exc}")
            raise RuntimeError(f"LLM decomposition failed: primary error: {last_error}, fallback error: {fallback_exc}")

    plan = _parse_plan(raw_output)

    if not plan:
        raise ValueError(
            f"LLM returned an empty or unparseable plan.\nRaw output:\n{raw_output[:800]}"
        )

    # Assign agents and ensure subtask_ids are unique slugs
    seen_ids: set[str] = set()
    for i, subtask in enumerate(plan):
        # Normalise subtask_id
        sid = subtask.get("subtask_id") or f"st-{i + 1}"
        if sid in seen_ids:
            sid = f"{sid}-{i}"
        seen_ids.add(sid)
        subtask["subtask_id"] = sid

        # Auto-assign the best agent
        subtask["assigned_agent_id"] = _assign_agent(subtask, agents)

        # Ensure required fields exist with safe defaults
        subtask.setdefault("title", f"Subtask {i + 1}")
        subtask.setdefault("intent", objective)
        subtask.setdefault("required_capability", "")
        subtask.setdefault("dependencies", [])
        subtask.setdefault("mode", "parallel")

    logger.info(f"decompose: produced {len(plan)} subtasks for objective: {objective[:80]}")
    return plan


def _pick_model(agents: list[dict]) -> str:
    """Return the model name of the first agent, or a sensible default."""
    # We just need *any* deployed model name for the decomposition call.
    # agent_runner resolves the full model dict; here we only need the name string.
    if agents:
        # model_id fields are typically like "model-local-fast" — we pass as-is.
        # Ollama will accept "llama3", "mistral", etc.  If the model_id looks like
        # a UUID/slug we fall back to a known-good default.
        mid = agents[0].get("model_id", "")
        if mid and not mid.startswith("model-"):
            return mid
    return "gemini-2.5-flash"


def _parse_plan(raw: str) -> list[dict]:
    """
    Extract the first JSON array from the LLM output.
    Handles fenced code blocks, leading/trailing prose, etc.
    """
    # Strip markdown fences if present
    raw = re.sub(r"```[a-z]*\n?", "", raw).strip()

    # Find the outermost JSON array
    start = raw.find("[")
    end = raw.rfind("]")
    if start == -1 or end == -1 or end <= start:
        return []

    candidate = raw[start : end + 1]
    try:
        parsed = json.loads(candidate)
        if isinstance(parsed, list):
            return [item for item in parsed if isinstance(item, dict)]
    except json.JSONDecodeError:
        # Try a more lenient approach: grab the first complete array token
        pass

    # Fallback: scan for balanced brackets
    depth = 0
    buf = ""
    inside = False
    for ch in raw:
        if ch == "[":
            inside = True
            depth += 1
        if inside:
            buf += ch
        if ch == "]" and inside:
            depth -= 1
            if depth == 0:
                break

    try:
        parsed = json.loads(buf)
        if isinstance(parsed, list):
            return [item for item in parsed if isinstance(item, dict)]
    except json.JSONDecodeError:
        pass

    return []


# ---------------------------------------------------------------------------
# execute_plan()
# ---------------------------------------------------------------------------

async def execute_plan(
    db,
    plan: list[dict],
    agents: list[dict],
    model_map: dict,
    run_id: str,
) -> list[dict]:
    """
    Execute the decomposed plan, respecting `dependencies`.

    Algorithm
    ---------
    1. Build a dependency graph from the plan.
    2. Identify the initial wave: subtasks whose `dependencies` list is empty.
    3. Run each wave in parallel via asyncio.gather.
    4. After each wave completes, collect newly unblocked subtasks and repeat.
    5. Inject completed dependency outputs as `context` into downstream subtasks.

    Parameters
    ----------
    db:
        Motor AsyncIOMotorDatabase — passed through to run_agent for persistence.
    plan:
        Ordered list of subtask dicts produced by decompose().
    agents:
        Full agent records from the database (for model resolution).
    model_map:
        Dict[model_id, model_dict] for run_agent.
    run_id:
        The parent run id — used for SSE publishing and DB updates.

    Returns
    -------
    List of completed step dicts (same shape as agent_runner.run_agent output),
    one per subtask.
    """
    if not plan:
        return []

    agent_by_id: dict[str, dict] = {a["id"]: a for a in agents}

    # Map subtask_id → subtask dict
    subtask_map: dict[str, dict] = {st["subtask_id"]: st for st in plan}

    # Tracks completed subtask_ids → their step result dict
    completed: dict[str, dict] = {}

    # Global step index for run_agent (used for versioning in task_executions)
    step_index_counter = 0

    await publish(run_id, {
        "type": "plan_start",
        "run_id": run_id,
        "total_subtasks": len(plan),
        "subtasks": [
            {
                "subtask_id": st["subtask_id"],
                "title": st["title"],
                "assigned_agent_id": st.get("assigned_agent_id"),
                "dependencies": st.get("dependencies", []),
                "mode": st.get("mode", "parallel"),
            }
            for st in plan
        ],
    })

    max_iterations = len(plan) + 1  # safeguard against cycles
    iteration = 0

    while len(completed) < len(plan) and iteration < max_iterations:
        iteration += 1

        # Find subtasks that are ready to run
        ready = [
            st for st in plan
            if st["subtask_id"] not in completed
            and all(dep in completed for dep in st.get("dependencies", []))
        ]

        if not ready:
            # This happens only if there's a dependency cycle or missing dep id
            unfinished = [
                st["subtask_id"] for st in plan if st["subtask_id"] not in completed
            ]
            logger.error(
                f"execute_plan: deadlock detected for run {run_id}. "
                f"Unfinished subtasks: {unfinished}"
            )
            await publish(run_id, {
                "type": "plan_error",
                "run_id": run_id,
                "error": f"Dependency deadlock. Unresolved subtasks: {unfinished}",
            })
            break

        # Announce the wave
        await publish(run_id, {
            "type": "wave_start",
            "run_id": run_id,
            "wave": iteration,
            "subtask_ids": [st["subtask_id"] for st in ready],
        })

        # Build coroutines for this wave
        wave_coros = []
        wave_meta = []   # parallel list: (subtask, step_index)

        for subtask in ready:
            agent_id = subtask.get("assigned_agent_id")
            agent = agent_by_id.get(agent_id) if agent_id else None

            if agent is None:
                # Fall back to the first available agent
                if agents:
                    agent = agents[0]
                    logger.warning(
                        f"Subtask {subtask['subtask_id']} has no valid agent assignment; "
                        f"falling back to {agent['id']}"
                    )
                else:
                    logger.error(f"No agents available for subtask {subtask['subtask_id']}")
                    continue

            model = model_map.get(agent.get("model_id", ""), {})

            # Build context from dependency outputs
            dep_outputs = []
            for dep_id in subtask.get("dependencies", []):
                dep_step = completed.get(dep_id)
                if dep_step:
                    dep_outputs.append(
                        f"[Output of '{dep_id}']:\n"
                        + (dep_step.get("full_output") or dep_step.get("summary", ""))
                    )
            context = "\n\n".join(dep_outputs)

            current_index = step_index_counter
            step_index_counter += 1

            coro = _run_subtask(
                run_id=run_id,
                subtask=subtask,
                agent=agent,
                model=model,
                context=context,
                db=db,
                step_index=current_index,
            )
            wave_coros.append(coro)
            wave_meta.append(subtask["subtask_id"])

        # Execute the wave
        wave_results = await asyncio.gather(*wave_coros, return_exceptions=True)

        for subtask_id, result in zip(wave_meta, wave_results):
            if isinstance(result, Exception):
                logger.error(
                    f"Subtask {subtask_id} raised an exception: {result}"
                )
                error_step = {
                    "id": str(uuid.uuid4()),
                    "subtask_id": subtask_id,
                    "agent_id": subtask_map[subtask_id].get("assigned_agent_id"),
                    "agent_name": "unknown",
                    "role": "unknown",
                    "model": "unknown",
                    "status": "error",
                    "elapsed_ms": 0,
                    "tokens": 0,
                    "summary": f"[ERROR] {result}",
                    "full_output": f"[ERROR] {result}",
                    "log": str(result),
                    "created_at": _now(),
                }
                completed[subtask_id] = error_step
                await publish(run_id, {
                    "type": "subtask_error",
                    "run_id": run_id,
                    "subtask_id": subtask_id,
                    "error": str(result),
                })
            else:
                completed[subtask_id] = result

        # Update overall progress
        pct = int((len(completed) / len(plan)) * 90)
        await db.runs.update_one(
            {"id": run_id},
            {"$set": {"progress": pct, "updated_at": _now()}}
        )

        await publish(run_id, {
            "type": "wave_complete",
            "run_id": run_id,
            "wave": iteration,
            "completed_so_far": len(completed),
            "total": len(plan),
        })

    all_steps = list(completed.values())
    logger.info(
        f"execute_plan: run {run_id} finished. "
        f"{len(all_steps)}/{len(plan)} subtasks completed."
    )
    return all_steps


async def _run_subtask(
    *,
    run_id: str,
    subtask: dict,
    agent: dict,
    model: dict,
    context: str,
    db,
    step_index: int,
) -> dict:
    """
    Wrapper around run_agent that enriches SSE events with subtask metadata
    and appends subtask_id to the returned step dict.
    """
    await publish(run_id, {
        "type": "subtask_start",
        "run_id": run_id,
        "subtask_id": subtask["subtask_id"],
        "title": subtask["title"],
        "agent_id": agent["id"],
        "agent_name": agent.get("name", agent["id"]),
        "dependencies": subtask.get("dependencies", []),
    })

    step = await run_agent(
        run_id=run_id,
        agent=agent,
        model=model,
        intent=subtask["intent"],
        context=context,
        db=db,
        step_index=step_index,
    )

    # Enrich the step with decomposer metadata
    step["subtask_id"] = subtask["subtask_id"]
    step["subtask_title"] = subtask["title"]
    step["required_capability"] = subtask.get("required_capability", "")

    await publish(run_id, {
        "type": "subtask_complete",
        "run_id": run_id,
        "subtask_id": subtask["subtask_id"],
        "title": subtask["title"],
        "agent_id": agent["id"],
        "status": step["status"],
        "elapsed_ms": step["elapsed_ms"],
        "tokens": step["tokens"],
        "summary": step["summary"],
    })

    return step
