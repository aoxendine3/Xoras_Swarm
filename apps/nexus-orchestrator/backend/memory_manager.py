"""
memory_manager.py — Next-Generation Swarm Memory Network (AMN) Integration
Backed by MongoDB and aetheric_memory (vector HNSW similarity, relation graph).

Public API:
    store_memory(db, agent_id, run_id, content, memory_type) -> None
    recall_memory(db, agent_id, query, limit)               -> str
    prune_memory(db, agent_id, max_entries)                 -> int
    summarize_run(db, run_id, result)                       -> None
"""
import logging
import re
from datetime import datetime, timezone
import aetheric_memory
from sqlite_graph_store import SQLiteGraphMemoryStore

logger = logging.getLogger(__name__)
graph_store = SQLiteGraphMemoryStore("agent_knowledge_graph.db")

# Keywords that elevate importance scoring (domain-relevant signal words)
_HIGH_SIGNAL_KEYWORDS = frozenset({
    "error", "fail", "critical", "success", "complete", "decision",
    "plan", "result", "conclusion", "risk", "alert", "warning",
    "important", "priority", "objective", "output", "finding",
    "recommend", "action", "deploy", "verify", "confirm",
})


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _compute_importance(content: str) -> float:
    """
    Heuristic importance score in [0.0, 1.0].

    Formula:
        base  = min(len(content) / 2000, 0.5)   — longer content earns up to 0.5
        boost = min(keyword_hits / 10, 0.5)      — signal keyword density earns up to 0.5
    """
    if not content:
        return 0.0
    words = re.findall(r"\w+", content.lower())
    if not words:
        return 0.0
    base = min(len(content) / 2000.0, 0.5)
    keyword_hits = sum(1 for w in words if w in _HIGH_SIGNAL_KEYWORDS)
    boost = min(keyword_hits / 10.0, 0.5)
    return round(base + boost, 4)


def _jaccard_similarity(text1: str, text2: str) -> float:
    w1 = set(re.findall(r"\w+", text1.lower()))
    w2 = set(re.findall(r"\w+", text2.lower()))
    if not w1 or not w2:
        return 0.0
    return len(w1.intersection(w2)) / len(w1.union(w2))


async def store_memory(
    db,
    agent_id: str,
    run_id: str,
    content: str,
    memory_type: str = "episodic",
) -> None:
    # Layer 1: Extract relations (files, agents, or error variables)
    relations = list(set(
        re.findall(r"\b[A-Z][A-Z0-9_]{3,}\b", content) + 
        re.findall(r"\w+\.(?:py|js|ts|json)", content)
    ))

    # Layer 2: Generate Vector Embedding via local Ollama endpoint
    embedding = await aetheric_memory.get_ollama_embedding(content)

    doc = {
        "agent_id": agent_id,
        "run_id": run_id,
        "content": content,
        "memory_type": memory_type,
        "embedding": embedding,
        "created_at": _now(),
        "importance_score": _compute_importance(content),
        "relations": relations
    }
    await db.agent_memories.insert_one(doc)

    # Layer 3.5: Store in SQLite Semantic Graph Database
    entities = []
    for r in relations:
        if '.' in r:
            entities.append({"id": r, "name": r, "type": "file"})
        else:
            entities.append({"id": r, "name": r, "type": "concept"})
    
    try:
        graph_store.store_memory(
            agent_id=agent_id,
            run_id=run_id,
            content=content,
            importance_score=doc["importance_score"],
            embedding=embedding,
            related_entities=entities
        )
    except Exception as e:
        logger.error(f"Failed to store memory in SQLite Graph: {e}")

    # Layer 3: Store in Ephemeral Sensory Registry circular buffer
    await aetheric_memory.sensory_registry.record(
        event_type=memory_type,
        content=content,
        metadata={
            "agent_id": agent_id,
            "run_id": run_id,
            "importance_score": doc["importance_score"],
            "relations": relations
        }
    )

    logger.debug(
        "Stored %s memory for agent=%s run=%s importance=%.4f (relations: %d)",
        memory_type, agent_id, run_id, doc["importance_score"], len(relations)
    )


