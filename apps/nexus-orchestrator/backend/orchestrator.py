"""
SwarmOrchestrator: coordinates agent runners per execution mode.

Modes:
  parallel:    All agents run concurrently via asyncio.gather; outputs merged.
  sequential:  Each agent's full output is passed as context to the next.
  debate:      Two rounds — agents argue independently, then each receives all
               other outputs and produces a revised synthesis.

Publishes progress events and writes final run state to MongoDB.
"""
import asyncio
import logging
from datetime import datetime, timezone

from agent_runner import run_agent
from quality_gate import gate_run_results
from sse_manager import publish
from capability_router import route_task_to_agents
import memory_manager

logger = logging.getLogger(__name__)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class SwarmOrchestrator:
    def __init__(self, db):
        self.db = db

    async def execute(self, task: dict, agents: list[dict], model_map: dict[str, dict]) -> None:
        """
        Entry point. Called as a background asyncio.Task from POST /runs.
        The HTTP response has already returned (202 Accepted) by the time this runs.
        """
        run_id = task["id"]
        mode = task.get("mode", "parallel")
        intent = task["intent"]

        try:
            # ── Capability routing ────────────────────────────────────────────
            # Re-rank (and optionally trim) the agent pool by capability fit
            # before handing off to any execution mode. This ensures only the
            # most suitable agents participate — not just whatever IDs arrived.
            routed_agents = route_task_to_agents(
                task_intent=intent,
                agents=agents,
                top_n=max(1, len(agents)),  # keep full pool but sorted by fit
            )
            logger.info(
                "execute | run=%s routed %d/%d agents for intent=%r",
                run_id, len(routed_agents), len(agents), intent[:80],
            )
            agents = routed_agents
            # -----------------------------------------------------------------

            await self.db.runs.update_one(
                {"id": run_id},
                {"$set": {"status": "running", "progress": 0, "updated_at": _now()}}
            )
            await publish(run_id, {"type": "run_start", "run_id": run_id, "mode": mode})

            if mode == "parallel":
                steps = await self._run_parallel(run_id, agents, model_map, intent)
            elif mode == "sequential":
                steps = await self._run_sequential(run_id, agents, model_map, intent)
            elif mode == "debate":
                steps = await self._run_debate(run_id, agents, model_map, intent)
            else:
                steps = await self._run_parallel(run_id, agents, model_map, intent)

            # ── Quality gate ──────────────────────────────────────────────
            ollama_endpoint = self._infer_endpoint(model_map)
            await publish(run_id, {"type": "quality_gate_start", "run_id": run_id})
            steps, avg_score = await gate_run_results(steps, intent, ollama_endpoint)
            await publish(run_id, {
                "type": "quality_gate_complete",
                "run_id": run_id,
                "avg_score": avg_score,
            })

            # ── Retry pass when avg quality is below threshold ────────────
            if avg_score < 60:
                logger.warning(
                    "Run %s avg_score=%.1f < 60 — triggering revision retry pass.",
                    run_id, avg_score,
                )
                await publish(run_id, {
                    "type": "quality_retry_start",
                    "run_id": run_id,
                    "avg_score": avg_score,
                })

                # Identify steps that need work; map agent_id → step for O(1) lookup
                retry_steps_info = [
                    s for s in steps
                    if s.get("needs_revision") or s.get("status") == "rejected"
                ]

                if retry_steps_info:
                    # Rebuild agent list and per-agent intents for the retry run
                    retry_agent_ids = {s["agent_id"] for s in retry_steps_info}
                    retry_agents = [
                        a for a in agents if a["id"] in retry_agent_ids
                    ]

                    # Build per-agent revision contexts: revision_prompt → context
                    # _run_sequential_with_overrides passes them in order
                    revision_contexts = {
                        s["agent_id"]: s.get("revision_prompt", intent)
                        for s in retry_steps_info
                    }

                    retry_steps = await self._run_sequential_with_revision(
                        run_id=run_id,
                        agents=retry_agents,
                        model_map=model_map,
                        intent=intent,
                        revision_contexts=revision_contexts,
                    )

                    # Gate the retry steps too
                    retry_steps, retry_avg = await gate_run_results(
                        retry_steps, intent, ollama_endpoint
                    )

                    # Splice retry results back into the original steps list
                    retry_by_agent: dict[str, dict] = {
                        s["agent_id"]: s for s in retry_steps
                    }
                    steps = [
                        retry_by_agent.get(s["agent_id"], s) for s in steps
                    ]

                    await publish(run_id, {
                        "type": "quality_retry_complete",
                        "run_id": run_id,
                        "retry_avg_score": retry_avg,
                    })

            result = self._synthesize(steps, mode)

            await self.db.runs.update_one(
                {"id": run_id},
                {"$set": {
                    "status": "complete",
                    "progress": 100,
                    "steps": steps,
                    "result": result,
                    "updated_at": _now(),
                }}
            )
            await publish(run_id, {"type": "done", "run_id": run_id, "result": result})

            # Persist a summary memory for every participating agent
            await memory_manager.summarize_run(self.db, run_id, result)

        except asyncio.CancelledError:
            logger.info(f"Run {run_id} cancelled.")
            await self.db.runs.update_one(
                {"id": run_id},
                {"$set": {"status": "cancelled", "updated_at": _now()}}
            )
            await publish(run_id, {"type": "done", "run_id": run_id, "result": "Cancelled by user."})
            raise

        except Exception as exc:
            logger.exception(f"Orchestration failed for run {run_id}: {exc}")
            await self.db.runs.update_one(
                {"id": run_id},
                {"$set": {"status": "error", "result": str(exc), "updated_at": _now()}}
            )
            await publish(run_id, {"type": "done", "run_id": run_id, "error": str(exc)})

    # ── Execution modes ────────────────────────────────────────────────────────

    async def _run_parallel(
        self,
        run_id: str,
        agents: list[dict],
        model_map: dict,
        intent: str,
    ) -> list[dict]:
        """All agents race concurrently. Memory context is injected per-agent before dispatch."""

        async def _agent_with_memory(i: int, agent: dict):
            mem_context, activated_nodes = await memory_manager.recall_memory(
                self.db, agent["id"], intent
            )
            enriched_intent = f"{mem_context}\n\n{intent}" if mem_context else intent
            return await run_agent(
                run_id=run_id,
                agent=agent,
                model=model_map.get(agent["model_id"], {}),
                intent=enriched_intent,
                db=self.db,
                step_index=i,
                memory_trace=activated_nodes,
            )

        coros = [_agent_with_memory(i, agent) for i, agent in enumerate(agents)]
        steps = list(await asyncio.gather(*coros, return_exceptions=False))

        # Store episodic memories for each completed step
        for step in steps:
            if step.get("status") == "complete" and step.get("full_output"):
                await memory_manager.store_memory(
                    db=self.db,
                    agent_id=step["agent_id"],
                    run_id=run_id,
                    content=step["full_output"],
                    memory_type="episodic",
                )

        await self.db.runs.update_one({"id": run_id}, {"$set": {"progress": 90}})
        return steps

    async def _run_sequential(
        self,
        run_id: str,
        agents: list[dict],
        model_map: dict,
        intent: str,
    ) -> list[dict]:
        """Output of agent N is passed as context to agent N+1. Memory prepended to each agent's intent."""
        steps = []
        context = ""
        for i, agent in enumerate(agents):
            # Prepend historical memory to this agent's portion of the intent
            mem_context, activated_nodes = await memory_manager.recall_memory(
                self.db, agent["id"], intent
            )
            enriched_intent = f"{mem_context}\n\n{intent}" if mem_context else intent

            step = await run_agent(
                run_id=run_id,
                agent=agent,
                model=model_map.get(agent["model_id"], {}),
                intent=enriched_intent,
                context=context,
                db=self.db,
                step_index=i,
                memory_trace=activated_nodes,
            )
            steps.append(step)

            # Store episodic memory for this step
            if step.get("status") == "complete" and step.get("full_output"):
                await memory_manager.store_memory(
                    db=self.db,
                    agent_id=step["agent_id"],
                    run_id=run_id,
                    content=step["full_output"],
                    memory_type="episodic",
                )

            context = step.get("full_output") or step.get("summary", "")
            pct = int(((i + 1) / len(agents)) * 90)
            await self.db.runs.update_one({"id": run_id}, {"$set": {"progress": pct}})
        return steps

    async def _run_debate(
        self,
        run_id: str,
        agents: list[dict],
        model_map: dict,
        intent: str,
    ) -> list[dict]:
        """
        Round 1: all agents respond to the raw intent in parallel (independent positions).
                 Memory context is injected via _run_parallel before each agent fires.
        Round 2: each agent receives all round-1 outputs + its own historical memory
                 and synthesizes under debate pressure.
        """
        await publish(run_id, {"type": "debate_round", "round": 1})
        round1_steps = await self._run_parallel(run_id, agents, model_map, intent)

        # Build cross-agent context from round 1
        all_positions = "\n\n".join(
            f"[{s['agent_name']} / {s['role']}]:\n{s.get('full_output') or s['summary']}"
            for s in round1_steps
        )
        synthesis_prompt = (
            f"Original intent: {intent}\n\n"
            f"All agent positions from Round 1:\n{all_positions}\n\n"
            "Synthesize the strongest, most accurate response. "
            "Explicitly challenge any weak assumptions in the above positions."
        )

        await publish(run_id, {"type": "debate_round", "round": 2})
        # _run_parallel will again inject per-agent memory before dispatching round 2
        round2_steps = await self._run_parallel(run_id, agents, model_map, synthesis_prompt)

        return round1_steps + round2_steps

    # ── Helpers ────────────────────────────────────────────────────────────────

    def _infer_endpoint(self, model_map: dict) -> str:
        """
        Return the first non-empty endpoint URL found in model_map,
        falling back to the default Ollama address.
        """
        for model in model_map.values():
            ep = (model.get("endpoint_url") or "").strip()
            if ep:
                return ep.rstrip("/")
        return "http://localhost:11434/v1"

    async def _run_sequential_with_revision(
        self,
        run_id: str,
        agents: list[dict],
        model_map: dict,
        intent: str,
        revision_contexts: dict[str, str],
    ) -> list[dict]:
        """
        Like _run_sequential but injects each agent's personalised revision_prompt
        as the leading context so the agent knows exactly what to fix.
        """
        steps: list[dict] = []
        chain_context = ""
        for i, agent in enumerate(agents):
            # Prepend agent-specific revision guidance to chain context
            agent_revision = revision_contexts.get(agent["id"], "")
            combined_context = (
                f"REVISION REQUIRED — quality gate feedback:\n{agent_revision}\n\n"
                + (f"Prior chain context:\n{chain_context}" if chain_context else "")
            ).strip()

            step = await run_agent(
                run_id=run_id,
                agent=agent,
                model=model_map.get(agent["model_id"], {}),
                intent=intent,
                context=combined_context,
                db=self.db,
                step_index=i,
            )
            steps.append(step)
            chain_context = step.get("full_output") or step.get("summary", "")
            pct = int(((i + 1) / len(agents)) * 90)
            await self.db.runs.update_one(
                {"id": run_id}, {"$set": {"progress": pct}}
            )
        return steps

    # ── Result synthesis ───────────────────────────────────────────────────────

    def _synthesize(self, steps: list[dict], mode: str) -> str:
        successful = [s for s in steps if s.get("status") == "complete"]
        if not successful:
            return "All agents encountered errors. Review individual step logs."

        if mode == "sequential":
            # Final agent's output is the canonical downstream result
            last = successful[-1]
            return last.get("full_output") or last["summary"]

        if mode == "debate":
            # Round 2 outputs are the authoritative synthesis
            half = len(steps) // 2
            round2 = [s for s in successful if steps.index(s) >= half]
            if round2:
                parts = [
                    f"[{s['agent_name']}]:\n{s.get('full_output') or s['summary']}"
                    for s in round2
                ]
                return "\n\n---\n\n".join(parts)

        # Parallel: concatenate all outputs
        parts = [
            f"[{s['agent_name']} / {s['role']}]:\n{s.get('full_output') or s['summary']}"
            for s in successful
        ]
        return "\n\n---\n\n".join(parts)
