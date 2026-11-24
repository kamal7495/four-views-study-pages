/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'stack',short:'FastAPI, ASGI',title:`What FastAPI is: Starlette, Pydantic and an ASGI server`,
 body:[
  `FastAPI is a thin layer that connects two libraries. Starlette provides the ASGI web machinery (routing, requests, responses, middleware, WebSockets); Pydantic provides data validation and serialisation from Python type hints. An ASGI server such as uvicorn runs the application and speaks HTTP. The lab's service was one file, tasks_app.py, started with python -m uvicorn tasks_app:app, and every behaviour below came from declarations in that file, not from framework configuration.`,
  `The idea to hold on to is that the function signature is the contract: parameter types, defaults, constraints, request and response models all become validation, serialisation and an OpenAPI document at once. Fewer places to write the same rule means fewer places for the code, the documentation and the clients to disagree.`],
 analogy:`Like a form whose printed boxes both tell the applicant what to write and tell the clerk how to check it: one definition, used by everyone.`,
 codes:[
  {file:'Instead of: parsing and validating by hand in each handler',lang:'py',code:`@app.route("/items/<item_id>")
def read_item(item_id):
    try: item_id = int(item_id)
    except ValueError: return {"error": "bad id"}, 400`},
  {file:'Try: declare the types and let the framework validate',lang:'py',code:`@app.get("/items/{item_id}")
def read_item(item_id: Annotated[int, Path(ge=1)], q: Optional[str] = None, limit: Annotated[int, Query(ge=1, le=100)] = 10): ...`}],
 say:`FastAPI combines Starlette's web layer with Pydantic validation, driven by type hints, and runs on an ASGI server like uvicorn.`},

{id:'params',short:'Parameters, validation',title:`Path and query parameters: typed, validated and documented`,
 body:[
  `Parameters are declared as function arguments: names in the path become path parameters, other simple types become query parameters, and annotations add constraints. In the lab /items/7?q=drill&limit=3 returned the values with their types, /items/abc returned 422 with the error type int_parsing and its location (path, item_id), /items/0 failed ge=1 and limit=500 failed le=100. A missing optional q became null and a missing limit took its default of 10.`,
  `The same declarations produced the documentation: the OpenAPI document listed item_id as a required integer path parameter and limit as an integer with minimum 1, maximum 100 and default 10, and /docs served an interactive page. Validate every input at the edge with real bounds (an unbounded limit is a way to read a whole table) and decide how you want validation errors shaped, because the default body is FastAPI's own format.`],
 analogy:`Like a customs desk that checks every declaration against a printed list: wrong type, out of range or missing, the traveller is turned back with a note saying which box was wrong.`,
 codes:[
  {file:'Instead of: an unbounded query parameter',lang:'py',code:`@app.get("/items")
def list_items(limit: int = 10): return db.fetch(limit)        # limit=10000000 reads the table`},
  {file:'Try: constrain it in the signature',lang:'py',code:`def list_items(limit: Annotated[int, Query(ge=1, le=100)] = 10): ...      # 422 outside 1 to 100`}],
 say:`I declare parameter types and bounds in the signature so every input is validated at the edge and documented in the OpenAPI schema.`},

{id:'models',short:'Pydantic models',title:`Pydantic models: parsing, validators and clear errors`,
 body:[
  `A model describes a body: field types, constraints and validators. The lab's UserIn required a name of 2 to 30 characters, an email matching a pattern and a password of at least 8 characters, and a validator cleaned the name (the input "  ada lovelace " was stored as "Ada Lovelace"). Invalid bodies returned 422 with one entry per field: a short name, a bad email and a short password gave string_too_short, string_pattern_mismatch and string_too_short; missing fields gave missing. Unknown extra fields were ignored by default.`,
  `Models are for the boundary: validate and convert incoming data into typed objects once, then pass those objects inward. Decide on extra-field behaviour (ignore or forbid) deliberately, keep business rules that need other data (such as a duplicate email) in the service layer, and raise domain errors for them so a handler can turn them into a response (the lab returned 409).`],
 analogy:`Like an intake nurse who writes everything on a standard chart in standard units: the doctors never see the raw scribbles.`,
 codes:[
  {file:'Instead of: dict access and manual checks',lang:'py',code:`def create_user(body: dict):
    if len(body.get("password", "")) < 8: raise HTTPException(400, "short")        # one rule at a time, no field detail`},
  {file:'Try: a model with constraints and a validator',lang:'py',code:`class UserIn(BaseModel):
    name: str = Field(min_length=2, max_length=30)
    password: str = Field(min_length=8)
    @field_validator("name")
    @classmethod
    def clean(cls, v): return v.strip().title()`}],
 say:`Pydantic models parse and validate once at the boundary and produce field-level 422 errors, and domain rules become explicit exceptions.`},

{id:'response',short:'response_model',title:`response_model: an allowlist for what leaves the service`,
 body:[
  `The response model filters and documents the output. In the lab the stored user dictionary contained the password; POST /users with response_model=UserOut returned only id, name and email. The same body returned from /users/unfiltered, with no response model, contained the password in plain text. A response model is a safety net: if someone adds a field to the stored record later, it does not leak by default.`,
  `Use separate input and output models (UserIn, UserOut) rather than one model with flags, set the status code for creation (201), and test the output shape explicitly, because the failing test in the lab found exactly the endpoint that returned the password. Treat any endpoint without a response model as suspect and review it.`],
 analogy:`Like a reception desk handing out only the badge, not the whole personnel file it was printed from.`,
 codes:[
  {file:'Instead of: returning the stored record',lang:'py',code:`@app.post("/users")
def create_user(u: UserIn): return store(u)        # includes the password`},
  {file:'Try: an explicit output model',lang:'py',code:`@app.post("/users", response_model=UserOut, status_code=201)
def create_user(u: UserIn): return store(u)        # only id, name, email are sent`}],
 say:`I always declare a response model as an allowlist of what leaves the service, with separate input and output models.`},

