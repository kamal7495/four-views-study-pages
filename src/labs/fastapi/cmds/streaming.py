import time
start_server(); 
print("== streaming a response ==")
t = time.perf_counter(); first = None; chunks = []
with httpx.stream("GET", BASE + "/stream", timeout=10) as r:
    for part in r.iter_text():
        if first is None: first = time.perf_counter() - t
        chunks.append((round(time.perf_counter() - t, 2), part.strip()))
print("time to the first chunk %.2f s, to the last %.2f s; chunks arrived at %s" % (first, time.perf_counter() - t, [c[0] for c in chunks]))
t = time.perf_counter(); r = httpx.get(BASE + "/stream", timeout=10); print("a client that waits for the whole body gets all %d lines after %.2f s: %r" % (len(r.text.split()) // 2, time.perf_counter() - t, r.text.replace("\n", " | ")))
print("streaming lets the caller start work, or show progress, before the response is complete; the total time is unchanged")
