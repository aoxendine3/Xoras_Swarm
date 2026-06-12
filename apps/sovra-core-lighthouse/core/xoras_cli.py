#!/usr/bin/env python3
import sys
import os
import json
import urllib.request
import urllib.error
import subprocess
import time
import secrets
import argparse

# ----------------- CONFIGURATION -----------------
PORT = 28283
HOST = "127.0.0.1"
TOKEN_DIR = os.path.expanduser("~/.lex_core")
TOKEN_FILE = os.path.join(TOKEN_DIR, "handshake.token")
SERVER_SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "xoras_server.py")

CACHED_TOKEN = None

def get_or_create_token() -> str:
    """Retrieve or generate the single-use dynamic handshake token inside the macOS Keychain with local caching."""
    global CACHED_TOKEN
    if CACHED_TOKEN is not None:
        return CACHED_TOKEN
    try:
        cmd = ["security", "find-generic-password", "-a", "xoras_handshake_token", "-s", "xoras_core", "-w"]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=3)
        if res.returncode == 0:
            token = res.stdout.strip()
            if token:
                CACHED_TOKEN = token
                return token
    except Exception:
        pass
    
    # Generate high-entropy secure token
    token = secrets.token_hex(32)
    try:
        cmd = ["security", "add-generic-password", "-a", "xoras_handshake_token", "-s", "xoras_core", "-w", token, "-U"]
        subprocess.run(cmd, capture_output=True, timeout=3)
        CACHED_TOKEN = token
    except Exception:
        pass
    return token

def send_request(endpoint: str, payload: dict = None, token: str = None) -> dict:
    """Send an authenticated HTTP request to the local background server daemon."""
    url = f"http://{HOST}:{PORT}/{endpoint}"
    data = json.dumps(payload).encode("utf-8") if payload else None
    req = urllib.request.Request(url, data=data, method="POST" if payload else "GET")
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    
    try:
        with urllib.request.urlopen(req, timeout=5) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.URLError as e:
        return {"status": "error", "message": f"Server connection failed: {e.reason}"}
    except Exception as e:
        return {"status": "error", "message": str(e)}

def start_server():
    """Launch the background daemon detached from the current terminal context."""
    token = get_or_create_token()
    print("🚀 Starting background daemon server...")
    if not os.path.exists(SERVER_SCRIPT):
        print(f"❌ Server script not found at {SERVER_SCRIPT}")
        sys.exit(1)
    
    # Run the server as a detached background process
    try:
        subprocess.Popen(
            [sys.executable, SERVER_SCRIPT],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            preexec_fn=os.setpgrp if sys.platform != "win32" else None,
            close_fds=True
        )
        # Allow time to bind port
        time.sleep(1.5)
        # Check status
        res = send_request("status", token=token)
        if res.get("status") == "ok":
            print(f"🟢 Background daemon started on port {PORT}.")
        else:
            print("⚠️ Server started but status query failed.")
    except Exception as e:
        print(f"❌ Failed to launch background server: {e}")

def stop_server():
    """Send shutdown signal to the background daemon."""
    global CACHED_TOKEN
    token = get_or_create_token()
    print("⏳ Shutting down background daemon...")
    res = send_request("shutdown", payload={"action": "shutdown"}, token=token)
    if res.get("status") == "ok":
        print("🟢 Daemon shutdown signal acknowledged.")
        # Delete Keychain token
        try:
            cmd = ["security", "delete-generic-password", "-a", "xoras_handshake_token", "-s", "xoras_core"]
            subprocess.run(cmd, capture_output=True, timeout=3)
            print("🟢 Handshake token removed from macOS Keychain.")
            CACHED_TOKEN = None
        except Exception:
            pass
    else:
        print(f"❌ Shutdown request failed: {res.get('message', 'Unknown error')}")

