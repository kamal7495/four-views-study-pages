/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'graph',short:'Graph',title:`Why a cyclic state machine`,
 body:[
  `A chain runs steps in a line: input, step, step, output. An agent needs loops (call a tool, look at the result, decide again), branches and pauses. [[LangGraph]] models that as a [[StateGraph]]: nodes are functions that read shared state and return updates, edges say what runs next. [[START]] and [[END]] are the entry and exit; [[.compile()]] checks the wiring and returns a runnable you can [[invoke]], [[stream]] or pause.`,
  `The loop is the point. A fixed pipeline cannot say "keep calling tools until the model stops asking". A graph can, and because every step passes through shared state the runtime can save it, show it and resume it. Control flow becomes data you can inspect instead of a stack you cannot.`],
 analogy:`A workflow engine such as a BPMN process or a Kubernetes controller loop: explicit states, explicit transitions, and a durable record of where the instance is.`,
 codes:[
  {file:'Instead of: a hand-written loop with hidden state',lang:'py',code:`while True:
    ai = model.invoke(messages)
    if not ai.tool_calls:
        break
    messages += [ai, run_tools(ai)]      # state lives in local variables, lost on a crash`},
  {file:'Try: the loop as a graph',lang:'py',code:`g = StateGraph(State)
g.add_node("agent", agent)
g.add_node("tools", ToolNode(TOOLS))
g.add_edge(START, "agent")
g.add_conditional_edges("agent", tools_condition)   # "tools" or END
g.add_edge("tools", "agent")                          # the cycle
app = g.compile()`}],
 say:`I use a graph when the control flow loops, branches or pauses, because then the state is explicit and the runtime can persist and resume it.`},

{id:'state',short:'State',title:`State schemas and reducers`,
 body:[
  `State is the one shared object nodes read and update. Define it as a [[TypedDict]] (cheap, no runtime checks) or a Pydantic [[BaseModel]] (validated: in the lab a node that returned a string for an int field raised [[ValidationError]]). A node returns a partial dict; LangGraph merges it into state.`,
  `How it merges is decided per key by a [[reducer]]. With no reducer the new value replaces the old one, so two nodes writing the same list leave only the last writer's items. With [[Annotated[list, operator.add]]] updates are concatenated. Reducers also make parallel branches safe: two branches writing one key in the same step need one, or the run fails with [[InvalidUpdateError]].`],
 analogy:`Think of a reducer as the merge function of a CRDT or an event-sourcing fold: every writer proposes a change, and the reducer is the single rule that combines them.`,
 codes:[
  {file:'Instead of: no reducer, the second write wins',lang:'py',code:`class State(TypedDict):
    notes: list[str]

# a returns {"notes": ["from a"]}, b returns {"notes": ["from b"]}
# result: {'notes': ['from b']}      <- a's note is gone, no error`},
  {file:'Try: say how updates combine',lang:'py',code:`import operator
from typing import Annotated

class State(TypedDict):
    notes: Annotated[list[str], operator.add]   # a + b -> ['from a', 'from b']`}],
 say:`Every key written by more than one node gets an explicit reducer; the default is overwrite, and it fails silently.`},

{id:'messages',short:'Messages',title:`MessagesState and add_messages`,
 body:[
  `Chat history is the most common state, so LangGraph ships [[MessagesState]] and the [[add_messages]] reducer. It is not a plain append. Each message has an [[id]]; a new message with an id already in the list replaces that message, a new id appends, and a [[RemoveMessage(id=...)]] deletes one.`,
  `That ID-based upsert is what lets a node correct or trim history without rewriting the list, and what lets a human edit a past message when you fork a run. Messages without an id get one assigned. The lab showed it directly: adding [[x: "new"]] and [[y: "another"]] to a list holding [[x: "old"]] returned [new, another].`],
 analogy:`An upsert in a key-value store: write by key, and the same key overwrites while a new key inserts.`,
 codes:[
  {file:'Instead of: appending by hand, duplicates on retry',lang:'py',code:`def agent(state):
    state["messages"].append(model.invoke(state["messages"]))   # mutates input, no ids
    return state`},
  {file:'Try: return only the new message',lang:'py',code:`from langgraph.graph import MessagesState

def agent(state: MessagesState):
    return {"messages": [model.invoke(state["messages"])]}   # add_messages merges by id

# trim old history without touching the rest
return {"messages": [RemoveMessage(id=m.id) for m in state["messages"][:-6]]}`}],
 say:`add_messages upserts by message id, which is why I can edit or delete a message by sending one with the same id.`},

{id:'nodes',short:'Nodes & edges',title:`Nodes, edges and routing`,
 body:[
  `A node is a plain function (sync or [[async def]]) from state to a partial update. Keep nodes close to pure: read state, call a model or tool, return changes. [[add_node]] takes a [[retry_policy]] (retry on chosen exceptions with backoff), a [[timeout]], a [[cache_policy]] and an [[error_handler]], so resilience is configured on the graph rather than coded in each node. In the lab a node that failed twice with [[ConnectionError]] succeeded on its third attempt under [[RetryPolicy(max_attempts=3)]].`,
  `Edges decide what runs next. [[add_edge]] is unconditional. [[add_conditional_edges]] calls a routing function that returns a node name (or a list of names to run in parallel); give it the possible destinations so the graph can be drawn and validated. Every conditional loop needs an exit, or the run stops at the recursion limit (25 super-steps by default) with [[GraphRecursionError]].`],
 analogy:`Nodes are request handlers and edges are the router table; a retry policy is the circuit-breaker and retry configuration you would otherwise scatter through the handlers.`,
 codes:[
  {file:'Instead of: retry loops inside every node',lang:'py',code:`def call_api(state):
    for attempt in range(3):
        try:
            return {"data": client.get(state["url"])}
        except ConnectionError:
            time.sleep(2 ** attempt)`},
  {file:'Try: policy on the node, explicit exit on the loop',lang:'py',code:`from langgraph.types import RetryPolicy

g.add_node("call_api", call_api,
           retry_policy=RetryPolicy(max_attempts=3, retry_on=ConnectionError),
           timeout=10)
g.add_conditional_edges("agent", route, ["tools", END])   # route() must be able to return END`}],
 say:`I put retries and timeouts on the node, and I check that every cycle has a reachable exit before I ship it.`},

