# Step 2: a ReAct tool-calling loop: agent -> conditional edge -> ToolNode -> agent
import operator
from typing import Annotated, TypedDict

from langchain_core.messages import HumanMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition

from triage.fake_llm import ScriptedSRE
from triage.tools import CALLS, TOOLS


class Incident(TypedDict):
    messages: Annotated[list, add_messages]
    findings: Annotated[list[str], operator.add]


model = ScriptedSRE().bind_tools(TOOLS)


def agent(state: Incident) -> dict:
    return {"messages": [model.invoke(state["messages"])]}


def build(checkpointer=None):
    g = StateGraph(Incident)
    g.add_node("agent", agent)
    g.add_node("tools", ToolNode(TOOLS))
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", tools_condition)   # -> "tools" if the last AI message has tool_calls, else END
    g.add_edge("tools", "agent")                         # the cycle
    return g.compile(checkpointer=checkpointer)


if __name__ == "__main__":
    app = build()
    for step in app.stream({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%")]}, stream_mode="updates"):
        for node, upd in step.items():
            m = upd["messages"][-1]
            print(f"{node:>5} -> {m.type}: {m.tool_calls if getattr(m, 'tool_calls', None) else m.content}")
    print("side effects:", CALLS)
