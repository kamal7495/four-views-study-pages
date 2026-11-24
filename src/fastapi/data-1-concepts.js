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
