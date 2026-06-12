"""
quality_gate.py — LLM-backed quality validation layer for SwarmOrchestrator.

Functions
---------
score_output(output, intent, ollama_endpoint)
    Posts output + intent to the LLM with a strict JSON scoring prompt.
    Returns: {score: int, issues: list[str], verdict: str, revision_prompt: str}

validate_step(step, intent, ollama_endpoint)
    Wraps score_output. Enriches the step dict with quality metadata and
    flags it for revision or rejection based on the verdict.

gate_run_results(steps, intent, ollama_endpoint)
    Runs validate_step concurrently on all steps via asyncio.gather.
    Returns (validated_steps, avg_score).
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any

import httpx

from api_utils import get_auth_headers

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Scoring prompt
# ---------------------------------------------------------------------------

_SCORE_SYSTEM_PROMPT = """\
You are a strict quality-assurance judge for an AI agent orchestration system.
Your sole job is to evaluate agent outputs against the original user intent.

You MUST respond with ONLY a single valid JSON object — no markdown fences,
no prose before or after. The schema is exactly:

{
  "score": <integer 0-100>,
  "issues": [<string>, ...],
  "verdict": "<accept|reject|revise>",
  "revision_prompt": "<string>"
}

Scoring guide:
  90-100 → accept  — output fully satisfies the intent; no significant gaps.
  60-89  → revise  — output is partially useful but has gaps or errors that
                     can be corrected; revision_prompt MUST be actionable.
  0-59   → reject  — output is wrong, hallucinated, off-topic, or harmful.

revision_prompt rules:
  • If verdict is "accept",  set revision_prompt to "".
  • If verdict is "revise",  provide a targeted prompt that, when given back
    to the agent, will fix the identified issues.
  • If verdict is "reject",  set revision_prompt to a full restatement of
    the intent with explicit instructions to avoid the detected failures.

Be harsh. Scores above 90 must be earned.
"""

_SCORE_USER_TEMPLATE = """\
ORIGINAL INTENT:
{intent}

AGENT OUTPUT:
{output}

