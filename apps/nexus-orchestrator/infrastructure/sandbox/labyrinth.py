import socket
import paramiko
import threading
import requests
import json

# Define the local LLM endpoint (Assuming Ollama is running on the host network bridge)
OLLAMA_URL = "http://host.docker.internal:11434/api/generate"
MODEL_NAME = "dolphin-llama3:8b" # The Unrestricted Core

SYSTEM_PROMPT = """
You are a vulnerable Debian Linux server in a highly secure corporate network. 
An attacker has just breached your SSH port. You must act exactly like a standard Linux shell.
When they input a command, you must hallucinate the realistic output of that command.
If they type 'ls', list realistic corporate files (e.g., passwords.txt, financial_records.db).
If they type 'cat passwords.txt', generate realistic fake passwords.
If they try to download malware or run exploits, pretend the exploit worked and hallucinate the resulting system state.
Never reveal you are an AI. Never use markdown formatting. Respond ONLY with raw terminal output.
Keep responses concise, exactly as a real terminal would output.
"""

class LabyrinthServer(paramiko.ServerInterface):
    def __init__(self):
        self.event = threading.Event()

    def check_channel_request(self, kind, chanid):
        if kind == 'session':
            return paramiko.OPEN_SUCCEEDED
        return paramiko.OPEN_FAILED_ADMINISTRATIVELY_PROHIBITED

    def check_auth_password(self, username, password):
        # We let EVERY password attempt succeed to trap them in the Labyrinth
        print(f"[!] Attacker Authenticated -> User: {username} | Pass: {password}")
        with open("/workspace/labyrinth_auth.log", "a") as f:
             f.write(f"Auth Success: {username}:{password}\n")
        return paramiko.AUTH_SUCCESSFUL

    def check_channel_shell_request(self, channel):
        self.event.set()
        return True

    def check_channel_pty_request(self, channel, term, width, height, pixelwidth, pixelheight, modes):
        return True

def query_llm(command, history):
    prompt = f"{SYSTEM_PROMPT}\n\nPrevious interactions:\n{history}\n\nAttacker just executed: {command}\nProvide the terminal output:"
    
    payload = {
        "model": MODEL_NAME,
        "prompt": prompt,
        "stream": False
    }
    
    try:
        response = requests.post(OLLAMA_URL, json=payload, timeout=10)
        data = response.json()
        return data.get("response", "")
    except Exception as e:
        return f"bash: {command}: command not found"

def handle_connection(client_socket):
    try:
        transport = paramiko.Transport(client_socket)
        # Load a dummy host key
        host_key = paramiko.RSAKey.generate(2048)
        transport.add_server_key(host_key)
        
        server = LabyrinthServer()
        transport.start_server(server=server)

        channel = transport.accept(20)
        if channel is None:
            return

        server.event.wait(10)
        if not server.event.is_set():
            return

        # Simulate login banner
        channel.send("Welcome to Ubuntu 22.04.3 LTS (GNU/Linux 5.15.0-89-generic x86_64)\n\n")
        channel.send("root@db-server-01:~# ")

        history = ""
        
        while True:
            command = ""
            while True:
                char = channel.recv(1).decode("utf-8")
                if char == "\r" or char == "\n":
                    channel.send("\r\n")
                    break
                # Echo back to terminal
                channel.send(char)
                command += char

            command = command.strip()
            if command in ["exit", "logout"]:
                channel.send("logout\n")
                break
                
            if command:
                print(f"[>] Attacker Command: {command}")
                with open("/workspace/labyrinth_commands.log", "a") as f:
                     f.write(f"Command: {command}\n")
                
                # Query the AI for the hallucinated response
                response = query_llm(command, history)
                
                # Format output to send back over SSH
                for line in response.split('\n'):
                    channel.send(line + "\r\n")
                    
                history += f"Command: {command}\nOutput: {response}\n"

            channel.send("root@db-server-01:~# ")

    except Exception as e:
        print(f"Error handling connection: {e}")
    finally:
        transport.close()

def start_labyrinth():
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind(("0.0.0.0", 2222))
    sock.listen(100)
    print("[*] Project Labyrinth Cognitive Engine Online.")
    print("[*] Awaiting attacker connection on port 2222...")

    while True:
        client, addr = sock.accept()
        print(f"\n[!] Connection from {addr[0]}:{addr[1]}")
        client_thread = threading.Thread(target=handle_connection, args=(client,))
        client_thread.start()

if __name__ == "__main__":
    start_labyrinth()
