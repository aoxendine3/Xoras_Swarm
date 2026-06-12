# Security Architecture Deep Dive

The Nexus Orchestrator is designed under the assumption that the executing code is inherently malicious. We do not rely on post-execution log scanning or superficial regex matching. Instead, we enforce a rigid, mathematical structure on the execution pipeline.

## 1. Static AST Verification (The Border Patrol)

Before code reaches the Python interpreter, it must pass through `verification_engine.py`. 

Standard sandboxes fail because Python's dynamic nature allows developers to mask malicious intentions. For example, a bad actor can reconstruct the `os` module dynamically using `__builtins__['__import__']('o'+'s')` or access the underlying system memory via `().__class__.__base__.__subclasses__()`.

We solve this by walking the Abstract Syntax Tree (AST). The AST parser mathematically evaluates the semantic structure of the code before it is compiled. 
- It explicitly bans dangerous imports (`os`, `subprocess`, `sys`).
- It inherently blocks dynamic attribute lookups (`getattr`, `setattr`, `delattr`) ensuring that malicious code cannot rebuild restricted modules at runtime.
- It strictly forbids traceback extraction (`f_globals`, `__traceback__`), sealing the execution frame.

If the structure violates these parameters, the engine throws a `SecurityViolation` and compilation is aborted.

## 2. The Dome Shield (The Physical Quarantine)

If the code passes the AST Verification, it is moved to `dome_shield.py`. This is the physical execution layer.

Even with static verification, we assume the code will attempt to break out. The Dome Shield enforces physical containment at the operating system level through three layers:
1. **The Vacuum:** We instantiate a deeply sanitized `globals()` dictionary. We erase the fundamental building blocks of Python exploits from memory, including `__import__`, `eval`, `exec`, and `compile`.
2. **The Faraday Cage:** We natively monkey-patch the `socket` module within the interpreter. Any attempt to initialize a network connection instantly raises a `NetworkShieldException`.
3. **The File Lock:** We override the native `open()` function. All file operations are forced to resolve absolutely to a temporary sandbox directory (e.g., `/tmp/nexus_sandbox`). Path traversal attempts (like `../../etc/passwd`) are caught during path resolution, triggering a `FileShieldException`.

## 3. The Observability Ghost (Surveillance)

We deploy a highly specialized daemon, `observability_ghost.py`, to monitor the execution container from the outside.

Using `psutil`, the Ghost locks onto the Process ID of the executing sandbox. It continuously monitors:
- Active Memory Allocation (to catch intentional memory-leak/OOM attacks).
- CPU Load.
- Active Threads.
- File Descriptors (to verify the File Lock is holding).
- Network Socket Connections (to verify the Faraday Cage is holding).
- Child Process Generation (to ensure the process does not fork bombs).

By combining static logic verification, physical containment, and external daemon monitoring, the Nexus Orchestrator achieves an enterprise-grade, zero-trust execution boundary.
