# Step 1: a typed state with add_messages and a custom list reducer
import operator
from typing import Annotated, TypedDict

from langchain_core.messages import HumanMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages


class Incident(TypedDict):
    messages: Annotated[list, add_messages]     # ID-based upsert: same id replaces, new id appends
    findings: Annotated[list[str], operator.add]  # reducer: concatenate lists from any node
    severity: str                                 # no reducer: last write wins


def triage(state: Incident) -> dict:
    return {"findings": ["checkout 5xx up"], "severity": "high"}


def enrich(state: Incident) -> dict:
    return {"findings": ["deploy at 14:01"], "severity": "critical"}


g = StateGraph(Incident)
g.add_node("triage", triage)
g.add_node("enrich", enrich)
g.add_edge(START, "triage")
g.add_edge("triage", "enrich")
g.add_edge("enrich", END)
app = g.compile()

if __name__ == "__main__":
    out = app.invoke({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%", id="alert-1")], "findings": [], "severity": "low"})
    print({k: v if k != "messages" else [m.content for m in v] for k, v in out.items()})
    # add_messages: the same id replaces, a new id appends
    print([m.content for m in add_messages([HumanMessage("old", id="x")], [HumanMessage("new", id="x"), HumanMessage("another", id="y")])])
