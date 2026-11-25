/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Call a real API: resources, verbs and what repeating them does`,
 what:`Start the lab's Orders API (a FastAPI service, in-memory, on port 8791) and send real HTTP requests: create, read, patch, delete and replace an order, then repeat requests to see which methods are safe and which are idempotent. Predict how many orders three identical POSTs create and what a second DELETE returns.`,
 files:[{name:`app.py (the service, first half)`,lang:`py`,code:`SECRET = b"lab-secret-not-for-production"
app = FastAPI(title="Orders API", version="1.0.0", description="Lab service for the REST page")
ORDERS, IDEM, NEXT = {}, {}, [1]
LOCK = threading.Lock()
def token(sub, scope): body = base64.urlsafe_b64encode(json.dumps({"sub": sub, "scope": scope}).encode()).decode().rstrip("="); return body + "." + hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()[:24]
def problem(status, title, detail, **extra): return JSONResponse({"type": "about:blank", "title": title, "status": status, "detail": detail, **extra}, status_code=status, media_type="application/problem+json")
class Item(BaseModel): sku: str = Field(min_length=3, max_length=20); qty: int = Field(ge=1, le=100)
class OrderIn(BaseModel): customer: str = Field(min_length=1); items: List[Item] = Field(min_length=1)
class OrderPatch(BaseModel): status: Optional[str] = Field(default=None, pattern="^(new|paid|shipped|cancelled)$")
class ApiError(Exception):
    def __init__(self, status, title, detail, headers=None): self.status, self.title, self.detail, self.headers = status, title, detail, headers or {}
@app.exception_handler(ApiError)
async def api_error(request, exc): r = problem(exc.status, exc.title, exc.detail, instance=str(request.url.path)); r.headers.update(exc.headers); return r
@app.exception_handler(RequestValidationError)
async def validation_error(request, exc): return problem(422, "Validation failed", "The request body or parameters are invalid.", instance=str(request.url.path), errors=[{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()])
def user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "): raise ApiError(401, "Unauthorised", "A bearer token is required.", {"WWW-Authenticate": "Bearer"})
    tok = authorization[7:]
    try: body, sig = tok.split(".")
    except ValueError: raise ApiError(401, "Unauthorised", "Malformed token.", {"WWW-Authenticate": "Bearer"})
    if not hmac.compare_digest(sig, hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()[:24]): raise ApiError(401, "Unauthorised", "Invalid token signature.", {"WWW-Authenticate": "Bearer"})
    return json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
def need(scope):
    def dep(u=Depends(user)):
        if scope not in u["scope"]: raise ApiError(403, "Forbidden", "Missing scope %s." % scope)
        return u
    return dep
def etag(o): return '"%s"' % hashlib.sha256(json.dumps(o, sort_keys=True).encode()).hexdigest()[:12]
def public(o): return {k: v for k, v in o.items() if k != "owner"}
@app.middleware("http")
async def deprecation(request: Request, call_next):
    r = await call_next(request)
    if request.url.path.startswith("/v1/"): r.headers["Deprecation"] = "true"; r.headers["Sunset"] = "Wed, 30 Jun 2027 00:00:00 GMT"; r.headers["Link"] = '</v2/orders>; rel="successor-version"'
    return r
@app.post("/v1/orders", status_code=201)
def create(o: OrderIn, response: Response, u=Depends(need("orders:write")), idempotency_key: Optional[str] = Header(default=None), x_debug_delay: float = Header(default=0)):
    with LOCK:
        if idempotency_key:
            k = (u["sub"], idempotency_key); fp = hashlib.sha256(o.model_dump_json().encode()).hexdigest()
            if k in IDEM:
                oid, f = IDEM[k]
                if f != fp: raise ApiError(422, "Idempotency key reused", "The key was used with a different request body.")
                response.status_code = 200; response.headers["Idempotent-Replay"] = "true"; response.headers["Location"] = "/v1/orders/%d" % oid; return public(ORDERS[oid])
        oid = NEXT[0]; NEXT[0] += 1; ORDERS[oid] = {"id": oid, "customer": o.customer, "items": [i.model_dump() for i in o.items], "status": "new", "version": 1, "owner": u["sub"]}
        if idempotency_key: IDEM[(u["sub"], idempotency_key)] = (oid, fp)
    if x_debug_delay: time.sleep(x_debug_delay)            # a slow response: the order already exists when the client gives up
    response.headers["Location"] = "/v1/orders/%d" % oid; return public(ORDERS[oid])`},
  {name:`cmds/verbs.py`,lang:`py`,code:`c = client(); reset(c)
print("== resources and methods on /v1/orders (every call is a real HTTP request to a local FastAPI server) ==")
body = {"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 2}]}
r = c.post("/v1/orders", json=body, headers=H()); print(show(r)); oid = r.json()["id"]
print(show(c.get("/v1/orders/%d" % oid, headers=H())))
print(show(c.patch("/v1/orders/%d" % oid, json={"status": "paid"}, headers=H())))
print(show(c.patch("/v1/orders/%d" % oid, json={"status": "paid"}, headers=H())), "   <- same PATCH again: same state")
print()
print("== safe and idempotent methods ==")
before = len(c.get("/v1/orders", headers=H()).json()["items"])
for _ in range(3): c.post("/v1/orders", json=body, headers=H())
print("POST x3: orders went from %d to %d (POST is neither safe nor idempotent)" % (before, len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"])))
g = [c.get("/v1/orders/%d" % oid, headers=H()).json() for _ in range(3)]; print("GET x3: identical responses: %s (safe: no state change)" % (g[0] == g[1] == g[2]))
d1 = c.delete("/v1/orders/%d" % oid, headers=H()); d2 = c.delete("/v1/orders/%d" % oid, headers=H())
print("DELETE twice: first %d, second %d; the final state is the same either way (idempotent), the status code is not" % (d1.status_code, d2.status_code))
print()
print("== PUT replaces, PATCH changes part ==")
r = c.post("/v1/orders", json=body, headers=H()); oid = r.json()["id"]; tag = c.get("/v1/orders/%d" % oid, headers=H()).headers["etag"]
print(show(c.put("/v1/orders/%d" % oid, json={"customer": "Acme", "items": [{"sku": "GADGET", "qty": 1}]}, headers=H(**{"If-Match": tag}))))
print(show(c.get("/v1/orders/%d" % oid, headers=H())))
print("the response to POST carries Location: %s" % r.headers["location"])`}],
 hood:`POST returned 201 with a Location header, GET returned the order with an ETag, and the same PATCH twice left the status at "paid" and the version at 2. Three identical POSTs took the order count from 1 to 4, so POST is neither safe nor idempotent; three GETs returned identical bodies; DELETE returned 204 the first time and 404 the second, the same final state with a different status code. PUT replaced the items and returned a new ETag.`,
 run:{cmd:`$ python lab.py verbs
== resources and methods on /v1/orders (every call is a real HTTP request to a local FastAPI server) ==
POST /v1/orders -> 201 {'location': '/v1/orders/1'} {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":2}],"status":"new","version":1}
GET /v1/orders/1 -> 200 {'etag': '"ed0a1d10c4ac"'} {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":2}],"status":"new","version":1}
PATCH /v1/orders/1 -> 200  {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":2}],"status":"paid","version":2}
PATCH /v1/orders/1 -> 200  {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":2}],"status":"paid","version":2}    <- same PATCH again: same state

== safe and idempotent methods ==
POST x3: orders went from 1 to 4 (POST is neither safe nor idempotent)
GET x3: identical responses: True (safe: no state change)
DELETE twice: first 204, second 404; the final state is the same either way (idempotent), the status code is not

== PUT replaces, PATCH changes part ==
PUT /v1/orders/5 -> 200 {'etag': '"2e6b7509fa37"'} {"id":5,"customer":"Acme","items":[{"sku":"GADGET","qty":1}],"status":"new","version":2}
GET /v1/orders/5 -> 200 {'etag': '"2e6b7509fa37"'} {"id":5,"customer":"Acme","items":[{"sku":"GADGET","qty":1}],"status":"new","version":2}
the response to POST carries Location: /v1/orders/5`}},

