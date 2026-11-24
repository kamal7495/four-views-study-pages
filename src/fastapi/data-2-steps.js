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
