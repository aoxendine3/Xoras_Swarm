"""
In-process Server-Sent Events bus.
Agents push events here; the SSE stream endpoint reads them per run_id.
No external broker required — works with single-process uvicorn.
For multi-worker deployments, swap asyncio.Queue for a Redis stream.
"""
import asyncio
import json
from collections import defaultdict
from typing import AsyncGenerator

_queues: dict[str, list[asyncio.Queue]] = defaultdict(list)


def subscribe(run_id: str) -> asyncio.Queue:
    q: asyncio.Queue = asyncio.Queue()
    _queues[run_id].append(q)
    return q


def unsubscribe(run_id: str, q: asyncio.Queue) -> None:
    try:
        _queues[run_id].remove(q)
    except ValueError:
        pass


async def publish(run_id: str, event: dict) -> None:
    for q in list(_queues.get(run_id, [])):
        await q.put(event)


async def stream_events(run_id: str) -> AsyncGenerator[str, None]:
    q = subscribe(run_id)
    try:
        while True:
            event = await q.get()
            yield f"data: {json.dumps(event)}\n\n"
            if event.get("type") == "done":
                break
    finally:
        unsubscribe(run_id, q)
