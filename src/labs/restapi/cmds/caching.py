c = client(); reset(c)
r = c.post("/v1/orders", json={"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 2}]}, headers=H()); oid = r.json()["id"]
print("== conditional GET ==")
r1 = c.get("/v1/orders/%d" % oid, headers=H()); tag = r1.headers["etag"]; print(show(r1, keys=("etag", "cache-control")))
r2 = c.get("/v1/orders/%d" % oid, headers=H(**{"If-None-Match": tag})); print(show(r2, keys=("etag",)), " <- no body: %d bytes against %d" % (len(r2.content), len(r1.content)))
c.patch("/v1/orders/%d" % oid, json={"status": "paid"}, headers=H())
r3 = c.get("/v1/orders/%d" % oid, headers=H(**{"If-None-Match": tag})); print("after a change the old validator no longer matches: %s" % show(r3, keys=("etag",)))
print()
print("== the lost update, and optimistic concurrency with If-Match ==")
reset(c); oid = c.post("/v1/orders", json={"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H()).json()["id"]
t_a = c.get("/v1/orders/%d" % oid, headers=H()).headers["etag"]; t_b = c.get("/v1/orders/%d" % oid, headers=H()).headers["etag"]
print("two clients read the order and both hold ETag %s" % t_a)
print("client A:", show(c.put("/v1/orders/%d" % oid, json={"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 10}]}, headers=H(**{"If-Match": t_a})), keys=("etag",)))
print("client B:", show(c.put("/v1/orders/%d" % oid, json={"customer": "Acme", "items": [{"sku": "GADGET", "qty": 1}]}, headers=H(**{"If-Match": t_b})), keys=()))
print("client C sends no If-Match:", show(c.put("/v1/orders/%d" % oid, json={"customer": "Acme", "items": [{"sku": "GADGET", "qty": 1}]}, headers=H()), keys=()))
print("B's write was refused instead of silently overwriting A's; B must re-read, merge and retry")
