# Swarm Brain Connect — Integrating Odysseus with local Nexus Orchestrator swarm

This plan outlines the architecture for bridging the single-agent workspace of Odysseus with the local multi-agent swarm of Nexus Orchestrator. By introducing a `delegate_to_nexus_swarm` tool in Odysseus, the agent can offload complex, multi-step goals to the background swarm, monitor progress via a live SSE markdown feed, and return a synthesized response.

## User Review Required

> [!IMPORTANT]
> The Odysseus agent will gain a new capability to act as a dispatch hub, directing heavy reasoning tasks to the local Nexus Orchestrator swarm.
> 
> The tool integrates seamlessly with the existing `progress_cb` pipeline in Odysseus. When called, it streams live subtask progress from the Nexus SSE server directly into the chat's tool status container in clean markdown before outputting the final consolidated response.

---

## Proposed Changes

### [Component: Odysseus Agent Tooling]

#### [MODIFY] [agent_tools.py](file:///Users/ajoxendine68/Documents/GitHub/Active/odysseus/src/agent_tools.py)
* Add `"delegate_to_nexus_swarm"` to `TOOL_TAGS`.

#### [MODIFY] [tool_schemas.py](file:///Users/ajoxendine68/Documents/GitHub/Active/odysseus/src/tool_schemas.py)
* Add `delegate_to_nexus_swarm` parameter schema to `FUNCTION_TOOL_SCHEMAS`.
* Implement arguments serialization in `function_call_to_tool_block`.

#### [MODIFY] [tool_parsing.py](file:///Users/ajoxendine68/Documents/GitHub/Active/odysseus/src/tool_parsing.py)
* Map `delegate_to_nexus_swarm`, `delegate_to_swarm`, `swarm_delegate`, and `nexus_swarm` to canonical name in `_TOOL_NAME_MAP`.

#### [MODIFY] [tool_index.py](file:///Users/ajoxendine68/Documents/GitHub/Active/odysseus/src/tool_index.py)
* Add `delegate_to_nexus_swarm` searchable description in `BUILTIN_TOOL_DESCRIPTIONS`.
* Add `"delegate_to_nexus_swarm"` to `ALWAYS_AVAILABLE` set.
* Add keyword hints mapping `"swarm"`, `"nexus"`, `"orchestrator"`, and `"delegate"` to `delegate_to_nexus_swarm`.

#### [MODIFY] [tool_security.py](file:///Users/ajoxendine68/Documents/GitHub/Active/odysseus/src/tool_security.py)
* Add `"delegate_to_nexus_swarm"` to `NON_ADMIN_BLOCKED_TOOLS` and `_PLAN_MODE_KNOWN_MUTATORS` to enforce deployment security.

#### [MODIFY] [tool_execution.py](file:///Users/ajoxendine68/Documents/GitHub/Active/odysseus/src/tool_execution.py)
* Register `delegate_to_nexus_swarm` inside `_ADMIN_TOOLS`.
* Add import and dispatch logic inside `execute_tool_block`.

#### [MODIFY] [tool_implementations.py](file:///Users/ajoxendine68/Documents/GitHub/Active/odysseus/src/tool_implementations.py)
* Implement `do_delegate_to_nexus_swarm` executing the POST request to Nexus, listening to the SSE stream, formatting progress in real-time, and returning the output.

---

## Verification Plan

### Automated Tests
- Test connection and API responses to local Nexus Orchestrator endpoint.
- Verify SSE stream parser handles all events correctly.

### Manual Verification
- Ask the Odysseus agent to delegate a complex task to the Nexus swarm (e.g. "delegate a task to write a simple script, test it, and review it using the local swarm").
- Verify that the progress indicator displays the live subtask updates and statuses, followed by the final consolidated answer.