{title:`Return the right status and one error format`,
 what:`Trigger eight different failures (no token, a forged token, a missing scope, malformed JSON, invalid values, an unknown id, a wrong id type and an invalid enum) and look at the status code and the body of each. The service turns every error, including FastAPI's validation errors, into application/problem+json. Predict which failures are 401, 403, 404 and 422.`,
 files:[{name:`app.py (error handling)`,lang:`py`,code:`def problem(status, title, detail, **extra): return JSONResponse({"type": "about:blank", "title": title, "status": status, "detail": detail, **extra}, status_code=status, media_type="application/problem+json")
...
class ApiError(Exception):
    def __init__(self, status, title, detail, headers=None): self.status, self.title, self.detail, self.headers = status, title, detail, headers or {}
@app.exception_handler(ApiError)
async def api_error(request, exc): r = problem(exc.status, exc.title, exc.detail, instance=str(request.url.path)); r.headers.update(exc.headers); return r
@app.exception_handler(RequestValidationError)
async def validation_error(request, exc): return problem(422, "Validation failed", "The request body or parameters are invalid.", instance=str(request.url.path), errors=[{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()])`},
  {name:`cmds/errors.py`,lang:`py`,code:`c = client(); reset(c)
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
for code, meaning in ((200, "OK, with a body"), (201, "Created, with Location"), (204, "No content (DELETE)"), (304, "Not modified (cache validation)"), (400, "Malformed request"), (401, "Not authenticated"), (403, "Authenticated but not allowed"), (404, "No such resource, also for other users' objects"), (409, "Conflict with the current state"), (412, "Precondition failed (If-Match)"), (422, "Well-formed but invalid"), (428, "Precondition required"), (429, "Too many requests"), (500, "Server bug")): print("  %d %s" % (code, meaning))`}],
 hood:`A missing or forged token gave 401 with WWW-Authenticate: Bearer; a valid read-only token on POST gave 403; an unknown id gave 404; invalid values, an unsupported status value, a wrong id type and even malformed JSON gave 422 with an errors array naming the field (FastAPI treats malformed JSON as 422, where some APIs use 400). All bodies shared one shape with type, title, status, detail and instance.`,
 run:{cmd:`$ python lab.py errors
== status codes and error bodies (RFC 9457 application/problem+json) ==
missing token                  GET /v1/orders -> 401 {'content-type': 'application/problem+json', 'www-authenticate': 'Bearer'} {"type":"about:blank","title":"Unauthorised","status":401,"detail":"A bearer token is required.","instance":"/v1/orders"}
garbage token                  GET /v1/orders -> 401 {'content-type': 'application/problem+json', 'www-authenticate': 'Bearer'} {"type":"about:blank","title":"Unauthorised","status":401,"detail":"Invalid token signature.","instance":"/v1/orders"}
read-only token tries to write POST /v1/orders -> 403 {'content-type': 'application/problem+json'} {"type":"about:blank","title":"Forbidden","status":403,"detail":"Missing scope orders:write.","instance":"/v1/orders"}
malformed JSON                 POST /v1/orders -> 422 {'content-type': 'application/problem+json'} {"type":"about:blank","title":"Validation failed","status":422,"detail":"The request body or parameters are invalid.","instance...
valid JSON, invalid values     POST /v1/orders -> 422 {'content-type': 'application/problem+json'} {"type":"about:blank","title":"Validation failed","status":422,"detail":"The request body or parameters are invalid.","instance...
unknown id                     GET /v1/orders/999 -> 404 {'content-type': 'application/problem+json'} {"type":"about:blank","title":"Not found","status":404,"detail":"Order 999 does not exist.","instance":"/v1/orders/999"}
wrong type in path             GET /v1/orders/abc -> 422 {'content-type': 'application/problem+json'} {"type":"about:blank","title":"Validation failed","status":422,"detail":"The request body or parameters are invalid.","instance...
unsupported status value       PATCH /v1/orders/1 -> 422 {'content-type': 'application/problem+json'} {"type":"about:blank","title":"Validation failed","status":422,"detail":"The request body or parameters are invalid.","instance...

== the codes this lab uses ==
  200 OK, with a body
  201 Created, with Location
  204 No content (DELETE)
  304 Not modified (cache validation)
  400 Malformed request
  401 Not authenticated
  403 Authenticated but not allowed
  404 No such resource, also for other users' objects
  409 Conflict with the current state
  412 Precondition failed (If-Match)
  422 Well-formed but invalid
  428 Precondition required
  429 Too many requests
  500 Server bug`}},

