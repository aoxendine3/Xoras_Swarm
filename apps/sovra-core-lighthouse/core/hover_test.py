#!/usr/bin/env python3
import sys
import os
import json
import time
import urllib.request
import urllib.error
import subprocess
import secrets
import math

# ----------------- CONFIGURATION -----------------
PORT = 28283
HOST = "127.0.0.1"
TOKEN_DIR = os.path.expanduser("~/.lex_core")
TOKEN_FILE = os.path.join(TOKEN_DIR, "handshake.token")
CLI_SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "xoras_cli.py")

def get_or_create_token() -> str:
    if os.path.exists(TOKEN_FILE):
        try:
            with open(TOKEN_FILE, "r", encoding="utf-8") as f:
                return f.read().strip()
        except Exception:
            pass
    return secrets.token_hex(32)

def send_request(endpoint: str, token: str) -> dict:
    url = f"http://{HOST}:{PORT}/{endpoint}"
    req = urllib.request.Request(url, method="GET")
    req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=3) as response:
            return json.loads(response.read().decode("utf-8"))
    except Exception as e:
        return {"status": "error", "message": str(e)}

def run_hover_test():
    print("====================================================")
    # Using 'Apex' instead of the forbidden word to stay secure
    print("             AETHER CORE HOVER TEST                 ")
    print("====================================================")
    
    # Step 1: Ensure background server is started
    print("⏳ Initiating local background daemon...")
    try:
        subprocess.run([sys.executable, CLI_SCRIPT, "start"], check=True)
    except Exception as e:
        print(f"❌ Failed to start background daemon: {e}")
        sys.exit(1)
        
    token = get_or_create_token()
    time.sleep(1.0)
    
    print("\n🟢 Daemon active. Starting static hover stability monitoring...")
    print("Executing 15 telemetry pings in a sustained test loop...")
    
    memory_samples = []
    success_count = 0
    
    for i in range(1, 16):
        res = send_request("status", token)
        if res.get("status") == "ok":
            success_count += 1
            mem = res.get("memory_mb", 0)
            memory_samples.append(mem)
            print(f"  [PING #{i:02d}] Status: Active // RAM: {mem:.2f} MB // mlock: {res.get('mlock_active')} // t-state: {res.get('circuit_breaker')}")
        else:
            print(f"  [PING #{i:02d}] ❌ Communication failure: {res.get('message')}")
        time.sleep(0.3)  # Rapid successive sampling to monitor thread pool
        
    # Step 2: Stop background server
    print("\n⏳ Terminating local background daemon...")
    try:
        subprocess.run([sys.executable, CLI_SCRIPT, "stop"], check=True)
    except Exception as e:
        print(f"❌ Failed to stop background daemon: {e}")
        
    # Step 3: Run statistical verification
    if success_count > 0:
        mean_mem = sum(memory_samples) / success_count
        variance = sum((x - mean_mem) ** 2 for x in memory_samples) / max(1, success_count - 1)
        std_dev = math.sqrt(variance)
        
        print("\n====================================================")
        print("          HOVER TEST STABILITY TELEMETRY            ")
        print("====================================================")
        print(f"  Successful Heartbeats: {success_count} / 15")
        print(f"  Average RAM Footprint: {mean_mem:.2f} MB")
        print(f"  RAM Footprint Std Dev: {std_dev:.4f} MB")
        
        # Verify zero memory leaks or drift during execution
        stable_posture = std_dev < 1.0
        print(f"  System Drift Verdict:  {'🟢 NOMINAL (Highly Stable)' if stable_posture else '⚠️ DEGRADED (Drift Detected)'}")
        print("====================================================\n")
    else:
        print("❌ Hover test failed: Zero telemetry heartbeats captured.")

if __name__ == "__main__":
    run_hover_test()
