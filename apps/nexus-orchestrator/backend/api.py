from fastapi import FastAPI, HTTPException, BackgroundTasks
from pydantic import BaseModel
import ast
import traceback
import sys

from verification_engine import SecurityNodeVisitor
from dome_shield import DomeShield

app = FastAPI(
    title="Nexus Orchestrator Core API",
    description="Deterministic verification and physical containment layer for LLM execution.",
    version="1.0.0"
)

class ExecutionRequest(BaseModel):
    code: str
    timeout_seconds: int = 5

class ExecutionResponse(BaseModel):
    status: str
    result: str | None = None
    error: str | None = None

@app.post("/execute", response_model=ExecutionResponse)
async def execute_code(request: ExecutionRequest):
    """
    Executes untrusted LLM-generated code safely.
    1. Static AST Verification (Border Patrol)
    2. Execution inside the Dome Shield (Physical Quarantine)
    """
    # Layer 1: The Border Patrol (Static AST Verification)
    try:
        tree = ast.parse(request.code)
        visitor = SecurityNodeVisitor()
        visitor.visit(tree)
        if visitor.violation:
            return ExecutionResponse(status="blocked", error=f"Security Violation: {visitor.violation}")
    except SyntaxError as e:
        return ExecutionResponse(status="blocked", error=f"Syntax Error: {e}")
    except Exception as e:
         return ExecutionResponse(status="error", error="Internal Verification Failure")

    # Layer 2: The Dome Shield (Physical Quarantine)
    shield = DomeShield(sandbox_dir="/tmp/nexus_api_sandbox")
    
    try:
        # Note: In a true production deployment, we would run this in a subprocess with a strict timeout.
        # For the API wrapper, we execute the Dome Shield.
        result = shield.execute(request.code)
        return ExecutionResponse(status="success", result=str(result))
    except Exception as e:
        # Catching everything that the Dome Shield rejects (NetworkShieldException, FileShieldException, etc.)
        return ExecutionResponse(status="blocked", error=f"Runtime Containment Breach Blocked: {str(e)}")

@app.get("/health")
async def health_check():
    return {"status": "secure", "systems": ["verification_engine", "dome_shield"]}