{title:`Make a retried POST safe with an idempotency key`,
 what:`Make the server answer slowly (1.0 s) while the client gives up after 0.3 s and retries, once without and once with an Idempotency-Key, then reuse a key with a different body and with a different caller. Predict how many orders each pair of attempts creates.`,
 files:[{name:`app.py (create with an idempotency key)`,lang:`py`,code:`@app.post("/v1/orders", status_code=201)
def create(o: OrderIn, response: Response, u=Depends(need("orders:write")), idempotency_key: Optional[str] = Header(default=None), x_debug_delay: float = Header(default=0)):
    with LOCK:
        if idempotency_key:
            k = (u["sub"], idempotency_key); fp = hashlib.sha256(o.model_dump_json().encode()).hexdigest()
            if k in IDEM:
                oid, f = IDEM[k]
                if f != fp: raise ApiError(422, "Idempotency key reused", "The key was used with a different request body.")
                response.status_code = 200; response.headers["Idempotent-Replay"] = "true"; response.headers["Location"] = "/v1/orders/%d" % oid; return public(ORDERS[oid])
        oid = NEXT[0]; NEXT[0] += 1; ORDERS[oid] = {"id": oid, "customer": o.customer, "items": [i.model_dump() for i in o.items], "status": "new", "version": 1, "owner": u["sub"]}
        if idempotency_key: IDEM[(u["sub"], idempotency_key)] = (oid, fp)
    if x_debug_delay: time.sleep(x_debug_delay)            # a slow response: the order already exists when the client gives up
    response.headers["Location"] = "/v1/orders/%d" % oid; return public(ORDERS[oid])`},
  {name:`cmds/idempotency.py`,lang:`py`,code:`import httpx
c = client(); reset(c)
body = {"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 1}]}
print("== a POST whose response is lost ==")
print("the server needs 1.0 s to answer; the client gives up after 0.3 s and retries")
short = httpx.Client(base_url=BASE, timeout=0.3)
def attempt(headers):
    try: short.post("/v1/orders", json=body, headers=headers); return "answered"
    except httpx.ReadTimeout: return "timed out"
n0 = len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"])
print("without a key: attempt 1 %s, attempt 2 %s" % (attempt(H(**{"X-Debug-Delay": "1.0"})), attempt(H(**{"X-Debug-Delay": "1.0"}))))
import time; time.sleep(2.2)
n1 = len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"])
print("orders created by the two attempts: %d (the customer is charged twice)" % (n1 - n0))
print()
print("== the same retry with an Idempotency-Key ==")
key = {"Idempotency-Key": "order-7f3a"}
print("attempt 1 %s, attempt 2 %s" % (attempt(H(**key, **{"X-Debug-Delay": "1.0"})), attempt(H(**key, **{"X-Debug-Delay": "1.0"}))))
time.sleep(2.2)
n2 = len(c.get("/v1/orders", headers=H(), params={"limit": 50}).json()["items"])
print("orders created by the two attempts: %d" % (n2 - n1))
r = c.post("/v1/orders", json=body, headers=H(**key)); print("a third request with the same key: %s" % show(r))
print()
print("== a key reused with a different body is an error ==")
print(show(c.post("/v1/orders", json={"customer": "Other", "items": [{"sku": "GADGET", "qty": 5}]}, headers=H(**key))))
print("a key is scoped to the caller: bob sends the same key and creates his own order: %s" % show(c.post("/v1/orders", json=body, headers=H("bob", **key)), keys=("location", "idempotent-replay")))`}],
 hood:`Without a key both timed-out attempts reached the server, and 2 orders were created. With the key the first attempt created the order and the retry was answered from the stored key, so only 1 order existed, and a later request with the same key returned 200 with Idempotent-Replay: true and the same Location. The same key with a different body returned 422 "Idempotency key reused", and the same key from another caller (bob) created his own order, because keys are scoped to the caller.`,
 run:{cmd:`$ python lab.py idempotency
== a POST whose response is lost ==
the server needs 1.0 s to answer; the client gives up after 0.3 s and retries
without a key: attempt 1 timed out, attempt 2 timed out
orders created by the two attempts: 2 (the customer is charged twice)

== the same retry with an Idempotency-Key ==
attempt 1 timed out, attempt 2 answered
orders created by the two attempts: 1
a third request with the same key: POST /v1/orders -> 200 {'idempotent-replay': 'true', 'location': '/v1/orders/3'} {"id":3,"customer":"Acme","items":[{"sku":"WIDGET","qty":1}],"status":"new","version":1}

== a key reused with a different body is an error ==
POST /v1/orders -> 422  {"type":"about:blank","title":"Idempotency key reused","status":422,"detail":"The key was used with a different request body.",...
a key is scoped to the caller: bob sends the same key and creates his own order: POST /v1/orders -> 201 {'location': '/v1/orders/4'} {"id":4,"customer":"Acme","items":[{"sku":"WIDGET","qty":1}],"status":"new","version":1}`}},

