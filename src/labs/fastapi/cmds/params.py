start_server(); c = httpx.Client(base_url=BASE, timeout=5)
print("== path and query parameters are declared with types; FastAPI validates and documents them ==")
for path in ("/items/7?q=drill&limit=3", "/items/7", "/items/abc", "/items/0", "/items/7?limit=500", "/items/7?limit=ten"):
    r = c.get(path); print(show(r, keys=()))
print()
print("== the validation error body FastAPI produces by default ==")
print(c.get("/items/abc").json())
print()
print("== documentation generated from the same declarations ==")
spec = c.get("/openapi.json").json(); op = spec["paths"]["/items/{item_id}"]["get"]
print("OpenAPI %s; GET /items/{item_id} parameters: %s" % (spec["openapi"], [(p["name"], p["in"], p["schema"].get("type"), p["required"]) for p in op["parameters"]]))
print("limit schema: %s" % spec["paths"]["/items/{item_id}"]["get"]["parameters"][2]["schema"])
d = c.get("/docs"); print("GET /docs -> %d %s, %d bytes (interactive documentation page)" % (d.status_code, d.headers["content-type"], len(d.content)))
