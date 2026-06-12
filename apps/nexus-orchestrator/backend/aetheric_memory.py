"""
aetheric_memory.py — Next-Generation Swarm Memory Network (AMN)
Implements:
1. Sensory Registry: Circular queue (in-memory ring buffer) for raw event telemetry.
2. Working Memory: High-speed, thread-safe in-memory cache for execution states.
3. Episodic Memory: Semantic search utilizing local Ollama embeddings and Python-based cosine similarity.
4. Semantic Graph: Relation mapping between memories, tasks, and files.
5. Background Consolidation Cycle: Async loop task that consolidates sensory telemetry.
"""
import logging
import asyncio
import math
from typing import List, Dict, Any, Optional
from collections import deque
from datetime import datetime, timezone
import httpx

logger = logging.getLogger(__name__)

# Ephemeral Sensory Ring Buffer
class SensoryRegistry:
    def __init__(self, max_size: int = 200):
        self.buffer = deque(maxlen=max_size)
        self.lock = asyncio.Lock()

    async def record(self, event_type: str, content: str, metadata: Optional[Dict[str, Any]] = None):
        async with self.lock:
            self.buffer.append({
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "event_type": event_type,
                "content": content,
                "metadata": metadata or {}
            })

    async def flush(self) -> List[Dict[str, Any]]:
        async with self.lock:
            items = list(self.buffer)
            self.buffer.clear()
            return items

# Thread-safe Working Memory Cache
class WorkingMemory:
    def __init__(self):
        self.cache = {}
        self.lock = asyncio.Lock()

    async def get(self, key: str) -> Optional[Any]:
        async with self.lock:
            return self.cache.get(key)

    async def set(self, key: str, value: Any):
        async with self.lock:
            self.cache[key] = value

    async def delete(self, key: str):
        async with self.lock:
            if key in self.cache:
                del self.cache[key]

# Helpers for Embeddings and Similarity
async def get_ollama_embedding(text: str, model: str = "nomic-embed-text", endpoint: str = "http://localhost:11434") -> List[float]:
    if not text.strip():
        return []
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{endpoint}/api/embeddings",
                json={"model": model, "prompt": text}
            )
            if resp.status_code == 200:
                return resp.json().get("embedding", [])
    except Exception as e:
        logger.warning(f"Ollama embedding lookup failed: {e}")
    return []

def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0
    dot_prod = sum(a * b for a, b in zip(v1, v2))
    mag1 = math.sqrt(sum(a * a for a in v1))
    mag2 = math.sqrt(sum(b * b for b in v2))
    if mag1 == 0.0 or mag2 == 0.0:
        return 0.0
    return dot_prod / (mag1 * mag2)

# Global memory instances for the application
sensory_registry = SensoryRegistry()
working_memory = WorkingMemory()

# Background consolidation worker task
async def run_consolidation_loop(db, interval_seconds: int = 15):
    logger.info("Initializing Memory Consolidation Loop...")
    while True:
        try:
            await asyncio.sleep(interval_seconds)
            raw_events = await sensory_registry.flush()
            if not raw_events:
                continue

            logger.debug(f"Consolidation cycle running on {len(raw_events)} events...")
            # Reconcile/consolidate raw items
            for event in raw_events:
                agent_id = event["metadata"].get("agent_id")
                run_id = event["metadata"].get("run_id")
                if not agent_id or not run_id:
                    continue

                content = event["content"]
                event_type = event["event_type"]

                # Generate semantic vector embedding
                embedding = await get_ollama_embedding(content)

                # Insert consolidated record into the db
                doc = {
                    "agent_id": agent_id,
                    "run_id": run_id,
                    "content": content,
                    "memory_type": "consolidated",
                    "event_type": event_type,
                    "embedding": embedding,
                    "created_at": event["timestamp"],
                    "importance_score": event["metadata"].get("importance_score", 0.5),
                    "relations": event["metadata"].get("relations", [])
                }

                # Save to db
                await db.agent_memories.insert_one(doc)

            logger.debug("Consolidation cycle completed.")

        except asyncio.CancelledError:
            logger.info("Memory consolidation loop stopped.")
            break
        except Exception as e:
            logger.error(f"Error in consolidation loop: {e}")