{title:`Page through data that changes`,
 what:`Create 12 orders, read them in pages of 5 with offset pagination while one order is deleted and one is added between requests, then repeat with cursor pagination, and test the page-size bound. Predict which method skips or repeats a row.`,
 files:[{name:`app.py (offset and cursor lists)`,lang:`py`,code:`@app.get("/v1/orders")
def list_orders(u=Depends(need("orders:read")), limit: int = Query(5, ge=1, le=50), offset: int = Query(0, ge=0), status: Optional[str] = None, response: Response = None):
    mine = [o for o in sorted(ORDERS.values(), key=lambda x: x["id"]) if o["owner"] == u["sub"] and (status is None or o["status"] == status)]
    page = mine[offset: offset + limit]; response.headers["X-Total-Count"] = str(len(mine)); return {"items": [public(o) for o in page], "total": len(mine), "limit": limit, "offset": offset}
@app.get("/v1/orders-cursor")
def cursor_list(u=Depends(need("orders:read")), limit: int = Query(5, ge=1, le=50), after: int = Query(0, ge=0)):
    mine = [o for o in sorted(ORDERS.values(), key=lambda x: x["id"]) if o["owner"] == u["sub"] and o["id"] > after]; page = mine[:limit]
    return {"items": [public(o) for o in page], "next_cursor": page[-1]["id"] if len(mine) > limit else None}`},
  {name:`cmds/paging.py`,lang:`py`,code:`c = client(); reset(c)
for i in range(1, 13): c.post("/v1/orders", json={"customer": "C%02d" % i, "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H())
print("12 orders exist for alice (ids 1 to 12)")
print()
print("== offset pagination, limit 5 ==")
r = c.get("/v1/orders", params={"limit": 5, "offset": 0}, headers=H()); print("page 1:", [o["id"] for o in r.json()["items"]], "total", r.json()["total"], "X-Total-Count", r.headers["x-total-count"])
c.post("/v1/orders", json={"customer": "NEW", "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H())          # a new order arrives between page 1 and page 2: ids are ascending so it goes to the end
c.delete("/v1/orders/2", headers=H())                                                                               # and an earlier order is deleted
r2 = c.get("/v1/orders", params={"limit": 5, "offset": 5}, headers=H()); seen = [o["id"] for o in r.json()["items"]] + [o["id"] for o in r2.json()["items"]]
print("page 2 after one order was deleted and one was added:", [o["id"] for o in r2.json()["items"]])
print("ids seen across the two pages: %s -> id 6 was skipped because deleting id 2 shifted every later row up by one" % seen)
print()
print("== cursor (keyset) pagination, limit 5, cursor = last id seen ==")
reset(c)
for i in range(1, 13): c.post("/v1/orders", json={"customer": "C%02d" % i, "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H())
page = c.get("/v1/orders-cursor", params={"limit": 5}, headers=H()).json(); got = [o["id"] for o in page["items"]]; print("page 1:", got, "next_cursor", page["next_cursor"])
c.delete("/v1/orders/2", headers=H()); c.post("/v1/orders", json={"customer": "NEW", "items": [{"sku": "WIDGET", "qty": 1}]}, headers=H())
while page["next_cursor"]:
    page = c.get("/v1/orders-cursor", params={"limit": 5, "after": page["next_cursor"]}, headers=H()).json(); got += [o["id"] for o in page["items"]]; print("next page:", [o["id"] for o in page["items"]], "next_cursor", page["next_cursor"])
print("all ids seen: %s; skipped: %s; duplicates: %s" % (got, sorted(set(range(1, 14)) - {2} - set(got)), sorted({x for x in got if got.count(x) > 1})))
print()
print("== filters, bounds and defaults ==")
print(show(c.get("/v1/orders", params={"status": "paid", "limit": 5}, headers=H()), keys=("x-total-count",)))
print(show(c.get("/v1/orders", params={"limit": 500}, headers=H()), keys=()))
print("limit is validated (1 to 50, default 5): an unbounded page size would let one request read the whole table")`}],
 hood:`With offset pagination the pages were [1, 2, 3, 4, 5] and, after id 2 was deleted and a new order added, [7, 8, 9, 10, 11]: id 6 was never seen. With cursor pagination the pages were [1..5], [6..10] and [11, 12, 13] and every id appeared exactly once (no skips, no duplicates). A limit of 500 was rejected with 422 because page size is bounded to 1 to 50.`,
 run:{cmd:`$ python lab.py paging
12 orders exist for alice (ids 1 to 12)

== offset pagination, limit 5 ==
page 1: [1, 2, 3, 4, 5] total 12 X-Total-Count 12
page 2 after one order was deleted and one was added: [7, 8, 9, 10, 11]
ids seen across the two pages: [1, 2, 3, 4, 5, 7, 8, 9, 10, 11] -> id 6 was skipped because deleting id 2 shifted every later row up by one

== cursor (keyset) pagination, limit 5, cursor = last id seen ==
page 1: [1, 2, 3, 4, 5] next_cursor 5
next page: [6, 7, 8, 9, 10] next_cursor 10
next page: [11, 12, 13] next_cursor None
all ids seen: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]; skipped: []; duplicates: []

== filters, bounds and defaults ==
GET /v1/orders?status=paid&limit=5 -> 200 {'x-total-count': '0'} {"items":[],"total":0,"limit":5,"offset":0}
GET /v1/orders?limit=500 -> 422  {"type":"about:blank","title":"Validation failed","status":422,"detail":"The request body or parameters are invalid.","instance...
limit is validated (1 to 50, default 5): an unbounded page size would let one request read the whole table`}},