Evaluate and return the JSON quality report.
"""


# ---------------------------------------------------------------------------
# Core: score_output
# ---------------------------------------------------------------------------

async def score_output(
    output: str,
    intent: str,
    ollama_endpoint: str = "http://localhost:11434/v1",
) -> dict[str, Any]:
    """
    Send agent output + original intent to the LLM for quality scoring.

    Returns a dict with keys: score (int), issues (list[str]),
    verdict ('accept'|'reject'|'revise'), revision_prompt (str).

    On any network / parse failure the function returns a safe default that
    marks the step for revision rather than crashing the pipeline.
    """
    endpoint = ollama_endpoint.rstrip("/")
    url = f"{endpoint}/chat/completions"

    payload = {
        "model": "llama3.2:latest",          # model name; Ollama ignores if only one loaded
        "messages": [
            {"role": "system", "content": _SCORE_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": _SCORE_USER_TEMPLATE.format(
                    intent=intent.strip(),
                    output=(output or "").strip(),
                ),
            },
        ],
        "stream": False,
        "temperature": 0.0,         # deterministic — we need structured JSON
    }

    try:
        headers = get_auth_headers(endpoint)
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                url,
                json=payload,
                headers=headers,
            )
            response.raise_for_status()
            data = response.json()

        raw_content: str = (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
            .strip()
        )

        # Strip accidental markdown fences the model may emit despite instructions
        raw_content = re.sub(r"^```(?:json)?\s*", "", raw_content)
        raw_content = re.sub(r"\s*```$", "", raw_content).strip()

        parsed: dict = json.loads(raw_content)

        # Normalise / validate fields
        score = int(parsed.get("score", 0))
        score = max(0, min(100, score))

        issues = parsed.get("issues", [])
        if not isinstance(issues, list):
            issues = [str(issues)]

        verdict = str(parsed.get("verdict", "revise")).lower()
        if verdict not in {"accept", "reject", "revise"}:
            verdict = "revise"

        revision_prompt = str(parsed.get("revision_prompt", ""))

        return {
            "score": score,
            "issues": issues,
            "verdict": verdict,
            "revision_prompt": revision_prompt,
        }

    except (httpx.HTTPError, httpx.ConnectError, httpx.ReadTimeout) as exc:
        logger.warning("quality_gate: LLM request failed: %s", exc)
        return {
            "score": 0,
            "issues": [f"Quality gate LLM call failed: {exc}"],
            "verdict": "revise",
            "revision_prompt": (
                f"The quality gate could not reach the scoring endpoint. "
                f"Please retry the following task carefully: {intent}"
            ),
        }
    except (json.JSONDecodeError, KeyError, IndexError, ValueError) as exc:
        logger.warning("quality_gate: response parse error: %s", exc)
        return {
            "score": 0,
            "issues": [f"Quality gate response was unparseable: {exc}"],
            "verdict": "revise",
            "revision_prompt": (
                f"The quality gate could not evaluate your output. "
                f"Retry this task with extreme care: {intent}"
            ),
        }


# ---------------------------------------------------------------------------
# Step-level: validate_step
# ---------------------------------------------------------------------------

async def validate_step(
    step: dict,
    intent: str,
    ollama_endpoint: str,
) -> dict:
    """
    Score a single step dict and annotate it with quality metadata.

    Enrichments added to the returned step:
      quality_score       int
      quality_issues      list[str]
      quality_verdict     str
      needs_revision      bool   (True when verdict == 'revise')
      revision_prompt     str    (non-empty when needs_revision or rejected)

    If verdict is 'reject', step['status'] is overwritten to 'rejected'.
    The original step dict is NOT mutated — a shallow copy is returned.
    """
    output = step.get("full_output") or step.get("summary", "")
    result = await score_output(output, intent, ollama_endpoint)

    enriched = dict(step)  # shallow copy — preserves all original keys
    enriched["quality_score"] = result["score"]
    enriched["quality_issues"] = result["issues"]
    enriched["quality_verdict"] = result["verdict"]
    enriched["revision_prompt"] = result["revision_prompt"]
    enriched["needs_revision"] = False

    if result["verdict"] == "reject":
        enriched["status"] = "rejected"
        logger.info(
            "quality_gate: step %s [%s] REJECTED (score=%d)",
            step.get("id", "?"),
            step.get("agent_name", "?"),
            result["score"],
        )

    elif result["verdict"] == "revise":
        enriched["needs_revision"] = True
        logger.info(
            "quality_gate: step %s [%s] needs REVISION (score=%d)",
            step.get("id", "?"),
            step.get("agent_name", "?"),
            result["score"],
        )

    else:
        logger.info(
            "quality_gate: step %s [%s] ACCEPTED (score=%d)",
            step.get("id", "?"),
            step.get("agent_name", "?"),
            result["score"],
        )

    return enriched


# ---------------------------------------------------------------------------
# Run-level: gate_run_results
# ---------------------------------------------------------------------------

async def gate_run_results(
    steps: list[dict],
    intent: str,
    ollama_endpoint: str,
) -> tuple[list[dict], float]:
    """
    Concurrently validate every step in the run.

    Parameters
    ----------
    steps           : raw step dicts produced by agent_runner.run_agent
    intent          : original user intent string
    ollama_endpoint : base URL for the Ollama / OpenAI-compatible endpoint

    Returns
    -------
    (validated_steps, avg_score)
        validated_steps — list of enriched step dicts (same order as input)
        avg_score       — float average of quality_score across all steps
                          (0.0 if steps is empty)
    """
    if not steps:
        return [], 0.0

    validated: list[dict] = await asyncio.gather(
        *[validate_step(step, intent, ollama_endpoint) for step in steps],
        return_exceptions=False,
    )

    scores = [s.get("quality_score", 0) for s in validated]
    avg_score = sum(scores) / len(scores) if scores else 0.0

    logger.info(
        "quality_gate: gate_run_results — %d steps, avg_score=%.1f",
        len(validated),
        avg_score,
    )

    return list(validated), avg_score
