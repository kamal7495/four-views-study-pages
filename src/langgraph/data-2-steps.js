/* ---------- BUILD data ---------- */
var STEPS=[
{title:`A typed state with add_messages and a list reducer`,
 what:`Build an incident-triage agent for an on-call team. Start with the state, because everything else reads and writes it. The project is in [[src/labs/langgraph]]; it needs Python 3.10+ and runs offline with a scripted chat model, so every output below is repeatable without an API key.`,
 files:[{name:`setup.sh`,lang:`sh`,code:`uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python langgraph langgraph-checkpoint-sqlite langgraph-checkpoint-postgres langchain-core mcp
.venv/bin/python -c "import importlib.metadata as m; print(m.version('langgraph'))"`},
  {name:`step01.py`,lang:`py`,code:`# Step 1: a typed state with add_messages and a custom list reducer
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
    print([m.content for m in add_messages([HumanMessage("old", id="x")], [HumanMessage("new", id="x"), HumanMessage("another", id="y")])])`}],
 hood:`Each key is a channel. [[messages]] uses the [[add_messages]] reducer, [[findings]] uses [[operator.add]], and [[severity]] has none, so the last write wins: [[enrich]] overwrote [[high]] with [[critical]]. The second printed line shows the upsert rule: a message with an existing id replaces it, a new id appends.`,
 run:{cmd:`$ .venv/bin/python step01.py
{'messages': ['Alert: service=checkout 5xx > 5%'], 'findings': ['checkout 5xx up', 'deploy at 14:01'], 'severity': 'critical'}
['new', 'another']`}},

{title:`A ReAct loop: agent, conditional edge, ToolNode`,
 what:`Add the loop. The agent node calls the model; [[tools_condition]] routes to [[ToolNode]] when the reply contains tool calls and to [[END]] when it does not; tools route back to the agent. The three tools are fakes: [[query_logs]], [[query_metrics]] and a destructive [[rollback_deployment]] that records every real side effect.`,
 files:[{name:`step02.py`,lang:`py`,code:`# Step 2: a ReAct tool-calling loop: agent -> conditional edge -> ToolNode -> agent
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
    print("side effects:", CALLS)`},
  {name:`triage/tools.py`,lang:`py`,code:`"""Fake infrastructure: log search, metrics, runbook, and one destructive action."""
from langchain_core.tools import tool

DEPLOYS = {"checkout": "v2.32.0", "payments": "v5.4.1", "search": "v1.9.9"}
LOGS = {
    "checkout": "412x 'NullPointerException at OrderMapper.map', first seen 14:02, deploy v2.32.0 at 14:01",
    "payments": "9x 'SocketTimeout calling card-gateway', first seen 13:20, no deploy since 09:15",
    "search": "2x 'slow query: products by tag', no errors above baseline",
}
METRICS = {
    "checkout": "error_rate 0.19 (baseline 0.004), p99 2.1s (baseline 0.3s), last deploy 14:01 -> deploy suspected",
    "payments": "error_rate 0.006 (baseline 0.005), p99 0.4s (baseline 0.4s), last deploy 09:15 -> normal",
    "search": "error_rate 0.001 (baseline 0.001), p99 0.2s (baseline 0.2s), last deploy 3 days ago -> normal",
}
CALLS: list[str] = []   # every real side effect lands here so the lab can count them


@tool
def query_logs(service: str) -> str:
    """Return the most frequent error lines for a service."""
    return f"{service}: {LOGS.get(service, 'no data')}"


@tool
def query_metrics(service: str) -> str:
    """Return error rate and latency for a service."""
    return f"{service}: {METRICS.get(service, 'no data')}"


@tool
def rollback_deployment(service: str, version: str) -> str:
    """Roll a service back to a previous version. DESTRUCTIVE: changes production."""
    CALLS.append(f"rollback {service}->{version}")
    return f"rolled back {service} to {version}"


TOOLS = [query_logs, query_metrics, rollback_deployment]`}],
 hood:`Each pass through agent then tools is two super-steps. The loop ended because the final model message had no tool calls. Note the last line: the rollback ran with no human involved. Step 6 fixes that.`,
 run:{cmd:`$ .venv/bin/python step02.py
agent -> ai: [{'name': 'query_logs', 'args': {'service': 'checkout'}, 'id': 'call_1', 'type': 'tool_call'}]
tools -> tool: checkout: 412x 'NullPointerException at OrderMapper.map', first seen 14:02, deploy v2.32.0 at 14:01
agent -> ai: [{'name': 'query_metrics', 'args': {'service': 'checkout'}, 'id': 'call_2', 'type': 'tool_call'}]
tools -> tool: checkout: error_rate 0.19 (baseline 0.004), p99 2.1s (baseline 0.3s), last deploy 14:01 -> deploy suspected
agent -> ai: [{'name': 'rollback_deployment', 'args': {'service': 'checkout', 'version': 'v2.31.0'}, 'id': 'call_3', 'type': 'tool_call'}]
tools -> tool: rolled back checkout to v2.31.0
agent -> ai: Rolled checkout back to v2.31.0. Error rate is recovering; keep watching for 15 minutes.
side effects: ['rollback checkout->v2.31.0']`}},

{title:`Parallel fan-out with Send`,
 what:`Probe several services at once. A routing function returns one [[Send("probe", {"service": s})]] per service, so the number of branches is decided by the data. The branches write [[findings]], which has an [[operator.add]] reducer.`,
 files:[{name:`step03.py`,lang:`py`,code:`# Step 3: fan out one worker per service with Send, merge the results with a reducer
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
    print(out["messages"][-1].content)`}],
 hood:`All three [[probe]] copies run in the same super-step and see the same state snapshot; the reducer then combines their updates before [[summarize]] runs. Without the reducer on [[findings]] the same run fails with [[InvalidUpdateError: At key 'findings': Can receive only one value per step]].`,
 run:{cmd:`$ .venv/bin/python step03.py
checkout: 412x 'NullPointerException at OrderMapper.map' | checkout: error_rate 0.19 (baseline 0.004)
payments: 9x 'SocketTimeout calling card-gateway' | payments: error_rate 0.006 (baseline 0.005)
search: 2x 'slow query: products by tag' | search: error_rate 0.001 (baseline 0.001)
3 services probed`}},

{title:`Route with Command(update=..., goto=...)`,
 what:`Refactor the loop so each node returns its update and its next destination together. The conditional edge and its router function disappear.`,
 files:[{name:`step04.py`,lang:`py`,code:`# Step 4: Command(update=..., goto=...) puts the state change and the routing decision in one place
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
    print(app.get_graph().draw_mermaid().split("\\n")[1:9])`}],
 hood:`The [[Literal]] return annotation declares the possible destinations, so the graph can still be drawn (the mermaid fragment shows [[agent]] and [[tools]]). Only [[START]] needs an ordinary edge. The behaviour is identical to step 2; the routing now lives beside the data that justifies it.`,
 run:{cmd:`$ .venv/bin/python step04.py
Rolled checkout back to v2.31.0. Error rate is recovering; keep watching for 15 minutes.
side effects: ['rollback checkout->v2.31.0']`}},

{title:`Durable state with a checkpointer`,
 what:`Compile with a checkpointer and give each incident a [[thread_id]]. The lab uses [[SqliteSaver]] so it runs anywhere; production uses [[PostgresSaver]] with the same API. A second, separate process reads the thread and continues it.`,
 files:[{name:`step05.py`,lang:`py`,code:`# Step 5: durable state with a checkpointer. SQLite here; PostgresSaver is the production swap.
import sys

from langchain_core.messages import HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver

from step04 import build

DB = "incidents.db"
config = {"configurable": {"thread_id": "INC-4021"}}

if __name__ == "__main__":
    with SqliteSaver.from_conn_string(DB) as saver:
        app = build(checkpointer=saver)
        if sys.argv[1] == "run":
            app.invoke({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%")]}, config)
            print("process 1 finished")
        else:   # a brand-new process reads the same thread
            snap = app.get_state(config)
            print("process 2 sees", len(snap.values["messages"]), "messages; next =", snap.next)
            print("last:", snap.values["messages"][-1].content)
            app.invoke({"messages": [HumanMessage("Any update?")]}, config)
            print("after follow-up:", len(app.get_state(config).values["messages"]), "messages")`},
  {name:`production swap (PostgresSaver, not run in this lab)`,lang:`py`,code:`from langgraph.checkpoint.postgres import PostgresSaver

DB_URI = "postgresql://triage:***@db.internal:5432/triage?sslmode=require"
with PostgresSaver.from_conn_string(DB_URI) as saver:
    saver.setup()                     # run once: creates the checkpoint tables
    app = build(checkpointer=saver)
    app.invoke(inputs, {"configurable": {"thread_id": "INC-4021"}})`}],
 hood:`A checkpoint is written after every super-step, so an eight-message conversation exists as ten stored snapshots. The second process rebuilt the graph from code and found the state in the database; only the thread id tied them together. The Postgres version was not run here (no Postgres on the lab machine); the checkpointer interface is the same.`,
 run:{cmd:`$ .venv/bin/python step05.py run
process 1 finished
$ .venv/bin/python step05.py read
process 2 sees 8 messages; next = ()
last: Rolled checkout back to v2.31.0. Error rate is recovering; keep watching for 15 minutes.
after follow-up: 16 messages`}},

{title:`An approval gate with interrupt()`,
 what:`Send the destructive tool through a dedicated node that calls [[interrupt()]] first. The agent routes to it whenever a tool call is [[rollback_deployment]]. The first [[invoke]] returns the approval request; a later [[Command(resume=...)]] continues.`,
 files:[{name:`step06.py`,lang:`py`,code:`# Step 6: a human-approval gate with interrupt() before the destructive tool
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
        print("side effects:", CALLS, "| gate body entered", ENTRIES["approval_gate"], "times")`}],
 hood:`Read the counter: the gate's body started twice for one approval. On resume LangGraph re-runs the node from its first line, and [[interrupt()]] now returns the human's answer instead of pausing. The rollback sits after the interrupt, so it ran once; a refund or an email placed before it would have run twice.`,
 run:{cmd:`$ .venv/bin/python step06.py
   [approval_gate body starts, entry #1]
paused: {'action': 'rollback_deployment', 'args': {'service': 'checkout', 'version': 'v2.31.0'}, 'why': 'destructive: changes production'}
next node: ('approval_gate',) | side effects so far: []
   [approval_gate body starts, entry #2]
final: Rolled checkout back to v2.31.0. Error rate is recovering; keep watching for 15 minutes.
side effects: ['rollback checkout->v2.31.0'] | gate body entered 2 times`}},

{title:`Long-term memory with a Store`,
 what:`Remember how earlier incidents were fixed, across threads. An [[InMemoryStore]] with an embedding index holds resolutions under the namespace [[("incidents", "resolutions")]]; [[search(query=...)]] returns the closest. The lab uses a small deterministic bag-of-words embedding so it needs no API key; use a real embedding model in production.`,
 files:[{name:`step07.py`,lang:`py`,code:`# Step 7: cross-thread long-term memory with a Store (semantic search over past incidents)
import hashlib
import math

from langchain_core.messages import HumanMessage
from langgraph.store.memory import InMemoryStore

DIMS = 64


def embed(texts: list[str]) -> list[list[float]]:
    """A tiny deterministic bag-of-words embedding so the lab needs no API key."""
    out = []
    for t in texts:
        v = [0.0] * DIMS
        for w in t.lower().replace(",", " ").replace(".", " ").split():
            v[int(hashlib.md5(w.encode()).hexdigest(), 16) % DIMS] += 1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        out.append([x / n for x in v])
    return out


store = InMemoryStore(index={"embed": embed, "dims": DIMS})
NS = ("incidents", "resolutions")

if __name__ == "__main__":
    store.put(NS, "INC-3310", {"summary": "checkout 5xx after deploy, NullPointerException in OrderMapper", "fix": "rollback checkout to previous version"})
    store.put(NS, "INC-3188", {"summary": "search latency spike from cache eviction storm", "fix": "restart cache nodes one at a time"})
    store.put(NS, "INC-2954", {"summary": "payments timeouts caused by exhausted DB connection pool", "fix": "raise pool size, add statement timeout"})
    for hit in store.search(NS, query="checkout errors started right after a deployment", limit=2):
        print(f"{hit.key}  score={hit.score:.2f}  fix: {hit.value['fix']}")
    # a node would do exactly this: def recall(state, *, store): store.search(NS, query=...)
    # and, after a resolved incident: store.put(NS, key, {...})
    print("namespace is shared across thread_ids:", [k for k in (i.key for i in store.search(NS, limit=10))])`},
  {name:`triage/app.py (recall node, abridged)`,lang:`py`,code:`"""The assembled agent used from step 8 on: recall -> agent <-> tools, with an approval gate."""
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
    return g.compile(checkpointer=checkpointer, store=store)`}],
 hood:`The store is passed to [[compile(store=...)]] and injected into nodes that declare a [[store]] argument. It is separate from the checkpointer: the checkpointer saves one thread; the store is shared by all threads. The score is cosine similarity of the toy embeddings, so only the order of results is meaningful.`,
 run:{cmd:`$ .venv/bin/python step07.py
INC-3310  score=0.30  fix: rollback checkout to previous version
INC-3188  score=0.23  fix: restart cache nodes one at a time
namespace is shared across thread_ids: ['INC-3310', 'INC-3188', 'INC-2954']`}},

{title:`Stream tokens, updates and custom events`,
 what:`Run the assembled agent with [[stream_mode=["updates", "messages", "custom"]]]. [[updates]] shows which node finished, [[custom]] carries progress events written with [[get_stream_writer()]], and [[messages]] delivers the final answer token by token. The run pauses at the gate, then a second stream resumes it.`,
 files:[{name:`step08.py`,lang:`py`,code:`# Step 8: stream tokens, state updates and custom progress events together
from langchain_core.messages import HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command

from step07 import NS, store
from triage.app import build

if __name__ == "__main__":
    store.put(NS, "INC-3310", {"summary": "checkout 5xx after deploy, NullPointerException in OrderMapper", "fix": "rollback checkout to previous version"})
    cfg = {"configurable": {"thread_id": "INC-4023"}}
    with SqliteSaver.from_conn_string(":memory:") as saver:
        app = build(saver, store)
        inputs = {"messages": [HumanMessage("checkout errors started right after a deployment. service=checkout")]}
        tokens = []

        def show(stream):
            for mode, chunk in stream:
                if mode == "custom":
                    print("custom  :", chunk)
                elif mode == "updates":
                    for node in chunk:
                        if node != "__interrupt__":
                            print("updates :", node)
                        else:
                            print("updates : __interrupt__ ->", chunk[node][0].value["action"])
                elif mode == "messages":
                    msg, meta = chunk
                    if msg.type == "AIMessageChunk" and msg.content:
                        tokens.append(msg.content)

        show(app.stream(inputs, cfg, stream_mode=["updates", "messages", "custom"]))
        show(app.stream(Command(resume={"approved": True}), cfg, stream_mode=["updates", "messages", "custom"]))
        print("tokens  :", tokens[:6], "...", len(tokens), "chunks ->", "".join(tokens))`}],
 hood:`Tokens come from the chat model's streaming path, not from the node returning. The 18 chunks joined to the full sentence. The memory recall at the start changed the answer: it began with the matching past incident.`,
 run:{cmd:`$ .venv/bin/python step08.py
updates : recall
updates : agent
custom  : {'progress': 'running query_logs(checkout)'}
custom  : {'progress': 'query_logs done'}
updates : safe_tools
updates : agent
custom  : {'progress': 'running query_metrics(checkout)'}
custom  : {'progress': 'query_metrics done'}
updates : safe_tools
updates : agent
updates : __interrupt__ -> rollback_deployment
updates : approval_gate
updates : agent
tokens  : ['Same ', 'pattern ', 'as ', 'INC-3310. ', 'Rolled ', 'checkout '] ... 18 chunks -> Same pattern as INC-3310. Rolled checkout back to v2.31.0. Error rate is recovering; keep watching for 15 minutes.`}},

{title:`Time travel: patch a checkpoint and replay`,
 what:`Look at the thread's history, find the checkpoint just before the approval gate, replace the pending tool call with a different version, and run again from there. The original branch is unchanged.`,
 files:[{name:`step09.py`,lang:`py`,code:`# Step 9: time travel. Find an old checkpoint, patch state, fork, replay.
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command

from triage.app import build
from triage.tools import CALLS

if __name__ == "__main__":
    cfg = {"configurable": {"thread_id": "INC-4024"}}
    with SqliteSaver.from_conn_string(":memory:") as saver:
        app = build(saver)
        app.invoke({"messages": [HumanMessage("Alert: service=checkout 5xx > 5%")]}, cfg)
        app.invoke(Command(resume={"approved": True}), cfg)
        print("original run side effects:", CALLS)

        print("\\nhistory (newest first):")
        history = list(app.get_state_history(cfg))
        for s in history:
            print(f"  step {s.metadata['step']:>2}  next={str(s.next):<18} checkpoint_id={s.config['configurable']['checkpoint_id'][:12]}...")

        # the checkpoint just before the approval gate ran
        before_gate = next(s for s in history if s.next == ("approval_gate",))
        ai = before_gate.values["messages"][-1]
        patched = AIMessage(content="", id=ai.id, tool_calls=[{**ai.tool_calls[0], "args": {"service": "checkout", "version": "v2.30.0"}}])
        fork = app.update_state(before_gate.config, {"messages": [patched]})       # same message id -> replaces it, new checkpoint
        print("\\nforked checkpoint:", fork["configurable"]["checkpoint_id"][:12] + "...", "| parent kept intact")

        print("fork.next after update_state:", app.get_state(fork).next, "(update_state follows static edges, not Command.goto)")
        out = app.invoke(Command(goto="approval_gate"), fork)   # replay from the fork: the gate asks again
        print("replay paused:", out["__interrupt__"][0].value["args"])
        out = app.invoke(Command(resume={"approved": True}), cfg)   # the thread's latest checkpoint is now the fork
        print("replay final:", out["messages"][-1].content)
        print("all side effects:", CALLS)`}],
 hood:`Patching with [[update_state]] and the same message id replaced the tool call because [[add_messages]] upserts by id. The new checkpoint showed [[next = ()]]: [[update_state]] follows static edges, and this graph routes with [[Command]], so the replay needed an explicit [[Command(goto="approval_gate")]]. The final line shows the audit trail: two rollbacks, one per branch.`,
 run:{cmd:`$ .venv/bin/python step09.py
original run side effects: ['rollback checkout->v2.31.0']

history (newest first):
  step  8  next=()                 checkpoint_id=1f1e43d7-c43...
  step  7  next=('agent',)         checkpoint_id=1f1e43d7-c43...
  step  6  next=('approval_gate',) checkpoint_id=1f1e43d7-c43...
  step  5  next=('agent',)         checkpoint_id=1f1e43d7-c43...
  step  4  next=('safe_tools',)    checkpoint_id=1f1e43d7-c43...
  step  3  next=('agent',)         checkpoint_id=1f1e43d7-c43...
  step  2  next=('safe_tools',)    checkpoint_id=1f1e43d7-c43...
  step  1  next=('agent',)         checkpoint_id=1f1e43d7-c43...
  step  0  next=('recall',)        checkpoint_id=1f1e43d7-c43...
  step -1  next=('__start__',)     checkpoint_id=1f1e43d7-c43...

forked checkpoint: 1f1e43d7-c44... | parent kept intact
fork.next after update_state: () (update_state follows static edges, not Command.goto)
replay paused: {'service': 'checkout', 'version': 'v2.30.0'}
replay final: Rolled checkout back to v2.30.0. Error rate is recovering; keep watching for 15 minutes.
all side effects: ['rollback checkout->v2.31.0', 'rollback checkout->v2.30.0']`}},

{title:`Expose the graph: MCP server and Agent Server config`,
 what:`Let other tools call the agent. An MCP server wraps the compiled graph in two tools: [[triage_incident]] and [[decide]]. A client calls the first, receives "waiting_for_approval", and calls the second to approve. For a managed deployment, [[langgraph.json]] points LangSmith Agent Server at the graph.`,
 files:[{name:`mcp_server.py`,lang:`py`,code:`"""Step 10: the compiled graph behind an MCP server. Any MCP client (an IDE, another agent) can call it."""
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
    mcp.run("stdio")`},
  {name:`mcp_client.py`,lang:`py`,code:`import asyncio
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main() -> None:
    params = StdioServerParameters(command=sys.executable, args=["mcp_server.py"])
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = await session.list_tools()
            print("tools:", [t.name for t in tools.tools])
            r = await session.call_tool("triage_incident", {"service": "checkout", "thread_id": "INC-4025"})
            print("call 1:", r.structured_content or r.content[0].text)
            r = await session.call_tool("decide", {"thread_id": "INC-4025", "approved": True})
            print("call 2:", r.structured_content or r.content[0].text)


asyncio.run(main())`},
  {name:`langgraph.json`,lang:`json`,code:`{
  "dependencies": ["."],
  "graphs": { "triage": "./triage/app.py:graph" },
  "env": ".env"
}`}],
 hood:`The pause survives because the checkpointer, not the server process, holds the thread. The second tool call could come from another client or after a restart. The MCP run is real (mcp 2.x, stdio transport). The Agent Server was not started in this lab; its config is shown as the deployment path, and a deployed Agent Server also exposes each graph over MCP.`,
 run:{cmd:`$ .venv/bin/python mcp_client.py
tools: ['triage_incident', 'decide']
call 1: {
  "status": "waiting_for_approval",
  "request": {
    "action": "rollback_deployment",
    "args": {
      "service": "checkout",
      "version": "v2.31.0"
    }
  }
}
call 2: {
  "status": "done",
  "summary": "Rolled checkout back to v2.31.0. Error rate is recovering; keep watching for 15 minutes."
}`}}
];
