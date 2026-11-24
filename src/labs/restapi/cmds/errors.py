c = client(); reset(c)
print("== status codes and error bodies (RFC 9457 application/problem+json) ==")
cases = [("missing token", lambda: c.get("/v1/orders")), ("garbage token", lambda: c.get("/v1/orders", headers={"Authorization": "Bearer abc.def"})),
 ("read-only token tries to write", lambda: c.post("/v1/orders", json={"customer": "A", "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H("reader"))),
 ("malformed JSON", lambda: c.post("/v1/orders", content=b"{not json", headers=H(**{"Content-Type": "application/json"}))),
 ("valid JSON, invalid values", lambda: c.post("/v1/orders", json={"customer": "", "items": [{"sku": "x", "qty": 0}]}, headers=H())),
 ("unknown id", lambda: c.get("/v1/orders/999", headers=H())), ("wrong type in path", lambda: c.get("/v1/orders/abc", headers=H())),
 ("unsupported status value", lambda: c.patch("/v1/orders/1", json={"status": "teleported"}, headers=H()))]
c.post("/v1/orders", json={"customer": "A", "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H())
for label, f in cases:
    r = f(); print("%-30s %s" % (label, show(r, keys=("content-type", "www-authenticate"))))
print()
print("== the codes this lab uses ==")
for code, meaning in ((200, "OK, with a body"), (201, "Created, with Location"), (204, "No content (DELETE)"), (304, "Not modified (cache validation)"), (400, "Malformed request"), (401, "Not authenticated"), (403, "Authenticated but not allowed"), (404, "No such resource, also for other users' objects"), (409, "Conflict with the current state"), (412, "Precondition failed (If-Match)"), (422, "Well-formed but invalid"), (428, "Precondition required"), (429, "Too many requests"), (500, "Server bug")): print("  %d %s" % (code, meaning))
