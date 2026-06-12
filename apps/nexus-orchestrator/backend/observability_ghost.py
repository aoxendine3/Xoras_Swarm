import psutil
import subprocess
import time
import os
import sys

def see_through_walls(target_pid, duration=5):
    """
    The Observability Ghost.
    Penetrates process boundaries to monitor memory, cpu, and file descriptors.
    """
    print("============================================================")
    print("INITIATING OBSERVABILITY GHOST")
    print("============================================================")
    
    if not psutil.pid_exists(target_pid):
        print(f"[!] Target PID {target_pid} not found. Ghost cannot lock on.")
        return

    process = psutil.Process(target_pid)
    print(f"[*] Locked onto Process ID: {target_pid} ({process.name()})")
    
    try:
        env = process.environ()
        print(f"[*] Environment Snapshot: {len(env)} keys detected")
    except psutil.AccessDenied:
        print("[!] Environment access denied.")
        
    start_time = time.time()
    
    while time.time() - start_time < duration:
        try:
            with process.oneshot():
                cpu = process.cpu_percent()
                mem = process.memory_info().rss / (1024 * 1024)
                
                print(f"[GHOST] CPU: {cpu:0.1f}% | Memory: {mem:0.2f} MB | Threads: {process.num_threads()}")
                
                # Check open files
                try:
                    open_files = process.open_files()
                    if open_files:
                        print(f"        Files: {[f.path for f in open_files[:3]]}...")
                except psutil.AccessDenied:
                    pass
                
                # Check network connections
                try:
                    net_conns = process.connections()
                    if net_conns:
                        conns_str = [f"{c.laddr.ip}:{c.laddr.port}->{c.raddr.ip if c.raddr else 'none'}" for c in net_conns]
                        print(f"        Network: {conns_str}")
                except psutil.AccessDenied:
                    pass
                
                # Check child processes spawned by target
                try:
                    children = process.children()
                    if children:
                        print(f"        Children Spawned: {[c.pid for c in children]}")
                except psutil.AccessDenied:
                    pass
                    
            time.sleep(1)
        except psutil.NoSuchProcess:
            print("[*] Target process terminated. Ghost returning to standby.")
            break
            
    print("\n[PASS] Observability complete. Walls penetrated.")

if __name__ == "__main__":
    # If no PID is provided, we will just launch a dummy sleep process and trace it
    if len(sys.argv) > 1:
        pid = int(sys.argv[1])
        see_through_walls(pid)
    else:
        print("[*] No target PID provided. Spawning dummy process for Ghost to trace...")
        dummy = subprocess.Popen(["python3", "-c", "import time; time.sleep(10)"])
        time.sleep(0.5) # Give it a moment to start
        see_through_walls(dummy.pid, duration=5)
        dummy.kill()
