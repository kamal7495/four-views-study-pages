"""The assembled agent used from step 8 on: recall -> agent <-> tools, with an approval gate."""
import operator
from typing import Annotated, Literal, TypedDict

from langchain_core.messages import HumanMessage, ToolMessage
from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode
from langgraph.store.base import BaseStore
from langgraph.types import Command, interrupt

from triage.fake_llm import ScriptedSRE
from triage.tools import TOOLS, rollback_deployment

SAFE = [t for t in TOOLS if t.name != "rollback_deployment"]
model = ScriptedSRE().bind_tools(TOOLS)
NS = ("incidents", "resolutions")


class Incident(TypedDict):
    messages: Annotated[list, add_messages]
    findings: Annotated[list[str], operator.add]
    note: str


def recall(state: Incident, *, store: BaseStore) -> dict:
    query = str(state["messages"][-1].content)
    hits = store.search(NS, query=query, limit=1) if store else []
    if hits and hits[0].score and hits[0].score > 0.25:
        h = hits[0]
        return {"note": h.key, "messages": [HumanMessage(f"similar past incident {h.key}: {h.value['fix']}. service=checkout", id="memory")]}
    return {"note": ""}


def agent(state: Incident) -> Command[Literal["safe_tools", "approval_gate", "__end__"]]:
    ai = model.invoke(state["messages"])
    if not ai.tool_calls:
        return Command(update={"messages": [ai]}, goto=END)
    destructive = any(c["name"] == "rollback_deployment" for c in ai.tool_calls)
    return Command(update={"messages": [ai]}, goto="approval_gate" if destructive else "safe_tools")


def safe_tools(state: Incident) -> Command[Literal["agent"]]:
    writer = get_stream_writer()
    call = state["messages"][-1].tool_calls[0]
    writer({"progress": f"running {call['name']}({call['args']['service']})"})   # custom event
    out = ToolNode(SAFE).invoke(state)
    writer({"progress": f"{call['name']} done"})
    return Command(update=out, goto="agent")


def approval_gate(state: Incident) -> Command[Literal["agent"]]:
    call = state["messages"][-1].tool_calls[0]
    decision = interrupt({"action": call["name"], "args": call["args"]})
    result = rollback_deployment.invoke(call["args"]) if decision.get("approved") else "REJECTED: " + decision.get("reason", "")
    return Command(update={"messages": [ToolMessage(result, name=call["name"], tool_call_id=call["id"])]}, goto="agent")


def build(checkpointer=None, store=None):
    g = StateGraph(Incident)
    g.add_node("recall", recall)
    g.add_node("agent", agent)
    g.add_node("safe_tools", safe_tools)
    g.add_node("approval_gate", approval_gate)
    g.add_edge(START, "recall")
    g.add_edge("recall", "agent")
    return g.compile(checkpointer=checkpointer, store=store)
