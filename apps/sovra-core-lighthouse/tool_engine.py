import subprocess
import json

def execute_command(command: str, cwd: str = ".") -> str:
    """Executes a bash command safely and returns the output."""
    print(f"\n[SYSTEM] Executing Tool: {command}")
    try:
        result = subprocess.run(
            command,
            shell=True,
            cwd=cwd,
            text=True,
            capture_output=True,
            timeout=30
        )
        if result.returncode == 0:
            return result.stdout.strip()
        else:
            return f"[ERROR] Command failed with exit code {result.returncode}:\n{result.stderr.strip()}"
    except subprocess.TimeoutExpired:
        return "[ERROR] Command timed out after 30 seconds."
    except Exception as e:
        return f"[ERROR] Execution failed: {e}"

def search_global_web(query: str) -> str:
    """Executes a global internet search to give the agent global awareness."""
    print(f"\n[SYSTEM] Global Search: {query}")
    try:
        import urllib.request
        import urllib.parse
        import re
        
        encoded_query = urllib.parse.quote(query)
        url = f"https://html.duckduckgo.com/html/?q={encoded_query}"
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        html = urllib.request.urlopen(req, timeout=10).read().decode('utf-8')
        
        # Extremely fast/naive regex to extract text snippets from DuckDuckGo HTML
        snippets = re.findall(r'<a class="result__snippet[^>]*>(.*?)</a>', html, re.IGNORECASE | re.DOTALL)
        if not snippets:
            return "[ERROR] No global results found."
            
        clean_snippets = [re.sub(r'<[^>]+>', '', s).strip() for s in snippets[:3]]
        return "[GLOBAL WEB RESULTS]:\n" + "\n".join(clean_snippets)
    except Exception as e:
        return f"[ERROR] Global Search failed: {e}"

def parse_and_execute(text: str) -> tuple[bool, str]:
    """Parses text for <TOOL_CALL>...</TOOL_CALL> tags and runs the command."""
    start_tag = "<TOOL_CALL>"
    end_tag = "</TOOL_CALL>"
    
    if start_tag in text and end_tag in text:
        start_idx = text.find(start_tag) + len(start_tag)
        end_idx = text.find(end_tag)
        command = text[start_idx:end_idx].strip()
        
        output = execute_command(command)
        return True, output
        
    search_start = "<SEARCH_WEB>"
    search_end = "</SEARCH_WEB>"
    if search_start in text and search_end in text:
        start_idx = text.find(search_start) + len(search_start)
        end_idx = text.find(search_end)
        query = text[start_idx:end_idx].strip()
        
        output = search_global_web(query)
        return True, output
    
    return False, ""
