import asyncio
import sys
import os
import time
from pathlib import Path
from motor.motor_asyncio import AsyncIOMotorClient

# Adjust path to import memory_manager
sys.path.append(str(Path(__file__).resolve().parents[1]))
import memory_manager

async def run_tests():
    mongo_url = "mongodb://localhost:27017"
    client = AsyncIOMotorClient(mongo_url)
    db = client["test_memory_audit"]
    
    # Clean up previous runs
    await db.agent_memories.delete_many({})
    
    agent_id = "test-agent-maxx"
    run_id = "run-uuid-123"
    
    # 1. Functional Test: store_memory
    print("[TEST 1] Testing store_memory...")
    start = time.perf_counter()
    content = "CRITICAL: Detected system anomaly during sandbox execution phase. Initiating verification protocols."
    await memory_manager.store_memory(db, agent_id, run_id, content, "episodic")
    store_lat = (time.perf_counter() - start) * 1000
    print(f"  * store_memory latency: {store_lat:.2f}ms")
    
    # 2. Functional Test: recall_memory
    print("[TEST 2] Testing recall_memory...")
    start = time.perf_counter()
    recalled, trace = await memory_manager.recall_memory(db, agent_id, "anomaly", limit=5)
    recall_lat = (time.perf_counter() - start) * 1000
    print(f"  * recall_memory latency: {recall_lat:.2f}ms")
    assert "AGENT MEMORY:" in recalled, "Recall failed: format indicator missing"
    assert "CRITICAL" in recalled, "Recall failed: content missing"
    print("  * recall_memory validation: SUCCESS")
    
    # 3. Pressure Test: Concurrency Load (100 simultaneous memory stores)
    print("[TEST 3] Testing concurrency under pressure (100 concurrent memory writes)...")
    tasks = []
    start = time.perf_counter()
    for i in range(100):
        tasks.append(
            memory_manager.store_memory(
                db, 
                agent_id, 
                f"run-concurrency-{i}", 
                f"Concurrency load test payload index {i} - error logs verified.", 
                "episodic"
            )
        )
    await asyncio.gather(*tasks)
    concurrency_lat = (time.perf_counter() - start) * 1000
    print(f"  * 100 writes completed in: {concurrency_lat:.2f}ms (avg: {concurrency_lat/100:.2f}ms/write)")
    
    # 4. Functional Test: prune_memory
    print("[TEST 4] Testing prune_memory (limit to 20 entries)...")
    start = time.perf_counter()
    deleted = await memory_manager.prune_memory(db, agent_id, max_entries=20)
    prune_lat = (time.perf_counter() - start) * 1000
    print(f"  * prune_memory deleted: {deleted} entries in {prune_lat:.2f}ms")
    
    # Verify count
    count = await db.agent_memories.count_documents({"agent_id": agent_id})
    print(f"  * Post-prune count: {count} (Target: 20)")
    assert count <= 20, f"Pruning failed to cap memory size! Count: {count}"
    print("  * prune_memory validation: SUCCESS")
    
    # Clean up
    await db.agent_memories.delete_many({})
    client.close()
    
    # Output metrics for parallel_audit.js parser
    metrics = {
        "store_latency_ms": round(store_lat, 2),
        "recall_latency_ms": round(recall_lat, 2),
        "concurrency_100_writes_ms": round(concurrency_lat, 2),
        "prune_latency_ms": round(prune_lat, 2),
        "post_prune_count": count
    }
    print(f"METRICS_JSON:{json.dumps(metrics)}")

if __name__ == "__main__":
    import json
    asyncio.run(run_tests())
