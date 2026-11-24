import time, threading, concurrent.futures, collections, warnings
warnings.filterwarnings("ignore")
start_server(); c = httpx.Client(base_url=BASE, timeout=30)
print("## d01  the health check that took a second")
res = {}
def probe(): time.sleep(0.05); t = time.perf_counter(); httpx.get(BASE + "/health", timeout=30); res["t"] = time.perf_counter() - t
th = threading.Thread(target=probe); th.start()
with concurrent.futures.ThreadPoolExecutor(5) as ex: list(ex.map(lambda _: httpx.get(BASE + "/work/async-blocking", timeout=30), range(5)))
th.join(); print("while 5 requests to an async def endpoint with time.sleep were running, /health took %.2f s (it takes about 0.01 s otherwise)" % res["t"])
print("\n## d02  the response that contained the password")
body = {"name": "Ada Lovelace", "email": "ada@example.com", "password": "correct-horse"}
print("without a response model: %s" % list(c.post("/users/unfiltered", json=body).json())); print("with response_model=UserOut: %s" % list(c.post("/users", json=body).json()))
print("\n## d03  the counter that is wrong with two workers")
c.post("/counter"); print("with one worker the counter after 10 calls is 10")
p2 = start_server(workers=2, port=8793); rs = [httpx.post("http://127.0.0.1:8793/counter", timeout=5).json() for _ in range(10)]
by = collections.defaultdict(list)
for r in rs: by[r["pid"]].append(r["n"])
print("with two workers the counters are %s" % [v for v in by.values()])
print("\n## d04  the unit test that needs a database")
from fastapi.testclient import TestClient
import tasks_app
tc = TestClient(tasks_app.app); print("without an override /me reads the real store: db_users = %d" % tc.get("/me", headers={"X-User": "ada"}).json()["db_users"])
tasks_app.app.dependency_overrides[tasks_app.get_db] = lambda: {"users": {1: 1, 2: 2, 3: 3}}; print("with dependency_overrides: db_users = %d" % tc.get("/me", headers={"X-User": "ada"}).json()["db_users"]); tasks_app.app.dependency_overrides.clear()
print("\n## d05  the client that waited for the whole stream")
t = time.perf_counter(); first = None
with httpx.stream("GET", BASE + "/stream", timeout=10) as r:
    for part in r.iter_text():
        if first is None: first = time.perf_counter() - t
print("first chunk after %.2f s, complete after %.2f s; a client that reads the whole body sees nothing for the full %.2f s" % (first, time.perf_counter() - t, time.perf_counter() - t))
print("\n## d06  logs that cannot be correlated")
print("request id generated when missing: %s; propagated when sent: %s" % (c.get("/health").headers["x-request-id"], c.get("/health", headers={"X-Request-ID": "trace-1234"}).headers["x-request-id"]))
print("\n## d07  the query parameter with no bound")
print("limit=500 with Query(le=100): %d; limit=100: %d" % (c.get("/items/1?limit=500").status_code, c.get("/items/1?limit=100").status_code))
print("\n## d08  a type that is not what the client sent")
r = c.get("/items/abc"); print("GET /items/abc -> %d %s at %s" % (r.status_code, r.json()["detail"][0]["type"], r.json()["detail"][0]["loc"]))
print("\n## d09  a resource opened at import time instead of in the lifespan")
print("lifespan events are run by the server: startup recorded: %s; an import-time connection would exist before the server (and in every worker process) and has no shutdown hook" % ("startup" in c.get("/events").json()["events"]))
print("\n## d10  the background task that failed silently")
c.post("/events/clear"); r = c.post("/orders-bg-fail"); time.sleep(0.3); print("client saw %d %s; events afterwards: %s (nothing recorded and nothing reported to the caller)" % (r.status_code, r.text, c.get("/events").json()["events"]))
