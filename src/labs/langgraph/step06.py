# Step 6: a human-approval gate with interrupt() before the destructive tool
import operator
from typing import Annotated, Literal, TypedDict

from langchain_core.messages import HumanMessage, ToolMessage
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.types import Command, interrupt

from triage.fake_llm import ScriptedSRE
from triage.tools import CALLS, TOOLS, rollback_deployment

SAFE = [t for t in TOOLS if t.name != "rollback_deployment"]
model = ScriptedSRE().bind_tools(TOOLS)
ENTRIES = {"approval_gate": 0}          # counts how many times the node body starts


class Incident(TypedDict):
    messages: Annotated[list, add_messages]
    findings: Annotated[list[str], operator.add]


def agent(state: Incident) -> Command[Literal["safe_tools", "approval_gate", "__end__"]]:
    ai = model.invoke(state["messages"])
    if not ai.tool_calls:
        return Command(update={"messages": [ai]}, goto=END)
    destructive = any(c["name"] == "rollback_deployment" for c in ai.tool_calls)
    return Command(update={"messages": [ai]}, goto="approval_gate" if destructive else "safe_tools")


def safe_tools(state: Incident) -> Command[Literal["agent"]]:
    from langgraph.prebuilt import ToolNode
    return Command(update=ToolNode(SAFE).invoke(state), goto="agent")


def approval_gate(state: Incident) -> Command[Literal["agent"]]:
    ENTRIES["approval_gate"] += 1
    call = state["messages"][-1].tool_calls[0]
    print(f"   [approval_gate body starts, entry #{ENTRIES['approval_gate']}]")
    # Everything above this line runs again on resume, so it must be free of side effects.
    decision = interrupt({"action": call["name"], "args": call["args"], "why": "destructive: changes production"})
    if decision.get("approved"):
        result = rollback_deployment.invoke(call["args"])
    else:
        result = "REJECTED by human: " + decision.get("reason", "no reason given")
    return Command(update={"messages": [ToolMessage(result, name=call["name"], tool_call_id=call["id"])]}, goto="agent")


def build(checkpointer=None, store=None):
    g = StateGraph(Incident)
    g.add_node("agent", agent)
    g.add_node("safe_tools", safe_tools)
    g.add_node("approval_gate", approval_gate)
    g.add_edge(START, "agent")
    return g.compile(checkpointer=checkpointer, store=store)


if __name__ == "__main__":
    cfg = {"configurable": {"thread_id": "INC-4022"}}
    with SqliteSaver.from_conn_string(":memory:") as saver:
        app = build(saver)
        out = app.invoke({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%")]}, cfg)
        print("paused:", out["__interrupt__"][0].value)
        print("next node:", app.get_state(cfg).next, "| side effects so far:", CALLS)
        out = app.invoke(Command(resume={"approved": True}), cfg)      # hours later, possibly another process
        print("final:", out["messages"][-1].content)
        print("side effects:", CALLS, "| gate body entered", ENTRIES["approval_gate"], "times")
