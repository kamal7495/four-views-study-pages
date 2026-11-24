/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'fastapi-q-01',short:`What FastAPI is`,q:`Which description of FastAPI is accurate?`,
 opts:["A web framework that adds Pydantic validation on top of Starlette","A database layer that generates tables from Python classes automatically","A web server written in C that replaces uvicorn and Starlette entirely","A template engine for rendering HTML pages on the server side"],ans:0,
 exp:`FastAPI connects Starlette (routing, requests, middleware) with Pydantic (validation from type hints); uvicorn or another ASGI server runs it.`},
{id:'fastapi-q-02',short:`422`,q:`GET /items/abc is sent to a handler declared as item_id: int. What does FastAPI return?`,
 opts:["500 Internal Server Error, since the handler would raise on the conversion","422 with an int_parsing error located at [path, item_id]","200 with item_id set to zero, which is the default for an integer","404 Not Found, since no item with that id exists in the store"],ans:1,
 exp:`The declared type is validated before the handler runs; the lab's error body named the location (path, item_id) and the type (int_parsing).`},
{id:'fastapi-q-03',short:`Bounds`,q:`Why declare limit: Annotated[int, Query(ge=1, le=100)] instead of a bare int?`,
 opts:["Bare ints cannot be query parameters, since they have no default","It makes the endpoint run faster, since the check is done in C","The bounds are validated, documented in OpenAPI","The bounds are only comments for readers and are not enforced"],ans:2,
 exp:`limit=500 failed le=100 with a 422, and the OpenAPI schema listed minimum 1, maximum 100 and default 10.`},
{id:'fastapi-q-04',short:`Validators`,q:`The input name "  ada lovelace " is stored as "Ada Lovelace". Where did that happen?`,
 opts:["In the client, before the request was sent to the service","In the browser, since JSON strings are always trimmed by the parser","In the database, which normalises text on every insert","In a Pydantic field validator that runs while the body is parsed"],ans:3,
 exp:`Validators convert as well as check. Do this once at the boundary so the rest of the code works with clean typed values.`},
{id:'fastapi-q-05',short:`response_model`,q:`What does response_model=UserOut protect against?`,
 opts:["Returning fields that were not intended to leave the service","Slow queries, because the model is checked against the database schema","Invalid request bodies, which the response model validates on arrival","Missing authentication, since the model includes the caller's identity"],ans:0,
 exp:`It filters the output to the declared fields: the lab's endpoint without a response model returned the password, and the one with UserOut did not.`},
{id:'fastapi-q-06',short:`Depends`,q:`What is the main benefit of putting a database session in a Depends function?`,
 opts:["The session is created once at import and shared by every request","Setup and cleanup are tied to the request","Depends runs the query in advance, so handlers are always faster","It makes the handler async, which is required for any database"],ans:1,
 exp:`A yield dependency opens before the handler and closes after the response (even after a 401, as the lab's event log showed), and dependency_overrides swaps it in tests.`},
{id:'fastapi-q-07',short:`Override`,q:`In the lab, overriding get_db changed db_users from 0 to 3. What does that demonstrate?`,
 opts:["The handler was edited for the test, which is the intended method","The database was filled with three users by the test client","A dependency can be replaced without changing the handler","Overrides remain active for every later test until the process exits"],ans:2,
 exp:`app.dependency_overrides is cleared after use (the lab restored 0). Always clear it so tests stay independent.`},
{id:'fastapi-q-08',short:`Blocking`,q:`Ten concurrent requests to an async def endpoint that calls time.sleep(0.2) took 2.09 s. Why?`,
 opts:["The client opened ten slow connections, which the server refused","The endpoint is too small to run in parallel, as async def is serial","uvicorn limits every endpoint to one request at a time by default","time.sleep blocks the single event loop"],ans:3,
 exp:`The def and the awaiting async def versions both took 0.23 s. Blocking calls in async def freeze everything, including /health (0.98 s in the lab).`},
{id:'fastapi-q-09',short:`Which to use`,q:`A handler must call a synchronous library that blocks for 300 ms. What is the best form?`,
 opts:["A plain def (run in the thread pool)","async def that calls the library directly, because async is always faster","async def with a longer timeout, so that the library finishes in time","Remove the library call and return a cached value for every request"],ans:0,
 exp:`Blocking code belongs in a thread. CPU-heavy work does not benefit from threads either: use processes or a queue.`},
{id:'fastapi-q-10',short:`Background loss`,q:`A BackgroundTask raises an exception after the 202 was sent. What does the client see?`,
 opts:["A 500, because FastAPI waits for the task before closing the connection","Nothing: the 202 was already sent","A 202 now and an email from the server after the failure is found","A retry of the request, which FastAPI starts automatically"],ans:1,
 exp:`The lab's failing task returned 202 and recorded nothing. Work that must not be lost needs a durable queue with retries and monitoring.`},
{id:'fastapi-q-11',short:`Lifespan`,q:`Where should a connection pool shared by all requests be opened and closed?`,
 opts:["At import time, in a global variable, so it exists before the app","Inside each handler, so that every request has a fresh pool","In the lifespan: opened at startup, closed at shutdown","In a middleware, which runs once for each request and response"],ans:2,
 exp:`The lab's lifespan logged startup while running and shutdown after SIGTERM. Import-time resources have no shutdown hook and break tests.`},
{id:'fastapi-q-12',short:`Request id`,q:`Why does the lab's middleware propagate an incoming X-Request-ID instead of always generating one?`,
 opts:["So that clients can choose their own HTTP status code values","So the response is smaller, because generated ids need more bytes","Because uuid generation is forbidden inside middleware code","So one request can be followed through several services"],ans:3,
 exp:`A shared id ties together the logs of a gateway, the service and its callees. Add it to error responses too (the lab did).`},
{id:'fastapi-q-13',short:`Exception handler`,q:`What is the benefit of registering an exception handler for DomainError?`,
 opts:["Endpoints can raise a domain error and one place maps it to 409","It turns every exception into a 200, so that clients never see failures","It stops the server process from crashing when any error occurs","It is required for any exception, since FastAPI cannot return errors otherwise"],ans:0,
 exp:`The lab's endpoints only raised DomainError. Keep one mapping from domain failures to responses instead of try/except in every handler.`},
{id:'fastapi-q-14',short:`Streaming`,q:`A streaming endpoint yields five chunks 0.1 s apart. What changes compared with returning one body?`,
 opts:["The total time is shorter, because chunks are sent in parallel","The first byte arrives at once, but the total is the same","The response is cached by the client, so it is faster next time","The status code can be changed after the last chunk has been sent"],ans:1,
 exp:`First chunk at 0.00 s and completion at 0.51 s in the lab. Streaming helps start-up and memory, and an error after the first byte cannot change the status code.`},
{id:'fastapi-q-15',short:`TestClient`,q:`What is a main advantage of TestClient over testing a running server?`,
 opts:["It tests the production network stack, with real TLS and proxies","It does not execute any validation, which makes tests pass sooner","It runs in-process with no server or port, so tests are fast","It only works with synchronous handlers, which are simpler to test"],ans:2,
 exp:`Seven tests ran in 0.01 s in the lab. Keep a few end-to-end tests against a deployed instance for what TestClient cannot cover.`},
{id:'fastapi-q-16',short:`Test finds leak`,q:`A test asserting "password" not in response.json() fails for one endpoint. What does that tell you?`,
 opts:["The test is wrong, because passwords always appear in bodies","JSON cannot hide fields, so every service leaks its secrets","The server needs more workers, since the test ran concurrently","That endpoint returns the stored record with no response model"],ans:3,
 exp:`The lab's /users/unfiltered returned [id, name, email, password]. Assert what must not leak, not only what must be there.`},
{id:'fastapi-q-17',short:`Per-process state`,q:`With two uvicorn workers, ten increments of an in-memory counter returned values up to 6 and 4. Why?`,
 opts:["Each worker is a separate process with its own memory","The counter is atomic, and the numbers are random by design","One request was lost, so the totals do not add up","Uvicorn resets the counter after each request to avoid overflow"],ans:0,
 exp:`6 + 4 = 10 across two processes. Shared state needs a database, cache or queue. Which worker answers varies from run to run.`},
{id:'fastapi-q-18',short:`Keep-alive`,q:`All requests from one httpx.Client reached the same worker. What explains it?`,
 opts:["The other worker was crashed, so it received no traffic at all","The client reused one connection","Uvicorn sends every request from one client to the first worker","The load is balanced by the client's HTTP method, so GETs go to one"],ans:1,
 exp:`Connections are assigned to a worker, so a keep-alive client sees one process. The lab opened a new connection for each request when it needed to see both.`},
{id:'fastapi-q-19',short:`Health check`,q:`Why can a blocked event loop get a healthy service restarted?`,
 opts:["A blocked loop deletes the service's state, so it must be restarted","Health checks only run on the thread pool, which is always busy","The liveness probe times out, so the pod looks dead","Orchestrators restart any service that uses time.sleep in a handler"],ans:2,
 exp:`A slow health endpoint is a symptom of loop blocking. Fix the blocking and keep the liveness check cheap.`},
{id:'fastapi-q-20',short:`Settings`,q:`Where should a database password for the service come from?`,
 opts:["A constant in the source code, so it is versioned with the app","The response of /health, which lists the current configuration","A query parameter, so that clients choose which database to use","The environment (or a secret store)"],ans:3,
 exp:`Configuration varies by environment and secrets must not be committed. The same image then runs everywhere with different settings.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'fastapi-d-01',title:`The health check takes a second while an export runs`,
 symptom:`5 requests to /work/async-blocking in flight: GET /health took 0.98 s (normally 0.01 s)
10 concurrent requests to that endpoint took 2.09 s, to the def version 0.23 s
the orchestrator restarts the pod when /health exceeds 1 s`,
 file:`tasks_app.py`,lang:`py`,code:`@app.get("/work/async-blocking")
async def work_async_blocking(): time.sleep(0.2); return {"done": True}        # look here: blocking call inside async def`,
 opts:["A blocking call inside async def freezes the event loop; use def","The orchestrator is misconfigured, so its probe timeout should be raised","The /health endpoint is too slow, and it should be moved to its own server","Time.sleep is not allowed in Python, so the code could not have run"],ans:0,
 exp:`While the loop is blocked nothing else runs. The def and awaiting versions both finished 10 requests in 0.23 s.`},
{id:'fastapi-d-02',title:`The signup response contained the password`,
 symptom:`POST /users/unfiltered -> ['id', 'name', 'email', 'password']
POST /users (with response_model=UserOut) -> ['id', 'name', 'email']`,
 file:`tasks_app.py`,lang:`py`,code:`@app.post("/users/unfiltered", status_code=201)
def create_user_unfiltered(u: UserIn): return {"id": 0, **u.model_dump()}        # look here: no response_model`,
 opts:["Pydantic always returns every field of the input model to the client","Without a response model the handler returns whatever it built","The password is hashed, so returning it is acceptable in a response","JSON responses are always filtered by uvicorn before they are sent"],ans:1,
 exp:`A response model is an allowlist. Add one to every endpoint, and test that secrets are absent.`},
{id:'fastapi-d-03',title:`The counter is wrong in production but right in tests`,
 symptom:`TestClient (one process): 10 increments -> 10
uvicorn --workers 2: values 1 to 6 from one process and 1 to 4 from the other
the true total is 10`,
 file:`tasks_app.py`,lang:`py`,code:`COUNTER = {"n": 0}
@app.post("/counter")
def counter(): COUNTER["n"] += 1; return COUNTER        # look here: per-process memory`,
 opts:["The tests are wrong, since they should also use two workers","Uvicorn has a bug that loses requests when two workers are running","Each worker is a separate process with its own COUNTER","The counter should be a float, so it can hold values above six"],ans:2,
 exp:`In-memory state is per process. Counters, caches, sessions and rate limits that must be shared belong in a database, cache or queue.`},
{id:'fastapi-d-04',title:`The unit test needs a running database`,
 symptom:`test_me hits the real store: db_users = 0 (depends on what other tests created)
with app.dependency_overrides[get_db] = fake: db_users = 3, and the test is repeatable`,
 file:`test_me.py`,lang:`py`,code:`def test_me(): assert client.get("/me", headers={"X-User": "ada"}).json()["db_users"] == 3        # look here: uses the real dependency`,
 opts:["The test is too strict, so the assertion should be removed","The handler should read a global variable instead of using Depends","FastAPI cannot be tested without a real database connection","Override the dependency with a fake and clear it afterwards"],ans:3,
 exp:`dependency_overrides keeps route tests fast and deterministic. Clear it in a finally block or a fixture.`},
{id:'fastapi-d-05',title:`The progress bar never moves, then jumps to 100%`,
 symptom:`first chunk after 0.00 s, complete after 0.51 s
a client that reads the whole body sees nothing for 0.51 s`,
 file:`client.py`,lang:`py`,code:`r = httpx.get(url + "/stream")        # look here: waits for the complete body
show(r.text)`,
 opts:["The client buffers the full body; read it incrementally with a streaming call","The server sends the data in one piece at the end, so streaming is not working","Chunks are delivered out of order, so the bar cannot be drawn correctly","Progress bars cannot be used with HTTP, only with WebSockets"],ans:0,
 exp:`httpx.stream (or an SSE client) delivers chunks as they arrive. Proxies that buffer can defeat streaming too.`},
{id:'fastapi-d-06',title:`Nobody can trace a failed request across services`,
 symptom:`the gateway logs request trace-1234; the service logs a different random id for the same request
support cannot join the two logs`,
 file:`middleware.py`,lang:`py`,code:`rid = uuid.uuid4().hex[:8]        # look here: always generated, never propagated from X-Request-ID`,
 opts:["Logs should not contain request ids, as they are not secret","Propagate an incoming X-Request-ID, generate one only when missing","Use the process id as the request id, since it is unique per process","Return the id in the body, not in a header, so that clients can read it"],ans:1,
 exp:`The lab's middleware kept trace-1234 and generated an id when none was sent, and added it to error responses too.`},
{id:'fastapi-d-07',title:`A single request read the whole table`,
 symptom:`GET /items?limit=100000 returns 100,000 rows and takes ten seconds
the declared limit was a plain int with a default of 10`,
 file:`tasks_app.py`,lang:`py`,code:`def list_items(limit: int = 10): ...        # look here: no upper bound`,
 opts:["The database is too small, so a larger one is needed for this case","Clients should be told not to send large values, as a convention","Add Query(ge=1, le=100): limit=500 then returns 422","Rate limiting alone solves it, so the parameter can stay unbounded"],ans:2,
 exp:`Bounds are part of the contract: the lab's limit=500 was refused with 422 and the schema shows the maximum.`},
{id:'fastapi-d-08',title:`The audit entry that never arrived`,
 symptom:`POST /orders-bg-fail -> 202 {"accepted": true}
events afterwards: [] (the task raised RuntimeError; the error is only in the server log)`,
 file:`tasks_app.py`,lang:`py`,code:`tasks.add_task(failing_audit, "x"); return {"accepted": True}        # look here: failure is invisible to the caller`,
 opts:["The client should retry every 202, since 202 means that it failed","The task should sleep longer, so that the error has time to be shown","FastAPI swallows the error by design, so nothing can be done about it","Background tasks have no retries or reporting; use a durable queue"],ans:3,
 exp:`BackgroundTasks run in the same process after the response. For audit or payment work, enqueue durably and alert on failures.`},
{id:'fastapi-d-09',title:`Shutdown leaves connections open`,
 symptom:`the pool is created at import time; after SIGTERM the database reports leaked connections
tests that import the module open a real connection`,
 file:`db.py`,lang:`py`,code:`POOL = create_pool(os.environ["DB_URL"])        # look here: runs at import, no shutdown hook`,
 opts:["Open the pool in the lifespan startup and close it in shutdown","Pools cannot be closed in Python, so leaks are normal","Create a new connection in every handler and never close it","Wrap the pool in a middleware, so it is rebuilt for each request"],ans:0,
 exp:`The lab's lifespan wrote startup and shutdown around the running server; resources opened there have a defined end and tests can avoid them.`},
{id:'fastapi-d-10',title:`Every error looks different to the client team`,
 symptom:`validation errors use FastAPI's default {"detail": [...]}; domain errors use {"error": ..., "detail": ...}; unknown routes use {"detail": "Not Found"}
the mobile app has three error parsers`,
 file:`tasks_app.py`,lang:`py`,code:`@app.exception_handler(DomainError)        # look here: only one error type has a handler; the others use framework defaults
async def domain_error(request, exc): ...`,
 opts:["Clients should parse whichever shape arrives, as error bodies are informal","Register handlers that produce one documented error shape","Return 200 for all errors, so clients never need to parse them at all","Remove error bodies, since status codes are enough for every client"],ans:1,
 exp:`One error format everywhere (see the REST page: problem+json) lets clients use a single code path.`}
];
