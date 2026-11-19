"""Step 10: the compiled graph behind an MCP server. Any MCP client (an IDE, another agent) can call it."""
import sqlite3

from langchain_core.messages import HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command
from mcp.server.mcpserver import MCPServer

from triage.app import build

mcp = MCPServer("incident-triage")
saver = SqliteSaver(sqlite3.connect("mcp_incidents.db", check_same_thread=False))
graph = build(saver)


def _result(out: dict) -> dict:
    if "__interrupt__" in out:
        return {"status": "waiting_for_approval", "request": out["__interrupt__"][0].value}
    return {"status": "done", "summary": out["messages"][-1].content}


@mcp.tool()
def triage_incident(service: str, thread_id: str) -> dict:
    """Investigate an alert for a service. Pauses for human approval before any rollback."""
    cfg = {"configurable": {"thread_id": thread_id}}
    return _result(graph.invoke({"messages": [HumanMessage(f"Alert: service={service} 5xx > 5%")]}, cfg))


@mcp.tool()
def decide(thread_id: str, approved: bool, reason: str = "") -> dict:
    """Approve or reject the pending destructive action for a thread."""
    cfg = {"configurable": {"thread_id": thread_id}}
    return _result(graph.invoke(Command(resume={"approved": approved, "reason": reason}), cfg))


if __name__ == "__main__":
    mcp.run("stdio")
