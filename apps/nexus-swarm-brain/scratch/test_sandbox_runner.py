import asyncio
import sys
sys.path.append("/Users/ajoxendine68/Documents/GitHub/Active/nexus-orchestrator/backend")

from docker_sandbox_runner import run_python_sandbox

async def main():
    print("Test 1: Normal execution")
    code = """
import os
print("Current working dir:", os.getcwd())
print("Files in current dir:", os.listdir('.'))
print("Hello from the sandbox container environment!")
"""
    result = await run_python_sandbox(code, timeout_seconds=5)
    print("Result of Test 1:")
    print(result)
    print("-" * 40)
    
    print("Test 2: Timeout execution")
    code_timeout = """
import time
print("Starting long sleep...")
time.sleep(10)
print("Finished sleep - should not print this!")
"""
    result_timeout = await run_python_sandbox(code_timeout, timeout_seconds=2)
    print("Result of Test 2:")
    print(result_timeout)
    print("-" * 40)

if __name__ == "__main__":
    asyncio.run(main())
