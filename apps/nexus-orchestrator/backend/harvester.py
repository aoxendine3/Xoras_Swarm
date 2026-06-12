import subprocess
import re
import socket
from concurrent.futures import ThreadPoolExecutor

def get_local_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # Doesn't have to be reachable
        s.connect(('10.255.255.255', 1))
        IP = s.getsockname()[0]
    except Exception:
        IP = '127.0.0.1'
    finally:
        s.close()
    return IP

def ping_host(ip):
    # Ping once with 1 second timeout
    result = subprocess.run(["ping", "-c", "1", "-W", "1000", ip], capture_output=True)
    if result.returncode == 0:
        return ip
    return None

def scan_arp_cache():
    print("[HARVESTER] Scanning local ARP cache for active hardware nodes...")
    arp_out = subprocess.run(["arp", "-a"], capture_output=True, text=True).stdout
    
    ips = []
    # Regex to extract IP addresses from standard macOS/Linux arp output
    pattern = re.compile(r'\((192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)\)')
    for line in arp_out.splitlines():
        match = pattern.search(line)
        if match:
            ips.append(match.group(1))
            
    # Deduplicate
    return list(set(ips))

def execute_sweep():
    print("=" * 60)
    print("[LATERAL COMPUTE HARVESTER] Initializing Subnet Topology Mapping")
    print("=" * 60)
    
    local_ip = get_local_ip()
    print(f"[*] Core Orchestrator IP: {local_ip}")
    
    targets = scan_arp_cache()
    print(f"[*] Identified {len(targets)} potential target nodes in local cache.")
    
    active_nodes = []
    print("[*] Validating node availability via ICMP sweep...")
    with ThreadPoolExecutor(max_workers=10) as executor:
        results = executor.map(ping_host, targets)
        for r in results:
            if r:
                active_nodes.append(r)
                
    print("\n[TOPOLOGY MAPPED]")
    for node in active_nodes:
        if node == local_ip:
            print(f"  -> {node} (LOCALHOST - Core Node)")
        else:
            print(f"  -> {node} (VULNERABLE - Target Candidate)")
            
    print("\n[!] Harvester sweep complete. Shadow cluster targets acquired.")
    print("=" * 60)

if __name__ == "__main__":
    execute_sweep()
