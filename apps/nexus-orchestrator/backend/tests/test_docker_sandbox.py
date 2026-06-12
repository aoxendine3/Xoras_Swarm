import asyncio
import sys
import time
from pathlib import Path

# Adjust path to import tool_registry
sys.path.append(str(Path(__file__).resolve().parents[1]))
import tool_registry

async def run_tests():
    print("[TEST 1] Testing run_python with simple print...")
    code = "print('Hello, Docker Sandbox!')"
    result = await tool_registry.execute_tool("run_python", {"code": code})
    print(f"Result:\n{result}")
    assert "Hello, Docker Sandbox!" in result, "Test 1 failed!"
    print("  * Test 1 validation: SUCCESS")

    print("[TEST 2] Testing run_python with os and subprocess...")
    code = """
import os
import subprocess
print("CWD:", os.getcwd())
# Try to run a shell command inside the container
res = subprocess.run(["uname", "-a"], capture_output=True, text=True)
print("Uname:", res.stdout.strip())
"""
    result = await tool_registry.execute_tool("run_python", {"code": code})
    print(f"Result:\n{result}")
    assert "Linux" in result or "Darwin" in result or "CWD:" in result, "Test 2 failed!"
    print("  * Test 2 validation: SUCCESS")

    print("[TEST 3] Testing run_python timeout...")
    code = """
import time
print("Sleep start")
time.sleep(15)
print("Sleep end")
"""
    start = time.perf_counter()
    result = await tool_registry.execute_tool("run_python", {"code": code})
    elapsed = time.perf_counter() - start
    print(f"Result:\n{result}")
    print(f"Elapsed time: {elapsed:.2f}s")
    assert "[sandbox error] Execution timed out" in result, "Test 3 failed!"
    print("  * Test 3 validation: SUCCESS")

if __name__ == "__main__":
    asyncio.run(run_tests())