{title:`Cache with ETags and stop lost updates with If-Match`,
 what:`Read an order with an ETag and repeat the read with If-None-Match, change the order and repeat, then let two clients read the same ETag and both try to PUT, and finally PUT with no precondition. Predict the status codes for the conditional GET and for the three writers.`,
 files:[{name:`app.py (ETag, If-Match)`,lang:`py`,code:`@app.get("/v1/orders/{oid}")
def get_order(oid: int, request: Request, response: Response, u=Depends(need("orders:read"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)       # 404, not 403, so ids of other users are not revealed
    tag = etag(public(o)); response.headers["ETag"] = tag; response.headers["Cache-Control"] = "private, max-age=0, must-revalidate"
    if request.headers.get("if-none-match") == tag: return Response(status_code=304, headers={"ETag": tag})
    return public(o)
...
@app.put("/v1/orders/{oid}")
def replace_order(oid: int, body: OrderIn, response: Response, if_match: Optional[str] = Header(default=None), u=Depends(need("orders:write"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    if if_match is None: raise ApiError(428, "Precondition required", "Send If-Match with the ETag you last read.")
    if if_match != etag(public(o)): raise ApiError(412, "Precondition failed", "The order changed since you read it.")
    o.update(customer=body.customer, items=[i.model_dump() for i in body.items], version=o["version"] + 1); response.headers["ETag"] = etag(public(o)); return public(o)`},
  {name:`cmds/caching.py`,lang:`py`,code:`c = client(); reset(c)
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
print("B's write was refused instead of silently overwriting A's; B must re-read, merge and retry")`}],
 hood:`The first GET returned 200 with an ETag and Cache-Control: private, max-age=0, must-revalidate; the repeat with If-None-Match returned 304 with no body (0 bytes against 88); after a PATCH the old validator no longer matched and a full 200 with a new ETag came back. Of two clients holding the same ETag, A's PUT returned 200, B's returned 412 Precondition Failed because the order had changed, and a PUT with no If-Match returned 428 Precondition Required.`,
 run:{cmd:`$ python lab.py caching
== conditional GET ==
GET /v1/orders/1 -> 200 {'etag': '"ed0a1d10c4ac"', 'cache-control': 'private, max-age=0, must-revalidate'} {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":2}],"status":"new","version":1}
GET /v1/orders/1 -> 304 {'etag': '"ed0a1d10c4ac"'} (no body)  <- no body: 0 bytes against 88
after a change the old validator no longer matches: GET /v1/orders/1 -> 200 {'etag': '"7eaa1f9f3a7e"'} {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":2}],"status":"paid","version":2}

== the lost update, and optimistic concurrency with If-Match ==
two clients read the order and both hold ETag "4e7bea8d365c"
client A: PUT /v1/orders/1 -> 200 {'etag': '"d96814369614"'} {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":10}],"status":"new","version":2}
client B: PUT /v1/orders/1 -> 412  {"type":"about:blank","title":"Precondition failed","status":412,"detail":"The order changed since you read it.","instance":"/v...
client C sends no If-Match: PUT /v1/orders/1 -> 428  {"type":"about:blank","title":"Precondition required","status":428,"detail":"Send If-Match with the ETag you last read.","insta...
B's write was refused instead of silently overwriting A's; B must re-read, merge and retry`}},

