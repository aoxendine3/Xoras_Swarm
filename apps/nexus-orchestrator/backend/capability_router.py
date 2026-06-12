"""
capability_router.py — Capability-based agent routing for the Nexus Orchestrator.

Provides:
  CAPABILITY_MAP        Role → capability tag registry.
  score_agent_for_task  Fit score (0.0–1.0) for a single agent against a task.
  route_task_to_agents  Returns top-N scored agents for a task intent.
  assign_agents_to_subtasks  Assigns best agent to every subtask from the decomposer.
"""

from __future__ import annotations

import re
import logging
from typing import Optional

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Capability map: maps canonical role keywords → capability tags.
# Roles are matched case-insensitively against agent["role"].
# ---------------------------------------------------------------------------
CAPABILITY_MAP: dict[str, list[str]] = {
    "Planner": ["strategy", "decomposition", "planning", "roadmap", "architecture", "design"],
    "Executor": ["code", "files", "commands", "build", "run", "execute", "compile", "deploy"],
    "Verifier": ["review", "tests", "security", "validation", "audit", "qa", "correctness"],
    "Researcher": ["search", "retrieval", "analysis", "summarisation", "data", "research"],
    "Coordinator": ["orchestration", "routing", "scheduling", "delegation", "monitor"],
    "Writer": ["documentation", "reports", "writing", "content", "copywriting", "markdown"],
    "Analyst": ["analytics", "metrics", "insights", "statistics", "visualisation", "dashboard"],
    "DevOps": ["ci", "cd", "pipeline", "infrastructure", "cloud", "docker", "kubernetes"],
}

# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _role_capabilities(role: str) -> list[str]:
    """Return capability tags for *role*, matching case-insensitively.
    Falls back to an empty list if the role has no mapping.
    """
    for canonical, caps in CAPABILITY_MAP.items():
        if canonical.lower() == role.strip().lower():
            return caps
    # Fuzzy: role might be a compound like "Senior Planner" — check for substring
    role_lower = role.strip().lower()
    for canonical, caps in CAPABILITY_MAP.items():
        if canonical.lower() in role_lower or role_lower in canonical.lower():
            return caps
    return []


def _tokenise(text: str) -> set[str]:
    """Lowercase alphanumeric tokens from *text*, excluding stop-words."""
    _STOP = {
        "a", "an", "the", "and", "or", "but", "in", "on", "at", "to",
        "for", "of", "with", "by", "from", "as", "is", "it", "its",
        "this", "that", "are", "be", "was", "were", "has", "have",
        "do", "does", "did", "not", "no", "so", "if", "then",
    }
    tokens = set(re.findall(r"[a-z0-9]+", text.lower()))
    return tokens - _STOP


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def score_agent_for_task(
    agent: dict,
    task_intent: str,
    required_capability: str = "",
) -> float:
    """Score an agent's fit for a task on a 0.0–1.0 scale.

    Scoring components (each clamped to its sub-range then combined):

    1. Tool–capability overlap (weight 0.40)
       Fraction of the agent's role capabilities that appear in agent["tools"].
       Rewards agents whose tool list matches what their role is supposed to do.

    2. Intent–prompt keyword match (weight 0.45)
       Jaccard-style overlap between tokens in *task_intent* and tokens in
       agent["system_prompt"] + agent["role"] + joined tools.
       Rewards agents whose persona and tooling vocabulary matches the task.

    3. Exact required_capability bonus (weight 0.15)
       Added only when *required_capability* is non-empty and the string
       appears in the agent's tools list or role capabilities.

    Returns a float in [0.0, 1.0].
    """
    if not agent:
        return 0.0

    role = agent.get("role", "")
    agent_tools: list[str] = [t.lower() for t in agent.get("tools", [])]
    system_prompt: str = agent.get("system_prompt", "")
    role_caps = [c.lower() for c in _role_capabilities(role)]

    # ── Component 1: tool–capability overlap ──────────────────────────────
    if role_caps:
        matched_caps = sum(
            1 for cap in role_caps
            if any(cap in tool or tool in cap for tool in agent_tools)
        )
        tool_score = matched_caps / len(role_caps)
    else:
        # No mapping for this role — neutral score rather than penalise
        tool_score = 0.5

    # ── Component 2: intent–prompt keyword match ──────────────────────────
    intent_tokens = _tokenise(task_intent)
    agent_corpus = " ".join([system_prompt, role] + agent_tools + role_caps)
    agent_tokens = _tokenise(agent_corpus)

    if intent_tokens and agent_tokens:
        intersection = intent_tokens & agent_tokens
        union = intent_tokens | agent_tokens
        keyword_score = len(intersection) / len(union)
    else:
        keyword_score = 0.0

    # ── Component 3: required capability bonus ────────────────────────────
    bonus = 0.0
    if required_capability:
        req = required_capability.strip().lower()
        all_caps_and_tools = set(agent_tools + role_caps)
        if any(req in item or item in req for item in all_caps_and_tools):
            bonus = 1.0

    # ── Weighted combination ──────────────────────────────────────────────
    raw = tool_score * 0.40 + keyword_score * 0.45 + bonus * 0.15
    # Clamp to [0.0, 1.0] (bonus pathway can push above 1 without clamping)
    score = min(1.0, max(0.0, raw))

    logger.debug(
        "score_agent_for_task | agent=%s role=%s tool_score=%.3f "
        "keyword_score=%.3f bonus=%.1f → %.3f",
        agent.get("id", "?"), role, tool_score, keyword_score, bonus, score,
    )
    return score


