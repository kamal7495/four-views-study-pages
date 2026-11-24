// Builds data-2-steps.js from the lab code and its recorded output (src/labs/fastapi).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'fastapi');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'params|models|deps|concurrency|background|middleware|streaming|testing|workers|debug';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const app = rd('tasks_app.py');
const steps = [
 { title: 'Declare typed parameters and read the generated documentation',
   what: 'Start the lab service (tasks_app.py, FastAPI with uvicorn on port 8792) and call /items/{item_id} with valid and invalid path and query parameters, then read the OpenAPI document and the interactive docs page that FastAPI generated from the same signature. Predict which calls give 422 and where the error says the problem is.',
   files: [f('tasks_app.py (parameters)', cut(app, '@app.get("/health")', 'class UserIn')), cmdf('params')],
   hood: 'With item_id and limit declared as typed, bounded parameters, /items/7?q=drill&limit=3 returned 200 with the values, a missing limit took its default of 10, and a missing q became null. /items/abc failed with int_parsing at [path, item_id], /items/0 failed ge=1, limit=500 failed le=100 and limit=ten failed int_parsing at [query, limit]. The OpenAPI document (3.1.0) listed item_id as a required integer path parameter and limit as an integer with minimum 1, maximum 100 and default 10, and /docs returned an HTML page of 1,012 bytes.',
   run: { cmd: run('params') } },
 { title: 'Validate bodies with Pydantic and filter responses with response_model',
   what: 'Create users through a model with constraints and a validator, compare an endpoint with a response model against one without, send three invalid bodies and trigger a domain error. Predict which field names appear in the 422 errors and what the unfiltered endpoint returns.',
   files: [f('tasks_app.py (models)', cut(app, 'class UserIn', 'def get_db')), cmdf('models')],
   hood: 'The name "  ada lovelace " was cleaned to "Ada Lovelace" by the validator, and the response of POST /users contained id, name and email only. The same body sent to /users/unfiltered, which has no response model, came back with the password in it. A short name, a bad email and a short password gave string_too_short, string_pattern_mismatch and string_too_short, one per field; missing fields gave missing; an extra unknown field was ignored (201). A duplicate email raised DomainError and the registered handler returned 409.',
   run: { cmd: run('models') } },
 { title: 'Wire dependencies and replace one in a test',
   what: 'Call /me, which depends on current_user, which depends on a yield dependency get_db, with and without the X-User header, record the order of events, then run the same app in-process with TestClient and override get_db. Predict what happens to get_db when authentication fails.',
   files: [f('tasks_app.py (dependencies)', cut(app, 'def get_db', '@app.get("/work/sync")')), cmdf('deps')],
   hood: 'With no X-User header /me returned 401 and the events were [db open, db closed]: the database dependency ran and was cleaned up even though the request failed. A successful call recorded [db open, handler ran, db closed] and returned db_users 0. In-process, overriding get_db with a fake store changed db_users to 3, and clearing the override restored 0.',
   run: { cmd: run('deps') } },
 { title: 'Measure def, async def with await and async def that blocks',
   what: 'Send 10 concurrent requests, each waiting 0.2 s, to three endpoints: a plain def, an async def that awaits asyncio.sleep, and an async def that calls time.sleep. Then probe /health while five blocking requests are in flight. Predict the three total times.',
   files: [f('tasks_app.py (three kinds of handler)', cut(app, '@app.get("/work/sync")', 'def write_audit')), cmdf('concurrency')],
   hood: 'The def endpoint finished the 10 requests in 0.23 s (they ran in worker threads), the awaiting async def in 0.23 s, and the blocking async def in 2.09 s: the single event loop was held for 0.2 s by each request in turn. While five requests to the blocking endpoint were running, /health took 0.98 s; during the awaiting endpoint it took 0.01 s.',
   run: { cmd: run('concurrency') } },
 { title: 'Run work after the response, and watch startup and shutdown',
   what: 'Post to an endpoint that schedules a 0.3 s background task, check the events immediately and half a second later, schedule a task that raises, and read a log written by the lifespan context manager before and after SIGTERM. Predict what the caller sees when the task fails.',
   files: [f('tasks_app.py (lifespan and background tasks)', cut(app, 'EVENTS: List[str]', 'class DomainError') + '\n...\n' + cut(app, 'def write_audit', '@app.get("/events")')), cmdf('background')],
   hood: 'POST /orders-bg returned 202 in 0.00 s with no events yet, and the audit event appeared 0.3 s later. A task that raised returned the same 202 and recorded nothing, with the error visible only in the server log. The lifespan log read [startup] while the server ran and [startup, shutdown] after SIGTERM.',
   run: { cmd: run('background') } },
 { title: 'Add a request id with middleware and map errors with a handler',
   what: 'Send requests through middleware that adds X-Request-ID and X-Process-Time-ms, including an incoming id, a slow endpoint, a validation error and a domain error, and look at an unknown route and a wrong method. Predict which responses carry the headers.',
   files: [f('tasks_app.py (middleware and handler)', cut(app, 'class DomainError', '@app.get("/health")')), cmdf('middleware')],
   hood: 'A generated id was added when missing and trace-1234 was propagated when sent; the 0.2 s endpoint reported X-Process-Time-ms of 206. The headers also appeared on the 422 and on the 409 produced by the exception handler. The endpoint only raised DomainError; the handler produced the 409 with a stable body. An unknown route gave 404 and DELETE /health gave 405 with Allow: GET.',
   run: { cmd: run('middleware') } },
 { title: 'Stream a response and see when the data arrives',
   what: 'Read an endpoint that yields five chunks 0.1 s apart as a stream and as a whole body, and note when each chunk arrives. Predict the time to the first chunk and the total.',
   files: [f('tasks_app.py (streaming)', cut(app, '@app.get("/stream")', '@app.get("/conflict")')), cmdf('streaming')],
   hood: 'The first chunk arrived at 0.00 s and the chunks at 0.0, 0.11, 0.21, 0.31 and 0.41 s, with the whole response finished at 0.51 s. A client that waited for the whole body received all five lines after 0.51 s. Streaming changes when the caller can start, not the total time.',
   run: { cmd: run('streaming') } },
 { title: 'Test in-process with TestClient',
   what: 'Run seven tests against the app without starting a server: validation, response shape, a conflict, authentication, a dependency override and a check that no endpoint returns the password. Predict which test fails.',
   files: [cmdf('testing')],
   hood: 'Six tests passed and one failed: unfiltered_endpoint_hides_password, with the message that password was present in [id, name, email, password]. The seven tests ran in 0.01 s in one process. Starting a real server took 0.13 s and one request to it 0.8 ms. The failing test is the point of testing the shape of responses.',
   run: { cmd: run('testing') } },
 { title: 'Run two workers and meet per-process state',
   what: 'Start uvicorn with two workers, send 40 requests to /health and 10 increments to an in-memory counter, each over a new connection, and see which process answers. Which worker answers is up to the operating system, so the recorded run is shown. Predict the counter values.',
   files: [cmdf('workers')],
   hood: 'The 40 /health requests were answered by two processes (32 and 8 in the recorded run). Ten increments of the in-memory counter returned values 1 to 6 from one process and 1 to 4 from the other, while the true total is 10: module-level state is per process. With one connection reused for every request, a single worker answered all of them, which is why the lab opens a new connection each time.',
   run: { cmd: run('workers') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
