import httpx, time
c = client(); reset(c)
body = {"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 1}]}
print("## d01  the retry that charged the customer twice")
short = httpx.Client(base_url=BASE, timeout=0.3)
for _ in range(2):
    try: short.post("/v1/orders", json=body, headers=H(**{"X-Debug-Delay": "1.0"}))
    except httpx.ReadTimeout: pass
time.sleep(2.2); print("two timed-out POSTs without an Idempotency-Key created %d orders" % len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"]))
reset(c)
print("\n## d02  the page that skipped a row")
for i in range(1, 13): c.post("/v1/orders", json={"customer": "C%d" % i, "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H())
p1 = [o["id"] for o in c.get("/v1/orders", params={"limit": 5, "offset": 0}, headers=H()).json()["items"]]; c.delete("/v1/orders/2", headers=H())
p2 = [o["id"] for o in c.get("/v1/orders", params={"limit": 5, "offset": 5}, headers=H()).json()["items"]]; print("offset pages: %s then %s: id 6 never appears" % (p1, p2))
reset(c)
print("\n## d03  two updates, the first silently lost")
oid = c.post("/v1/orders", json=body, headers=H()).json()["id"]
a = c.get("/v1/orders/%d" % oid, headers=H()).json()["status"]; b = c.get("/v1/orders/%d" % oid, headers=H()).json()["status"]
c.patch("/v1/orders/%d" % oid, json={"status": "paid"}, headers=H()); c.patch("/v1/orders/%d" % oid, json={"status": "cancelled"}, headers=H())
print("both clients read status %r; A sets paid, B sets cancelled; final status %r and no error was raised (last write wins)" % (a, c.get("/v1/orders/%d" % oid, headers=H()).json()["status"]))
print("\n## d04  alice reads bob's order")
bid = c.post("/v1/orders", json={"customer": "Bob Ltd", "items": [{"sku": "GADGET", "qty": 9}]}, headers=H("bob")).json()["id"]
print("insecure endpoint: %s; secure endpoint: %s" % (c.get("/v1/insecure/orders/%d" % bid, headers=H("alice")).status_code, c.get("/v1/orders/%d" % bid, headers=H("alice")).status_code))
print("\n## d05  the client that broke when the field was renamed")
o = c.get("/v2/orders/%d" % oid, headers=H()).json(); print("v2 keys: %s; a v1 client reading o['customer'] gets: %s" % (sorted(o), "KeyError" if "customer" not in o else "ok"))
print("\n## d06  the retry loop that made the outage worse")
reset(c); t = time.monotonic(); codes = [c.get("/v1/limited", headers=H()).status_code for _ in range(200)]; print("200 immediate retries: %d answered, %d rejected in %.2f s" % (codes.count(200), codes.count(429), time.monotonic() - t))
reset(c)
print("\n## d07  DELETE reported as a failure on retry")
oid = c.post("/v1/orders", json=body, headers=H()).json()["id"]; d1 = c.delete("/v1/orders/%d" % oid, headers=H()).status_code; d2 = c.delete("/v1/orders/%d" % oid, headers=H()).status_code; print("first DELETE %d, retry %d: the order is gone either way" % (d1, d2))
print("\n## d08  the update that keeps getting 412")
oid = c.post("/v1/orders", json=body, headers=H()).json()["id"]; tag = c.get("/v1/orders/%d" % oid, headers=H()).headers["etag"]; c.patch("/v1/orders/%d" % oid, json={"status": "paid"}, headers=H())
for i in range(2): print("retry %d with the same ETag: %d" % (i + 1, c.put("/v1/orders/%d" % oid, json=body, headers=H(**{"If-Match": tag})).status_code))
fresh = c.get("/v1/orders/%d" % oid, headers=H()).headers["etag"]; print("after re-reading and sending the new ETag: %d" % c.put("/v1/orders/%d" % oid, json=body, headers=H(**{"If-Match": fresh})).status_code)
print("\n## d09  the field that made every old client fail")
r = c.post("/v1/orders", json={"customer": "Acme"}, headers=H()); print("a client that does not know about a newly required field (here: items) gets %d: %s" % (r.status_code, [e["field"] + " " + e["message"] for e in r.json()["errors"]]))
print("\n## d10  one idempotency key for the whole session")
k = {"Idempotency-Key": "session-1"}; r1 = c.post("/v1/orders", json=body, headers=H(**k)); r2 = c.post("/v1/orders", json={"customer": "Other", "items": [{"sku": "GADGET", "qty": 2}]}, headers=H(**k))
print("first order with the key: %d; a different order with the same key: %d %s" % (r1.status_code, r2.status_code, r2.json()["title"]))
