# Step 3: fan out one worker per service with Send, merge the results with a reducer
import operator
from typing import Annotated, TypedDict

from langchain_core.messages import HumanMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.types import Send

from triage.tools import query_logs, query_metrics


class Incident(TypedDict):
    messages: Annotated[list, add_messages]
    services: list[str]
    findings: Annotated[list[str], operator.add]     # without this reducer, parallel branches raise InvalidUpdateError


class Probe(TypedDict):
    service: str


def fan_out(state: Incident) -> list[Send]:
    services = state["services"]
    return [Send("probe", {"service": s}) for s in services]   # one branch per service, decided at run time


def probe(p: Probe) -> dict:
    logs = query_logs.invoke({"service": p["service"]})
    metrics = query_metrics.invoke({"service": p["service"]})
    return {"findings": [f"{logs.split(',')[0]} | {metrics.split(',')[0]}"]}


def summarize(state: Incident) -> dict:
    return {"messages": [HumanMessage(f"{len(state['findings'])} services probed", id="summary")]}


g = StateGraph(Incident)
g.add_node("probe", probe)
g.add_node("summarize", summarize)
g.add_conditional_edges(START, fan_out, ["probe"])
g.add_edge("probe", "summarize")
g.add_edge("summarize", END)
app = g.compile()

if __name__ == "__main__":
    out = app.invoke({"messages": [], "services": ["checkout", "payments", "search"], "findings": []})
    for f in sorted(out["findings"]):
        print(f)
    print(out["messages"][-1].content)
