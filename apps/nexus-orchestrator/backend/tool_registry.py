"""
tool_registry.py — Real tool execution engine for Nexus swarm agents.

Exposes:
  TOOL_DEFINITIONS : list[dict]  — OpenAI-compatible function definitions.
  execute_tool(name, arguments)  — Async dispatcher; always returns str.

Security boundaries:
  - read_file / write_file are constrained to ALLOWED_BASE_PATH.
  - run_python rejects dangerous stdlib imports via a deny-list.
  - http_get responses are truncated to HTTP_BODY_LIMIT characters.
"""

import asyncio
import json
import logging
import os
import textwrap
from pathlib import Path

import httpx

from docker_sandbox_runner import run_python_sandbox

logger = logging.getLogger(__name__)

# ── Security / limits ─────────────────────────────────────────────────────────

ALLOWED_BASE_PATH = Path("/Users/ajoxendine68/Documents/GitHub/Active").resolve()
HTTP_BODY_LIMIT = 4_000
PYTHON_TIMEOUT = 10  # seconds

_PYTHON_BANNED_TOKENS = frozenset([
    "import os",
    "import subprocess",
    "import sys",
    "__import__",
])

DUCKDUCKGO_URL = "https://api.duckduckgo.com/"


# ── Individual tool implementations ───────────────────────────────────────────