{id:'command',short:'Command',title:`Command: update and route in one return`,
 body:[
  `A conditional edge decides where to go from state that a node already wrote. [[Command(update=..., goto=...)]] lets the node do both at once: write its result and name the next node. The routing logic sits next to the data that justifies it, and you drop a separate router function.`,
  `[[Command]] also crosses graph boundaries. Inside a subgraph, [[Command(graph=Command.PARENT, goto="supervisor", update={...})]] jumps to a node in the parent graph, which is how a worker hands control back. Declare the possible targets (a [[Literal]] return type or [[destinations=]]) so tools can draw the graph. One catch from the lab: [[update_state]] follows static edges, not [[Command.goto]], so a node routed by Command has no outgoing edge for it to follow.`],
 analogy:`It is a transaction that returns both the write and the next-step instruction, instead of a write followed by a separate routing lookup.`,
 codes:[
  {file:'Instead of: write state, then route in another function',lang:'py',code:`def agent(state):
    ai = model.invoke(state["messages"])
    return {"messages": [ai]}

def route(state):
    return "tools" if state["messages"][-1].tool_calls else END

g.add_conditional_edges("agent", route)`},
  {file:'Try: one return value',lang:'py',code:`def agent(state) -> Command[Literal["tools", "__end__"]]:
    ai = model.invoke(state["messages"])
    return Command(update={"messages": [ai]}, goto="tools" if ai.tool_calls else END)

# from inside a subgraph worker, back to the parent graph
return Command(graph=Command.PARENT, goto="supervisor", update={"done": True})`}],
 say:`Command puts the state change and the routing decision in one place, and Command.PARENT is how a subgraph hands control back to its parent.`},

{id:'send',short:'Send',title:`Fan-out and map-reduce with Send`,
 body:[
  `When the number of parallel branches is only known at run time (one per service, per document, per search result) you cannot draw the edges in advance. A routing function returns a list of [[Send("node", payload)]]; each one starts a copy of that node with its own private input. All the copies run in the same super-step.`,
  `Their results come back through reducers, which is the "reduce". The state key they write must have one, such as [[operator.add]]; without it the run fails with "Can receive only one value per step". The payload is the worker's input only, so it can differ from the graph state. In the lab, three services were probed in parallel and their findings merged into one list.`],
 analogy:`MapReduce or a thread pool with a collector: Send is the submit, the reducer is the combine step.`,
 codes:[
  {file:'Instead of: a fixed set of branches',lang:'py',code:`g.add_edge("plan", "probe_checkout")
g.add_edge("plan", "probe_payments")      # adding a service means editing the graph`},
  {file:'Try: one branch per item, decided at run time',lang:'py',code:`def fan_out(state) -> list[Send]:
    services = state["services"]
    return [Send("probe", {"service": s}) for s in services]

class State(TypedDict):
    services: list[str]
    findings: Annotated[list[str], operator.add]    # the reduce step

g.add_conditional_edges(START, fan_out, ["probe"])`}],
 say:`Send gives me a data-driven fan-out, and a reducer on the target key is what makes the merge safe.`},

{id:'checkpoint',short:'Checkpoints',title:`Checkpointers and super-steps`,
 body:[
  `A run executes in super-steps: all nodes that are ready run (in parallel), their updates are applied through the reducers, and then the runtime writes a checkpoint of the whole state. Pass a [[checkpointer]] to [[compile]] ([[InMemorySaver]] for tests, [[SqliteSaver]] locally, [[PostgresSaver]] in production) and every super-step is saved under a [[thread_id]].`,
  `The thread is the conversation or case; call [[invoke]] with the same [[thread_id]] and the graph continues from the saved state, even in a new process. The lab ran a graph in one process and read the same thread in another: 8 messages were there. A checkpointer is required for [[interrupt]], [[get_state]] and time travel; without one [[get_state]] raises "No checkpointer set". [[Durability]] ([[sync]], [[async]], [[exit]]) trades write safety for speed.`],
 analogy:`A database write-ahead log plus snapshots: each super-step is a commit, and the thread id is the primary key of the saved instance.`,
 codes:[
  {file:'Instead of: state in process memory',lang:'py',code:`app = g.compile()
app.invoke(inputs)          # a restart loses everything; two requests cannot share a conversation`},
  {file:'Try: a checkpointer and a thread id',lang:'py',code:`from langgraph.checkpoint.postgres import PostgresSaver

with PostgresSaver.from_conn_string(DB_URI) as saver:
    saver.setup()                                    # creates the tables once
    app = g.compile(checkpointer=saver)
    cfg = {"configurable": {"thread_id": "INC-4021"}}
    app.invoke(inputs, cfg)
    app.get_state(cfg).values                        # readable from any process`}],
 say:`A checkpoint is written at every super-step boundary, keyed by thread_id, which is what makes pause, resume and replay possible.`},

