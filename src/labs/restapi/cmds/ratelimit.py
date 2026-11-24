import time, random
c = client(); reset(c)
print("== a token bucket: capacity 5, refill 2 per second ==")
codes = []; t0 = time.monotonic()
for i in range(8): r = c.get("/v1/limited", headers=H()); codes.append(r.status_code); ra = r.headers.get("retry-after")
print("8 requests as fast as possible: %s (last Retry-After: %s second)" % (codes, ra))
print(show(c.get("/v1/limited", headers=H()), keys=("retry-after",)))
print("another client has its own bucket: %s" % show(c.get("/v1/limited", headers=H("bob")), keys=()))
print()
print("== a client that retries well, and one that does not (counts depend on timing; the recorded run is shown) ==")
reset(c); t = time.monotonic(); codes = [c.get("/v1/limited", headers=H()).status_code for _ in range(200)]
print("tight loop of 200 requests in %.2f s: %d answered, %d rejected with 429" % (time.monotonic() - t, codes.count(200), codes.count(429)))
reset(c); rng = random.Random(1); sent = ok = 0; t = time.monotonic()
while ok < 15 and time.monotonic() - t < 20:
    r = c.get("/v1/limited", headers=H()); sent += 1
    if r.status_code == 200: ok += 1
    elif r.status_code == 429: time.sleep(float(r.headers["retry-after"]) + rng.uniform(0, 0.2))
print("a client that honours Retry-After (with jitter) got 15 answers with %d requests (%d rejected) in %.1f s" % (sent, sent - ok, time.monotonic() - t))
print("rejected requests still cost the server a parse, an auth check and a response, so a tight retry loop is itself a load problem")
