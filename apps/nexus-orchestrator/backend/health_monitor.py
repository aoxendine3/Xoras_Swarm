"""
health_monitor.py — Agent health monitoring and auto-recovery for nexus-orchestrator.

Public API
----------
ping_endpoint(endpoint_url)         → fires a GET probe, returns status dict
audit_all_models(db)                → pings every model endpoint, persists results, returns list
reset_stuck_agents(db)              → resets 'running' agents older than 5 min to 'ready', returns count
run_health_loop(db, interval_seconds) → infinite async loop, intended as a background asyncio.Task
"""

import asyncio
import logging
from datetime import datetime, timezone, timedelta

import httpx

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ── Core probing ──────────────────────────────────────────────────────────────

async def ping_endpoint(endpoint_url: str) -> dict:
    """
    Fire a GET request to endpoint_url with a 3-second timeout.

    Returns
    -------
    {
        "url":        str,
        "status":     "online" | "offline",
        "latency_ms": int,
        "checked_at": str   # ISO-8601 UTC
    }
    """
    checked_at = _now_iso()
    start = asyncio.get_event_loop().time()
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            response = await client.get(endpoint_url)
        latency_ms = int((asyncio.get_event_loop().time() - start) * 1000)
        # Any HTTP response (even 4xx) means the server is reachable
        status = "online"
    except Exception as exc:
        latency_ms = int((asyncio.get_event_loop().time() - start) * 1000)
        status = "offline"
        logger.debug("ping_endpoint %s → offline (%s)", endpoint_url, exc)

    return {
        "url": endpoint_url,
        "status": status,
        "latency_ms": latency_ms,
        "checked_at": checked_at,
    }


# ── Model audit ───────────────────────────────────────────────────────────────

async def audit_all_models(db) -> list[dict]:
    """
    Fetch every model from db.models, ping its endpoint_url in parallel,
    and persist the health-check result back to the document.

    Returns a list of audit result dicts — one per model — each shaped as:
    {
        "model_id":   str,
        "model_name": str,
        "health":     { url, status, latency_ms, checked_at }
    }
    Models without an endpoint_url receive status "offline" (nothing to ping).
    """
    models = await db.models.find({}, {"_id": 0}).to_list(None)
    if not models:
        logger.info("audit_all_models: no models in database")
        return []

    # Build probe coroutines for every model (skip None endpoints gracefully)
    async def _probe(model: dict) -> dict:
        url = model.get("endpoint_url")
        if url:
            health = await ping_endpoint(url)
        else:
            health = {
                "url": None,
                "status": "offline",
                "latency_ms": 0,
                "checked_at": _now_iso(),
            }

        # Persist into the model document
        await db.models.update_one(
            {"id": model["id"]},
            {"$set": {"last_health_check": health}},
        )

        return {
            "model_id": model["id"],
            "model_name": model.get("name", "unknown"),
            "health": health,
        }

    results = await asyncio.gather(*[_probe(m) for m in models])
    return list(results)


# ── Stuck-agent recovery ──────────────────────────────────────────────────────

async def reset_stuck_agents(db) -> int:
    """
    Find agents whose status is 'running' and whose updated_at timestamp is
    older than 5 minutes.  Reset them to status='ready'.

    Returns the number of agents reset.

    Agents that lack an updated_at field, or whose updated_at cannot be parsed,
    are treated as stuck (safe-fail toward recovery).
    """
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=5)
    cutoff_iso = cutoff.isoformat()

    # Pull candidates from DB — only agents currently marked running
    candidates = await db.agents.find(
        {"status": "running"}, {"_id": 0}
    ).to_list(None)

    stuck_ids: list[str] = []
    for agent in candidates:
        updated_raw = agent.get("updated_at")
        if not updated_raw:
            # No timestamp → treat as stuck
            stuck_ids.append(agent["id"])
            continue
        try:
            # Handle both offset-aware and naive timestamps
            updated_dt = datetime.fromisoformat(str(updated_raw).replace("Z", "+00:00"))
            if updated_dt.tzinfo is None:
                updated_dt = updated_dt.replace(tzinfo=timezone.utc)
            if updated_dt < cutoff:
                stuck_ids.append(agent["id"])
        except ValueError:
            logger.warning(
                "reset_stuck_agents: could not parse updated_at=%r for agent %s — marking stuck",
                updated_raw,
                agent.get("id"),
            )
            stuck_ids.append(agent["id"])

    if not stuck_ids:
        return 0

    result = await db.agents.update_many(
        {"id": {"$in": stuck_ids}},
        {"$set": {"status": "ready", "updated_at": _now_iso()}},
    )

    count = result.modified_count
    logger.warning(
        "reset_stuck_agents: reset %d stuck agent(s): %s",
        count,
        stuck_ids,
    )
    return count


# ── Background health loop ────────────────────────────────────────────────────

async def run_health_loop(db, interval_seconds: int = 60) -> None:
    """
    Infinite async loop that runs audit_all_models and reset_stuck_agents
    on every tick.  Intended to be launched once as an asyncio.Task via:

        asyncio.create_task(run_health_loop(db))

    The loop catches and logs all exceptions so a transient error (e.g.
    a momentary DB disconnect) does not kill the background task.
    """
    logger.info(
        "run_health_loop: started — tick every %d seconds", interval_seconds
    )
    while True:
        try:
            model_results = await audit_all_models(db)
            online = sum(1 for r in model_results if r["health"]["status"] == "online")
            offline = len(model_results) - online
            logger.info(
                "Health audit complete — %d model(s) online, %d offline",
                online,
                offline,
            )
            for r in model_results:
                h = r["health"]
                logger.info(
                    "  %-30s  %-7s  %4d ms  %s",
                    r["model_name"][:30],
                    h["status"],
                    h["latency_ms"],
                    h["url"] or "(no endpoint)",
                )
        except Exception as exc:
            logger.exception("run_health_loop: audit_all_models raised: %s", exc)

        try:
            reset_count = await reset_stuck_agents(db)
            if reset_count:
                logger.warning(
                    "run_health_loop: auto-recovered %d stuck agent(s)", reset_count
                )
            else:
                logger.info("run_health_loop: no stuck agents found")
        except Exception as exc:
            logger.exception("run_health_loop: reset_stuck_agents raised: %s", exc)

        await asyncio.sleep(interval_seconds)