{id:'depends',short:'Dependency injection',title:`Dependency injection with Depends`,
 body:[
  `A dependency is a function whose result FastAPI computes and passes to your handler: a database session, the current user, pagination settings. Dependencies can depend on other dependencies, are cached per request, and appear in the OpenAPI document. In the lab /me depended on current_user, which depended on get_db; with no X-User header the request failed with 401, and the events show that the database dependency still ran and was closed (db open, db closed), while a successful call recorded db open, handler ran, db closed.`,
  `The big payoff is testing: app.dependency_overrides replaces a dependency without touching the handler. Overriding get_db with a fake store changed the result from db_users 0 to 3 and clearing the override restored it. Use dependencies for anything with setup, teardown, configuration or identity, keep them small, and prefer yield dependencies for resources that must be released.`],
 analogy:`Like a kitchen where the handler asks for "a clean pan and the day's menu" and the pass supplies them, so a test can swap in a toy pan.`,
 codes:[
  {file:'Instead of: a module-level connection used everywhere',lang:'py',code:`DB = connect()                       # created at import, shared, hard to replace in tests
@app.get("/me")
def me(): return DB.query(...)`},
  {file:'Try: a yield dependency, overridable in tests',lang:'py',code:`def get_db():
    db = connect()
    try: yield db
    finally: db.close()
@app.get("/me")
def me(db=Depends(get_db)): ...        # tests: app.dependency_overrides[get_db] = fake_db`}],
 say:`Depends supplies resources and identity to handlers, runs cleanup after the response, and can be overridden in tests.`},

{id:'async',short:'async or def',title:`async def, def and the event loop`,
 body:[
  `FastAPI runs async def handlers on the event loop and plain def handlers in a thread pool. Ten concurrent requests that each waited 0.2 s took 0.23 s for the def endpoint (threads), 0.23 s for async def with await asyncio.sleep (the loop switches to other requests while waiting) and 2.09 s for async def with time.sleep, which blocks the single event loop so the requests run one after another. While the blocking endpoint was busy a /health request took 0.98 s instead of 0.01 s: a health check can fail because of unrelated work.`,
  `The rule: inside async def only await things that yield (async database drivers, httpx.AsyncClient, asyncio.sleep); if you must call blocking code (a synchronous library, time.sleep, a CPU-heavy loop), use a plain def endpoint or run it in a thread (run_in_threadpool, asyncio.to_thread). CPU-bound work does not benefit from either; use processes or a queue. Measure before you choose.`],
 analogy:`Like a single waiter who can serve many tables while the kitchen cooks, until one table asks him to stand and watch its soup: then everybody waits.`,
 codes:[
  {file:'Instead of: blocking inside async def',lang:'py',code:`@app.get("/report")
async def report(): time.sleep(2); return {...}       # the whole server stalls for 2 seconds`},
  {file:'Try: await, or a plain def, or a thread',lang:'py',code:`@app.get("/report")
async def report(): return await asyncio.to_thread(build_report)         # or: def report(): ... (runs in the pool)`}],
 say:`async def must not block: I await non-blocking calls, use plain def or a thread for blocking code, and measure with concurrent requests.`},

{id:'background',short:'Background, lifespan',title:`Background tasks and the application lifespan`,
 body:[
  `BackgroundTasks run after the response is sent, in the same process: the lab's POST /orders-bg returned 202 in 0.00 s and the audit event appeared about 0.3 s later. That is convenient for small follow-ups (send an email, write an audit line) but weak for important work: if the process stops first the task is lost, retries do not exist, and a task that raises is invisible to the caller (the lab's failing task returned 202 and recorded nothing, with the error only in the server log). Work that must not be lost belongs in a queue with a worker.`,
  `The lifespan context manager runs code at startup and shutdown: the lab logged startup while running and shutdown after SIGTERM. Open shared resources (connection pools, clients, model files) there, not at import time, so they exist once per worker, are closed cleanly and are available to tests. Handle SIGTERM gracefully so in-flight requests finish.`],
 analogy:`Background tasks are a note on the fridge ("send the email later"); a queue is a job ticket in a system that survives the cook going home.`,
 codes:[
  {file:'Instead of: important work in a background task',lang:'py',code:`@app.post("/payments")
def pay(tasks: BackgroundTasks): tasks.add_task(charge_card); return {"ok": True}        # lost if the process dies`},
  {file:'Try: enqueue durably, open resources in the lifespan',lang:'py',code:`@asynccontextmanager
async def lifespan(app):
    app.state.pool = await create_pool(); yield; await app.state.pool.close()
@app.post("/payments", status_code=202)
async def pay(req: Request): await req.app.state.queue.put(job); return {"queued": True}`}],
 say:`Background tasks are for small, loss-tolerant follow-ups; durable work goes to a queue, and shared resources are opened and closed in the lifespan.`},

{id:'middleware',short:'Middleware, errors',title:`Middleware and exception handlers`,
 body:[
  `Middleware wraps every request and response. The lab's middleware set X-Request-ID (generated when missing, propagated when the client sent one, as with trace-1234) and X-Process-Time-ms (206 ms for the 0.2 s endpoint), and the headers also appeared on 422 responses and on responses produced by exception handlers. A request id on every response and every log line is what lets you follow one request through several services.`,
  `Exception handlers convert exceptions into responses in one place: the endpoint raised DomainError("order is already shipped") and the registered handler returned 409 with a stable body, with no try/except in the handler. Keep middleware light (it runs on every request), mind the order in which it is added, and do not catch exceptions in endpoints only to rebuild the same error shape.`],
 analogy:`Like the security desk at a building entrance: it stamps every visitor and logs the time, whichever office they came for.`,
 codes:[
  {file:'Instead of: the same try/except in every endpoint',lang:'py',code:`@app.get("/orders/{id}")
def get(id: int):
    try: return service.get(id)
    except Shipped: return JSONResponse({"error": "conflict"}, 409)        # repeated everywhere`},
  {file:'Try: one registered handler, one middleware',lang:'py',code:`@app.exception_handler(DomainError)
async def domain_error(request, exc): return JSONResponse({"error": "conflict", "detail": exc.message}, 409)
@app.middleware("http")
async def request_id(request, call_next): r = await call_next(request); r.headers["X-Request-ID"] = ...; return r`}],
 say:`Middleware adds cross-cutting headers and timing to every request, and exception handlers keep error shapes consistent without try/except in endpoints.`},