def query_agent(agent: str, prompt: str):
    """Dispatch an authenticated query payload to the background active agent."""
    token = get_or_create_token()
    payload = {"agent": agent, "prompt": prompt}
    print(f"⏳ Querying active agent '{agent}'...")
    res = send_request("query", payload=payload, token=token)
    
    if res.get("status") == "ok":
        print("\n====================================================")
        print(f"               AGENT '{agent}' RESPONSE              ")
        print("====================================================")
        print(res.get("response"))
        print("====================================================\n")
        if "attestation" in res:
            print(f"🛡️ Security Attestation Signature: {res['attestation']}\n")
    else:
        print(f"❌ Query failed: {res.get('message', 'Unknown error')}")

def show_status():
    """Display active memory usage, NPU status, and loaded agent metadata."""
    token = get_or_create_token()
    res = send_request("status", token=token)
    if res.get("status") == "ok":
        print("\n====================================================")
        print("             DAEMON STATUS & METRICS                ")
        print("====================================================")
        print(f"  Operational State:  Active & Grounded")
        print(f"  Host Workstation:   {res.get('host', 'Unknown')}")
        print(f"  Active Memory Footprint: {res.get('memory_mb', 0):.2f} MB / {res.get('memory_limit_mb', 0)} MB Limit")
        print(f"  Memory Lock Status: {res.get('mlock_active', False)}")
        print(f"  NPU Device State:   {res.get('npu_state', 'Unknown')}")
        print(f"  Loaded Agents:      {', '.join(res.get('loaded_agents', []))}")
        print("====================================================\n")
    else:
        print("❌ Daemon status unavailable. Is the server running? Execute 'xoras start'.")

def run_monitor(live: bool = False):
    """Run live terminal monitor console polling the background server daemon."""
    token = get_or_create_token()
    print("====================================================")
    print("         OPERATION IRON CRUCIBLE TELEMETRY          ")
    print("====================================================")
    
    try:
        if live:
            print("⏳ Active polling loop started. Press Ctrl+C to stop.")
            while True:
                res = send_request("monitor", token=token)
                if res.get("status") == "ok":
                    sys.stdout.write("\033[K")  # Clear line
                    print(
                        f"\r[CRUCIBLE] Attack: {res['active_attack']:<12} | "
                        f"Category: {res['attack_category']:<16} | "
                        f"Defense: {res['active_defense']:<20} | "
                        f"Verdict: {res['verdict']:<10} | "
                        f"RAM: {res['memory_mb']:.2f}MB",
                        end="",
                        flush=True
                    )
                else:
                    print(f"\r❌ Error: {res.get('message', 'Daemon connection failed')}", end="", flush=True)
                time.sleep(1.0)
        else:
            res = send_request("monitor", token=token)
            if res.get("status") == "ok":
                print(f"  Active Attack Category: {res.get('attack_category')}")
                print(f"  Attack Vector Pattern:  {res.get('active_attack')} ({res.get('attack_description')})")
                print(f"  Dynamic Defense Layer:  {res.get('active_defense')}")
                print(f"  Proving Ground Verdict: {res.get('verdict')}")
                print(f"  Crucible Defense Rate:  {res.get('success_rate')}%")
                print(f"  Daemon Memory Lock:     {res.get('memory_mb', 0.0):.2f} MB")
            else:
                print(f"❌ Error: {res.get('message')}")
    except KeyboardInterrupt:
        print("\n🟢 Telemetry monitor terminated cleanly.")

