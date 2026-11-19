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