{id:'memory',short:'Memory',title:`Short-term thread state vs long-term Store`,
 body:[
  `The checkpointer remembers one thread: the messages and fields of one conversation. It cannot answer "what did we do the last time checkout broke?" because that was another thread. A [[Store]] ([[InMemoryStore]], [[PostgresStore]]) holds data shared across threads, organised by namespace tuples such as [[("incidents", "resolutions")]], with [[put]], [[get]] and [[search]].`,
  `Give the store an embedding index and [[search(query=...)]] does semantic retrieval. Nodes receive the store as an argument ([[def recall(state, *, store)]]). In the lab a query about "checkout errors right after a deployment" found the earlier checkout incident first, and the agent's answer reused its fix.`],
 analogy:`The checkpointer is session storage; the Store is the application database that outlives every session.`,
 codes:[
  {file:'Instead of: stuffing every past case into the prompt',lang:'py',code:`messages = [SystemMessage("Past incidents:\\n" + all_incidents_text)] + messages   # grows without limit`},
  {file:'Try: retrieve only what is relevant, from the store',lang:'py',code:`store = InMemoryStore(index={"embed": embed_fn, "dims": 64})
store.put(("incidents", "resolutions"), "INC-3310", {"fix": "rollback checkout"})

def recall(state, *, store: BaseStore):
    hits = store.search(("incidents", "resolutions"), query=state["messages"][-1].content, limit=1)
    ...

app = g.compile(checkpointer=saver, store=store)`}],
 say:`The checkpointer is memory for one thread; the Store is memory across threads, and the two are different tools.`},

{id:'timetravel',short:'Time travel',title:`Time travel: history, patch, fork`,
 body:[
  `Because every super-step is a checkpoint, a thread has a history. [[get_state_history(config)]] lists the snapshots, newest first, each with its [[next]] nodes and a [[checkpoint_id]]. Address one by adding its [[checkpoint_id]] to the config.`,
  `To debug or correct a run, pick an old checkpoint, change its state with [[update_state]] (reducers apply, so a message with the same id replaces the old one), and run again from the new checkpoint. The original branch stays untouched; you have forked. In the lab the approval gate's pending rollback was patched from v2.31.0 to v2.30.0 and replayed, and the history then showed both rollbacks as separate side effects.`],
 analogy:`Git for a run: every super-step is a commit, update_state is an amend on a new branch, and replay is checking it out and running it.`,
 codes:[
  {file:'Instead of: rerunning the whole job to try a different input',lang:'py',code:`app.invoke(inputs_with_the_fix, {"configurable": {"thread_id": "new-attempt"}})   # repeats every earlier model call`},
  {file:'Try: fork from the checkpoint before the mistake',lang:'py',code:`history = list(app.get_state_history(cfg))
before = next(s for s in history if s.next == ("approval_gate",))
fork = app.update_state(before.config, {"messages": [patched_ai_message]})   # same id -> replaces it
app.invoke(Command(goto="approval_gate"), fork)    # update_state does not follow Command.goto`}],
 say:`Time travel means picking an old checkpoint, patching state to fork, and replaying only from there.`},

{id:'interrupt',short:'Interrupt',title:`Human-in-the-loop with interrupt()`,
 body:[
  `[[interrupt(payload)]] inside a node stops the run, saves a checkpoint and returns the payload to the caller under [[__interrupt__]]. The process can exit. Hours later, [[invoke(Command(resume=value), config)]] with the same [[thread_id]] continues, and [[interrupt()]] returns [[value]].`,
  `The rule to remember: on resume the node starts again from its first line. Code before [[interrupt()]] runs twice, so anything with a side effect there (an email, a charge) happens twice. In the lab the gate's body was entered 2 times for one approval. Put only idempotent or read-only work before the interrupt, put the side effect after it, and key it with an idempotency key. If a node has several interrupts, resume values are matched by order.`],
 analogy:`A saga step waiting on a human task: the workflow persists, and when the task completes the step is retried from its start, so the step must be idempotent.`,
 codes:[
  {file:'Instead of: side effect before the pause',lang:'py',code:`def notify_and_wait(state):
    send_email(state["customer"])               # runs again on resume: two emails
    ok = interrupt({"question": "approve refund?"})
    ...`},
  {file:'Try: pause first, act after, with an idempotency key',lang:'py',code:`def refund(state):
    ok = interrupt({"question": "approve refund?", "amount": state["amount"]})
    if ok["approved"]:
        payments.refund(state["order_id"], idempotency_key=f"refund-{state['order_id']}")
    return {"status": "refunded" if ok["approved"] else "rejected"}

app.invoke(Command(resume={"approved": True}), cfg)`}],
 say:`interrupt() re-runs the node from the top on resume, so everything before it must be idempotent and the side effect goes after it.`},

{id:'streaming',short:'Streaming',title:`Streaming modes`,
 body:[
  `[[stream_mode]] chooses what comes out while the graph runs. [[values]] is the full state after each super-step; [[updates]] is only what each node returned; [[messages]] is LLM output token by token with metadata about the node; [[custom]] carries anything you emit with [[get_stream_writer()]], such as progress events; [[debug]] adds task traces. Pass a list to get several at once, as [[(mode, chunk)]] pairs.`,
  `Set [[subgraphs=True]] to see events from nested graphs, tagged with their path. In the lab, one run produced node updates, "running query_logs(checkout)" progress events and the final answer as 18 token chunks. Tokens only stream if the model streams; the node must call a streaming-capable chat model.`],
 analogy:`Logs, metrics and a progress bar from one process: different consumers want different views of the same execution.`,
 codes:[
  {file:'Instead of: wait for the whole run',lang:'py',code:`result = app.invoke(inputs, cfg)        # the user stares at a spinner for 40 seconds`},
  {file:'Try: tokens, updates and progress together',lang:'py',code:`def safe_tools(state):
    writer = get_stream_writer()
    writer({"progress": "running query_logs(checkout)"})
    ...

for mode, chunk in app.stream(inputs, cfg, stream_mode=["updates", "messages", "custom"]):
    if mode == "messages":
        msg, meta = chunk
        print(msg.content, end="")`}],
 say:`I stream messages for tokens, updates for node results and custom for progress, and I pick the mix per client.`},