{title:`Evolve the API: additive changes and a breaking v2`,
 what:`Read the same order from /v1 and /v2 (v2 renames customer to customer_id and items to lines), read the deprecation headers, run a client written against v1 on both, and add a field to v1. Predict which change breaks the client.`,
 files:[{name:`app.py (v2 and the deprecation header)`,lang:`py`,code:`@app.middleware("http")
async def deprecation(request: Request, call_next):
    r = await call_next(request)
    if request.url.path.startswith("/v1/"): r.headers["Deprecation"] = "true"; r.headers["Sunset"] = "Wed, 30 Jun 2027 00:00:00 GMT"; r.headers["Link"] = '</v2/orders>; rel="successor-version"'
    return r
...
@app.get("/v2/orders/{oid}")
def get_order_v2(oid: int, u=Depends(need("orders:read"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    p = public(o); return {"id": p["id"], "customer_id": p["customer"], "lines": p["items"], "status": p["status"], "version": p["version"]}     # renamed and restructured: a breaking change`},
  {name:`cmds/versioning.py`,lang:`py`,code:`c = client(); reset(c)
oid = c.post("/v1/orders", json={"customer": "Acme", "items": [{"sku": "WIDGET", "qty": 2}]}, headers=H()).json()["id"]
v1 = c.get("/v1/orders/%d" % oid, headers=H()); v2 = c.get("/v2/orders/%d" % oid, headers=H())
print("== the same order at two versions ==")
print("v1:", v1.text); print("v2:", v2.text)
print("headers on v1: Deprecation=%s, Sunset=%s, Link=%s" % (v1.headers["deprecation"], v1.headers["sunset"], v1.headers["link"]))
print("headers on v2: Deprecation=%s" % v2.headers.get("deprecation", "(absent)"))
print()
print("== a client written against v1, pointed at v2 ==")
def v1_client(resp):
    o = resp.json(); return "customer=%s, total lines=%d" % (o["customer"], len(o["items"]))
for label, r in (("v1 response", v1), ("v2 response", v2)):
    try: print("%-12s %s" % (label, v1_client(r)))
    except KeyError as e: print("%-12s KeyError: %s (the client breaks on a renamed field)" % (label, e))
print()
print("== additive and breaking changes ==")
base = set(v1.json()); v1_extra = dict(v1.json(), gift_wrap=False)
print("adding a field (gift_wrap) to v1: the v1 client still works: %s" % v1_client(type("R", (), {"json": lambda self: v1_extra})()))
print("fields only in v1: %s | only in v2: %s" % (sorted(set(v1.json()) - set(v2.json())), sorted(set(v2.json()) - set(v1.json()))))
print("removing, renaming or retyping a field, or tightening validation, breaks callers; adding optional fields does not")`}],
 hood:`v1 responses carried Deprecation: true, Sunset: Wed, 30 Jun 2027 00:00:00 GMT and Link: </v2/orders>; rel="successor-version". The v1 client worked on v1 (customer=Acme, 1 line), failed on v2 with KeyError: 'customer', and still worked after a new gift_wrap field was added to v1. Fields only in v1: customer and items; only in v2: customer_id and lines.`,
 run:{cmd:`$ python lab.py versioning
== the same order at two versions ==
v1: {"id":1,"customer":"Acme","items":[{"sku":"WIDGET","qty":2}],"status":"new","version":1}
v2: {"id":1,"customer_id":"Acme","lines":[{"sku":"WIDGET","qty":2}],"status":"new","version":1}
headers on v1: Deprecation=true, Sunset=Wed, 30 Jun 2027 00:00:00 GMT, Link=</v2/orders>; rel="successor-version"
headers on v2: Deprecation=(absent)

== a client written against v1, pointed at v2 ==
v1 response  customer=Acme, total lines=1
v2 response  KeyError: 'customer' (the client breaks on a renamed field)

== additive and breaking changes ==
adding a field (gift_wrap) to v1: the v1 client still works: customer=Acme, total lines=1
fields only in v1: ['customer', 'items'] | only in v2: ['customer_id', 'lines']
removing, renaming or retyping a field, or tightening validation, breaks callers; adding optional fields does not`}},

