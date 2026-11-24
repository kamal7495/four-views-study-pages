import concurrent.futures, time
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
    th.join(); print("while 5 requests to %-22s are running, /health took %.2f s" % (path.split("/")[-1], res["t"]))
