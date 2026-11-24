import base64, json
c = client(); reset(c)
print("== authentication and authorisation ==")
a = c.post("/v1/orders", json={"customer": "Alice Ltd", "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H("alice")).json()["id"]
b = c.post("/v1/orders", json={"customer": "Bob Ltd", "items": [{"sku": "GADGET", "qty": 9}]}, headers=H("bob")).json()["id"]
print("alice owns order %d, bob owns order %d" % (a, b))
tok = H("alice")["Authorization"][7:]; payload = tok.split(".")[0]; print("a token is a signed claim set: %s . %s" % (json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))), tok.split(".")[1]))
forged = base64.urlsafe_b64encode(json.dumps({"sub": "alice", "scope": ["orders:read", "orders:write", "admin"]}).encode()).decode().rstrip("=") + "." + tok.split(".")[1]
print("changing the claims but keeping the old signature: %s" % show(c.get("/v1/orders", headers={"Authorization": "Bearer " + forged}), keys=()))
print()
print("== 401 against 403 ==")
print("no token:                 %s" % show(c.get("/v1/orders"), keys=("www-authenticate",)))
print("token without write scope: %s" % show(c.post("/v1/orders", json={"customer": "x", "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H("reader")), keys=()))
print()
print("== object-level authorisation (the most common API flaw) ==")
print("secure endpoint, alice asks for bob's order:   %s" % show(c.get("/v1/orders/%d" % b, headers=H("alice")), keys=()))
print("insecure endpoint, alice asks for bob's order: %s" % show(c.get("/v1/insecure/orders/%d" % b, headers=H("alice")), keys=()))
leaked = [c.get("/v1/insecure/orders/%d" % i, headers=H("alice")) for i in range(1, 4)]
print("alice walks ids 1 to 3 on the insecure endpoint and reads %d orders, %d of them not hers" % (sum(r.status_code == 200 for r in leaked), sum(r.status_code == 200 and r.json()["customer"] != "Alice Ltd" for r in leaked)))
print("walking ids on the secure endpoint: %s" % [c.get("/v1/orders/%d" % i, headers=H("alice")).status_code for i in range(1, 4)])
print("the secure endpoint answers 404, not 403, for other users' objects, so it does not confirm that the id exists")