async def recall_memory(
    db,
    agent_id: str,
    query: str,
    limit: int = 5,
) -> str:
    # 1. Get vector embedding for the active query
    query_emb = await aetheric_memory.get_ollama_embedding(query)

    # 2. Retrieve memories using SQLite Graph retrieval
    activated_nodes = {}
    try:
        ranked, activated_nodes = graph_store.recall_memories(agent_id, query, query_emb, limit)
    except Exception as e:
        logger.error(f"SQLite Graph Recall failed: {e}. Falling back to MongoDB...")
        # Fallback to MongoDB retrieval
        candidates = (
            await db.agent_memories.find(
                {"agent_id": agent_id},
                {"_id": 0, "content": 1, "memory_type": 1, "created_at": 1, "importance_score": 1, "run_id": 1, "embedding": 1, "relations": 1},
            )
            .sort("created_at", -1)
            .limit(limit * 4)
            .to_list(limit * 4)
        )
        if not candidates:
            return "", {}

        for c in candidates:
            emb = c.get("embedding")
            if not emb:
                emb = await aetheric_memory.get_ollama_embedding(c["content"])
                c["embedding"] = emb
            if query_emb and emb:
                similarity = aetheric_memory.cosine_similarity(query_emb, emb)
            else:
                similarity = _jaccard_similarity(query, c["content"])
            importance = c.get("importance_score", 0.0)
            c["hybrid_score"] = (similarity * 0.7) + (importance * 0.3)

        ranked = sorted(
            candidates,
            key=lambda m: (m.get("hybrid_score", 0.0), m.get("created_at", "")),
            reverse=True,
        )[:limit]

    if not ranked:
        return "", {}

    ranked.sort(key=lambda m: m.get("created_at", ""))

    lines = ["AGENT MEMORY: (Aetheric Cognitive Recall)"]
    for idx, mem in enumerate(ranked, start=1):
        ts = mem.get("created_at", "")[:19].replace("T", " ")
        mtype = mem.get("memory_type", "episodic") if "memory_type" in mem else "episodic"
        h_score = mem.get("hybrid_score", 0.0)
        run = mem.get("run_id", "?")
        relations = mem.get("linked_nodes", []) if "linked_nodes" in mem else []
        rel_str = f" | relations: {', '.join(relations)}" if relations else ""
        lines.append(
            f"[{idx}] [{mtype.upper()} | run={run} | {ts} | hybrid_score={h_score:.2f}{rel_str}]\n"
            f"{mem['content']}"
        )

    return "\n\n".join(lines), activated_nodes


async def prune_memory(
    db,
    agent_id: str,
    max_entries: int = 100,
) -> int:
    """
    Delete the oldest memories for `agent_id` beyond `max_entries`.

    Steps:
        1. Count total memories for the agent.
        2. If count <= max_entries, nothing to do — return 0.
        3. Retrieve the IDs of the oldest (count - max_entries) documents.
        4. Delete them in a single bulk operation.

    Returns the number of documents deleted.
    """
    total = await db.agent_memories.count_documents({"agent_id": agent_id})
    excess = total - max_entries
    if excess <= 0:
        return 0

    # Collect _id of the oldest `excess` memories
    oldest_cursor = (
        db.agent_memories.find(
            {"agent_id": agent_id},
            {"_id": 1},
        )
        .sort("created_at", 1)
        .limit(excess)
    )
    oldest = await oldest_cursor.to_list(excess)
    ids_to_delete = [doc["_id"] for doc in oldest]

    if not ids_to_delete:
        return 0

    result = await db.agent_memories.delete_many({"_id": {"$in": ids_to_delete}})
    deleted = result.deleted_count
    logger.info("Pruned %d memories for agent=%s (kept latest %d)", deleted, agent_id, max_entries)
    return deleted


async def summarize_run(
    db,
    run_id: str,
    result: str,
) -> None:
    """
    After a run completes, write a 'summary' memory for every agent that
    participated in that run (i.e., has at least one existing memory for it).

    Each summary memory contains the final synthesized result so future recalls
    surface the outcome alongside episodic step memories.
    """
    # Find all distinct agent_ids that have memories for this run
    pipeline = [
        {"$match": {"run_id": run_id}},
        {"$group": {"_id": "$agent_id"}},
    ]
    cursor = db.agent_memories.aggregate(pipeline)
    agent_ids = [doc["_id"] async for doc in cursor]

    if not agent_ids:
        logger.debug("summarize_run: no memories for run=%s; skipping.", run_id)
        return

    summary_content = f"Run {run_id} completed.\n\nFinal result:\n{result}"

    for agent_id in agent_ids:
        await store_memory(
            db=db,
            agent_id=agent_id,
            run_id=run_id,
            content=summary_content,
            memory_type="summary",
        )

    logger.info("Stored run summary memories for %d agents (run=%s).", len(agent_ids), run_id)
