import sys
import os
import asyncio

# Add src folder to path
sys.path.insert(0, "/Users/ajoxendine68/Documents/GitHub/Active/odysseus")

from src.tool_implementations import do_delegate_to_nexus_swarm

async def progress_callback(event):
    print(f"[PROGRESS] {event.get('elapsed_s')}s elapsed. Tail preview:\n{event.get('tail')[-200:]}\n")

async def main():
    content = '{"objective": "Create a list of 3 items for a picnic checklist"}'
    print("Delegating objective to Nexus swarm...")
    result = await do_delegate_to_nexus_swarm(content, progress_cb=progress_callback)
    print("\n--- RESULT ---")
    print(result.get("output") or result.get("error"))

if __name__ == "__main__":
    asyncio.run(main())