{id:'streaming',short:'Streaming',title:`Streaming responses`,
 body:[
  `A StreamingResponse sends data as it is produced. The lab's /stream yielded five chunks 0.1 s apart: the first arrived at 0.00 s and the last at 0.41 s, with the whole response complete at 0.51 s, while a client that waited for the full body saw nothing for the entire 0.51 s. Streaming is the right shape for large files, long exports, server-sent events and token-by-token model output: the caller starts work or shows progress immediately and the server never holds the whole payload in memory.`,
  `Mind the details: clients and proxies must not buffer the response, errors after the first byte cannot change the status code (design for a final error marker in the stream), and a slow reader holds a connection open, so apply time limits and backpressure. Generators that block belong in a thread, for the same reason as any async handler.`],
 analogy:`Like a live broadcast against a recorded film: the audience can start watching at once, but you cannot take back what was already aired.`,
 codes:[
  {file:'Instead of: building the whole export in memory',lang:'py',code:`@app.get("/export")
def export(): return "\\n".join(row for row in db.all_rows())        # gigabytes in RAM before the first byte`},
  {file:'Try: yield rows as they come',lang:'py',code:`@app.get("/export")
async def export():
    async def gen():
        async for row in db.stream_rows(): yield row + "\\n"
    return StreamingResponse(gen(), media_type="text/plain")`}],
 say:`I stream large or incremental responses so the first byte arrives early and memory stays flat, and I plan for errors after streaming has begun.`},

{id:'testing',short:'Testing',title:`Testing a FastAPI service`,
 body:[
  `TestClient runs the application in the same process with no server and no network, so tests are fast and can override dependencies. The lab ran seven tests in 0.01 s: six passed and one failed on purpose, because the /users/unfiltered endpoint returned the password (the list of keys was id, name, email, password). Starting a real server took 0.13 s and one request to it 0.8 ms; both are fine, but the in-process client needs no start-up and no free port. Newer Starlette versions prefer the httpx2 package for the test client; the lab's installed version printed a deprecation warning about it.`,
  `Test pyramid for services: many fast unit tests of logic, route tests through TestClient with dependencies overridden, a few contract tests against the OpenAPI document, and a handful of end-to-end tests against a deployed instance. Assert the shape of responses, the status codes of failures, authorisation, and what must never appear (passwords, internal ids). Keep tests independent: reset shared state between them.`],
 analogy:`Like rehearsing a play on the stage with the actors but without the audience: all the lines are tested at a fraction of the cost of an opening night.`,
 codes:[
  {file:'Instead of: testing only through a manually started server',lang:'text',code:`start the server, curl a few URLs, eyeball the output`},
  {file:'Try: in-process tests with overridden dependencies',lang:'py',code:`def test_me_uses_the_fake_db():
    app.dependency_overrides[get_db] = lambda: {"users": {1: 1, 2: 2}}
    try: assert client.get("/me", headers={"X-User": "ada"}).json()["db_users"] == 2
    finally: app.dependency_overrides.clear()`}],
 say:`I test routes in-process with TestClient and dependency overrides, assert what must not leak, and keep a few end-to-end tests for the deployed service.`},

{id:'workers',short:'Workers, state',title:`Workers, processes and shared state`,
 body:[
  `uvicorn --workers 2 starts two processes, each with its own memory and its own event loop. Of 40 requests to /health, 32 were answered by one process and 8 by the other (which worker answers is up to the operating system, so the split varies from run to run). A module-level counter incremented 10 times ended at 6 in one process and 4 in the other; the true total was 10. In-memory state (counters, caches, sessions, rate-limit buckets) is per process.`,
  `Shared state belongs in a database, a cache or a queue. Plan the number of workers from CPU cores and from how much of each request is waiting; behind a process manager or an orchestrator, one process per container and several containers is common. Each worker runs the lifespan, so startup work (loading a model, opening pools) runs once per worker: budget the memory.`],
 analogy:`Like two cashiers each keeping their own tally on a notepad: the total is only right when someone adds the notepads together.`,
 codes:[
  {file:'Instead of: a counter in a module variable',lang:'py',code:`COUNTER = {"n": 0}
@app.post("/counter")
def counter(): COUNTER["n"] += 1; return COUNTER        # wrong with two workers`},
  {file:'Try: state in a shared store',lang:'py',code:`@app.post("/counter")
async def counter(redis=Depends(get_redis)): return {"n": await redis.incr("counter")}        # atomic, shared by every worker`}],
 say:`Each worker is a separate process with its own memory, so anything that must be shared lives in a database, cache or queue.`},

{id:'config',short:'Configuration, deploy',title:`Configuration, health checks and graceful shutdown`,
 body:[
  `Configuration comes from the environment (database URLs, secrets, feature flags), read once into a settings object that is a dependency, never hard-coded and never committed. The lab read LIFESPAN_LOG from the environment to decide where to write. Provide a cheap /health endpoint (the lab's returned status and process id) for liveness, and, where dependencies matter, a separate readiness check that verifies them; remember that a blocked event loop makes a health check slow (0.98 s in the lab) and can get a healthy process killed.`,
  `On shutdown, the server stops accepting connections, finishes in-flight requests and runs the lifespan cleanup; the lab's log showed startup then shutdown after SIGTERM. Set sensible timeouts, log in a structured way with the request id, expose metrics (latency, errors by status) and run the same image everywhere with only the configuration changing. The Docker page applies exactly this to the same service.`],
 analogy:`Like a shop that opens with a checklist, answers "are you open?" quickly, and at closing time finishes serving the queue before locking the door.`,
 codes:[
  {file:'Instead of: constants in the code',lang:'py',code:`DB_URL = "postgres://admin:hunter2@prod-db/orders"        # in git, and the same in every environment`},
  {file:'Try: environment-driven settings as a dependency',lang:'py',code:`class Settings: db_url = os.environ["DB_URL"]; log_level = os.environ.get("LOG_LEVEL", "info")
@lru_cache
def get_settings(): return Settings()
@app.get("/health")
def health(): return {"status": "ok"}        # liveness only; readiness checks dependencies separately`}],
 say:`I take configuration from the environment, expose fast liveness and slower readiness checks, and rely on graceful shutdown with structured, request-id logging.`}
];
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Declare typed parameters and read the generated documentation`,
 what:`Start the lab service (tasks_app.py, FastAPI with uvicorn on port 8792) and call /items/{item_id} with valid and invalid path and query parameters, then read the OpenAPI document and the interactive docs page that FastAPI generated from the same signature. Predict which calls give 422 and where the error says the problem is.`,
 files:[{name:`tasks_app.py (parameters)`,lang:`py`,code:`@app.get("/health")
