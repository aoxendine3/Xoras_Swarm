import os
import glob

def find_files(directory: str, extension: str = "*.py") -> list:
    """Finds all files in a directory matching the extension."""
    return glob.glob(os.path.join(directory, "**", extension), recursive=True)

def search_codebase(query: str, directory: str = ".") -> str:
    """A fast keyword-based codebase search algorithm. No vector DB required."""
    print(f"\n[SYSTEM] Scanning Codebase for: '{query}'")
    results = []
    keywords = query.lower().split()
    
    files = find_files(directory, "*.py") + find_files(directory, "*.md") + find_files(directory, "*.js")
    
    for filepath in files:
        if "node_modules" in filepath or "venv" in filepath or ".git" in filepath:
            continue
            
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                content = f.read()
                content_lower = content.lower()
                
                # Calculate match score based on keyword frequency
                score = sum(content_lower.count(kw) for kw in keywords)
                
                if score > 0:
                    results.append((score, filepath, content))
        except Exception:
            pass

    if not results:
        return "[RAG] No relevant code found in the workspace."

    # Sort by score descending and take the top 2 files
    results.sort(key=lambda x: x[0], reverse=True)
    top_results = results[:2]
    
    context = "[RAG CONTEXT INJECTED]:\n"
    for score, filepath, content in top_results:
        context += f"--- FILE: {filepath} ---\n"
        # Truncate content to avoid blowing up context window
        context += content[:1500] + "\n...[TRUNCATED]...\n\n"
        
    return context