{id:'tools',short:'Tools & MCP',title:`Tool calling, ToolNode and MCP`,
 body:[
  `A model that supports tool calling returns an [[AIMessage]] with [[tool_calls]]. [[ToolNode(tools)]] runs each requested tool and returns [[ToolMessage]]s, and [[tools_condition]] routes to it or to [[END]]. That pair is the whole ReAct loop. Separate safe tools from destructive ones: route destructive calls through an approval node.`,
  `The Model Context Protocol (MCP) is how tools are shared across applications. As a client, [[langchain-mcp-adapters]] turns a server's tools into LangChain tools you pass to [[ToolNode]]. As a server, you expose your graph: in the lab an MCP server offered [[triage_incident]] and [[decide]] tools over stdio, and an MCP client got the "waiting_for_approval" response and then the result. LangSmith Agent Server deployments also expose an MCP endpoint for each graph.`],
 analogy:`A tool is a remote procedure with a schema; MCP is the common RPC convention so any client can discover and call it.`,
 codes:[
  {file:'Instead of: parse the model text yourself',lang:'py',code:`text = model.invoke(messages).content
if text.startswith("CALL rollback"):          # brittle, no schema, no ids
    rollback(...)`},
  {file:'Try: structured tool calls and a router',lang:'py',code:`model = chat_model.bind_tools(TOOLS)
g.add_node("agent", agent)
g.add_node("tools", ToolNode(SAFE_TOOLS))
g.add_conditional_edges("agent", tools_condition)      # destructive calls go to approval_gate instead

# expose the graph to any MCP client
mcp = MCPServer("incident-triage")
@mcp.tool()
def triage_incident(service: str, thread_id: str) -> dict: ...`}],
 say:`ToolNode plus tools_condition is the ReAct loop; MCP is the standard way to share those tools, or the graph itself, with other clients.`},

{id:'multiagent',short:'Multi-agent',title:`Supervisor and hierarchical subgraphs`,
 body:[
  `In the supervisor pattern one agent routes work to specialist workers and collects results. Each worker can be a compiled graph used as a node. The question is how the subgraph's state connects to the parent. If both schemas share keys (usually [[messages]]), you can add the compiled subgraph directly as a node and the shared keys flow in and out. If the schemas differ, write a wrapper node that maps parent state to the subgraph's input and its output back.`,
  `The lab confirms the failure of the third option: a subgraph with only [[sub_result]] inside a parent with only [[result]] ran without error and returned [[result: ""]]; nothing came back. Isolated schemas are good (workers cannot trample each other's state) but the mapping must be explicit. Workers hand control back with [[Command.PARENT]].`],
 analogy:`Microservices with their own data models: shared keys are a shared contract, and everything else needs an explicit mapper.`,
 codes:[
  {file:'Instead of: disjoint schemas wired together',lang:'py',code:`class Sub(TypedDict): sub_result: str
class Parent(TypedDict): result: str
g.add_node("sub", subgraph)            # no shared key: the parent never sees sub_result`},
  {file:'Try: map state explicitly in a wrapper node',lang:'py',code:`def call_sub(state: Parent) -> dict:
    out = subgraph.invoke({"task": state["request"]})
    return {"result": out["sub_result"]}

g.add_node("sub", call_sub)`}],
 say:`Subgraphs with isolated schemas stay independent, but the mapping between parent and child state has to be written by me.`},

{id:'swarm',short:'Handoffs',title:`Swarm and peer-to-peer handoffs`,
 body:[
  `A swarm has no central router. Each agent can hand the conversation to another by calling a handoff tool that returns [[Command(goto="other_agent", update=...)]], and the active agent is remembered in state so the next user message goes to it. The structure is a mesh of peers instead of a tree.`,
  `Trade-offs: a swarm suits conversations that move between roles (sales to support to billing) and avoids a router bottleneck, but it is harder to bound: any agent can send work anywhere, so you add limits on hops, shared state discipline and loop detection. A supervisor is easier to reason about and to audit; choose it unless the peer structure matches the problem.`],
 analogy:`A supervisor is a call-centre dispatcher; a swarm is agents transferring a call directly to whoever should take it.`,
 codes:[
  {file:'Instead of: a handoff buried in prose',lang:'py',code:`reply = model.invoke(messages).content    # "Let me transfer you to billing"  (nothing actually routes)`},
  {file:'Try: handoff as a tool that routes',lang:'py',code:`@tool
def transfer_to_billing(runtime: ToolRuntime) -> Command:
    """Hand the conversation to the billing agent."""
    return Command(goto="billing_agent", graph=Command.PARENT,
                   update={"active_agent": "billing_agent"})`}],
 say:`I choose a supervisor by default for control and auditability, and a swarm when the conversation genuinely moves between peers.`},

