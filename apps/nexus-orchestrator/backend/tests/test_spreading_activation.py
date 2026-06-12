import asyncio
import sys
from pathlib import Path
from motor.motor_asyncio import AsyncIOMotorClient

# Adjust path to import memory_manager and sqlite_graph_store
sys.path.append(str(Path(__file__).resolve().parents[1]))
import memory_manager
from sqlite_graph_store import SQLiteGraphMemoryStore

async def run_tests():
    mongo_url = "mongodb://localhost:27017"
    mongo_client = AsyncIOMotorClient(mongo_url)
    db = mongo_client["test_memory_audit"]
    
    # Clean up previous runs
    await db.agent_memories.delete_many({})
    
    # Initialize graph store
    graph_store = SQLiteGraphMemoryStore("agent_knowledge_graph.db")
    
    # Force reset graph tables
    with graph_store._get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM memory_nodes")
        cursor.execute("DELETE FROM memories")
        cursor.execute("DELETE FROM edges")
        cursor.execute("DELETE FROM nodes")
        conn.commit()

    agent_id = "test-agent-maxx"
    run_id = "run-uuid-activation"
    
    print("[TEST] Setting up concept chain: server.py -> agent_runner.py -> tool_registry.py")
    
    # Create the nodes
    graph_store.add_node("server.py", "server.py", "file")
    graph_store.add_node("agent_runner.py", "agent_runner.py", "file")
    graph_store.add_node("tool_registry.py", "tool_registry.py", "file")
    
    # Create edges linking them
    graph_store.add_edge("server.py", "agent_runner.py", "depends_on", weight=1.0)
    graph_store.add_edge("agent_runner.py", "tool_registry.py", "depends_on", weight=1.0)
    
    # Store a memory linked *only* to tool_registry.py
    print("[TEST] Storing memory linked to tool_registry.py...")
    content = "The tool_registry.py contains our sandboxed docker runner implementation."
    await memory_manager.store_memory(
        db, 
        agent_id, 
        run_id, 
        content, 
        memory_type="episodic"
    )
    
    # Manually link the stored memory to tool_registry.py (since auto-extraction does it by keyword match, which works)
    # Let's confirm it's linked.
    with graph_store._get_connection() as conn:
        conn.row_factory = sqlite3.Row if 'sqlite3' in globals() else None
        cursor = conn.cursor()
        cursor.execute("SELECT memory_id, node_id FROM memory_nodes")
        links = cursor.fetchall()
        print("Current links in DB:")
        for link in links:
            print(f"  * Memory ID: {link[0]} linked to Node: {link[1]}")
            
    # Now, recall memory with a query that mentions 'server.py'
    # 'server.py' is 2 hops away from 'tool_registry.py'
    # Hop 1: server.py -> agent_runner.py (activation = 0.5)
    # Hop 2: agent_runner.py -> tool_registry.py (activation = 0.25)
    # The memory linked to 'tool_registry.py' should have a positive hybrid score and include tool_registry.py relations.
    print("[TEST] Recalling memories with query mentioning 'server.py'...")
    recalled, trace = await memory_manager.recall_memory(db, agent_id, "Does server.py have tools?", limit=5)
    print("\nRecalled output:")
    print(recalled)
    
    assert "tool_registry.py" in recalled, "Spreading activation failed to retrieve the 2-hop memory!"
    print("\n  * Spreading Activation Validation: SUCCESS!")
    
    # Clean up
    await db.agent_memories.delete_many({})
    mongo_client.close()

if __name__ == "__main__":
    import sqlite3
    asyncio.run(run_tests())
