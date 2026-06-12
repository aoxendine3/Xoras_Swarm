import subprocess
import requests
import time
import re
import os

VAULT_DIR = "/Users/ajoxendine68/Documents/GitHub/Active/nexus-orchestrator/infrastructure/sandbox/vault"
DOSSIER_FILE = os.path.join(VAULT_DIR, "oracle_dossiers.log")
BLACKLIST_FILE = os.path.join(VAULT_DIR, "blacklist.txt")

def init_vault():
    os.makedirs(VAULT_DIR, exist_ok=True)
    if not os.path.exists(BLACKLIST_FILE):
        open(BLACKLIST_FILE, 'a').close()

def generate_dossier(ip):
    try:
        # Passive OSINT via IP-API (Free tier, no key required)
        response = requests.get(f"http://ip-api.com/json/{ip}", timeout=10)
        if response.status_code == 200:
            data = response.json()
            if data.get("status") == "success":
                dossier = (
                    f"TARGET IP: {ip}\n"
                    f"COUNTRY: {data.get('country')} ({data.get('countryCode')})\n"
                    f"REGION/CITY: {data.get('regionName')} / {data.get('city')}\n"
                    f"ISP/ORG: {data.get('isp')} / {data.get('org')}\n"
                    f"AS NUMBER: {data.get('as')}\n"
                )
                return dossier
    except Exception as e:
        print(f"[!] Oracle Error tracking {ip}: {e}")
    return f"TARGET IP: {ip}\nSTATUS: Attribution Failed\n"

def add_to_blacklist(ip):
    with open(BLACKLIST_FILE, 'r') as f:
        existing = f.read().splitlines()
    if ip not in existing:
        with open(BLACKLIST_FILE, 'a') as f:
            f.write(f"{ip}\n")
        print(f"[*] {ip} added to Aegis Blacklist.")

def unleash_oracle():
    print("[*] Project Oracle (Attribution Engine) Online.")
    print("[*] Passively monitoring Labyrinth entry points...")
    init_vault()

    # We tail the Docker logs of the labyrinth_engine
    cmd = ["docker", "logs", "-f", "labyrinth_engine"]
    process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)

    ip_pattern = re.compile(r"\[!\] Connection from ([0-9]+(?:\.[0-9]+){3})")
    
    try:
        for line in iter(process.stdout.readline, ''):
            match = ip_pattern.search(line)
            if match:
                ip = match.group(1)
                print(f"\n[ORACLE] Intercepted connection from {ip}. Commencing passive attribution...")
                dossier = generate_dossier(ip)
                
                output = f"\n{'='*50}\n[ORACLE ATTRIBUTION DOSSIER]\nTimestamp: {time.ctime()}\n\n{dossier}{'='*50}\n"
                print(output)
                
                with open(DOSSIER_FILE, "a") as f:
                    f.write(output)
                    
                add_to_blacklist(ip)
                
    except KeyboardInterrupt:
        print("\n[*] Oracle Agent going offline.")
        process.terminate()

if __name__ == "__main__":
    unleash_oracle()