def health(): return {"status": "ok", "pid": os.getpid()}
@app.get("/items/{item_id}")
def read_item(item_id: Annotated[int, Path(ge=1)], q: Optional[str] = None, limit: Annotated[int, Query(ge=1, le=100)] = 10): return {"item_id": item_id, "q": q, "limit": limit}`},
  {name:`cmds/params.py`,lang:`py`,code:`start_server(); c = httpx.Client(base_url=BASE, timeout=5)
print("== path and query parameters are declared with types; FastAPI validates and documents them ==")
for path in ("/items/7?q=drill&limit=3", "/items/7", "/items/abc", "/items/0", "/items/7?limit=500", "/items/7?limit=ten"):
    r = c.get(path); print(show(r, keys=()))
print()
print("== the validation error body FastAPI produces by default ==")
print(c.get("/items/abc").json())
print()
print("== documentation generated from the same declarations ==")
spec = c.get("/openapi.json").json(); op = spec["paths"]["/items/{item_id}"]["get"]
print("OpenAPI %s; GET /items/{item_id} parameters: %s" % (spec["openapi"], [(p["name"], p["in"], p["schema"].get("type"), p["required"]) for p in op["parameters"]]))
print("limit schema: %s" % spec["paths"]["/items/{item_id}"]["get"]["parameters"][2]["schema"])
d = c.get("/docs"); print("GET /docs -> %d %s, %d bytes (interactive documentation page)" % (d.status_code, d.headers["content-type"], len(d.content)))`}],
 hood:`With item_id and limit declared as typed, bounded parameters, /items/7?q=drill&limit=3 returned 200 with the values, a missing limit took its default of 10, and a missing q became null. /items/abc failed with int_parsing at [path, item_id], /items/0 failed ge=1, limit=500 failed le=100 and limit=ten failed int_parsing at [query, limit]. The OpenAPI document (3.1.0) listed item_id as a required integer path parameter and limit as an integer with minimum 1, maximum 100 and default 10, and /docs returned an HTML page of 1,012 bytes.`,
 run:{cmd:`$ python lab.py params
