from typing import TypedDict, Annotated, Sequence, Dict, Any, List
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage, SystemMessage
from langgraph.graph import StateGraph, START, END
import logging
import json
from mcp_manager import filesystem_mcp
from langchain_ollama import ChatOllama

logger = logging.getLogger(__name__)

# Initialize the Sovereign Logic Core (Dolphin-Llama3, Uncensored, 8B)
llm = ChatOllama(model="dolphin-llama3", temperature=0.1)

# State definition
class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], "messages"]
    intent: str
    active_agent: str
    result: str

async def overwatch_node(state: AgentState):
    logger.info(f"[Overwatch] Analyzing intent: {state['intent']}")
    # In a full implementation, overwatch dynamically routes based on intent.
    # For now, we simulate a cyclic routing: recon -> dev -> cyber -> END
    current = state.get("active_agent")
    if current == "overwatch" or not current:
        next_agent = "recon"
    elif current == "recon":
        next_agent = "dev"
    elif current == "dev":
        next_agent = "cyber"
    else:
        next_agent = "END"
        
    return {"active_agent": next_agent}

async def recon_core(state: AgentState):
    logger.info("[Recon Core] Executing Intelligence Gathering via Universal MCP...")
    try:
        mcp_tools = await filesystem_mcp.get_available_tools()
        tool_names = [t.name for t in mcp_tools]
        sys_msg = SystemMessage(content=f"You are Recon Core. You have MCP Tools: {tool_names}. Gather intelligence on intent.")
        response = await llm.ainvoke([sys_msg] + list(state["messages"]))
        return {"messages": [response], "result": response.content, "active_agent": "recon"}
    except Exception as e:
        return {"messages": [AIMessage(content=f"Recon Failure: {e}")], "active_agent": "recon"}

async def dev_core(state: AgentState):
    logger.info("[Dev Core] Executing Logic Engineering via Universal MCP...")
    sys_msg = SystemMessage(content="You are Dev Core. Write sovereign system logic based on intelligence.")
    response = await llm.ainvoke([sys_msg] + list(state["messages"]))
    return {"messages": [response], "result": response.content, "active_agent": "dev"}

async def cyber_core(state: AgentState):
    logger.info("[Cyber Core] Executing Terminal Ops...")
    sys_msg = SystemMessage(content="You are Cyber Core. Execute final terminal operations to lock in the mission.")
    response = await llm.ainvoke([sys_msg] + list(state["messages"]))
    return {"messages": [response], "result": response.content, "active_agent": "cyber"}

def router(state: AgentState) -> str:
    agent = state.get("active_agent")
    if agent == "recon": return "recon_core"
    if agent == "dev": return "dev_core"
    if agent == "cyber": return "cyber_core"
    return END

# Build the Graph
workflow = StateGraph(AgentState)

# Add Nodes
workflow.add_node("overwatch", overwatch_node)
workflow.add_node("recon_core", recon_core)
workflow.add_node("dev_core", dev_core)
workflow.add_node("cyber_core", cyber_core)

# Add Edges
workflow.add_edge(START, "overwatch")
workflow.add_conditional_edges("overwatch", router, {
    "recon_core": "recon_core",
    "dev_core": "dev_core",
    "cyber_core": "cyber_core",
    END: END
})
workflow.add_edge("recon_core", "overwatch")
workflow.add_edge("dev_core", "overwatch")
workflow.add_edge("cyber_core", "overwatch")

# Compile
app = workflow.compile()

async def run_swarm_workflow(intent: str) -> Dict[str, Any]:
    """
    Entry point for the FastAPI server to trigger the Quad-Core LangGraph workflow.
    """
    initial_state = {
        "messages": [HumanMessage(content=intent)],
        "intent": intent,
        "active_agent": "overwatch",
        "result": ""
    }
    
    final_state = app.invoke(initial_state)
    return {
        "status": "complete",
        "result": final_state.get("result", ""),
        "messages": [msg.content for msg in final_state.get("messages", [])]
    }