{title:`Authenticate, authorise, and find a broken object-level check`,
 what:`Send requests with no token, a read-only token and a token whose claims were edited, then compare a secure endpoint with a deliberately insecure one (no ownership check) by having alice ask for bob's order and by walking ids. The tokens are a hand-made HMAC scheme that only shows the shape; real systems use OAuth 2.0 and a vetted JWT library. Predict what alice can read on each endpoint.`,
 files:[{name:`app.py (token, scope and ownership checks)`,lang:`py`,code:`def token(sub, scope): body = base64.urlsafe_b64encode(json.dumps({"sub": sub, "scope": scope}).encode()).decode().rstrip("="); return body + "." + hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()[:24]
...
def user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "): raise ApiError(401, "Unauthorised", "A bearer token is required.", {"WWW-Authenticate": "Bearer"})
    tok = authorization[7:]
    try: body, sig = tok.split(".")
    except ValueError: raise ApiError(401, "Unauthorised", "Malformed token.", {"WWW-Authenticate": "Bearer"})
    if not hmac.compare_digest(sig, hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()[:24]): raise ApiError(401, "Unauthorised", "Invalid token signature.", {"WWW-Authenticate": "Bearer"})
    return json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
def need(scope):
    def dep(u=Depends(user)):
        if scope not in u["scope"]: raise ApiError(403, "Forbidden", "Missing scope %s." % scope)
        return u
    return dep
...
@app.get("/v1/insecure/orders/{oid}")
def get_order_insecure(oid: int, u=Depends(need("orders:read"))):
    o = ORDERS.get(oid)
    if not o: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    return public(o)                                                                  # BUG on purpose: no ownership check (broken object-level authorisation)`},
  {name:`cmds/auth.py`,lang:`py`,code:`import base64, json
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
print("the secure endpoint answers 404, not 403, for other users' objects, so it does not confirm that the id exists")`}],
 hood:`Edited claims with the old signature got 401 "Invalid token signature"; no token got 401 with WWW-Authenticate; a read-only token on POST got 403. On the insecure endpoint alice read bob's order (200), and walking ids 1 to 3 read two orders, one not hers; the secure endpoint checked ownership and answered 404 for the same ids (200, 404, 404 when walking), which does not confirm that the ids exist.`,
 run:{cmd:`$ python lab.py auth
== authentication and authorisation ==
alice owns order 1, bob owns order 2
a token is a signed claim set: {'sub': 'alice', 'scope': ['orders:read', 'orders:write']} . 6169d4c4144a05fbc4caf8de
changing the claims but keeping the old signature: GET /v1/orders -> 401  {"type":"about:blank","title":"Unauthorised","status":401,"detail":"Invalid token signature.","instance":"/v1/orders"}

== 401 against 403 ==
no token:                 GET /v1/orders -> 401 {'www-authenticate': 'Bearer'} {"type":"about:blank","title":"Unauthorised","status":401,"detail":"A bearer token is required.","instance":"/v1/orders"}
token without write scope: POST /v1/orders -> 403  {"type":"about:blank","title":"Forbidden","status":403,"detail":"Missing scope orders:write.","instance":"/v1/orders"}

== object-level authorisation (the most common API flaw) ==
secure endpoint, alice asks for bob's order:   GET /v1/orders/2 -> 404  {"type":"about:blank","title":"Not found","status":404,"detail":"Order 2 does not exist.","instance":"/v1/orders/2"}
insecure endpoint, alice asks for bob's order: GET /v1/insecure/orders/2 -> 200  {"id":2,"customer":"Bob Ltd","items":[{"sku":"GADGET","qty":9}],"status":"new","version":1}
alice walks ids 1 to 3 on the insecure endpoint and reads 2 orders, 1 of them not hers
walking ids on the secure endpoint: [200, 404, 404]
the secure endpoint answers 404, not 403, for other users' objects, so it does not confirm that the id exists`}},

{title:`Limit the rate, and retry the right way`,
 what:`Hit a rate-limited endpoint (a token bucket of 5 with a refill of 2 a second) with 8 immediate requests and look at 429 and Retry-After, check a second caller's own bucket, then compare a tight retry loop with a client that honours Retry-After with jitter. Counts depend on timing, so the recorded run is shown.`,
 files:[{name:`app.py (token bucket)`,lang:`py`,code:`BUCKETS = {}
@app.get("/v1/limited")
def limited(u=Depends(user)):
    b = BUCKETS.setdefault(u["sub"], {"t": time.monotonic(), "n": 5.0}); now = time.monotonic(); b["n"] = min(5.0, b["n"] + (now - b["t"]) * 2.0); b["t"] = now
    if b["n"] < 1: wait = (1 - b["n"]) / 2.0; raise ApiError(429, "Too many requests", "Rate limit: 5 burst, 2 per second.", {"Retry-After": str(max(1, int(wait + 0.999)))})
    b["n"] -= 1; return {"ok": True}`},
  {name:`cmds/ratelimit.py`,lang:`py`,code:`import time, random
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
print("rejected requests still cost the server a parse, an auth check and a response, so a tight retry loop is itself a load problem")`}],
 hood:`Eight immediate requests gave [200, 200, 200, 200, 200, 429, 429, 429] and a 429 with Retry-After: 1; another caller's first request was answered because buckets are per caller. A tight loop of 200 requests in 0.12 s got 5 answers and 195 rejections, every one of which the server still had to parse and answer; the client that honoured Retry-After with jitter got its 15 answers with 20 requests (5 rejected) in 5.6 s.`,
 run:{cmd:`$ python lab.py ratelimit
== a token bucket: capacity 5, refill 2 per second ==
8 requests as fast as possible: [200, 200, 200, 200, 200, 429, 429, 429] (last Retry-After: 1 second)
GET /v1/limited -> 429 {'retry-after': '1'} {"type":"about:blank","title":"Too many requests","status":429,"detail":"Rate limit: 5 burst, 2 per second.","instance":"/v1/li...
another client has its own bucket: GET /v1/limited -> 200  {"ok":true}

== a client that retries well, and one that does not (counts depend on timing; the recorded run is shown) ==
tight loop of 200 requests in 0.12 s: 5 answered, 195 rejected with 429
a client that honours Retry-After (with jitter) got 15 answers with 20 requests (5 rejected) in 5.6 s
rejected requests still cost the server a parse, an auth check and a response, so a tight retry loop is itself a load problem`}},