{id:'functional',short:'Functional API',title:`Functional API vs Graph API`,
 body:[
  `The Graph API ([[StateGraph]]) makes the structure explicit: nodes, edges, state schema, visual graph. The Functional API writes the same durable, resumable behaviour as ordinary code: an [[@entrypoint]] function calls [[@task]] functions and may use [[interrupt]]. Both support checkpointing, streaming and human-in-the-loop.`,
  `Choose the Graph API when the shape of the flow matters (reviewable diagrams, parallel branches, teams reading the graph). Choose the Functional API to add persistence and interrupts to existing Python control flow with few changes. On resume, completed [[@task]] results are reused from the checkpoint instead of running again, so tasks are the unit of durable work; wrap side effects in tasks and give them idempotency keys.`],
 analogy:`A workflow described as a diagram versus the same workflow written as a durable function (like Temporal's code-first model).`,
 codes:[
  {file:'Instead of: persistence added by hand around plain code',lang:'py',code:`def triage(alert):
    logs = fetch_logs(alert)
    save_progress("logs", logs)            # custom checkpoint logic everywhere
    ...`},
  {file:'Try: the same flow as an entrypoint with tasks',lang:'py',code:`from langgraph.func import entrypoint, task

@task
def fetch_logs(alert): ...

@entrypoint(checkpointer=saver)
def triage(alert: str):
    logs = fetch_logs(alert).result()
    ok = interrupt({"rollback?": alert})
    return {"logs": logs, "approved": ok}`}],
 say:`Graph API when the shape of the flow is the thing to review; Functional API when I want durability and interrupts on existing code with minimal change.`}
];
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
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'langgraph-q-01',short:`No reducer`,q:`Two nodes each return {"notes": [...]} for a key declared as a plain [[list[str]]]. What does the state hold after both ran?`,
 opts:["Both lists joined, because lists are merged by default","An InvalidUpdateError, because two nodes wrote one key","Only the last writer's list; the earlier items are silently lost","The first writer's list, because later writes to a key are ignored"],ans:2,
 exp:`With no reducer the default is overwrite, so the last write wins and nothing warns you. In the lab the result was [[{'notes': ['from b']}]]. Declare [[Annotated[list[str], operator.add]]] to append.`},
{id:'langgraph-q-02',short:`add_messages ids`,q:`A node returns a message whose [[id]] equals one already in [[messages]]. What does [[add_messages]] do?`,
 opts:["Appends it, so the history now holds two messages with that id","Replaces the existing message with the new one, in place","Raises a duplicate-id error and stops the run at that node","Drops the new message and keeps the original unchanged"],ans:1,
 exp:`[[add_messages]] upserts by id: a known id replaces, a new id appends, and [[RemoveMessage(id=...)]] deletes. That is how you edit or trim history and how a patched message replaces the old one when you fork.`},
{id:'langgraph-q-03',short:`Checkpoint timing`,q:`When does a checkpointer write a checkpoint during a normal run?`,
 opts:["After each individual node function returns, one write per node","Once, when the graph reaches END and the run is complete","At every super-step boundary, after the reducers merged the updates","Only when a node calls interrupt() or the process receives a signal"],ans:2,
 exp:`A super-step runs every ready node (in parallel), applies their updates through the reducers, and then a checkpoint of the whole state is saved. The lab thread of eight messages produced ten stored snapshots.`},
{id:'langgraph-q-04',short:`Resume start`,q:`A node calls [[interrupt()]] on its fifth line. After [[Command(resume=...)]], where does execution continue?`,
 opts:["On the sixth line, because the runtime saved the program counter and stack","At the top of that node, and interrupt() then returns the resume value","At the graph's first node, replaying every earlier node again","At the node after this one, with the resume value as its input"],ans:1,
 exp:`Only state is checkpointed, not the call stack, so the node runs again from its first line and [[interrupt()]] returns the answer instead of pausing. Side effects before it run twice; in the lab the gate body was entered twice for one approval.`},
{id:'langgraph-q-05',short:`Send payload`,q:`What does the payload in [[Send("worker", payload)]] become?`,
 opts:["The new global state, which replaces the current state entirely","A config value that every other worker can read as soon as it starts running","A checkpoint tag that lets you replay that single branch later","The input of that worker copy only; its updates merge through reducers"],ans:3,
 exp:`Each Send starts a copy of the node with its own private input, which can have a different shape from the graph state. The copies run in the same super-step and their results combine through the reducers on the keys they write.`},
{id:'langgraph-q-06',short:`Command.PARENT`,q:`A node inside a subgraph must pass control to a node in the parent graph. Which return value does that?`,
 opts:["Command(graph=Command.PARENT, goto=\"supervisor\", update={...})","Command(goto=\"supervisor\"), the name is looked up in the parent","A raised exception that the parent catches and turns into a route","Returning END, which hands control to whichever graph called it"],ans:0,
 exp:`A plain [[goto]] is resolved inside the current graph. [[graph=Command.PARENT]] tells the runtime to resolve the target in the enclosing graph, which is how a worker returns control to its supervisor.`},
{id:'langgraph-q-07',short:`Store vs checkpointer`,q:`An agent must reuse how a different conversation fixed an outage last month. Which mechanism holds that?`,
 opts:["The checkpointer, because it stores every thread under one id","The message history, trimmed to the most recent hundred messages","The Store, searched by namespace and, if indexed, by meaning","The reducer on messages, which keeps past incidents between runs"],ans:2,
 exp:`A checkpointer remembers one thread. A [[BaseStore]] is shared across threads and organised by namespace; with an embedding index [[search(query=...)]] returns the closest memories. The lab recalled an earlier checkout incident this way.`},
{id:'langgraph-q-08',short:`Token streaming`,q:`Which [[stream_mode]] delivers a chat model's output token by token?`,
 opts:["values, which emits the full state after every super-step","updates, which emits each node's returned dictionary","debug, which emits detailed task and checkpoint events","messages, which emits LLM tokens with node metadata"],ans:3,
 exp:`[[messages]] streams chunks from chat model calls inside nodes. [[values]] and [[updates]] arrive per super-step, and [[custom]] carries whatever you write with [[get_stream_writer()]]. Pass a list to combine modes.`},
{id:'langgraph-q-09',short:`Subgraph keys`,q:`The parent state has keys {messages, plan}; a subgraph has {messages, draft}. It is added directly as a node. What flows back to the parent?`,
 opts:["Only messages, the key both schemas share","Both plan and draft, merged into the parent state","Nothing at all, unless it is wrapped in a function","Only draft, since that is what the subgraph produced"],ans:0,
 exp:`Shared keys are the interface between parent and subgraph. Keys the parent does not declare are dropped, and in the lab a subgraph with no overlapping key returned nothing. For different schemas, write a wrapper node that maps state both ways.`},
{id:'langgraph-q-10',short:`Recursion limit`,q:`What does the default [[recursion_limit]] of 25 count?`,
 opts:["Super-steps executed in one run before GraphRecursionError","Total tokens generated by the model across the whole run","Nested subgraph levels, so a subgraph stack deeper than 25 fails","Distinct nodes visited, so repeating a node is not counted"],ans:0,
 exp:`It bounds super-steps, which stops a conditional edge that never returns END. The lab's runaway loop raised [[GraphRecursionError: Recursion limit of 25 reached without hitting a stop condition]]. Fix the exit condition; do not just raise the limit.`},
{id:'langgraph-q-11',short:`Parallel branches`,q:`Two branches run in the same super-step. Does branch B see branch A's update to the state?`,
 opts:["Yes, whichever branch finishes first is visible to the other","Yes, but only keys that have a reducer are shared between them","Only if the branches are connected by an explicit edge","No: both read the state from the start of the super-step"],ans:3,
 exp:`Updates are applied after the whole super-step, through the reducers. That makes parallel branches deterministic: neither can observe the other mid-step. Results meet only when the step ends.`},
{id:'langgraph-q-12',short:`Send without reducer`,q:`Three [[Send]] branches each write [[out]], a plain [[str]] key with no reducer. What happens?`,
 opts:["The run fails with InvalidUpdateError: only one value per step","The three values are concatenated into one string by default","The last branch to finish wins and the others are discarded","LangGraph runs the branches one after another to avoid the clash"],ans:0,
 exp:`Parallel writes to one key need a way to combine them. The lab raised [[InvalidUpdateError: At key 'out': Can receive only one value per step. Use an Annotated key to handle multiple values.]] Add a reducer such as [[operator.add]].`},
{id:'langgraph-q-13',short:`Multiple interrupts`,q:`One node calls [[interrupt()]] twice. How are resume values matched to the two calls?`,
 opts:["By the payload text, so each question must be unique","By thread_id, with one resume value allowed for each thread","By the order of the calls within that node","By checkpoint_id, which is different for every interrupt"],ans:2,
 exp:`Resume values are matched by index, in call order. In the lab the first resume answered "first" and paused again at "second". Keep the order of interrupts stable between runs, because the node re-executes from the top.`},
{id:'langgraph-q-14',short:`Durability exit`,q:`What is the trade-off of [[durability="exit"]] compared with [[durability="sync"]]?`,
 opts:["Fewer writes and faster runs, but progress is lost if the process dies","Stronger guarantees, because the checkpoint is written only after a verified, clean exit","Checkpoints become immutable, which disables update_state and time travel","It only changes the log format and has no effect on what is stored"],ans:0,
 exp:`[[sync]] writes each checkpoint before the next step starts, [[async]] writes in the background, and [[exit]] persists only when the run exits (normally, on error, or at an interrupt). Choose [[exit]] for short runs where a crash can simply restart.`},
{id:'langgraph-q-15',short:`Task reuse`,q:`In the Functional API, what happens to completed [[@task]] results when a paused [[@entrypoint]] resumes?`,
 opts:["Every task runs again, so tasks must always be idempotent","They are reused from the checkpoint instead of running again","Only tasks that returned a string are cached, the rest rerun","They are discarded and the entrypoint restarts from its argument"],ans:1,
 exp:`Tasks are the unit of durable work: their results are saved, so on resume they are returned from the checkpoint. Code in the entrypoint outside tasks does re-run, so wrap side effects in tasks and use idempotency keys.`},
{id:'langgraph-q-16',short:`update_state`,q:`You call [[update_state]] on an old checkpoint. What happens to the existing history?`,
 opts:["The old checkpoint is overwritten, and every later checkpoint is deleted","Nothing is saved until you invoke the graph again afterwards","The change is applied to the newest checkpoint, not the old one","A new checkpoint is forked from it, and the original stays intact"],ans:3,
 exp:`[[update_state]] applies your values through the reducers and writes a new checkpoint whose parent is the one you named. That fork is what you replay from, while the original branch remains for comparison.`},
{id:'langgraph-q-17',short:`Addressing state`,q:`Which pair of config values addresses one specific past state of one conversation?`,
 opts:["thread_id and checkpoint_id","thread_id and the node name","checkpoint_ns and the run name","user_id and checkpoint_id"],ans:0,
 exp:`[[thread_id]] selects the conversation and [[checkpoint_id]] a snapshot within it. Without a checkpoint id you get the latest. Calling [[invoke]] on a checkpointed graph with no thread id raises [[ValueError: Checkpointer requires one or more of the following 'configurable' keys]].`},
{id:'langgraph-q-18',short:`Pydantic state`,q:`A node returns a string for an [[int]] field. What differs between a Pydantic [[BaseModel]] state and a [[TypedDict]] state?`,
 opts:["Neither checks types, so both pass the string on","Pydantic raises a ValidationError; TypedDict does no runtime check","TypedDict raises a TypeError; Pydantic coerces the string silently","Both raise, but only Pydantic reports the name of the node"],ans:1,
 exp:`[[TypedDict]] is annotation only. A [[BaseModel]] state is validated, and in the lab a bad value raised [[ValidationError]] before the next node ran. Use Pydantic where bad data should fail fast, TypedDict where speed and simplicity matter.`},
{id:'langgraph-q-19',short:`tools_condition`,q:`What does [[tools_condition]] return when the last AI message has no [[tool_calls]]?`,
 opts:["The string \"tools\", so ToolNode can report that nothing ran","END, so the loop finishes and the graph returns","The name of the previous node, to retry the model call","None, which makes the graph wait for further input"],ans:1,
 exp:`It routes to [[tools]] when the last message has tool calls and to [[END]] otherwise. With [[ToolNode]] and the edge from tools back to the agent, that pair is the whole ReAct loop.`},
{id:'langgraph-q-20',short:`Side effect placement`,q:`An approval node must send a refund. Where should the payment call go relative to [[interrupt()]]?`,
 opts:["Before it, so the refund is ready the moment a human approves","Before it, wrapped in a try block so that a re-run is harmless","In a separate graph that is invoked once the approval arrives","After it, using an idempotency key derived from the order"],ans:3,
 exp:`The node re-runs from the top on resume, so anything before [[interrupt()]] can run twice. Put the side effect after the approval and pass an idempotency key so a further retry cannot pay twice.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'langgraph-d-01',title:`Two emails for one approval`,
 symptom:`Customer support: "I got the refund email twice."
Log:   14:02:11 send_email order=8841 to=cust-77
       14:02:11 interrupt: waiting for approval (thread INC-8841)
       16:40:03 resume received, approved=True
       16:40:03 send_email order=8841 to=cust-77`,
 file:`refund_node.py`,lang:`py`,code:`def notify_and_refund(state):
    send_email(state["customer"], "Your refund is being reviewed")   # look here
    ok = interrupt({"question": "approve refund?", "order": state["order_id"]})
    if ok["approved"]:
        payments.refund(state["order_id"])
    return {"status": "done"}`,
 opts:["The node restarts from its first line on resume, so the email ran again","The checkpointer saved the thread twice, so the resume replayed both copies","interrupt() returned twice because two reviewers approved the same request","The email client retried a timeout after the process had been paused"],ans:0,
 exp:`Only state is checkpointed, not where the code was. On resume the node runs from the top, then [[interrupt()]] returns the answer. Move the email out of this node or make it idempotent, and put the refund after the interrupt with an idempotency key.`},
{id:'langgraph-d-02',title:`Notes from the first node vanished`,
 symptom:`state after graph.invoke({"notes": []}):
  {'notes': ['from b']}
expected: ['from a', 'from b']
no error, no warning in the logs`,
 file:`state.py`,lang:`py`,code:`class State(TypedDict):
    notes: list[str]                     # look here

def a(state): return {"notes": ["from a"]}
def b(state): return {"notes": ["from b"]}`,
 opts:["The key has no reducer, so each write replaces the previous value","TypedDict state is copied between nodes, so mutations are lost","The nodes ran in parallel and one update was dropped by a race","The checkpointer stores only the latest write for each list field"],ans:0,
 exp:`The default for a key is overwrite. Declare [[Annotated[list[str], operator.add]]] and the updates concatenate. This bug is silent, which is why every key written by more than one node needs a deliberate reducer.`},
{id:'langgraph-d-03',title:`The agent never stops`,
 symptom:`langgraph.errors.GraphRecursionError: Recursion limit of 25 reached
without hitting a stop condition. You can increase the limit by setting
the \`recursion_limit\` config key.
LLM calls billed for this run: 25`,
 file:`graph.py`,lang:`py`,code:`def route(state):
    return "agent"                        # look here

g.add_conditional_edges("agent", route, ["agent"])
# no branch ever returns END`,
 opts:["The recursion limit is too low and should be raised to a few hundred","The model keeps producing tool calls because its prompt is too vague","The routing function has no exit, so the cycle cannot reach END","The checkpointer re-enters the loop each time it saves a checkpoint"],ans:2,
 exp:`The limit only stops a loop that has no exit. [[route]] must return [[END]] under some condition, such as no tool calls or a maximum attempt count kept in state. Raising the limit would only spend more tokens before failing.`},
{id:'langgraph-d-04',title:`Resume fails after the pause worked`,
 symptom:`>>> out = app.invoke(inputs)
>>> out["__interrupt__"]
[Interrupt(value='ok?', id='224e946b…')]
>>> app.invoke(Command(resume=True))
RuntimeError: Cannot use Command(resume=...) without checkpointer`,
 file:`app.py`,lang:`py`,code:`app = g.compile()                         # look here
out = app.invoke(inputs)
...
app.invoke(Command(resume=True))`,
 opts:["The resume value must be a dictionary, and True is not accepted","The graph needs a checkpointer and a thread_id so it can resume","The node must be declared async, because resume needs an event loop","interrupt() works only on subgraphs, never on the top-level graph"],ans:1,
 exp:`Without a checkpointer nothing persists the paused state, so the first call returns the interrupt but a resume has nothing to continue. Compile with [[checkpointer=...]] and call both times with the same [[thread_id]].`},
{id:'langgraph-d-05',title:`Checkpointer set, still refuses to run`,
 symptom:`ValueError: Checkpointer requires one or more of the following
'configurable' keys: thread_id, checkpoint_ns, checkpoint_id`,
 file:`run.py`,lang:`py`,code:`app = g.compile(checkpointer=InMemorySaver())
result = app.invoke({"n": 0})                # look here`,
 opts:["InMemorySaver cannot be used with invoke, only with stream","The graph has no entry node, so there is nothing at all to checkpoint","The state schema is missing a field that the saver needs","The call has no config with a thread_id to save the state under"],ans:3,
 exp:`A checkpointer stores state per thread, so every call needs [[{"configurable": {"thread_id": "..."}}]]. Pick the id from your domain (case number, conversation id) so you can come back to it.`},
{id:'langgraph-d-06',title:`The subgraph ran, the parent got nothing`,
 symptom:`parent.invoke({"result": ""})
-> {'result': ''}
subgraph log: node n returned {'sub_result': 'done'}
no error`,
 file:`graphs.py`,lang:`py`,code:`class Sub(TypedDict):
    sub_result: str
class Parent(TypedDict):
    result: str                           # look here

g.add_node("sub", sub_graph)              # shares no keys with Parent`,
 opts:["Subgraphs cannot return values to a parent graph under any schema","The subgraph's node never actually executed, so nothing was written","The two schemas share no key, so nothing maps back to the parent","The parent needs a reducer on result before it accepts subgraph output"],ans:2,
 exp:`A subgraph added directly as a node exchanges only keys that both schemas declare. With no overlap the output is dropped. Write a wrapper node that calls [[sub_graph.invoke(...)]] and returns [[{"result": out["sub_result"]}]].`},
{id:'langgraph-d-07',title:`One slow call stalls every request`,
 symptom:`load test, 5 concurrent runs of the same graph:
  node uses time.sleep(1):      5.0 s total
  node uses await asyncio.sleep(1): 1.0 s total
p99 latency of unrelated endpoints rises while runs are active`,
 file:`nodes.py`,lang:`py`,code:`async def fetch_rates(state):
    resp = requests.get(RATES_URL, timeout=5)   # look here
    return {"rates": resp.json()}`,
 opts:["The graph has too many nodes, so the scheduler is saturated","Asyncio cannot run more than one graph at the same time","A blocking call inside an async node holds the whole event loop","The rates endpoint rate-limits clients that open concurrent requests"],ans:2,
 exp:`An [[async def]] node runs on the event loop; a blocking [[requests.get]] freezes it, so concurrent runs queue behind each other (5.0 s against 1.0 s in the lab). Use an async client such as httpx.AsyncClient, or run the blocking call in a thread.`},
{id:'langgraph-d-08',title:`Parallel probes crash the run`,
 symptom:`langgraph.errors.InvalidUpdateError: At key 'findings':
Can receive only one value per step. Use an Annotated key to handle
multiple values.
raised in step 1 after 3 'probe' tasks completed`,
 file:`state.py`,lang:`py`,code:`class Incident(TypedDict):
    services: list[str]
    findings: list[str]                    # look here

def fan_out(state):
    return [Send("probe", {"service": s}) for s in state["services"]]`,
 opts:["Send supports at most two parallel branches in a single super-step of the run","The probe node must be declared async to run in parallel","The three probe tasks timed out and wrote partial results","Parallel branches write findings, which has no reducer to merge them"],ans:3,
 exp:`Three branches wrote one key in the same super-step. Declare [[findings: Annotated[list[str], operator.add]]] so the results concatenate. The lab step that did this produced all three findings.`},
{id:'langgraph-d-09',title:`The forked replay does nothing`,
 symptom:`fork = app.update_state(before_gate.config, {"messages": [patched]})
app.get_state(fork).next      -> ()
app.invoke(None, fork)        -> returns immediately, no approval request
expected: the approval gate asks again with the patched version`,
 file:`replay.py`,lang:`py`,code:`# routing in the graph is done with Command(goto=...) inside nodes
fork = app.update_state(before_gate.config, {"messages": [patched]})
out = app.invoke(None, fork)               # look here`,
 opts:["update_state deletes the future of the checkpoint, so nothing remains to run","The patched message has a new id, so the run treats it as a different thread","update_state follows static edges only, and Command routing leaves next empty","invoke(None, ...) is not allowed on a forked checkpoint and returns immediately"],ans:2,
 exp:`[[update_state]] decides the next nodes from static edges, and a graph routed by [[Command]] has none for the writing node, so [[next]] was empty. Start the replay explicitly with [[app.invoke(Command(goto="approval_gate"), fork)]]; the lab did this and the gate asked again.`},
{id:'langgraph-d-10',title:`The run ends early with a warning`,
 symptom:`WARNING Task bad with path ('__pregel_pull', 'bad') wrote to unknown
channel branch:to:nowhere, ignoring it.
final state returned after 1 step; the 'inc' node never ran`,
 file:`nodes.py`,lang:`py`,code:`def bad(state) -> Command:
    return Command(goto="nowhere")         # look here

g.add_node("bad", bad)
g.add_node("inc", inc)`,
 opts:["The goto names a node that does not exist, so the jump is ignored","The inc node was added after bad, so it is skipped at run time","Command cannot be returned from a node that has an incoming edge","The graph was compiled without a checkpointer, so routing is disabled"],ans:0,
 exp:`A [[goto]] that matches no node is not an exception: the runtime logs a warning and ignores it, so the run just ends. Type the return as [[Command[Literal["inc", "__end__"]]]] and pass [[destinations=]] so a typo is caught when you draw or test the graph.`}
];
