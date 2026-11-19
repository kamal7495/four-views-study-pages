# Step 4: Command(update=..., goto=...) puts the state change and the routing decision in one place
import operator
from typing import Annotated, Literal, TypedDict

from langchain_core.messages import HumanMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode
from langgraph.types import Command

from triage.fake_llm import ScriptedSRE
from triage.tools import CALLS, TOOLS


class Incident(TypedDict):
    messages: Annotated[list, add_messages]
    findings: Annotated[list[str], operator.add]


model = ScriptedSRE().bind_tools(TOOLS)


def agent(state: Incident) -> Command[Literal["tools", "__end__"]]:
    ai = model.invoke(state["messages"])
    return Command(update={"messages": [ai]}, goto="tools" if ai.tool_calls else END)


def tools_node(state: Incident) -> Command[Literal["agent"]]:
    out = ToolNode(TOOLS).invoke(state)
    return Command(update=out, goto="agent")


def build(checkpointer=None, store=None):
    g = StateGraph(Incident)
    g.add_node("agent", agent)
    g.add_node("tools", tools_node)
    g.add_edge(START, "agent")                # no conditional edges: Command carries the routing
    return g.compile(checkpointer=checkpointer, store=store)


if __name__ == "__main__":
    app = build()
    out = app.invoke({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%")]})
    print(out["messages"][-1].content)
    print("side effects:", CALLS)
    print(app.get_graph().draw_mermaid().split("\n")[1:9])
