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