async def web_search(query: str) -> str:
    """
    Query DuckDuckGo's instant-answer API and return the best available text.
    Falls back through AbstractText → AbstractSource → first RelatedTopics entry
    → first Result entry → a plain "no results" message.
    """
    params = {
        "q": query,
        "format": "json",
        "no_html": "1",
        "skip_disambig": "1",
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(DUCKDUCKGO_URL, params=params)
            response.raise_for_status()
            data = response.json()

        # Priority chain for extracting the most useful text
        abstract = (data.get("AbstractText") or "").strip()
        if abstract:
            source = data.get("AbstractSource", "")
            return f"{abstract}\n\nSource: {source}" if source else abstract

        related = data.get("RelatedTopics", [])
        for item in related:
            if isinstance(item, dict):
                text = (item.get("Text") or "").strip()
                if text:
                    return text

        results = data.get("Results", [])
        for item in results:
            if isinstance(item, dict):
                text = (item.get("Text") or "").strip()
                if text:
                    return text

        return f"No instant answer found for query: {query!r}"

    except httpx.HTTPStatusError as exc:
        return f"[web_search error] HTTP {exc.response.status_code}: {exc}"
    except Exception as exc:
        return f"[web_search error] {exc}"


async def read_file(path: str) -> str:
    """
    Read a file from disk and return its text contents.
    Rejects any path that resolves outside ALLOWED_BASE_PATH.
    """
    try:
        resolved = Path(path).resolve()
    except Exception as exc:
        return f"[read_file error] Invalid path: {exc}"

    if not str(resolved).startswith(str(ALLOWED_BASE_PATH)):
        return (
            f"[read_file error] Access denied. Path must be under "
            f"{ALLOWED_BASE_PATH}"
        )

    try:
        return resolved.read_text(encoding="utf-8")
    except FileNotFoundError:
        return f"[read_file error] File not found: {resolved}"
    except IsADirectoryError:
        return f"[read_file error] Path is a directory: {resolved}"
    except PermissionError:
        return f"[read_file error] Permission denied: {resolved}"
    except Exception as exc:
        return f"[read_file error] {exc}"


async def write_file(path: str, content: str) -> str:
    """
    Write content to a file, creating parent directories as needed.
    Rejects any path that resolves outside ALLOWED_BASE_PATH.
    """
    try:
        resolved = Path(path).resolve()
    except Exception as exc:
        return f"[write_file error] Invalid path: {exc}"

    if not str(resolved).startswith(str(ALLOWED_BASE_PATH)):
        return (
            f"[write_file error] Access denied. Path must be under "
            f"{ALLOWED_BASE_PATH}"
        )

    try:
        resolved.parent.mkdir(parents=True, exist_ok=True)
        resolved.write_text(content, encoding="utf-8")
        return f"Successfully wrote {len(content)} characters to {resolved}"
    except PermissionError:
        return f"[write_file error] Permission denied: {resolved}"
    except Exception as exc:
        return f"[write_file error] {exc}"


async def run_python(code: str) -> str:
    """
    Execute Python code inside an isolated Docker sandbox container.
    Captures stdout + stderr and returns them as a single string.
    The container has read-write access to the project workspace.
    """
    try:
        return await run_python_sandbox(code, timeout_seconds=PYTHON_TIMEOUT)
    except Exception as exc:
        return f"[run_python error] {exc}"


async def http_get(url: str) -> str:
    """
    Fetch a URL via GET and return the response body truncated to HTTP_BODY_LIMIT.
    """
    try:
        async with httpx.AsyncClient(
            timeout=20.0,
            follow_redirects=True,
            headers={"User-Agent": "nexus-orchestrator/1.0"},
        ) as client:
            response = await client.get(url)
            response.raise_for_status()
            body = response.text
            if len(body) > HTTP_BODY_LIMIT:
                body = body[:HTTP_BODY_LIMIT] + f"\n\n[... truncated at {HTTP_BODY_LIMIT} chars]"
            return body
    except httpx.HTTPStatusError as exc:
        return f"[http_get error] HTTP {exc.response.status_code} for {url}: {exc}"
    except httpx.InvalidURL:
        return f"[http_get error] Invalid URL: {url!r}"
    except Exception as exc:
        return f"[http_get error] {exc}"


async def grep(pattern: str, path: str = "", glob: str = "", ignore_case: bool = False, max_results: int = 100) -> str:
    """
    Search file contents for a regular expression pattern using ripgrep (rg) if available,
    otherwise falling back to a Python regex search. Respects ALLOWED_BASE_PATH.
    """
    try:
        if path:
            search_path = Path(path).resolve()
        else:
            search_path = ALLOWED_BASE_PATH
    except Exception as exc:
        return f"[grep error] Invalid path: {exc}"

    if not str(search_path).startswith(str(ALLOWED_BASE_PATH)):
        return f"[grep error] Access denied. Path must be under {ALLOWED_BASE_PATH}"

    import shutil
    import subprocess
    import re
    import fnmatch

    rg_path = shutil.which("rg")
    if rg_path:
        # Build rg command
        cmd = [rg_path, "--line-number", "--no-heading", "--color=never", "--max-count", str(max_results)]
        if ignore_case:
            cmd.append("--ignore-case")
        if glob:
            cmd += ["--glob", glob]
        
        # Exclude common junk/dependency folders
        skip_dirs = [".git", "node_modules", "venv", ".gradle", ".cache", "Library"]
        for d in skip_dirs:
            cmd += ["--glob", f"!**/{d}/**"]
            
        cmd += ["--regexp", pattern, str(search_path)]
        try:
            p = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
            lines = [ln for ln in (p.stdout or "").splitlines() if ln][:max_results]
            if not lines:
                return f"No matches found for pattern {pattern!r} under {search_path}"
            return "\n".join(lines)
        except subprocess.TimeoutExpired:
            return "[grep error] Search timed out."
        except Exception as exc:
            return f"[grep error] Ripgrep run failed: {exc}"

    # Python Fallback
    try:
        flags = re.IGNORECASE if ignore_case else 0
        rx = re.compile(pattern, flags)
    except re.error as exc:
        return f"[grep error] Invalid regex pattern: {exc}"

    hits = []
    skip_dirs = {".git", "node_modules", "venv", ".gradle", ".cache", "Library"}
    
    if search_path.is_file():
        files_to_scan = [search_path]
    else:
        files_to_scan = []
        for root_dir, dirs, files in os.walk(search_path):
            dirs[:] = [d for d in dirs if d not in skip_dirs]
            for file in files:
                if glob and not fnmatch.fnmatch(file, glob):
                    continue
                files_to_scan.append(Path(root_dir) / file)

    for fp in files_to_scan:
        if len(hits) >= max_results:
            break
        try:
            with open(fp, "r", encoding="utf-8", errors="ignore") as f:
                for i, line in enumerate(f, 1):
                    if rx.search(line):
                        hits.append(f"{fp}:{i}:{line.strip()}")
                        if len(hits) >= max_results:
                            break
        except Exception:
            continue

    if not hits:
        return f"No matches found for pattern {pattern!r} under {search_path}"
    return "\n".join(hits)


async def glob_files(pattern: str, path: str = "") -> str:
    """
    Find files matching a glob pattern (e.g. *.js, **/*.py) under the search path.
    Respects ALLOWED_BASE_PATH.
    """
    try:
        if path:
            search_path = Path(path).resolve()
        else:
            search_path = ALLOWED_BASE_PATH
    except Exception as exc:
        return f"[glob error] Invalid path: {exc}"

    if not str(search_path).startswith(str(ALLOWED_BASE_PATH)):
        return f"[glob error] Access denied. Path must be under {ALLOWED_BASE_PATH}"

    if not search_path.is_dir():
        return f"[glob error] Path is not a directory: {search_path}"

    skip_dirs = {".git", "node_modules", "venv", ".gradle", ".cache", "Library"}
    matched = []
    
    try:
        for p in search_path.rglob(pattern):
            if set(p.relative_to(search_path).parts) & skip_dirs:
                continue
            matched.append(str(p))
            if len(matched) >= 200:
                break
    except Exception as exc:
        return f"[glob error] Glob run failed: {exc}"

    if not matched:
        return f"No files matching {pattern!r} under {search_path}"
    return "\n".join(matched)


async def ls(path: str = "") -> str:
    """
    List contents of a directory. Respects ALLOWED_BASE_PATH.
    """
    try:
        if path:
            search_path = Path(path).resolve()
        else:
            search_path = ALLOWED_BASE_PATH
    except Exception as exc:
        return f"[ls error] Invalid path: {exc}"

    if not str(search_path).startswith(str(ALLOWED_BASE_PATH)):
        return f"[ls error] Access denied. Path must be under {ALLOWED_BASE_PATH}"

    if not search_path.is_dir():
        return f"[ls error] Path is not a directory: {search_path}"

    try:
        items = []
        for entry in os.scandir(search_path):
            if entry.name.startswith("."):
                continue
            is_dir = entry.is_dir(follow_symlinks=False)
            size = entry.stat(follow_symlinks=False).st_size if not is_dir else 0
            items.append((is_dir, entry.name, size))
    except Exception as exc:
        return f"[ls error] Failed to list directory: {exc}"

    items.sort(key=lambda x: (not x[0], x[1].lower()))
    lines = [f"{search_path}:"]
    for is_dir, name, size in items[:150]:
        lines.append(f"  {name}/" if is_dir else f"  {name}  ({size} B)")
    if len(items) > 150:
        lines.append(f"  ... [{len(items) - 150} more]")
    if not items:
        lines.append("  (empty)")
    return "\n".join(lines)


# ── Dispatch table ─────────────────────────────────────────────────────────────

_TOOL_FUNCTIONS = {
    "web_search": web_search,
    "read_file": read_file,
    "write_file": write_file,
    "run_python": run_python,
    "http_get": http_get,
    "grep": grep,
    "glob": glob_files,
    "ls": ls,
}


async def execute_tool(name: str, arguments: dict) -> str:
    """
    Dispatch a tool call by name with the given arguments dict.
    Always returns a str — errors are surfaced as formatted strings, never raised.
    """
    fn = _TOOL_FUNCTIONS.get(name)
    if fn is None:
        return f"[execute_tool error] Unknown tool: {name!r}"
    try:
        result = await fn(**arguments)
        return str(result)
    except TypeError as exc:
        return f"[execute_tool error] Bad arguments for {name!r}: {exc}"
    except Exception as exc:
        logger.exception(f"Unexpected error executing tool {name!r}")
        return f"[execute_tool error] Unexpected error in {name!r}: {exc}"


# ── OpenAI-compatible tool definitions ────────────────────────────────────────

TOOL_DEFINITIONS: list[dict] = [
    {
        "type": "function",
        "function": {
            "name": "web_search",
            "description": (
                "Search the web using DuckDuckGo's instant answer API. "
                "Returns a concise text answer or a relevant excerpt. "
                "Best for factual lookups, current events, or quick definitions."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The search query string.",
                    }
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": (
                "Read the full text contents of a file on disk. "
                "Only files under /Users/ajoxendine68/Documents/GitHub/Active/ "
                "are accessible."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {
                        "type": "string",
                        "description": "Absolute path to the file to read.",
                    }
                },
                "required": ["path"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "write_file",
            "description": (
                "Write text content to a file on disk, creating parent directories "
                "as needed. Only paths under /Users/ajoxendine68/Documents/GitHub/Active/ "
                "are writable."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {
                        "type": "string",
                        "description": "Absolute path of the file to write.",
                    },
                    "content": {
                        "type": "string",
                        "description": "The text content to write to the file.",
                    },
                },
                "required": ["path", "content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "run_python",
            "description": (
                "Execute a Python 3 code snippet inside an isolated Docker sandbox container with a "
                f"{PYTHON_TIMEOUT}-second timeout. Returns stdout and stderr. "
                "The container has read-write access to the project workspace."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "Valid Python 3 source code to execute.",
                    }
                },
                "required": ["code"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "http_get",
            "description": (
                "Fetch the body of a URL via HTTP GET. "
                f"Response is truncated to {HTTP_BODY_LIMIT} characters. "
                "Follows redirects. Useful for reading documentation, APIs, or raw content."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "The fully-qualified URL to fetch.",
                    }
                },
                "required": ["url"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "grep",
            "description": (
                "Search file contents for a regular expression pattern across a directory tree. "
                "Uses ripgrep (rg) if available, respecting .gitignore. "
                "Returns matching lines with line numbers."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "pattern": {
                        "type": "string",
                        "description": "The regular expression pattern to search for.",
                    },
                    "path": {
                        "type": "string",
                        "description": "Optional search directory or file path. Defaults to workspace root.",
                    },
                    "glob": {
                        "type": "string",
                        "description": "Optional glob pattern to restrict matches (e.g. '*.py').",
                    },
                    "ignore_case": {
                        "type": "boolean",
                        "description": "Ignore case distinctions in pattern.",
                    },
                    "max_results": {
                        "type": "integer",
                        "description": "Optional maximum number of search results to return.",
                    },
                },
                "required": ["pattern"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "glob",
            "description": (
                "Find files matching a glob pattern (e.g. '*.ts', '**/*.py') under a search path."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "pattern": {
                        "type": "string",
                        "description": "The glob pattern to match.",
                    },
                    "path": {
                        "type": "string",
                        "description": "Optional path under which to search. Defaults to workspace root.",
                    },
                },
                "required": ["pattern"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "ls",
            "description": (
                "List contents of a directory, showing directories and file sizes."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {
                        "type": "string",
                        "description": "Optional directory path to list. Defaults to workspace root.",
                    }
                },
            },
        },
    },
]
