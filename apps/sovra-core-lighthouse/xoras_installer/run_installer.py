import http.server
import socketserver
import json
import subprocess
import threading
import os
import webbrowser

PORT = 8000

class InstallerHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/run_scan':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            
            try:
                # Run the scanner.py script we just built
                result = subprocess.run(['python3', 'scanner.py'], capture_output=True, text=True)
                
                response = {
                    "status": "success" if result.returncode == 0 else "failure",
                    "output": result.stdout + result.stderr
                }
            except Exception as e:
                response = {"status": "error", "output": str(e)}
                
            self.wfile.write(json.dumps(response).encode())
            return
            
        return super().do_GET()

def start_server():
    with socketserver.TCPServer(("", PORT), InstallerHandler) as httpd:
        print(f"Installer daemon running at http://localhost:{PORT}")
        httpd.serve_forever()

if __name__ == "__main__":
    # Start the daemon in a background thread
    server_thread = threading.Thread(target=start_server, daemon=True)
    server_thread.start()
    
    # Open the GUI
    print("Launching Installer UI...")
    # On Mac, we can launch the HTML file directly, or hit the local server.
    html_path = os.path.abspath("installer.html")
    # Using the local file URL so it loads the HTML, but it fetches from localhost:8000/run_scan
    webbrowser.open(f"file://{html_path}")
    
    # Keep the main thread alive
    try:
        while True:
            pass
    except KeyboardInterrupt:
        print("Installer daemon terminated.")
