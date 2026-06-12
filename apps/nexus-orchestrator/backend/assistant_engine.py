# assistant_engine.py
"""Assistant Engine

Provides a thin wrapper around the SwarmOrchestrator to handle
incoming user messages (text or voice) and stream back the AI
assistant's responses via Server‑Sent Events.
"""

import uuid
from fastapi import HTTPException
from fastapi.responses import StreamingResponse
from datetime import datetime, timezone
from typing import List

from orchestrator import SwarmOrchestrator
from sse_manager import stream_events

# Simple in‑memory settings store (could be persisted later)
SETTINGS = {}

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

async def start_assistant_run(db, message: str, mode: str = "sequential"):
    """Create a TaskRun for the assistant and start orchestration.

    Returns the run_id so the caller can stream events.
    """
    # Use capability routing – empty agent_ids triggers auto‑selection
    agents = await db.agents.find({}, {"_id": 0}).to_list(500)
    if not agents:
        raise HTTPException(status_code=400, detail="No agents available")

    models_list = await db.models.find({}, {"_id": 0}).to_list(100)
    model_map = {m["id"]: m for m in models_list}

    task = {
        "id": str(uuid.uuid4()),
        "title": "Assistant Chat",
        "intent": message,
        "mode": mode,
        "agent_ids": [a["id"] for a in agents],
        "status": "queued",
        "progress": 0,
        "steps": [],
        "result": None,
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.runs.insert_one(task)
    orchestrator = SwarmOrchestrator(db)
    # Fire‑and‑forget background execution
    bg_task = asyncio.create_task(
        orchestrator.execute(task, agents, model_map)
    )
    # Register for cancellation support (same dict used elsewhere)
    from server import _live_tasks
    _live_tasks[task["id"]] = bg_task
    bg_task.add_done_callback(lambda _: _live_tasks.pop(task["id"], None))
    return task["id"]

async def get_settings() -> dict:
    return SETTINGS.copy()

async def update_settings(new_settings: dict) -> dict:
    SETTINGS.update(new_settings)
    return SETTINGS.copy()
