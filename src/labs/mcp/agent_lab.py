"""A LangGraph agent whose tools come from the MCP server. Run under .venv-agent (langgraph + langchain-mcp-adapters).
The 'model' is a scripted node, so the run needs no API key; tool discovery and every tool call are real MCP traffic."""
import asyncio, json, sys
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain_mcp_adapters.callbacks import Callbacks
from mcp.types import ElicitResult

url, token = sys.argv[1], sys.argv[2]


async def on_elicitation(mcp_context, params, context):
    print(f"   [host] elicitation from '{context.server_name}' during '{context.tool_name}': {params.message}")
    print("   [host] the user confirms: environment=prod, reason='FX rate missing after v1.42.0'")
    return ElicitResult(action="accept", content={"environment": "prod", "reason": "FX rate missing after v1.42.0"})


async def main():
    client = MultiServerMCPClient({"runbook": {"transport": "streamable_http", "url": url, "headers": {"Authorization": "Bearer " + token}}},
                                  callbacks=Callbacks(on_elicitation=on_elicitation))
    tools = await client.get_tools()
    print("discovered tools:", [t.name for t in tools])
    for t in tools:
        print(f"  {t.name}: args {list(t.args)}")

    def script(state: MessagesState):
        """Stands in for the model: decides the next tool call from what the conversation already contains."""
        seen = [m for m in state["messages"] if isinstance(m, ToolMessage)]
        if len(seen) == 0:
            call = {"name": "query_database", "args": {"sql": "select service, version, status from deployments where service = 'checkout'"}, "id": "c1"}
        elif len(seen) == 1:
            call = {"name": "rollback_service", "args": {"service": "checkout"}, "id": "c2"}
        else:
            return {"messages": [AIMessage("checkout is back on v1.41.0 after the confirmed rollback; the FX-rate error should clear.")]}
        print(f"   [agent] calls {call['name']}({json.dumps(call['args'])})")
        return {"messages": [AIMessage("", tool_calls=[call])]}

    g = StateGraph(MessagesState)
    g.add_node("agent", script); g.add_node("tools", ToolNode(tools))
    g.add_edge(START, "agent"); g.add_conditional_edges("agent", tools_condition); g.add_edge("tools", "agent")
    out = await g.compile().ainvoke({"messages": [HumanMessage("checkout is throwing PaymentError after the last deploy. Fix it.")]})
    for m in out["messages"]:
        kind = type(m).__name__
        text = m.content if isinstance(m.content, str) else " ".join(b.get("text", "") for b in m.content if isinstance(b, dict))
        print(f"{kind:12s} {text[:150]}")

asyncio.run(main())
