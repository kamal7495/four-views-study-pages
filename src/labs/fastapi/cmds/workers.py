import collections
p = start_server(workers=2); 
print("== uvicorn --workers 2: two processes, each with its own memory (one new connection per request, so the OS can spread them) ==")
pids = collections.Counter(httpx.get(BASE + "/health", timeout=5).json()["pid"] for _ in range(40)); print("40 requests to /health were served by %d processes: %s" % (len(pids), dict(pids)))
rs = [httpx.post(BASE + "/counter", timeout=5).json() for _ in range(10)]
print("10 POST /counter calls returned (n, pid): %s" % [(r["n"], str(r["pid"])[-3:]) for r in rs])
by = collections.defaultdict(list)
for r in rs: by[r["pid"]].append(r["n"])
print("per process the counters are %s; the true total is 10, so in-memory state is wrong as soon as there is more than one process" % {str(k)[-3:]: v for k, v in by.items()})
print("shared state belongs in a database, a cache or a queue, not in a module-level variable")
