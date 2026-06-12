import os
from pathlib import Path

def search_files(dir_path):
    exclusions = {"node_modules", "venv", ".git", ".expo", "dist", "build"}
    found_keys = {}
    
    for root, dirs, files in os.walk(dir_path):
        # Prune excluded directories
        dirs[:] = [d for d in dirs if d not in exclusions]
        
        for file in files:
            if file.endswith((".env", ".json", ".py", ".js", ".ts", ".tsx", ".sh", ".txt")):
                file_path = Path(root) / file
                try:
                    content = file_path.read_text(errors="ignore")
                    if "elevenlabs" in content.lower() or "xi-api-key" in content.lower() or "eleven_api" in content.lower():
                        # Find lines with keys
                        for line in content.splitlines():
                            if any(k in line.lower() for k in ["key", "token", "eleven", "xi-"]):
                                print(f"Found match in {file_path}: {line.strip()}")
                except Exception:
                    pass

def main():
    search_files("/Users/ajoxendine68/Documents/GitHub/Active")

if __name__ == "__main__":
    main()
