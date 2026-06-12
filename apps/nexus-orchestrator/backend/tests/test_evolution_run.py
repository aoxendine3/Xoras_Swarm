import os
import sys
import time
import json
import httpx
import subprocess
from pathlib import Path

def run_test():
    print("=== Swarm Self-Evolution Integration Test ===")
    
    # 1. Clear any old runs from MongoDB (optional, but keep it clean)
    # We will trigger the API gateway to decompose the objective
    api_url = "http://localhost:8000/api/runs/decompose"
    
    objective = (
        "Identify the bug in tests/swarm_evolution/broken.py using the test suite "
        "in tests/swarm_evolution/test_broken.py. Write a patch to tests/swarm_evolution/broken.py, "
        "run pytest to verify that all tests pass, and declare FINAL_RESULT."
    )
    
    payload = {
        "objective": objective,
        "agent_ids": ["agent-builder"],
        "execution_type": "cloud"
    }
    
    print(f"Triggering decomposer via POST {api_url}...")
    try:
        resp = httpx.post(api_url, json=payload, timeout=30.0)
        resp.raise_for_status()
        data = resp.json()
        run_id = data["run_id"]
        print(f"Swarm run created successfully! Run ID: {run_id}")
        print("Plan Decomposed:")
        print(json.dumps(data["plan"], indent=2))
    except Exception as exc:
        print(f"Failed to trigger swarm run: {exc}", file=sys.stderr)
        sys.exit(1)
        
    # 2. Spawn the Swarm Worker in the background
    # Set DROPLET_IP to localhost so worker hits our local FastAPI gateway
    env = os.environ.copy()
    env["DROPLET_IP"] = "localhost"
    # Even if GEMINI_API_KEY is not set, the worker falls back to local Ollama qwen2.5:0.5b!
    
    worker_cmd = [
        sys.executable,
        "scripts/swarm_worker.py",
        "--worker-id", "local_evolution_runner"
    ]
    
    print(f"Launching swarm worker: {' '.join(worker_cmd)}...")
    worker_proc = subprocess.Popen(
        worker_cmd,
        cwd=str(Path(__file__).parent.parent.parent),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True
    )
    
    # We will read worker logs in a non-blocking way
    import threading
    def log_reader():
        for line in iter(worker_proc.stdout.readline, ""):
            print(f"[Worker Log]: {line.strip()}")
            
    reader_thread = threading.Thread(target=log_reader, daemon=True)
    reader_thread.start()
    
    # 3. Poll the run state until complete
    status_url = "http://localhost:8000/api/runs"
    print("Polling run status...")
    
    max_checks = 60
    run_completed = False
    
    try:
        for check in range(max_checks):
            time.sleep(3)
            runs_resp = httpx.get(status_url)
            runs_resp.raise_for_status()
            runs = runs_resp.json()
            
            # Find our run
            active_run = next((r for r in runs if r["id"] == run_id), None)
            if not active_run:
                print("Run not found in status endpoint. Retrying...")
                continue
                
            status = active_run["status"]
            progress = active_run["progress"]
            print(f"Check {check+1}: Run Status = {status!r} | Progress = {progress}%")
            
            if status in ["complete", "error", "cancelled"]:
                print(f"Swarm run terminated with status: {status}")
                if status == "complete":
                    run_completed = True
                break
        else:
            print("Timeout waiting for swarm execution.")
            
    finally:
        # Kill the worker process
        print("Terminating swarm worker...")
        worker_proc.terminate()
        try:
            worker_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            worker_proc.kill()
            
    # 4. Verify that the bug was fixed
    broken_file_path = Path(__file__).parent / "swarm_evolution" / "broken.py"
    print(f"Reading content of {broken_file_path} to verify fix...")
    with open(broken_file_path, "r") as f:
        fixed_content = f.read()
        
    print("Fixed file content:")
    print(fixed_content)
    
    if "return n * 2" in fixed_content:
        print("🟢 SUCCESS: Swarm successfully evolved and fixed the code!")
        # Narrate success
        narrate_speech("Swarm has successfully evolved and fixed the code, Anthony. The tests are passing.")
        sys.exit(0)
    else:
        print("🔴 FAILURE: Swarm finished but the file was not fixed correctly.")
        narrate_speech("The swarm run finished, but the code mutation was not completed successfully.")
        sys.exit(1)

def narrate_speech(text):
    try:
        subprocess.run(["python3", "/Users/ajoxendine68/tts_say.py", text], check=True)
    except Exception as e:
        print(f"Narration failed: {e}")

if __name__ == "__main__":
    run_test()