== path and query parameters are declared with types; FastAPI validates and documents them ==
GET /items/7?q=drill&limit=3 -> 200  {"item_id":7,"q":"drill","limit":3}
GET /items/7 -> 200  {"item_id":7,"q":null,"limit":10}
GET /items/abc -> 422  {"detail":[{"type":"int_parsing","loc":["path","item_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","...
GET /items/0 -> 422  {"detail":[{"type":"greater_than_equal","loc":["path","item_id"],"msg":"Input should be greater than or equal to 1","input":"0","ctx":{"g...
GET /items/7?limit=500 -> 422  {"detail":[{"type":"less_than_equal","loc":["query","limit"],"msg":"Input should be less than or equal to 100","input":"500","ctx":{"le":...
GET /items/7?limit=ten -> 422  {"detail":[{"type":"int_parsing","loc":["query","limit"],"msg":"Input should be a valid integer, unable to parse string as an integer","i...

== the validation error body FastAPI produces by default ==
{'detail': [{'type': 'int_parsing', 'loc': ['path', 'item_id'], 'msg': 'Input should be a valid integer, unable to parse string as an integer', 'input': 'abc'}]}

== documentation generated from the same declarations ==
OpenAPI 3.1.0; GET /items/{item_id} parameters: [('item_id', 'path', 'integer', True), ('q', 'query', None, False), ('limit', 'query', 'integer', False)]
limit schema: {'type': 'integer', 'maximum': 100, 'minimum': 1, 'default': 10, 'title': 'Limit'}
GET /docs -> 200 text/html; charset=utf-8, 1012 bytes (interactive documentation page)`}},

{title:`Validate bodies with Pydantic and filter responses with response_model`,
 what:`Create users through a model with constraints and a validator, compare an endpoint with a response model against one without, send three invalid bodies and trigger a domain error. Predict which field names appear in the 422 errors and what the unfiltered endpoint returns.`,
 files:[{name:`tasks_app.py (models)`,lang:`py`,code:`class UserIn(BaseModel):
    name: str = Field(min_length=2, max_length=30); email: str = Field(pattern=r"^[^@\\s]+@[^@\\s]+\\.[a-z]{2,}$"); password: str = Field(min_length=8)
    @field_validator("name")
    @classmethod
    def clean(cls, v): return v.strip().title()
class UserOut(BaseModel):
    id: int; name: str; email: str
USERS: dict = {}
@app.post("/users", response_model=UserOut, status_code=201)
def create_user(u: UserIn):
    if any(x["email"] == u.email for x in USERS.values()): raise DomainError("email already registered")
    uid = len(USERS) + 1; USERS[uid] = {"id": uid, **u.model_dump()}; return USERS[uid]            # the stored dict contains the password; response_model removes it
@app.post("/users/unfiltered", status_code=201)
def create_user_unfiltered(u: UserIn): return {"id": 0, **u.model_dump()}                              # the same body returned without a response model: leaks the password`},
  {name:`cmds/models.py`,lang:`py`,code:`start_server(); c = httpx.Client(base_url=BASE, timeout=5)
print("== request and response models ==")
ok = {"name": "  ada lovelace ", "email": "ada@example.com", "password": "correct-horse"}
r = c.post("/users", json=ok); print(show(r, keys=()))
print("note: the name was cleaned by a validator, and the response has no password field")
print()
print("== the same body returned without a response model ==")
r = c.post("/users/unfiltered", json=ok); print(show(r, keys=()))
print("-> the password is in the response: a response model is an allowlist of what leaves the service")
print()
print("== validation, with one error per field ==")
for label, body in (("short name, bad email, short password", {"name": "A", "email": "nope", "password": "short"}), ("missing fields", {"name": "Bob"}), ("extra unknown field is ignored", dict(ok, email="bob@example.com", admin=True))):
    r = c.post("/users", json=body); print("%-38s %d %s" % (label, r.status_code, [(e["loc"][-1], e["type"]) for e in r.json()["detail"]] if r.status_code == 422 else r.json()))
print()
print("== a domain rule and an exception handler ==")
print(show(c.post("/users", json=ok), keys=()))
print(show(c.get("/conflict"), keys=()))`}],
 hood:`The name "  ada lovelace " was cleaned to "Ada Lovelace" by the validator, and the response of POST /users contained id, name and email only. The same body sent to /users/unfiltered, which has no response model, came back with the password in it. A short name, a bad email and a short password gave string_too_short, string_pattern_mismatch and string_too_short, one per field; missing fields gave missing; an extra unknown field was ignored (201). A duplicate email raised DomainError and the registered handler returned 409.`,
 run:{cmd:`$ python lab.py models
== request and response models ==
POST /users -> 201  {"id":1,"name":"Ada Lovelace","email":"ada@example.com"}
note: the name was cleaned by a validator, and the response has no password field

== the same body returned without a response model ==
POST /users/unfiltered -> 201  {"id":0,"name":"Ada Lovelace","email":"ada@example.com","password":"correct-horse"}
-> the password is in the response: a response model is an allowlist of what leaves the service

== validation, with one error per field ==
short name, bad email, short password  422 [('name', 'string_too_short'), ('email', 'string_pattern_mismatch'), ('password', 'string_too_short')]
missing fields                         422 [('email', 'missing'), ('password', 'missing')]
extra unknown field is ignored         201 {'id': 2, 'name': 'Ada Lovelace', 'email': 'bob@example.com'}

== a domain rule and an exception handler ==
POST /users -> 409  {"error":"conflict","detail":"email already registered"}
GET /conflict -> 409  {"error":"conflict","detail":"order is already shipped"}`}},

{title:`Wire dependencies and replace one in a test`,
 what:`Call /me, which depends on current_user, which depends on a yield dependency get_db, with and without the X-User header, record the order of events, then run the same app in-process with TestClient and override get_db. Predict what happens to get_db when authentication fails.`,
 files:[{name:`tasks_app.py (dependencies)`,lang:`py`,code:`def get_db():
    EVENTS.append("db open")
    try: yield {"users": USERS}
    finally: EVENTS.append("db closed")
def current_user(x_user: Annotated[Optional[str], Header()] = None, db=Depends(get_db)):
    if x_user is None: raise HTTPException(401, "missing X-User")
    return {"name": x_user, "db_users": len(db["users"])}
@app.get("/me")
def me(user=Depends(current_user)): EVENTS.append("handler ran"); return user`},
  {name:`cmds/deps.py`,lang:`py`,code:`start_server(); c = httpx.Client(base_url=BASE, timeout=5)
print("== dependencies: Depends builds the arguments of a handler ==")
c.post("/events/clear")
print(show(c.get("/me"), keys=())); print("events after a failed auth:", c.get("/events").json()["events"])
c.post("/events/clear")
print(show(c.get("/me", headers={"X-User": "ada"}), keys=())); print("events after a successful call:", c.get("/events").json()["events"])
print("the dependency with yield opens a resource before the handler and closes it afterwards, even when authentication fails")
print()
print("== replacing a dependency in a test (no server, no database) ==")
from fastapi.testclient import TestClient
import tasks_app
tc = TestClient(tasks_app.app)
print("before override:", tc.get("/me", headers={"X-User": "ada"}).json())
tasks_app.app.dependency_overrides[tasks_app.get_db] = lambda: {"users": {1: "x", 2: "y", 3: "z"}}
print("with get_db overridden:", tc.get("/me", headers={"X-User": "ada"}).json())
tasks_app.app.dependency_overrides.clear()
print("overrides cleared:", tc.get("/me", headers={"X-User": "ada"}).json())`}],
 hood:`With no X-User header /me returned 401 and the events were [db open, db closed]: the database dependency ran and was cleaned up even though the request failed. A successful call recorded [db open, handler ran, db closed] and returned db_users 0. In-process, overriding get_db with a fake store changed db_users to 3, and clearing the override restored 0.`,
 run:{cmd:`$ python lab.py deps
== dependencies: Depends builds the arguments of a handler ==
GET /me -> 401  {"detail":"missing X-User"}
events after a failed auth: ['db open', 'db closed']
GET /me -> 200  {"name":"ada","db_users":0}
events after a successful call: ['db open', 'handler ran', 'db closed']
the dependency with yield opens a resource before the handler and closes it afterwards, even when authentication fails

== replacing a dependency in a test (no server, no database) ==
before override: {'name': 'ada', 'db_users': 0}
with get_db overridden: {'name': 'ada', 'db_users': 3}
overrides cleared: {'name': 'ada', 'db_users': 0}`}},

{title:`Measure def, async def with await and async def that blocks`,
 what:`Send 10 concurrent requests, each waiting 0.2 s, to three endpoints: a plain def, an async def that awaits asyncio.sleep, and an async def that calls time.sleep. Then probe /health while five blocking requests are in flight. Predict the three total times.`,
 files:[{name:`tasks_app.py (three kinds of handler)`,lang:`py`,code:`@app.get("/work/sync")
def work_sync(): time.sleep(0.2); return {"done": True}                                    # runs in a worker thread
@app.get("/work/async-blocking")
async def work_async_blocking(): time.sleep(0.2); return {"done": True}                    # blocks the event loop
@app.get("/work/async-awaiting")
async def work_async_awaiting(): await asyncio.sleep(0.2); return {"done": True}           # yields to the loop`},
  {name:`cmds/concurrency.py`,lang:`py`,code:`import concurrent.futures, time
start_server(); c = httpx.Client(base_url=BASE, timeout=30)
def timed(path, n=10):
    t = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(n) as ex: rs = list(ex.map(lambda _: httpx.get(BASE + path, timeout=30), range(n)))
    return time.perf_counter() - t, [r.status_code for r in rs].count(200)
print("10 concurrent requests, each of which waits 0.2 s")
print("%-22s %10s %s" % ("endpoint", "total time", "what it does"))
for path, what in (("/work/sync", "def with time.sleep: runs in a worker thread"), ("/work/async-awaiting", "async def with await asyncio.sleep: yields to the event loop"), ("/work/async-blocking", "async def with time.sleep: blocks the event loop")):
    timed(path, 2); t, ok = timed(path); print("%-22s %9.2f s  %s (%d of 10 answered)" % (path.split("/")[-1], t, what, ok))
print("ideal for 10 parallel waits is about 0.2 s; 10 one after another would be 2.0 s")
print()
print("== a health check while the event loop is blocked ==")
import threading
res = {}
def probe(): time.sleep(0.05); t = time.perf_counter(); r = httpx.get(BASE + "/health", timeout=30); res["t"] = time.perf_counter() - t
for path in ("/work/async-awaiting", "/work/async-blocking"):
    th = threading.Thread(target=probe); th.start()
    with concurrent.futures.ThreadPoolExecutor(5) as ex: list(ex.map(lambda _: httpx.get(BASE + path, timeout=30), range(5)))
    th.join(); print("while 5 requests to %-22s are running, /health took %.2f s" % (path.split("/")[-1], res["t"]))`}],
 hood:`The def endpoint finished the 10 requests in 0.23 s (they ran in worker threads), the awaiting async def in 0.23 s, and the blocking async def in 2.09 s: the single event loop was held for 0.2 s by each request in turn. While five requests to the blocking endpoint were running, /health took 0.98 s; during the awaiting endpoint it took 0.01 s.`,
 run:{cmd:`$ python lab.py concurrency
10 concurrent requests, each of which waits 0.2 s
endpoint               total time what it does
sync                        0.23 s  def with time.sleep: runs in a worker thread (10 of 10 answered)
async-awaiting              0.23 s  async def with await asyncio.sleep: yields to the event loop (10 of 10 answered)
async-blocking              2.09 s  async def with time.sleep: blocks the event loop (10 of 10 answered)
ideal for 10 parallel waits is about 0.2 s; 10 one after another would be 2.0 s

== a health check while the event loop is blocked ==
while 5 requests to async-awaiting         are running, /health took 0.01 s
while 5 requests to async-blocking         are running, /health took 0.98 s`}},

{title:`Run work after the response, and watch startup and shutdown`,
 what:`Post to an endpoint that schedules a 0.3 s background task, check the events immediately and half a second later, schedule a task that raises, and read a log written by the lifespan context manager before and after SIGTERM. Predict what the caller sees when the task fails.`,
 files:[{name:`tasks_app.py (lifespan and background tasks)`,lang:`py`,code:`EVENTS: List[str] = []
LIFESPAN_LOG = os.environ.get("LIFESPAN_LOG")
@contextlib.asynccontextmanager
async def lifespan(app):
    EVENTS.append("startup"); (open(LIFESPAN_LOG, "a").write("startup\\n") if LIFESPAN_LOG else None)
    yield
    (open(LIFESPAN_LOG, "a").write("shutdown\\n") if LIFESPAN_LOG else None)
app = FastAPI(title="Tasks service", version="1.0.0", lifespan=lifespan)
...
def write_audit(msg: str): time.sleep(0.3); EVENTS.append("audit: " + msg)
@app.post("/orders-bg", status_code=202)
def order_bg(tasks: BackgroundTasks): tasks.add_task(write_audit, "order accepted"); return {"accepted": True}
def failing_audit(msg: str): raise RuntimeError("audit store unavailable")
@app.post("/orders-bg-fail", status_code=202)
def order_bg_fail(tasks: BackgroundTasks): tasks.add_task(failing_audit, "x"); return {"accepted": True}`},
  {name:`cmds/background.py`,lang:`py`,code:`import time
LOG = "/tmp/fastapi-lab-lifespan.log"
if os.path.exists(LOG): os.remove(LOG)
p = start_server(env={"LIFESPAN_LOG": LOG}); c = httpx.Client(base_url=BASE, timeout=5)
print("== background tasks run after the response is sent ==")
c.post("/events/clear"); t = time.perf_counter(); r = c.post("/orders-bg"); dt = time.perf_counter() - t
print("%s in %.2f s; events right after the response: %s" % (show(r, keys=()), dt, c.get("/events").json()["events"]))
time.sleep(0.5); print("events 0.5 s later: %s" % c.get("/events").json()["events"])
print("the handler returned immediately although the task needs 0.3 s; if the process dies first the task is lost and its failures are invisible to the caller, so use a queue for work that must not be lost")
c.post("/events/clear"); r = c.post("/orders-bg-fail"); time.sleep(0.3); print("a task that raises: %s, events afterwards: %s (the client saw a success; the error is only in the server log)" % (show(r, keys=()), c.get("/events").json()["events"]))
print()
print("== lifespan: startup and shutdown ==")
print("lifespan log while running: %s" % open(LOG).read().split())
p.terminate(); p.wait(5); print("lifespan log after SIGTERM: %s" % open(LOG).read().split())`}],
 hood:`POST /orders-bg returned 202 in 0.00 s with no events yet, and the audit event appeared 0.3 s later. A task that raised returned the same 202 and recorded nothing, with the error visible only in the server log. The lifespan log read [startup] while the server ran and [startup, shutdown] after SIGTERM.`,
 run:{cmd:`$ python lab.py background
== background tasks run after the response is sent ==
POST /orders-bg -> 202  {"accepted":true} in 0.00 s; events right after the response: []
events 0.5 s later: ['audit: order accepted']
the handler returned immediately although the task needs 0.3 s; if the process dies first the task is lost and its failures are invisible to the caller, so use a queue for work that must not be lost
a task that raises: POST /orders-bg-fail -> 202  {"accepted":true}, events afterwards: [] (the client saw a success; the error is only in the server log)

== lifespan: startup and shutdown ==
lifespan log while running: ['startup']
lifespan log after SIGTERM: ['startup', 'shutdown']`}},

{title:`Add a request id with middleware and map errors with a handler`,
 what:`Send requests through middleware that adds X-Request-ID and X-Process-Time-ms, including an incoming id, a slow endpoint, a validation error and a domain error, and look at an unknown route and a wrong method. Predict which responses carry the headers.`,
 files:[{name:`tasks_app.py (middleware and handler)`,lang:`py`,code:`class DomainError(Exception):
    def __init__(self, message): self.message = message
@app.exception_handler(DomainError)
async def domain_error(request, exc): return JSONResponse({"error": "conflict", "detail": exc.message}, status_code=409)
@app.middleware("http")
async def timing(request: Request, call_next):
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:8]; t = time.perf_counter(); r = await call_next(request)
    r.headers["X-Request-ID"] = rid; r.headers["X-Process-Time-ms"] = "%.0f" % ((time.perf_counter() - t) * 1000); return r`},
  {name:`cmds/middleware.py`,lang:`py`,code:`start_server(); c = httpx.Client(base_url=BASE, timeout=5)
print("== middleware wraps every request ==")
print(show(c.get("/health")))
print(show(c.get("/health", headers={"X-Request-ID": "trace-1234"})), "  <- an incoming id is propagated")
r = c.get("/work/sync"); print(show(r), "  <- X-Process-Time-ms measures the whole handler (0.2 s of sleeping)")
print(show(c.get("/items/abc"), keys=("x-request-id",)), "  <- also added to error responses")
print(show(c.get("/conflict"), keys=("x-request-id",)), "  <- and to responses from exception handlers")
print()
print("== exception handlers turn domain errors into responses ==")
print(show(c.get("/conflict"), keys=()))
print("the handler raised DomainError; the registered handler produced 409 and a stable body, with no try/except in the endpoint")
print()
print("== unknown routes and wrong methods ==")
print(show(c.get("/nope"), keys=())); print(show(c.delete("/health"), keys=("allow",)))`}],
 hood:`A generated id was added when missing and trace-1234 was propagated when sent; the 0.2 s endpoint reported X-Process-Time-ms of 206. The headers also appeared on the 422 and on the 409 produced by the exception handler. The endpoint only raised DomainError; the handler produced the 409 with a stable body. An unknown route gave 404 and DELETE /health gave 405 with Allow: GET.`,
 run:{cmd:`$ python lab.py middleware
== middleware wraps every request ==
GET /health -> 200 {'content-type': 'application/json', 'x-request-id': '6012d299', 'x-process-time-ms': '0'} {"status":"ok","pid":49494}
GET /health -> 200 {'content-type': 'application/json', 'x-request-id': 'trace-1234', 'x-process-time-ms': '0'} {"status":"ok","pid":49494}   <- an incoming id is propagated
GET /work/sync -> 200 {'content-type': 'application/json', 'x-request-id': '2507f89b', 'x-process-time-ms': '205'} {"done":true}   <- X-Process-Time-ms measures the whole handler (0.2 s of sleeping)
GET /items/abc -> 422 {'x-request-id': 'aba7babb'} {"detail":[{"type":"int_parsing","loc":["path","item_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","...   <- also added to error responses
GET /conflict -> 409 {'x-request-id': '8f4ccbdd'} {"error":"conflict","detail":"order is already shipped"}   <- and to responses from exception handlers

== exception handlers turn domain errors into responses ==
GET /conflict -> 409  {"error":"conflict","detail":"order is already shipped"}
the handler raised DomainError; the registered handler produced 409 and a stable body, with no try/except in the endpoint

== unknown routes and wrong methods ==
GET /nope -> 404  {"detail":"Not Found"}
DELETE /health -> 405 {'allow': 'GET'} {"detail":"Method Not Allowed"}`}},

{title:`Stream a response and see when the data arrives`,
 what:`Read an endpoint that yields five chunks 0.1 s apart as a stream and as a whole body, and note when each chunk arrives. Predict the time to the first chunk and the total.`,
 files:[{name:`tasks_app.py (streaming)`,lang:`py`,code:`@app.get("/stream")
async def stream():
    async def gen():
        for i in range(5): yield "chunk %d\\n" % i; await asyncio.sleep(0.1)
    return StreamingResponse(gen(), media_type="text/plain")`},
  {name:`cmds/streaming.py`,lang:`py`,code:`import time
start_server(); 
print("== streaming a response ==")
t = time.perf_counter(); first = None; chunks = []
with httpx.stream("GET", BASE + "/stream", timeout=10) as r:
    for part in r.iter_text():
        if first is None: first = time.perf_counter() - t
        chunks.append((round(time.perf_counter() - t, 2), part.strip()))
print("time to the first chunk %.2f s, to the last %.2f s; chunks arrived at %s" % (first, time.perf_counter() - t, [c[0] for c in chunks]))
t = time.perf_counter(); r = httpx.get(BASE + "/stream", timeout=10); print("a client that waits for the whole body gets all %d lines after %.2f s: %r" % (len(r.text.split()) // 2, time.perf_counter() - t, r.text.replace("\\n", " | ")))
print("streaming lets the caller start work, or show progress, before the response is complete; the total time is unchanged")`}],
 hood:`The first chunk arrived at 0.00 s and the chunks at 0.0, 0.11, 0.21, 0.31 and 0.41 s, with the whole response finished at 0.51 s. A client that waited for the whole body received all five lines after 0.51 s. Streaming changes when the caller can start, not the total time.`,
 run:{cmd:`$ python lab.py streaming
== streaming a response ==
time to the first chunk 0.01 s, to the last 0.51 s; chunks arrived at [0.01, 0.11, 0.21, 0.31, 0.41]
a client that waits for the whole body gets all 5 lines after 0.52 s: 'chunk 0 | chunk 1 | chunk 2 | chunk 3 | chunk 4 | '
streaming lets the caller start work, or show progress, before the response is complete; the total time is unchanged`}},

{title:`Test in-process with TestClient`,
 what:`Run seven tests against the app without starting a server: validation, response shape, a conflict, authentication, a dependency override and a check that no endpoint returns the password. Predict which test fails.`,
 files:[{name:`cmds/testing.py`,lang:`py`,code:`import time
import warnings; warnings.filterwarnings("ignore")
from fastapi.testclient import TestClient
import tasks_app
tc = TestClient(tasks_app.app)
results = []; T0 = time.perf_counter()
def test(fn):
    try: fn(); results.append((fn.__name__, "pass", ""))
    except AssertionError as e: results.append((fn.__name__, "FAIL", str(e)[:70]))
@test
def health_ok(): assert tc.get("/health").json()["status"] == "ok"
@test
def item_validation(): assert tc.get("/items/abc").status_code == 422
@test
def user_response_has_no_password():
    r = tc.post("/users", json={"name": "Test User", "email": "t@example.com", "password": "longenough"}); assert r.status_code == 201 and "password" not in r.json(), r.text
@test
def duplicate_email_conflicts():
    body = {"name": "Dup User", "email": "dup@example.com", "password": "longenough"}; tc.post("/users", json=body); assert tc.post("/users", json=body).status_code == 409
@test
def auth_required(): assert tc.get("/me").status_code == 401
@test
def me_uses_overridden_db():
    tasks_app.app.dependency_overrides[tasks_app.get_db] = lambda: {"users": {1: 1, 2: 2}}
    try: assert tc.get("/me", headers={"X-User": "ada"}).json()["db_users"] == 2
    finally: tasks_app.app.dependency_overrides.clear()
@test
def unfiltered_endpoint_hides_password():
    r = tc.post("/users/unfiltered", json={"name": "Leak Test", "email": "l@example.com", "password": "longenough"}); assert "password" not in r.json(), "password present in %s" % list(r.json())
print("== tests with TestClient: no server process, no network ==")
dt = time.perf_counter() - T0
for name, res, why in results: print("%-36s %s %s" % (name, res, why))
print("%d tests, %d passed, %d failed; the 7 tests above ran in %.2f s in one process" % (len(results), sum(r[1] == "pass" for r in results), sum(r[1] == "FAIL" for r in results), dt))
print("the failing test is the point: it found the endpoint that returns the password")
print()
print("== the same assertion against a running server ==")
t0 = time.perf_counter(); start_server(); boot = time.perf_counter() - t0; c = httpx.Client(base_url=BASE, timeout=5); t = time.perf_counter(); c.get("/health"); print("starting a real server took %.2f s; one request to it then took %.1f ms; a TestClient call needs no startup at all" % (boot, (time.perf_counter() - t) * 1000))`}],
 hood:`Six tests passed and one failed: unfiltered_endpoint_hides_password, with the message that password was present in [id, name, email, password]. The seven tests ran in 0.01 s in one process. Starting a real server took 0.13 s and one request to it 0.8 ms. The failing test is the point of testing the shape of responses.`,
 run:{cmd:`$ python lab.py testing
== tests with TestClient: no server process, no network ==
health_ok                            pass 
item_validation                      pass 
user_response_has_no_password        pass 
duplicate_email_conflicts            pass 
auth_required                        pass 
me_uses_overridden_db                pass 
unfiltered_endpoint_hides_password   FAIL password present in ['id', 'name', 'email', 'password']
7 tests, 6 passed, 1 failed; the 7 tests above ran in 0.01 s in one process
the failing test is the point: it found the endpoint that returns the password

== the same assertion against a running server ==
starting a real server took 0.13 s; one request to it then took 0.8 ms; a TestClient call needs no startup at all`}},

{title:`Run two workers and meet per-process state`,
 what:`Start uvicorn with two workers, send 40 requests to /health and 10 increments to an in-memory counter, each over a new connection, and see which process answers. Which worker answers is up to the operating system, so the recorded run is shown. Predict the counter values.`,
 files:[{name:`cmds/workers.py`,lang:`py`,code:`import collections
p = start_server(workers=2); 
print("== uvicorn --workers 2: two processes, each with its own memory (one new connection per request, so the OS can spread them) ==")
pids = collections.Counter(httpx.get(BASE + "/health", timeout=5).json()["pid"] for _ in range(40)); print("40 requests to /health were served by %d processes: %s" % (len(pids), dict(pids)))
rs = [httpx.post(BASE + "/counter", timeout=5).json() for _ in range(10)]
print("10 POST /counter calls returned (n, pid): %s" % [(r["n"], str(r["pid"])[-3:]) for r in rs])
by = collections.defaultdict(list)
for r in rs: by[r["pid"]].append(r["n"])
print("per process the counters are %s; the true total is 10, so in-memory state is wrong as soon as there is more than one process" % {str(k)[-3:]: v for k, v in by.items()})
print("shared state belongs in a database, a cache or a queue, not in a module-level variable")`}],
 hood:`The 40 /health requests were answered by two processes (32 and 8 in the recorded run). Ten increments of the in-memory counter returned values 1 to 6 from one process and 1 to 4 from the other, while the true total is 10: module-level state is per process. With one connection reused for every request, a single worker answered all of them, which is why the lab opens a new connection each time.`,
 run:{cmd:`$ python lab.py workers
== uvicorn --workers 2: two processes, each with its own memory (one new connection per request, so the OS can spread them) ==
40 requests to /health were served by 2 processes: {49503: 32, 49502: 8}
10 POST /counter calls returned (n, pid): [(1, '502'), (1, '503'), (2, '503'), (3, '503'), (4, '503'), (5, '503'), (2, '502'), (6, '503'), (3, '502'), (4, '502')]
per process the counters are {'502': [1, 2, 3, 4], '503': [1, 2, 3, 4, 5, 6]}; the true total is 10, so in-memory state is wrong as soon as there is more than one process
shared state belongs in a database, a cache or a queue, not in a module-level variable`}}
];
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