def run_pipeline(patient_id: str, peptide: str, hla: str, gfr: float, creatinine: float, weight: float, age: float, dose: float):
    """Execute the sequential clinical decision pipeline via daemon request."""
    token = get_or_create_token()
    payload = {
        "patient_id": patient_id,
        "peptide": peptide,
        "hla_allele": hla,
        "gfr": gfr,
        "serum_creatinine": creatinine,
        "weight_kg": weight,
        "age": age,
        "target_alpha_dose_mbq": dose
    }
    print("⏳ Dispatching unified intake vectors to USCDP sequential model chain...")
    res = send_request("pipeline", payload=payload, token=token)
    
    if res.get("status") == "ok":
        result = res.get("result", {})
        print("\n====================================================")
        print("          UNIFIED SOVEREIGN CLINICAL DECISION        ")
        print("====================================================")
        print(f"  Decision ID:        {result.get('decision_id')}")
        print(f"  Timestamp:          {result.get('timestamp')}")
        print(f"  Patient Hash (SHA): {result.get('patient_hash')}")
        print("----------------------------------------------------")
        
        protocol = result.get("treatment_protocol", {})
        print(f"  Target Neoantigen:  {protocol.get('primary_neoantigen')}")
        print(f"  MHC Genotype Loci:  {protocol.get('target_loci')}")
        print(f"  Binding Affinity:   {protocol.get('mhc_binding_affinity_nm')} nM ({protocol.get('binding_classification')})")
        print(f"  Preemptive Targets: {', '.join(protocol.get('preemptive_targets_cocktail', []))}")
        print(f"  Therapeutic Agent:  {protocol.get('therapeutic_radionuclide')} ({protocol.get('recommended_activity_mbq')} MBq)")
        print(f"  Megalin L-Lysine:   {protocol.get('megalin_shield_lysine_dose_mg_kg')} mg/kg")
        print(f"  Pre-infusion Delay: {protocol.get('pre_infusion_timing_minutes')} minutes")
        print(f"  Renal Sparing Red.: {protocol.get('estimated_renal_sparing_reduction')}")
        print(f"  Safety Envelope:    {protocol.get('safety_status')}")
        print(f"  Renal GFR Alert:    {protocol.get('renal_gfr_alert')}")
        print("----------------------------------------------------")
        print(f"🛡️ Cryptographic Attestation Signature: \n  {result.get('cryptographic_attestation_signature')}\n")
        print("====================================================\n")
    else:
        print(f"❌ Pipeline execution failed: {res.get('message', 'Unknown error')}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Xoras Systems LLC Standalone CLI Client")
    subparsers = parser.add_subparsers(dest="command")
    
    subparsers.add_parser("start", help="Launch background agent server daemon")
    subparsers.add_parser("stop", help="Stop background agent server daemon")
    subparsers.add_parser("status", help="Inspect background daemon health & memory status")
    
    query_parser = subparsers.add_parser("query", help="Query a secure hydrated agent")
    query_parser.add_argument("agent", type=str, help="Target agent identity (e.g., Vance, Aegis-001)")
    query_parser.add_argument("prompt", type=str, help="Text query payload")

    monitor_parser = subparsers.add_parser("monitor", help="Start Operation Iron Crucible telemetry monitor")
    monitor_parser.add_argument("--live", action="store_true", help="Start sustained real-time polling loop")
    
    pipeline_parser = subparsers.add_parser("pipeline", help="Execute Unified Sovereign Clinical Decision Pipeline (USCDP)")
    pipeline_parser.add_argument("--patient_id", type=str, default="PT-56321", help="Patient Identification identifier")
    pipeline_parser.add_argument("--peptide", type=str, default="ALYVDSLFFL", help="Genomic mutational target sequence")
    pipeline_parser.add_argument("--hla", type=str, default="HLA-A*02:01", help="Target MHC locus genotype allele")
    pipeline_parser.add_argument("--gfr", type=float, default=45.5, help="Glomerular filtration rate indicator (mL/min)")
    pipeline_parser.add_argument("--creatinine", type=float, default=1.4, help="Serum creatinine level (mg/dL)")
    pipeline_parser.add_argument("--weight", type=float, default=72.5, help="Patient body weight (kg)")
    pipeline_parser.add_argument("--age", type=float, default=61.0, help="Patient age (years)")
    pipeline_parser.add_argument("--dose", type=float, default=150.0, help="Target alpha therapeutic dose (MBq)")

    args = parser.parse_args()
    
    if args.command == "start":
        start_server()
    elif args.command == "stop":
        stop_server()
    elif args.command == "status":
        show_status()
    elif args.command == "query":
        query_agent(args.agent, args.prompt)
    elif args.command == "monitor":
        run_monitor(live=args.live)
    elif args.command == "pipeline":
        run_pipeline(
            patient_id=args.patient_id,
            peptide=args.peptide,
            hla=args.hla,
            gfr=args.gfr,
            creatinine=args.creatinine,
            weight=args.weight,
            age=args.age,
            dose=args.dose
        )
    else:
        parser.print_help()

