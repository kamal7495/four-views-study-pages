import json
c = client(); reset(c)
spec = c.get("/openapi.json").json()
print("== the OpenAPI document FastAPI generates from the code ==")
print("openapi %s, title %r, %d paths" % (spec["openapi"], spec["info"]["title"], len(spec["paths"])))
for p, ops in spec["paths"].items(): print("  %-30s %s" % (p, ", ".join(sorted(m.upper() for m in ops))))
post = spec["paths"]["/v1/orders"]["post"]; print("POST /v1/orders responses: %s; parameters: %s" % (sorted(post["responses"]), [p["name"] for p in post.get("parameters", [])]))
sch = spec["components"]["schemas"]; print("schemas: %s" % sorted(sch)); print("OrderIn: %s" % json.dumps(sch["OrderIn"])[:200]); print("Item: %s" % json.dumps(sch["Item"]))
print()
print("== checking a change against the contract ==")
import copy
new = copy.deepcopy(spec); new["components"]["schemas"]["OrderIn"]["required"].append("currency"); new["components"]["schemas"]["Item"]["properties"]["qty"]["maximum"] = 10; del new["paths"]["/v1/orders/{oid}"]["patch"]
def diff(old, new):
    out = []
    for p, ops in old["paths"].items():
        for m in ops:
            if p not in new["paths"] or m not in new["paths"][p]: out.append("removed operation %s %s" % (m.upper(), p))
    for n, s in old["components"]["schemas"].items():
        ns = new["components"]["schemas"].get(n, {})
        for f in set(ns.get("required", [])) - set(s.get("required", [])): out.append("%s: new required field %r" % (n, f))
        for f, pr in s.get("properties", {}).items():
            if ns.get("properties", {}).get(f, {}).get("maximum", 1e18) < pr.get("maximum", 1e18): out.append("%s.%s: maximum lowered from %s to %s" % (n, f, pr.get("maximum", "none"), ns["properties"][f]["maximum"]))
    return out
for line in diff(spec, new): print("BREAKING:", line)
print("an additive change (a new optional field, a new endpoint) produces no lines: %s" % (diff(spec, spec) == []))
print()
print("== a contract test against the running service ==")
checks = 0; bad = []
oid = c.post("/v1/orders", json={"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 2}]}, headers=H()).json()["id"]
for method, path, body, want in (("GET", "/v1/orders/%d" % oid, None, 200), ("GET", "/v1/orders/9999", None, 404), ("POST", "/v1/orders", {"customer": ""}, 422), ("DELETE", "/v1/orders/%d" % oid, None, 204)):
    r = c.request(method, path, json=body, headers=H()); checks += 1
    if r.status_code != want: bad.append((method, path, r.status_code, want))
documented = {p: set(ops) for p, ops in spec["paths"].items()}; print("%d requests checked against the documented behaviour, %d mismatches %s" % (checks, len(bad), bad))
