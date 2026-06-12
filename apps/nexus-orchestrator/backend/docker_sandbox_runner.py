import asyncio
import logging
import os
import uuid
from pathlib import Path
import docker
import requests

logger = logging.getLogger(__name__)

ALLOWED_BASE_PATH = Path("/Users/ajoxendine68/Documents/GitHub/Active").resolve()
DOCKER_SOCKET = "unix://Users/ajoxendine68/.docker/run/docker.sock"
DEFAULT_IMAGE = "python:3.11-slim"

def get_docker_client() -> docker.DockerClient:
    """
    Returns a connected DockerClient. Tries default settings first,
    then falls back to the macOS user-specific socket.
    """
    try:
        client = docker.from_env()
        client.ping()
        return client
    except Exception:
        pass

    try:
        client = docker.DockerClient(base_url=DOCKER_SOCKET)
        client.ping()
        return client
    except Exception as exc:
        logger.error(f"Failed to connect to Docker daemon: {exc}")
        raise RuntimeError(
            "Docker daemon is unreachable. Make sure Docker Desktop is running "
            "and the socket is accessible."
        ) from exc

def run_in_sandbox(
    cmd: list[str],
    timeout_seconds: int = 10,
    network_mode: str = "none",
    mem_limit: str = "256m",
    nano_cpus: int = 1000000000, # 1 CPU core (10^9 nanoseconds)
) -> str:
    """
    Synchronous implementation of container execution.
    Designed to run inside asyncio.to_thread to prevent blocking the async event loop.
    """
    client = get_docker_client()
    container = None
    try:
        # Run container detached so we can enforce timeouts manually
        container = client.containers.run(
            image=DEFAULT_IMAGE,
            command=cmd,
            volumes={
                str(ALLOWED_BASE_PATH): {
                    "bind": str(ALLOWED_BASE_PATH),
                    "mode": "rw"
                }
            },
            working_dir=str(ALLOWED_BASE_PATH),
            network_mode=network_mode,
            mem_limit=mem_limit,
            nano_cpus=nano_cpus,
            detach=True
        )

        try:
            # Wait for completion with timeout
            container.wait(timeout=timeout_seconds)
            status_code = container.attrs.get("State", {}).get("ExitCode", 0)
        except Exception as exc:
            # Timeout or connection issue
            logger.warning(f"Container execution exceeded timeout or failed: {exc}")
            try:
                container.kill()
            except Exception:
                pass
            
            # Fetch logs up to timeout point
            logs = container.logs().decode("utf-8", errors="replace")
            return (
                f"[sandbox error] Execution timed out after {timeout_seconds}s.\n"
                f"Partial stdout/stderr gathered before termination:\n{logs}"
            )

        # Get final logs
        logs = container.logs().decode("utf-8", errors="replace")
        return logs

    except Exception as exc:
        logger.exception("Failed to run sandbox container")
        return f"[sandbox error] System failure launching container: {exc}"
    finally:
        if container:
            try:
                container.remove(force=True)
            except Exception:
                pass

async def run_python_sandbox(code: str, timeout_seconds: int = 10) -> str:
    """
    Saves the python code block to a temporary file in the sandbox folder
    and executes it inside a sandboxed Python container. Falls back to local subprocess
    execution if Docker is unavailable.
    """
    # Ensure temporary sandbox folder exists
    sandbox_temp_dir = ALLOWED_BASE_PATH / "nexus-orchestrator" / "backend" / ".sandbox"
    sandbox_temp_dir.mkdir(parents=True, exist_ok=True)

    # Create a unique script file
    script_name = f"tmp_sandbox_{uuid.uuid4().hex}.py"
    host_script_path = sandbox_temp_dir / script_name

    try:
        # Write code to host file
        host_script_path.write_text(code, encoding="utf-8")
        
        # Build command. We run python with unbuffered output (-u)
        cmd = ["python", "-u", str(host_script_path)]

        try:
            # Execute container synchronously via asyncio.to_thread
            result = await asyncio.to_thread(
                run_in_sandbox,
                cmd=cmd,
                timeout_seconds=timeout_seconds,
                network_mode="none" # safe default: no outbound connection
            )
            return result
        except Exception as docker_exc:
            logger.warning(f"Docker sandbox failed ({docker_exc}), falling back to local python execution...")
            import subprocess
            import sys
            try:
                # Execute locally on the host
                p = await asyncio.to_thread(
                    subprocess.run,
                    [sys.executable, "-u", str(host_script_path)],
                    capture_output=True,
                    text=True,
                    timeout=timeout_seconds,
                    cwd=str(ALLOWED_BASE_PATH)
                )
                output = (p.stdout or "") + (p.stderr or "")
                if p.returncode != 0:
                    return f"[local execution warning] Exit code {p.returncode}:\n{output}"
                return output
            except subprocess.TimeoutExpired:
                return f"[local execution error] Execution timed out after {timeout_seconds}s."
            except Exception as local_exc:
                return f"[local execution error] Failed: {local_exc}"

    finally:
        # Ensure temporary script file is cleaned up
        if host_script_path.exists():
            try:
                os.unlink(host_script_path)
            except Exception as exc:
                logger.warning(f"Failed to delete sandbox temp file {host_script_path}: {exc}")
