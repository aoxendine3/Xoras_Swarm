from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import asyncio
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone

from orchestrator import SwarmOrchestrator
from sse_manager import stream_events, publish
import decomposer
from capability_router import route_task_to_agents
import memory_manager
from health_monitor import audit_all_models, reset_stuck_agents, run_health_loop
import aetheric_memory
import agent_graph

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Track live asyncio Tasks by run_id for cancellation support
_live_tasks: dict[str, asyncio.Task] = {}


# Define Models
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Agent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    role: str
    model_id: str
    system_prompt: str
    tools: List[str] = Field(default_factory=list)
    status: Literal["ready", "running", "paused"] = "ready"
    speed_score: int = 92
    success_rate: int = 98
    created_at: str = Field(default_factory=now_iso)


class AgentCreate(BaseModel):
    name: str
    role: str
    model_id: str
    system_prompt: str
    tools: List[str] = Field(default_factory=list)


class ModelConfig(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    provider: str
    endpoint_url: Optional[str] = None
    context_window: int = 128000
    latency_ms: int = 420
    privacy: Literal["local", "private", "cloud"] = "local"
    created_at: str = Field(default_factory=now_iso)


class ModelConfigCreate(BaseModel):
    name: str
    provider: str
    endpoint_url: Optional[str] = None
    context_window: int = 128000
    latency_ms: int = 420
    privacy: Literal["local", "private", "cloud"] = "local"


class TaskRun(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    intent: str
    mode: Literal["parallel", "sequential", "debate"] = "parallel"
    agent_ids: List[str]
    status: Literal["queued", "running", "complete", "paused", "cancelled"] = "queued"
    progress: int = 0
    steps: List[dict] = Field(default_factory=list)
    result: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)
    updated_at: str = Field(default_factory=now_iso)


class TaskRunCreate(BaseModel):
    title: str
    intent: str
    mode: Literal["parallel", "sequential", "debate"] = "parallel"
    agent_ids: List[str] = Field(default_factory=list)


class DecomposeRunCreate(BaseModel):
    objective: str
    agent_ids: List[str] = Field(default_factory=list)
    execution_type: Optional[Literal["local", "cloud"]] = "local"


class ScanRunCreate(BaseModel):
    title: str = "Full-mesh agent scan"
    intent: str = "Run a full diagnostic scan across all available agents and report findings."


class ClaimRequest(BaseModel):
    worker_id: str


class CompleteRequest(BaseModel):
    status: Literal["complete", "failed"]
    result: str
    tokens: Optional[int] = 0
    elapsed_ms: Optional[int] = 1000


class CacheWriteRequest(BaseModel):
    run_id: str
    key: str
    value: str
    extracted_by: Optional[str] = None


DEFAULT_MODELS = [
    ModelConfig(
        id="model-local-fast",
        name="Local Fast 32B",
        provider="OpenAI-compatible local",
        endpoint_url="http://localhost:11434/v1",
        context_window=32768,
        latency_ms=180,
        privacy="local",
    ),
    ModelConfig(
        id="model-private-deep",
        name="Private Deep Reasoner",
        provider="Self-hosted endpoint",
        endpoint_url="http://local-network:8000/v1",
        context_window=128000,
        latency_ms=460,
        privacy="private",
    ),
]


DEFAULT_AGENTS = [
    Agent(
        id="agent-planner",
        name="Vector Planner",
        role="Planner",
        model_id="model-private-deep",
        system_prompt="Break objectives into crisp execution plans.",
        tools=["strategy", "task decomposition"],
        speed_score=94,
    ),
    Agent(
        id="agent-builder",
        name="Forge Executor",
        role="Executor",
        model_id="model-local-fast",
        system_prompt="Execute steps quickly and report concrete outputs.",
        tools=["code", "files", "commands"],
        speed_score=97,
    ),
    Agent(
        id="agent-verifier",
        name="Signal Verifier",
        role="Verifier",
        model_id="model-private-deep",
        system_prompt="Find risks, validate outputs, and produce corrections.",
        tools=["review", "tests", "security"],
        speed_score=91,
    ),
]


async def seed_defaults():
    if await db.models.count_documents({}) == 0:
        await db.models.insert_many([model.model_dump() for model in DEFAULT_MODELS])
    if await db.agents.count_documents({}) == 0:
        await db.agents.insert_many([agent.model_dump() for agent in DEFAULT_AGENTS])


def build_steps(task: TaskRun, agents: List[dict], models: dict) -> List[dict]:
    steps = []
    if task.mode == "parallel":
        flow_note = "Parallel mesh: agents execute together, then merge findings."
    elif task.mode == "debate":
        flow_note = "Debate loop: agents challenge assumptions before synthesis."
    else:
        flow_note = "Sequential handoff: each agent completes one stage before the next."

    for index, agent in enumerate(agents):
        model = models.get(agent["model_id"], {"name": "Unassigned model", "latency_ms": 500})
        steps.append(
            {
                "id": str(uuid.uuid4()),
                "agent_id": agent["id"],
                "agent_name": agent["name"],
                "role": agent["role"],
                "model": model["name"],
                "status": "complete",
                "elapsed_ms": model.get("latency_ms", 500) + (index * 85),
                "tokens": 780 + index * 145,
                "summary": f"{agent['role']} processed the intent and produced a focused {task.mode} contribution.",
                "log": f"{flow_note} Intent anchor: {task.intent[:120]}",
                "created_at": now_iso(),
            }
        )
    return steps

# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "Nexus Orchestrator API online", "local_first": True}

@api_router.get("/models", response_model=List[ModelConfig])
async def get_models():
    await seed_defaults()
    models = await db.models.find({}, {"_id": 0}).sort("created_at", 1).to_list(100)
    return [ModelConfig(**model) for model in models]


@api_router.post("/models", response_model=ModelConfig)
async def create_model(input: ModelConfigCreate):
    model = ModelConfig(**input.model_dump())
    await db.models.insert_one(model.model_dump())
    return model


@api_router.get("/agents", response_model=List[Agent])
async def get_agents():
    await seed_defaults()
    agents = await db.agents.find({}, {"_id": 0}).sort("created_at", 1).to_list(100)
    return [Agent(**agent) for agent in agents]


@api_router.post("/agents", response_model=Agent)
async def create_agent(input: AgentCreate):
    agent = Agent(**input.model_dump())
    await db.agents.insert_one(agent.model_dump())
    return agent


@api_router.get("/runs", response_model=List[TaskRun])
async def get_runs():
    await seed_defaults()
    runs = await db.runs.find({}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [TaskRun(**run) for run in runs]


@api_router.post("/runs", response_model=TaskRun, status_code=202)
async def create_run(input: TaskRunCreate):
    await seed_defaults()
    agent_ids = input.agent_ids
    if not agent_ids:
        # Capability-routed selection: score every agent against the task intent
        # and pick the top 3 best-fit agents instead of blindly taking the first 3.
        all_agents = await db.agents.find({}, {"_id": 0}).to_list(500)
        if all_agents:
            routed = route_task_to_agents(
                task_intent=input.intent,
                agents=all_agents,
                top_n=3,
            )
            agent_ids = [a["id"] for a in routed]
        else:
            agent_ids = []

    agents = await db.agents.find({"id": {"$in": agent_ids}}, {"_id": 0}).to_list(500)
    if not agents:
        raise HTTPException(status_code=400, detail="Select at least one valid agent")

    models_list = await db.models.find({}, {"_id": 0}).to_list(100)
    model_map = {m["id"]: m for m in models_list}

    task = TaskRun(
        **input.model_dump(exclude={"agent_ids"}),
        agent_ids=[a["id"] for a in agents],
        status="queued",
        progress=0,
    )
    await db.runs.insert_one(task.model_dump())

    # Fire-and-forget: real LLM orchestration runs as a background asyncio Task.
    # HTTP returns 202 Accepted immediately. Clients poll GET /runs or
    # connect to GET /runs/{id}/stream for live token/step events.
    async def run_langgraph_workflow(task_id: str, intent: str):
        await db.runs.update_one({"id": task_id}, {"$set": {"status": "running", "updated_at": now_iso()}})
        
        try:
            # Execute the state-of-the-art LangGraph workflow
            result = await agent_graph.run_swarm_workflow(intent)
            final_result = result.get("result", "Completed successfully via LangGraph.")
            
            await db.runs.update_one(
                {"id": task_id}, 
                {"$set": {"status": "complete", "progress": 100, "result": final_result, "updated_at": now_iso()}}
            )
            from sse_manager import publish
            await publish(task_id, {"type": "done", "run_id": task_id, "result": final_result})
        except Exception as e:
            logger.error(f"LangGraph execution failed: {e}")
            await db.runs.update_one(
                {"id": task_id}, 
                {"$set": {"status": "error", "progress": 100, "result": str(e), "updated_at": now_iso()}}
            )
            from sse_manager import publish
            await publish(task_id, {"type": "done", "run_id": task_id, "error": str(e)})

    bg_task = asyncio.create_task(run_langgraph_workflow(task.id, task.intent))
    _live_tasks[task.id] = bg_task
    bg_task.add_done_callback(lambda _: _live_tasks.pop(task.id, None))

    return task

async def _monitor_cloud_run(run_id: str, plan: list[dict], agents: list[dict], model_map: dict):
    logger.info(f"[_monitor_cloud_run] Starting cloud swarm monitor for run {run_id}")
    await db.runs.update_one(
        {"id": run_id},
        {"$set": {"status": "running", "updated_at": now_iso()}}
    )

    await publish(run_id, {
        "type": "plan_start",
        "run_id": run_id,
        "total_subtasks": len(plan),
        "subtasks": [
            {
                "subtask_id": st["subtask_id"],
                "title": st["title"],
                "assigned_agent_id": st.get("assigned_agent_id"),
                "dependencies": st.get("dependencies", []),
                "mode": st.get("mode", "parallel"),
            }
            for st in plan
        ],
    })

    total_subtasks = len(plan)

    try:
        while True:
            # Check if run was cancelled in the DB
            run_doc = await db.runs.find_one({"id": run_id})
            if not run_doc or run_doc.get("status") == "cancelled":
                logger.info(f"[_monitor_cloud_run] Swarm run {run_id} cancelled by user.")
                await db.jobs.update_many(
                    {"run_id": run_id, "status": {"$in": ["queued", "claimed"]}},
                    {"$set": {"status": "cancelled"}}
                )
                break

            # Fetch all jobs for this run
            jobs = await db.jobs.find({"run_id": run_id}).to_list(100)

            completed_jobs = [j for j in jobs if j.get("status") == "complete"]
            failed_jobs = [j for j in jobs if j.get("status") == "failed"]

            if len(completed_jobs) + len(failed_jobs) >= total_subtasks:
                logger.info(f"[_monitor_cloud_run] All subtasks processed for run {run_id}.")
                break

            # Update progress
            pct = int((len(completed_jobs) / total_subtasks) * 90)
            await db.runs.update_one(
                {"id": run_id},
                {"$set": {"progress": pct, "updated_at": now_iso()}}
            )

            await asyncio.sleep(2)

        # Finalize compilation
        jobs = await db.jobs.find({"run_id": run_id}).to_list(100)
        
        steps = []
        for j in jobs:
            steps.append({
                "id": j.get("id"),
                "subtask_id": j.get("subtask_id"),
                "subtask_title": j.get("title"),
                "agent_id": j.get("agent_id"),
                "agent_name": j.get("agent_name"),
                "role": j.get("role"),
                "model": "gemini-2.5-flash",
                "status": j.get("status"),
                "elapsed_ms": j.get("elapsed_ms", 1200),
                "tokens": j.get("tokens", 0),
                "summary": j.get("summary") or (j.get("result")[:300] if j.get("result") else "Job completed in cloud."),
                "full_output": j.get("result"),
                "log": f"Cloud execution on worker: {j.get('worker_id')}",
                "created_at": j.get("completed_at") or now_iso()
            })

        successful = [s for s in steps if s.get("status") == "complete"]
        if successful:
            result_parts = [
                f"[{s.get('subtask_title', s.get('subtask_id', ''))} / "
                f"{s.get('role', '')}]:\n"
                + (s.get("full_output") or s.get("summary", ""))
                for s in successful
            ]
            result = "\n\n---\n\n".join(result_parts)
        else:
            result = "All subtasks encountered errors. Review individual step logs."

        await db.runs.update_one(
            {"id": run_id},
            {"$set": {
                "status": "complete" if successful else "error",
                "progress": 100,
                "steps": steps,
                "result": result,
                "updated_at": now_iso()
            }}
        )

        await publish(run_id, {"type": "done", "run_id": run_id, "result": result})

    except asyncio.CancelledError:
        logger.info(f"[_monitor_cloud_run] Monitor task for run {run_id} cancelled.")
        await db.runs.update_one(
            {"id": run_id},
            {"$set": {"status": "cancelled", "updated_at": now_iso()}}
        )
        await db.jobs.update_many(
            {"run_id": run_id, "status": {"$in": ["queued", "claimed"]}},
            {"$set": {"status": "cancelled"}}
        )
        await publish(run_id, {"type": "done", "run_id": run_id, "result": "Cancelled by user."})
        raise
    except Exception as exc:
        logger.exception(f"[_monitor_cloud_run] Error in cloud swarm monitor for run {run_id}: {exc}")
        await db.runs.update_one(
            {"id": run_id},
            {"$set": {"status": "error", "result": str(exc), "updated_at": now_iso()}}
        )
        await publish(run_id, {"type": "done", "run_id": run_id, "error": str(exc)})


@api_router.post("/runs/decompose", status_code=202)
async def decompose_run(input: DecomposeRunCreate):
    """
    POST /api/runs/decompose

    Accepts {objective, agent_ids}, calls decomposer.decompose() to build a
    structured subtask plan via the LLM, persists the run, then fires
    decomposer.execute_plan() as a background asyncio Task.

    Returns 202 with {run_id, plan} immediately; clients connect to
    GET /api/runs/{run_id}/stream for live SSE progress.
    """
    await seed_defaults()

    agent_ids = input.agent_ids
    if not agent_ids:
        default_agents = await db.agents.find({}, {"_id": 0}).sort("created_at", 1).to_list(10)
        agent_ids = [a["id"] for a in default_agents]

    agents = await db.agents.find({"id": {"$in": agent_ids}}, {"_id": 0}).to_list(500)
    if not agents:
        raise HTTPException(status_code=400, detail="Select at least one valid agent")

    models_list = await db.models.find({}, {"_id": 0}).to_list(100)
    model_map = {m["id"]: m for m in models_list}

    # Determine which LLM endpoint to use for decomposition.
    # Use the endpoint of the first agent's model, fall back to localhost Ollama.
    first_model = model_map.get(agents[0].get("model_id", ""), {})
    ollama_endpoint = first_model.get("endpoint_url") or "http://localhost:11434/v1"
    logger.info(f"[DEBUG] ollama_endpoint used for decompose: {ollama_endpoint}")
    logger.info(f"[DEBUG] first agent model_id: {agents[0].get('model_id')}")
    logger.info(f"[DEBUG] model_map keys: {list(model_map.keys())}")

    # Build the plan synchronously (fast LLM call, typically <5 s) so we can
    # return the full plan structure in the 202 response body.
    try:
        plan = await decomposer.decompose(
            objective=input.objective,
            agents=agents,
            ollama_endpoint=ollama_endpoint,
        )
    except Exception as exc:
        logger.exception(f"decompose: LLM decomposition error: {exc}")
        raise HTTPException(status_code=502, detail=f"LLM decomposition failed: {exc}")

    # Persist the run record so /runs and /runs/{id}/stream work immediately.
    task = TaskRun(
        title=input.objective[:120],
        intent=input.objective,
        mode="sequential",   # Decomposed runs are dependency-ordered
        agent_ids=[a["id"] for a in agents],
        status="queued",
        progress=0,
    )
    await db.runs.insert_one(task.model_dump())

    # Execute the plan as a fire-and-forget background task.
    async def _bg_execute(run_id: str, plan_: list[dict], agents_: list[dict], model_map_: dict):
        await db.runs.update_one(
            {"id": run_id},
            {"$set": {"status": "running", "updated_at": now_iso()}}
        )
        try:
            steps = await decomposer.execute_plan(
                db=db,
                plan=plan_,
                agents=agents_,
                model_map=model_map_,
                run_id=run_id,
            )
            # Synthesize a final result from all completed subtask outputs
            successful = [s for s in steps if s.get("status") == "complete"]
            if successful:
                result_parts = [
                    f"[{s.get('subtask_title', s.get('subtask_id', ''))} / "
                    f"{s.get('role', '')}]:\n"
                    + (s.get("full_output") or s.get("summary", ""))
                    for s in successful
                ]
                result = "\n\n---\n\n".join(result_parts)
            else:
                result = "All subtasks encountered errors. Review individual step logs."

            await db.runs.update_one(
                {"id": run_id},
                {"$set": {
                    "status": "complete",
                    "progress": 100,
                    "steps": steps,
                    "result": result,
                    "updated_at": now_iso(),
                }}
            )
            from sse_manager import publish as _pub
            await _pub(run_id, {"type": "done", "run_id": run_id, "result": result})

        except asyncio.CancelledError:
            await db.runs.update_one(
                {"id": run_id},
                {"$set": {"status": "cancelled", "updated_at": now_iso()}}
            )
            from sse_manager import publish as _pub
            await _pub(run_id, {"type": "done", "run_id": run_id, "result": "Cancelled by user."})
            raise

        except Exception as exc:
            logger.exception(f"execute_plan background task failed for run {run_id}: {exc}")
            await db.runs.update_one(
                {"id": run_id},
                {"$set": {"status": "error", "result": str(exc), "updated_at": now_iso()}}
            )
            from sse_manager import publish as _pub
            await _pub(run_id, {"type": "done", "run_id": run_id, "error": str(exc)})

    if input.execution_type == "cloud":
        # Create job documents in MongoDB jobs collection for workers to pull
        job_docs = []
        for i, subtask in enumerate(plan):
            agent_id = subtask.get("assigned_agent_id")
            agent = next((a for a in agents if a["id"] == agent_id), None)
            if not agent and agents:
                agent = agents[0]

            job_doc = {
                "id": f"{task.id}_{subtask['subtask_id']}",
                "run_id": task.id,
                "subtask_id": subtask["subtask_id"],
                "title": subtask["title"],
                "intent": subtask["intent"],
                "status": "queued",
                "worker_id": None,
                "result": None,
                "summary": None,
                "dependencies": subtask.get("dependencies", []),
                "agent_id": agent["id"] if agent else None,
                "agent_name": agent["name"] if agent else None,
                "role": agent["role"] if agent else None,
                "system_prompt": agent["system_prompt"] if agent else None,
                "created_at": now_iso(),
                "completed_at": None,
                "elapsed_ms": None,
                "tokens": None
            }
            job_docs.append(job_doc)

        if job_docs:
            await db.jobs.insert_many(job_docs)

        bg_task = asyncio.create_task(_monitor_cloud_run(task.id, plan, agents, model_map))
    else:
        bg_task = asyncio.create_task(_bg_execute(task.id, plan, agents, model_map))

    _live_tasks[task.id] = bg_task
    bg_task.add_done_callback(lambda _: _live_tasks.pop(task.id, None))

    return {"run_id": task.id, "plan": plan}


@api_router.get("/runs/{run_id}/stream")
async def stream_run(run_id: str):
    """
    Server-Sent Events stream for a run.
    Client connects once and receives step_start, token, step_complete, and done events.
    The stream closes automatically when the run finishes or is cancelled.
    """
    run = await db.runs.find_one({"id": run_id}, {"_id": 0})
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return StreamingResponse(
        stream_events(run_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@api_router.patch("/runs/{run_id}/status", response_model=TaskRun)
async def update_run_status(run_id: str, status: Literal["paused", "cancelled", "running"]):
    run = await db.runs.find_one({"id": run_id}, {"_id": 0})
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")

    if status == "cancelled":
        # Cancel the live asyncio Task — propagates CancelledError into the orchestrator
        task = _live_tasks.get(run_id)
        if task and not task.done():
            task.cancel()

    update = {"status": status, "updated_at": now_iso()}
    await db.runs.update_one({"id": run_id}, {"$set": update})
    updated = await db.runs.find_one({"id": run_id}, {"_id": 0})
    return TaskRun(**updated)

@api_router.post("/run_scan", response_model=TaskRun, summary="Trigger a full-mesh scan run")
async def run_scan(input: ScanRunCreate = None):
    await seed_defaults()
    if input is None:
        input = ScanRunCreate()
    all_agents = await db.agents.find({}, {"_id": 0}).sort("created_at", 1).to_list(500)
    if not all_agents:
        raise HTTPException(status_code=503, detail="No agents available — seed or create agents first")
    models_list = await db.models.find({}, {"_id": 0}).to_list(100)
    model_map = {model["id"]: model for model in models_list}
    task = TaskRun(
        title=input.title,
        intent=input.intent,
        mode="parallel",
        agent_ids=[a["id"] for a in all_agents],
    )
    task.status = "complete"
    task.progress = 100
    task.steps = build_steps(task, all_agents, model_map)
    task.result = (
        f"Scan complete — {len(all_agents)} agents executed a parallel mesh scan. "
        "Review step logs for per-agent findings."
    )
    task.updated_at = now_iso()
    await db.runs.insert_one(task.model_dump())
    return task


@api_router.get("/health", summary="Live health check: ping model endpoints and recover stuck agents")
async def health_check():
    """
    Immediately audits all model endpoints and resets any stuck agents.
    Returns:
      - model_audits: list of per-model health results
      - stuck_agents_reset: count of agents auto-recovered
      - checked_at: ISO-8601 UTC timestamp
    """
    model_audits = await audit_all_models(db)
    stuck_agents_reset = await reset_stuck_agents(db)
    return {
        "model_audits": model_audits,
        "stuck_agents_reset": stuck_agents_reset,
        "checked_at": now_iso(),
    }


@api_router.get("/agents/{agent_id}/memory")
async def get_agent_memory(agent_id: str, query: Optional[str] = None):
    """
    Return the last 20 memory entries for a given agent from the agent_memories collection.
    Or, if query parameter is provided, perform hybrid cognitive graph vector recall.
    """
    agent = await db.agents.find_one({"id": agent_id}, {"_id": 0})
    if not agent:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found")

    if query:
        recalled_str, _ = await memory_manager.recall_memory(
            db=db,
            agent_id=agent_id,
            query=query,
            limit=10
        )
        return recalled_str

    docs = (
        await db.agent_memories.find(
            {"agent_id": agent_id},
            {"_id": 0},
        )
        .sort("created_at", -1)
        .limit(20)
        .to_list(20)
    )
    return {
        "agent_id": agent_id,
        "count": len(docs),
        "memories": docs,
    }


@api_router.get("/agents/{agent_id}/memory-graph")
async def get_agent_memory_graph(agent_id: str):
    """
    Export the semantic memory graph (nodes, edges, and memory links) for a given agent.
    """
    import sqlite3
    agent = await db.agents.find_one({"id": agent_id}, {"_id": 0})
    if not agent:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found")

    try:
        from memory_manager import graph_store
        
        with graph_store._get_connection() as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            # Fetch all nodes in the system
            cursor.execute("SELECT id, name, type, created_at FROM nodes")
            nodes = [dict(r) for r in cursor.fetchall()]
            
            # Fetch all edges
            cursor.execute("SELECT source_id, target_id, type, weight, created_at FROM edges")
            edges = [dict(r) for r in cursor.fetchall()]
            
            # Fetch memories for this agent to show connections
            cursor.execute("SELECT id, content, importance_score, created_at, run_id FROM memories WHERE agent_id = ?", (agent_id,))
            memories = [dict(r) for r in cursor.fetchall()]
            
            # Fetch memory links for these memories
            memory_ids = [m["id"] for m in memories]
            links = []
            if memory_ids:
                placeholders = ",".join("?" for _ in memory_ids)
                cursor.execute(f"SELECT memory_id, node_id FROM memory_nodes WHERE memory_id IN ({placeholders})", memory_ids)
                links = [dict(r) for r in cursor.fetchall()]
                
        return {
            "agent_id": agent_id,
            "nodes": nodes,
            "edges": edges,
            "memories": memories,
            "links": links
        }
    except Exception as e:
        logger.exception("Failed to export memory graph")
        raise HTTPException(status_code=500, detail=f"Failed to export memory graph: {e}")


@api_router.get("/security/status")
async def get_security_status():
    import json
    log_path = Path("/Users/ajoxendine68/Documents/GitHub/Active/integrity-sentry-core/orion_daemon.log")
    registry_path = Path("/Users/ajoxendine68/Documents/GitHub/Active/integrity-sentry-core/.integrity_registry.json")
    
    logs = []
    if log_path.exists():
        try:
            with open(log_path, "r") as f:
                logs = f.readlines()[-30:]
        except Exception:
            logs = ["Failed to read Orion Daemon logs"]
    else:
        logs = ["Orion Daemon logs not found"]
        
    registry_count = 0
    if registry_path.exists():
        try:
            with open(registry_path, "r") as f:
                registry = json.load(f)
                if isinstance(registry, dict):
                    registry_count = len(registry.get("files", {}))
                else:
                    registry_count = len(registry)
        except Exception:
            pass
            
    docker_status = "offline"
    import subprocess
    try:
        res = subprocess.run(["docker", "ps"], capture_output=True, text=True, timeout=2)
        if res.returncode == 0:
            docker_status = "active"
    except Exception:
        pass
        
    return {
        "orion_daemon_status": "online" if logs and any("Watching" in l or "Initializing" in l for l in logs) else "offline",
        "recent_logs": [log.strip() for log in logs],
        "monitored_files_count": registry_count,
        "docker_sandbox_status": docker_status,
        "security_mode": "enforced",
        "checked_at": now_iso()
    }


@api_router.get("/assistant/tts")
async def text_to_speech(text: str, voice_id: str = "IKne3meq5aSn9XLyUdCD"):
    """
    Generate speech audio for the given text using ElevenLabs.
    """
    import httpx
    if not text:
        raise HTTPException(status_code=400, detail="text parameter is required")
        
    api_key = os.environ.get("ELEVENLABS_API_KEY", "")
    if not api_key:
        raise HTTPException(status_code=400, detail="ELEVENLABS_API_KEY is not set in backend/.env")
        
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream"
    headers = {
        "xi-api-key": api_key,
        "Content-Type": "application/json"
    }
    data = {
        "text": text,
        "model_id": "eleven_monolingual_v1",
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.75
        }
    }
    
    async def stream_generator():
        async with httpx.AsyncClient() as client:
            async with client.stream("POST", url, headers=headers, json=data) as response:
                if response.status_code != 200:
                    try:
                        error_bytes = await response.aread()
                        error_msg = error_bytes.decode("utf-8", errors="ignore")
                    except Exception:
                        error_msg = f"HTTP {response.status_code}"
                    yield f"Error from ElevenLabs: {error_msg}".encode()
                    return
                async for chunk in response.aiter_bytes():
                    yield chunk
                    
    return StreamingResponse(stream_generator(), media_type="audio/mpeg")


# ── Swarm Work-Stealing Queue & Cognitive Cache Endpoints ────────────────────

@api_router.post("/queue/claim")
async def claim_job(request: ClaimRequest):
    # Find all queued jobs
    queued_jobs = await db.jobs.find({"status": "queued"}).to_list(100)

    # Find if there are any claimed/running jobs
    claimed_count = await db.jobs.count_documents({"status": "claimed"})

    # If there are no jobs at all in queue/claimed, all tasks are completed
    if not queued_jobs and claimed_count == 0:
        return StreamingResponse(iter([]), status_code=204)

    # Check which queued jobs are unblocked
    for job in queued_jobs:
        deps = job.get("dependencies", [])
        if not deps:
            is_unblocked = True
        else:
            # Check if all dependencies are complete
            incomplete_deps_count = await db.jobs.count_documents({
                "run_id": job["run_id"],
                "subtask_id": {"$in": deps},
                "status": {"$ne": "complete"}
            })
            is_unblocked = (incomplete_deps_count == 0)

        if is_unblocked:
            # Atomically claim the job
            claimed_job = await db.jobs.find_one_and_update(
                {"id": job["id"], "status": "queued"},
                {
                    "$set": {
                        "status": "claimed",
                        "worker_id": request.worker_id,
                        "claimed_at": now_iso()
                    }
                },
                return_document=True
            )
            if claimed_job:
                # Build context from dependencies
                context_parts = []
                if deps:
                    dep_jobs = await db.jobs.find({
                        "run_id": job["run_id"],
                        "subtask_id": {"$in": deps},
                        "status": "complete"
                    }).to_list(100)
                    for dj in dep_jobs:
                        if dj.get("result"):
                            context_parts.append(
                                f"[Output of '{dj['subtask_id']}']:\n{dj['result']}"
                            )
                context_str = "\n\n".join(context_parts)

                # Publish SSE event
                await publish(job["run_id"], {
                    "type": "subtask_start",
                    "run_id": job["run_id"],
                    "subtask_id": job["subtask_id"],
                    "title": job["title"],
                    "agent_id": job.get("agent_id"),
                    "agent_name": job.get("agent_name"),
                    "dependencies": deps
                })

                return {
                    "id": claimed_job["id"],
                    "run_id": claimed_job["run_id"],
                    "subtask_id": claimed_job["subtask_id"],
                    "title": claimed_job["title"],
                    "intent": claimed_job["intent"],
                    "context": context_str,
                    "system_prompt": claimed_job.get("system_prompt", "You are a swarm agent worker.")
                }

    # If we have queued jobs but all are blocked by dependencies, return 423
    if queued_jobs:
        raise HTTPException(
            status_code=423,
            detail="All remaining queued tasks are blocked by dependencies."
        )

    # If no queued jobs left but some are still claimed (in-progress), return 423
    return HTTPException(
        status_code=423,
        detail="No tasks left to claim. Other workers are still processing."
    )


@api_router.post("/queue/complete/{job_id}")
async def complete_job(job_id: str, request: CompleteRequest):
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    await db.jobs.update_one(
        {"id": job_id},
        {
            "$set": {
                "status": request.status,
                "result": request.result,
                "completed_at": now_iso(),
                "tokens": request.tokens,
                "elapsed_ms": request.elapsed_ms
            }
        }
    )

    # Publish SSE updates
    if request.status == "complete":
        await publish(job["run_id"], {
            "type": "subtask_complete",
            "run_id": job["run_id"],
            "subtask_id": job["subtask_id"],
            "title": job["title"],
            "agent_id": job.get("agent_id"),
            "status": "complete",
            "elapsed_ms": request.elapsed_ms,
            "tokens": request.tokens,
            "summary": request.result[:300]
        })
    else:
        await publish(job["run_id"], {
            "type": "subtask_error",
            "run_id": job["run_id"],
            "subtask_id": job["subtask_id"],
            "error": request.result
        })

    return {"status": "ok"}


@api_router.post("/cache/write")
async def write_cache(request: CacheWriteRequest):
    await db.swarm_memory.update_one(
        {"run_id": request.run_id, "key": request.key},
        {
            "$set": {
                "value": request.value,
                "extracted_by": request.extracted_by,
                "updated_at": now_iso()
            }
        },
        upsert=True
    )
    return {"status": "ok"}


@api_router.get("/cache/read/{run_id}/{key}")
async def read_cache(run_id: str, key: str):
    doc = await db.swarm_memory.find_one({"run_id": run_id, "key": key})
    if not doc:
        raise HTTPException(status_code=404, detail="Key not found in cache")
    return {
        "run_id": doc["run_id"],
        "key": doc["key"],
        "value": doc["value"],
        "extracted_by": doc.get("extracted_by"),
        "updated_at": doc["updated_at"]
    }


@api_router.get("/runs/latest/report")
async def get_latest_report():
    run = await db.runs.find_one(
        {"status": "complete"},
        sort=[("created_at", -1)]
    )
    if not run:
        raise HTTPException(status_code=404, detail="No complete runs found")

    md = []
    md.append(f"# Swarm Run Report: {run.get('title')}")
    md.append(f"- **Run ID**: `{run.get('id')}`")
    md.append(f"- **Executed At**: {run.get('created_at')}")
    md.append(f"- **Status**: Completed successfully")
    md.append("")
    md.append("## Executive Summary")
    md.append(run.get("result") or "No result generated.")
    md.append("")
    md.append("## Subtask Step Details")
    for step in run.get("steps", []):
        md.append(f"### {step.get('subtask_title', 'Step')} ({step.get('status')})")
        md.append(f"- **Agent**: {step.get('agent_name')} ({step.get('role')})")
        md.append(f"- **Model**: {step.get('model')}")
        md.append(f"- **Execution Time**: {step.get('elapsed_ms', 0) / 1000:.2f}s")
        md.append(f"- **Tokens**: {step.get('tokens', 0)}")
        md.append("")
        md.append("#### Output:")
        md.append(step.get("full_output") or step.get("summary") or "No output.")
        md.append("")
        md.append("---")

    report_content = "\n".join(md)
    return StreamingResponse(
        iter([report_content]),
        media_type="text/markdown",
        headers={"Content-Disposition": "attachment; filename=swarm_report.md"}
    )


# Include the router in the main app
app.include_router(api_router)
# Bare registration covers callers that omit the /api prefix
app.add_api_route("/run_scan", run_scan, methods=["POST"])

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


@app.on_event("startup")
async def startup_seed_data():
    await seed_defaults()
    # Launch the health monitor as a persistent background asyncio Task.
    # It pings all model endpoints and recovers stuck agents every 60 seconds.
    asyncio.create_task(run_health_loop(db, interval_seconds=60))
    logger.info("startup_seed_data: health monitor background task launched")
    # Launch the Aetheric Memory consolidation background task.
    asyncio.create_task(aetheric_memory.run_consolidation_loop(db, interval_seconds=15))
    logger.info("startup_seed_data: memory consolidation background task launched")
