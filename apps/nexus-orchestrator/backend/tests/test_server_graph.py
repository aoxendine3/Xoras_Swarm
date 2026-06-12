import asyncio
import sys
import httpx
from pathlib import Path

# Adjust path to import server variables if needed
sys.path.append(str(Path(__file__).resolve().parents[1]))

async def run_tests():
    # Since server might not be running in this exact process, we can import FastAPI app and test it with httpx
    from server import api_router
    from fastapi import FastAPI
    from motor.motor_asyncio import AsyncIOMotorClient
    import os
    
    # Connect to MongoDB test db to seed a dummy agent
    mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ.get("DB_NAME", "nexus")]
    
    agent_id = "test-agent-maxx"
    
    # Seed agent if missing
    await db.agents.update_one(
        {"id": agent_id},
        {"$set": {
            "id": agent_id,
            "name": "Maxx",
            "role": "Planner",
            "status": "ready"
        }},
        upsert=True
    )
    
    # Seed a dummy memory
    from memory_manager import store_memory
    await store_memory(db, agent_id, "run-dummy", "DUMMY memory referencing server.py.", "episodic")

    # Call the FastAPI router directly using an ASGI client
    from httpx import AsyncClient, ASGITransport
    app = FastAPI()
    app.include_router(api_router)
    
    print("[TEST] Fetching memory graph via server endpoint...")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        response = await ac.get(f"/api/agents/{agent_id}/memory-graph")
        print(f"Response Status Code: {response.status_code}")
        assert response.status_code == 200, "Memory graph endpoint failed!"
        
        data = response.json()
        print("Graph keys returned:", data.keys())
        print(f"Nodes found: {len(data['nodes'])}")
        print(f"Edges found: {len(data['edges'])}")
        print(f"Memories found: {len(data['memories'])}")
        print(f"Links found: {len(data['links'])}")
        
        assert "nodes" in data
        assert "edges" in data
        assert "memories" in data
        assert "links" in data
        assert any(n["id"] == "server.py" for n in data["nodes"]), "Seeded node server.py not found in graph!"
        print("  * Memory-graph API Endpoint validation: SUCCESS!")

    client.close()

if __name__ == "__main__":
    asyncio.run(run_tests())