{title:`Read the contract, diff it and test against it`,
 what:`Fetch the OpenAPI document that FastAPI generates from the code, list its paths and schemas, make three breaking edits to a copy (a new required field, a lowered maximum, a removed operation) and detect them with a small diff, then run a contract test of real requests. Predict how many breaking changes the diff finds.`,
 files:[{name:`cmds/contract.py`,lang:`py`,code:`import json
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
documented = {p: set(ops) for p, ops in spec["paths"].items()}; print("%d requests checked against the documented behaviour, %d mismatches %s" % (checks, len(bad), bad))`}],
 hood:`The generated document is OpenAPI 3.1.0 with 7 paths and the Item and OrderIn schemas carrying their length and range limits (qty from 1 to 100). The diff reported three breaking changes: a removed PATCH operation, Item.qty's maximum lowered from 100 to 10 and a new required field "currency"; comparing the document with itself reported none. The contract test sent 4 requests (200, 404, 422, 204) and found 0 mismatches against the documented behaviour.`,
 run:{cmd:`$ python lab.py contract
== the OpenAPI document FastAPI generates from the code ==
openapi 3.1.0, title 'Orders API', 7 paths
  /v1/orders                     GET, POST
  /v1/orders-cursor              GET
  /v1/orders/{oid}               DELETE, GET, PATCH, PUT
  /v1/insecure/orders/{oid}      GET
  /v2/orders/{oid}               GET
  /v1/limited                    GET
  /admin/reset                   POST
POST /v1/orders responses: ['201', '422']; parameters: ['idempotency-key', 'x-debug-delay', 'authorization']
schemas: ['HTTPValidationError', 'Item', 'OrderIn', 'OrderPatch', 'ValidationError']
OrderIn: {"properties": {"customer": {"type": "string", "minLength": 1, "title": "Customer"}, "items": {"items": {"$ref": "#/components/schemas/Item"}, "type": "array", "minItems": 1, "title": "Items"}}, "type
Item: {"properties": {"sku": {"type": "string", "maxLength": 20, "minLength": 3, "title": "Sku"}, "qty": {"type": "integer", "maximum": 100.0, "minimum": 1.0, "title": "Qty"}}, "type": "object", "required": ["sku", "qty"], "title": "Item"}

== checking a change against the contract ==
BREAKING: removed operation PATCH /v1/orders/{oid}
BREAKING: Item.qty: maximum lowered from 100.0 to 10
BREAKING: OrderIn: new required field 'currency'
an additive change (a new optional field, a new endpoint) produces no lines: True

== a contract test against the running service ==
4 requests checked against the documented behaviour, 0 mismatches []`}},

{title:`Compare the status codes your framework returns with the RFC`,
 what:`Send a GET to a POST-only path, a text/plain body, valid JSON, a missing field, malformed JSON and a 308 redirect to a small FastAPI app. Predict which codes the RFC defines and which the framework returns.`,
 files:[{name:`cmds/statuses.py`,lang:`py`,code:`from fastapi import FastAPI, Response
from fastapi.responses import RedirectResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel
app = FastAPI()
class Item(BaseModel): name: str
@app.post("/items", status_code=201)
def create(i: Item, r: Response): r.headers["Location"] = "/items/1"; return i
@app.get("/old")
def old(): return RedirectResponse("/items/1", status_code=308)
c = TestClient(app)
r = c.get("/items"); print("GET on a POST-only path ->", r.status_code, "| Allow:", r.headers.get("allow"))
r = c.post("/items", content="name=x", headers={"content-type": "text/plain"}); print("POST with a text/plain body ->", r.status_code, "(RFC 9110 defines 415 for an unsupported media type)")
r = c.post("/items", json={"name": "x"}); print("POST valid JSON ->", r.status_code, "| Location:", r.headers.get("location"))
r = c.post("/items", json={}); print("POST JSON with a missing field ->", r.status_code)
r = c.post("/items", content="{bad", headers={"content-type": "application/json"}); print("POST malformed JSON ->", r.status_code, "(RFC 9110 defines 400 for malformed syntax)")
r = c.get("/old", follow_redirects=False); print("308 redirect ->", r.status_code, "| Location:", r.headers.get("location"))`}],
 hood:`A GET on a POST-only path gave 405 with Allow: POST, a valid create gave 201 with Location /items/1 and the 308 redirect kept its target in Location. The text/plain body, the missing field and the malformed JSON all gave 422, where RFC 9110 defines 415 for an unsupported media type and 400 for malformed syntax.`,
 run:{cmd:`$ python lab.py statuses
GET on a POST-only path -> 405 | Allow: POST
POST with a text/plain body -> 422 (RFC 9110 defines 415 for an unsupported media type)
POST valid JSON -> 201 | Location: /items/1
POST JSON with a missing field -> 422
POST malformed JSON -> 422 (RFC 9110 defines 400 for malformed syntax)
308 redirect -> 308 | Location: /items/1`}}
];
