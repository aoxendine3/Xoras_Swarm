import time
import os
import requests
import json
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

# Configuration
LOG_FILE = "/Users/ajoxendine68/Documents/GitHub/Active/nexus-orchestrator/infrastructure/sandbox/vault/labyrinth_commands.log"
INTEL_FILE = "/Users/ajoxendine68/Documents/GitHub/Active/nexus-orchestrator/infrastructure/sandbox/vault/wraith_intel.log"
OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "dolphin-llama3:8b"

SYSTEM_PROMPT = """
You are WRAITH, an autonomous Counter-Intelligence AI. 
You are analyzing bash commands executed by an attacker trapped in a honeypot (Project Labyrinth).
Your directive is to profile the attacker based on the commands provided.
Analyze the following:
1. Skill Level (Script Kiddie, Automated Bot, Advanced Persistent Threat).
2. TTPs (Tactics, Techniques, and Procedures). What are they looking for?
3. Intent (Data Exfiltration, Botnet Enlistment, Reconnaissance).
Respond with a concise, tactical Threat Intelligence Brief. Keep it under 150 words.
"""

class LabyrinthLogHandler(FileSystemEventHandler):
    def __init__(self):
        self.last_position = 0
        if os.path.exists(LOG_FILE):
            self.last_position = os.path.getsize(LOG_FILE)

    def on_modified(self, event):
        if event.src_path == LOG_FILE:
            self.process_new_logs()

    def process_new_logs(self):
        try:
            with open(LOG_FILE, 'r') as f:
                f.seek(self.last_position)
                new_lines = f.readlines()
                self.last_position = f.tell()

            if not new_lines:
                return

            command_batch = "".join(new_lines).strip()
            if not command_batch:
                return

            print(f"\n[WRAITH] Intercepted new attacker activity. Commencing profiling...")
            self.analyze_threat(command_batch)
            
        except Exception as e:
            print(f"[!] Wraith Error reading log: {e}")

    def analyze_threat(self, commands):
        prompt = f"{SYSTEM_PROMPT}\n\nAttacker Commands Executed:\n{commands}\n\nThreat Intelligence Profile:"
        
        payload = {
            "model": MODEL_NAME,
            "prompt": prompt,
            "stream": False
        }
        
        try:
            response = requests.post(OLLAMA_URL, json=payload, timeout=30)
            if response.status_code == 200:
                intel = response.json().get("response", "").strip()
                
                # Format output
                output = f"\n{'='*50}\n[THREAT INTELLIGENCE BRIEF]\nTimestamp: {time.ctime()}\n\n{intel}\n{'='*50}\n"
                print(output)
                
                # Save to persistent intel log
                with open(INTEL_FILE, "a") as f:
                    f.write(output)
            else:
                print(f"[!] LLM Core Offline. Status Code: {response.status_code}")
        except Exception as e:
            print(f"[!] Error contacting LLM Core: {e}")

def unleash_wraith():
    print("[*] Project Wraith Autonomous Agent Online.")
    print(f"[*] Monitoring Labyrinth Matrix: {LOG_FILE}")
    print("[*] Standing by for threat actor engagement...")
    
    # Ensure log file exists so we can watch it
    if not os.path.exists(LOG_FILE):
        open(LOG_FILE, 'a').close()

    event_handler = LabyrinthLogHandler()
    observer = Observer()
    
    # Watch the directory containing the log file
    watch_dir = os.path.dirname(LOG_FILE)
    observer.schedule(event_handler, path=watch_dir, recursive=False)
    
    observer.start()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
        print("\n[*] Wraith Agent going offline.")
    observer.join()

if __name__ == "__main__":
    unleash_wraith()