def route_task_to_agents(
    task_intent: str,
    agents: list[dict],
    required_capability: str = "",
    top_n: int = 3,
) -> list[dict]:
    """Score all *agents* for *task_intent* and return the top-*top_n* by score.

    Guarantees at least 1 agent is returned even if all scores are 0.0.
    If fewer than *top_n* agents exist, all agents are returned.

    Args:
        task_intent:          Natural-language description of the task.
        agents:               List of agent dicts (id, role, tools, system_prompt, …).
        required_capability:  Optional hard capability tag that boosts matching agents.
        top_n:                Maximum number of agents to return (≥ 1).

    Returns:
        Agents sorted descending by capability score, length in [1, top_n].
    """
    if not agents:
        return []

    top_n = max(1, top_n)
    scored: list[tuple[float, dict]] = []

    for agent in agents:
        score = score_agent_for_task(agent, task_intent, required_capability)
        scored.append((score, agent))

    # Sort descending; use agent id as stable tiebreaker
    scored.sort(key=lambda pair: (-pair[0], pair[1].get("id", "")))

    selected = [agent for _, agent in scored[:top_n]]

    # Guarantee at least 1 result
    if not selected:
        selected = [agents[0]]

    logger.info(
        "route_task_to_agents | intent=%r required=%r top_n=%d → selected=%s",
        task_intent[:80],
        required_capability or "(none)",
        top_n,
        [a.get("id") for a in selected],
    )
    return selected


def assign_agents_to_subtasks(
    subtasks: list[dict],
    agents: list[dict],
) -> list[dict]:
    """Assign the best-fit agent to each subtask produced by the decomposer.

    Each subtask dict is expected to have at least:
        - "intent" (str): the subtask description used for capability matching.
        - Optionally "required_capability" (str): hard capability requirement.

    The function populates "assigned_agent_id" on every subtask.
    If a subtask already has a non-empty "assigned_agent_id" it is left as-is.

    Args:
        subtasks:  List of subtask dicts from the task decomposer.
        agents:    Full agent roster to pick from.

    Returns:
        The same list with "assigned_agent_id" (and "assigned_agent_name")
        filled in for every subtask that lacked one.
    """
    if not agents:
        logger.warning("assign_agents_to_subtasks called with no agents — subtasks unchanged.")
        return subtasks

    for subtask in subtasks:
        # Skip if already assigned
        if subtask.get("assigned_agent_id"):
            continue

        intent = subtask.get("intent") or subtask.get("description") or ""
        required_capability = subtask.get("required_capability", "")

        best_agents = route_task_to_agents(
            task_intent=intent,
            agents=agents,
            required_capability=required_capability,
            top_n=1,
        )
        best = best_agents[0]
        subtask["assigned_agent_id"] = best.get("id", "")
        subtask["assigned_agent_name"] = best.get("name", "")

        logger.info(
            "assign_agents_to_subtasks | subtask=%r → agent=%s (%s)",
            intent[:60],
            subtask["assigned_agent_id"],
            subtask["assigned_agent_name"],
        )

    return subtasks
