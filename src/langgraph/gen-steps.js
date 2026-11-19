// Builds data-2-steps.js from the real lab files and their captured output, so the page shows exactly what ran.
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'langgraph');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
rd('out/all-steps.txt').split(/^## /m).slice(1).forEach(b => { const i = b.indexOf('\n'); out[b.slice(0, i).trim()] = b.slice(i + 1).replace(/\s+$/, ''); });
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const f = (name, file, lang) => ({ name, lang: lang || 'py', code: rd(file) });
const sh = (name, code) => ({ name, lang: 'sh', code });
const steps = [
 { title: 'A typed state with add_messages and a list reducer',
   what: 'Build an incident-triage agent for an on-call team. Start with the state, because everything else reads and writes it. The project is in [[src/labs/langgraph]]; it needs Python 3.10+ and runs offline with a scripted chat model, so every output below is repeatable without an API key.',
   files: [sh('setup.sh', 'uv venv --python 3.12 .venv\nuv pip install --python .venv/bin/python langgraph langgraph-checkpoint-sqlite langgraph-checkpoint-postgres langchain-core mcp\n.venv/bin/python -c "import importlib.metadata as m; print(m.version(\'langgraph\'))"'), f('step01.py', 'step01.py')],
   hood: 'Each key is a channel. [[messages]] uses the [[add_messages]] reducer, [[findings]] uses [[operator.add]], and [[severity]] has none, so the last write wins: [[enrich]] overwrote [[high]] with [[critical]]. The second printed line shows the upsert rule: a message with an existing id replaces it, a new id appends.',
   run: { cmd: '$ .venv/bin/python step01.py\n' + out.step01 } },
 { title: 'A ReAct loop: agent, conditional edge, ToolNode',
   what: 'Add the loop. The agent node calls the model; [[tools_condition]] routes to [[ToolNode]] when the reply contains tool calls and to [[END]] when it does not; tools route back to the agent. The three tools are fakes: [[query_logs]], [[query_metrics]] and a destructive [[rollback_deployment]] that records every real side effect.',
   files: [f('step02.py', 'step02.py'), f('triage/tools.py', 'triage/tools.py')],
   hood: 'Each pass through agent then tools is two super-steps. The loop ended because the final model message had no tool calls. Note the last line: the rollback ran with no human involved. Step 6 fixes that.',
   run: { cmd: '$ .venv/bin/python step02.py\n' + out.step02 } },
 { title: 'Parallel fan-out with Send',
   what: 'Probe several services at once. A routing function returns one [[Send("probe", {"service": s})]] per service, so the number of branches is decided by the data. The branches write [[findings]], which has an [[operator.add]] reducer.',
   files: [f('step03.py', 'step03.py')],
   hood: 'All three [[probe]] copies run in the same super-step and see the same state snapshot; the reducer then combines their updates before [[summarize]] runs. Without the reducer on [[findings]] the same run fails with [[InvalidUpdateError: At key \'findings\': Can receive only one value per step]].',
   run: { cmd: '$ .venv/bin/python step03.py\n' + out.step03 } },
 { title: 'Route with Command(update=..., goto=...)',
   what: 'Refactor the loop so each node returns its update and its next destination together. The conditional edge and its router function disappear.',
   files: [f('step04.py', 'step04.py')],
   hood: 'The [[Literal]] return annotation declares the possible destinations, so the graph can still be drawn (the mermaid fragment shows [[agent]] and [[tools]]). Only [[START]] needs an ordinary edge. The behaviour is identical to step 2; the routing now lives beside the data that justifies it.',
   run: { cmd: '$ .venv/bin/python step04.py\n' + out.step04.split('\n').slice(0, 2).join('\n') } },
 { title: 'Durable state with a checkpointer',
   what: 'Compile with a checkpointer and give each incident a [[thread_id]]. The lab uses [[SqliteSaver]] so it runs anywhere; production uses [[PostgresSaver]] with the same API. A second, separate process reads the thread and continues it.',
   files: [f('step05.py', 'step05.py'), { name: 'production swap (PostgresSaver, not run in this lab)', lang: 'py', code: 'from langgraph.checkpoint.postgres import PostgresSaver\n\nDB_URI = "postgresql://triage:***@db.internal:5432/triage?sslmode=require"\nwith PostgresSaver.from_conn_string(DB_URI) as saver:\n    saver.setup()                     # run once: creates the checkpoint tables\n    app = build(checkpointer=saver)\n    app.invoke(inputs, {"configurable": {"thread_id": "INC-4021"}})' }],
   hood: 'A checkpoint is written after every super-step, so an eight-message conversation exists as ten stored snapshots. The second process rebuilt the graph from code and found the state in the database; only the thread id tied them together. The Postgres version was not run here (no Postgres on the lab machine); the checkpointer interface is the same.',
   run: { cmd: '$ .venv/bin/python step05.py run\n' + out['step05 run'] + '\n$ .venv/bin/python step05.py read\n' + out['step05 read'] } },
 { title: 'An approval gate with interrupt()',
   what: 'Send the destructive tool through a dedicated node that calls [[interrupt()]] first. The agent routes to it whenever a tool call is [[rollback_deployment]]. The first [[invoke]] returns the approval request; a later [[Command(resume=...)]] continues.',
   files: [f('step06.py', 'step06.py')],
   hood: 'Read the counter: the gate\'s body started twice for one approval. On resume LangGraph re-runs the node from its first line, and [[interrupt()]] now returns the human\'s answer instead of pausing. The rollback sits after the interrupt, so it ran once; a refund or an email placed before it would have run twice.',
   run: { cmd: '$ .venv/bin/python step06.py\n' + out.step06 } },
 { title: 'Long-term memory with a Store',
   what: 'Remember how earlier incidents were fixed, across threads. An [[InMemoryStore]] with an embedding index holds resolutions under the namespace [[("incidents", "resolutions")]]; [[search(query=...)]] returns the closest. The lab uses a small deterministic bag-of-words embedding so it needs no API key; use a real embedding model in production.',
   files: [f('step07.py', 'step07.py'), f('triage/app.py (recall node, abridged)', 'triage/app.py')],
   hood: 'The store is passed to [[compile(store=...)]] and injected into nodes that declare a [[store]] argument. It is separate from the checkpointer: the checkpointer saves one thread; the store is shared by all threads. The score is cosine similarity of the toy embeddings, so only the order of results is meaningful.',
   run: { cmd: '$ .venv/bin/python step07.py\n' + out.step07 } },
 { title: 'Stream tokens, updates and custom events',
   what: 'Run the assembled agent with [[stream_mode=["updates", "messages", "custom"]]]. [[updates]] shows which node finished, [[custom]] carries progress events written with [[get_stream_writer()]], and [[messages]] delivers the final answer token by token. The run pauses at the gate, then a second stream resumes it.',
   files: [f('step08.py', 'step08.py')],
   hood: 'Tokens come from the chat model\'s streaming path, not from the node returning. The 18 chunks joined to the full sentence. The memory recall at the start changed the answer: it began with the matching past incident.',
   run: { cmd: '$ .venv/bin/python step08.py\n' + out.step08 } },
 { title: 'Time travel: patch a checkpoint and replay',
   what: 'Look at the thread\'s history, find the checkpoint just before the approval gate, replace the pending tool call with a different version, and run again from there. The original branch is unchanged.',
   files: [f('step09.py', 'step09.py')],
   hood: 'Patching with [[update_state]] and the same message id replaced the tool call because [[add_messages]] upserts by id. The new checkpoint showed [[next = ()]]: [[update_state]] follows static edges, and this graph routes with [[Command]], so the replay needed an explicit [[Command(goto="approval_gate")]]. The final line shows the audit trail: two rollbacks, one per branch.',
   run: { cmd: '$ .venv/bin/python step09.py\n' + out.step09 } },
 { title: 'Expose the graph: MCP server and Agent Server config',
   what: 'Let other tools call the agent. An MCP server wraps the compiled graph in two tools: [[triage_incident]] and [[decide]]. A client calls the first, receives "waiting_for_approval", and calls the second to approve. For a managed deployment, [[langgraph.json]] points LangSmith Agent Server at the graph.',
   files: [f('mcp_server.py', 'mcp_server.py'), f('mcp_client.py', 'mcp_client.py'), { name: 'langgraph.json', lang: 'json', code: rd('langgraph.json') }],
   hood: 'The pause survives because the checkpointer, not the server process, holds the thread. The second tool call could come from another client or after a restart. The MCP run is real (mcp 2.x, stdio transport). The Agent Server was not started in this lab; its config is shown as the deployment path, and a deployed Agent Server also exposes each graph over MCP.',
   run: { cmd: '$ .venv/bin/python mcp_client.py\n' + rd('out/mcp.txt') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes');
