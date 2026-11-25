/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'resources',short:'Resources, URLs',title:`Resources and URLs: nouns in the path, verbs in the method`,
 body:[
  `A REST-style API models things (orders, customers) as resources with stable URLs, and uses the HTTP method as the verb: GET /v1/orders/1, POST /v1/orders, DELETE /v1/orders/1. Collections are plural nouns, ids identify one item, and relationships nest only when they help (/customers/7/orders). The lab's Orders API used POST to create (201 Created with a Location header naming the new resource), GET to read, PUT to replace, PATCH to change part and DELETE to remove.`,
  `Consistency is the real feature. Use the same names, casing and shapes everywhere, return the created or updated resource, keep URLs free of verbs ("/orders/1/cancel" is acceptable for a true action, but model state changes as PATCH when you can) and let clients discover everything through documented links and an OpenAPI description. Choose conventions once and write them down: clients are written once and live for years.`],
 analogy:`Like a library catalogue: every book has one address, and the same handful of actions (find, borrow, return) works for every shelf.`,
 codes:[
  {file:'Instead of: verbs in the path and one endpoint for everything',lang:'text',code:`POST /api/createOrder      POST /api/getOrder?id=7      POST /api/doOrderAction`},
  {file:'Try: nouns in the path, the method as the verb',lang:'text',code:`POST   /v1/orders           -> 201 Created, Location: /v1/orders/7
GET    /v1/orders/7         -> 200
PATCH  /v1/orders/7         -> 200
DELETE /v1/orders/7         -> 204`}],
 say:`I model nouns as resources with stable URLs and let the HTTP method carry the verb, with consistent names and shapes across the whole API.`},

{id:'methods',short:'Safe, idempotent',title:`Methods: safe, idempotent and neither`,
 body:[
  `GET is safe (no state change) and idempotent; PUT and DELETE are idempotent (repeating them leaves the same final state) but not safe; POST is neither. Those properties decide what a client or a proxy may do automatically. In the lab, three identical GETs returned identical bodies; the same PATCH twice left the state unchanged; but three identical POSTs took the order count from 1 to 4, and a second DELETE returned 404 where the first returned 204: the state is the same but the status code is not.`,
  `Retries are the reason this matters: networks time out, and a client that cannot tell whether the request was applied will resend it. Idempotent methods are safe to resend; POST needs an idempotency key (below). PUT replaces the whole resource and PATCH changes part of it; both should validate the full result, not just the fields supplied.`],
 analogy:`Pressing a lift button twice does the same as pressing it once (idempotent); pressing "add to basket" twice buys two items.`,
 codes:[
  {file:'Instead of: GET that changes state',lang:'text',code:`GET /v1/orders/7/cancel        # a crawler or prefetcher can cancel orders`},
  {file:'Try: state change by an unsafe method',lang:'text',code:`PATCH /v1/orders/7   {"status": "cancelled"}        # idempotent: repeating it leaves the same state`}],
 say:`GET is safe, PUT and DELETE are idempotent and POST is neither; I rely on those guarantees for retries and never change state with GET.`},

{id:'status',short:'Status codes',title:`Status codes: say what happened`,
 body:[
  `Use the status line for the outcome and the body for detail: 200 OK, 201 Created (with Location), 204 No Content, 304 Not Modified, 400 or 422 for a bad request, 401 not authenticated, 403 authenticated but not allowed, 404 not found, 409 conflict, 412 precondition failed, 428 precondition required, 429 too many requests, 5xx for the server's own faults. The lab exercised all of these. A client can then branch on the code without parsing prose, and a gateway can count errors correctly.`,
  `Pitfalls: returning 200 with an error inside the body hides failures from monitoring and retry logic; using 500 for client mistakes pollutes alerts; treating 404 as "id does not exist" and 403 as "exists but forbidden" can leak which ids exist (the lab returned 404 for other users' orders, which does not confirm that they exist). Decide the rule, document it and test it. A real framework does not always follow the RFC's codes, so test what your stack returns. In the lab's FastAPI app a GET on a POST-only path gave 405 with Allow: POST, a valid create gave 201 with a Location header and a 308 redirect kept its target in Location, but a request body sent as text/plain and a malformed JSON body both gave 422 where RFC 9110 defines 415 for an unsupported media type and 400 for malformed syntax. Document the codes you actually return, and map them if clients expect the standard ones.`],
 analogy:`Like a delivery slip: delivered, left with a neighbour, refused, address not found. The courier needs a code, not a paragraph.`,
 codes:[
  {file:'Instead of: always 200',lang:'text',code:`HTTP/1.1 200 OK
{"success": false, "error": "order not found"}          # monitoring and retries see a success`},
  {file:'Try: the code carries the outcome',lang:'text',code:`HTTP/1.1 404 Not Found
Content-Type: application/problem+json
{"type": "about:blank", "title": "Not found", "status": 404, "detail": "Order 999 does not exist."}`}],
 say:`I use the status line for the outcome (2xx, 4xx, 5xx and the specific codes) and the body for detail, never a 200 with an error inside.`},

{id:'errors',short:'Error format',title:`Errors: one machine-readable format for every failure`,
 body:[
  `Give every error the same shape. RFC 9457 defines application/problem+json with type, title, status, detail and instance, and allows extensions. The lab's 422 added an errors array naming each invalid field and the reason; FastAPI produced the raw list and one exception handler turned it into the same problem format used for 401, 403, 404, 412, 428 and 429. Clients can then show messages, highlight fields and decide whether to retry from a single code path.`,
  `Be careful what an error says: describe the problem for the caller, do not expose stack traces, SQL or internal ids, and put a request or trace id in a header so support can find the log line. Note that FastAPI answers malformed JSON with 422 as well; some APIs choose 400, and the important thing is to pick one and keep it.`],
 analogy:`Like a form that highlights exactly which box is wrong and why, instead of a page that just says "error".`,
 codes:[
  {file:'Instead of: free-text errors in different shapes',lang:'text',code:`{"error": "bad"}     {"message": "Invalid", "code": 7}     <html>Internal Server Error</html>`},
  {file:'Try: one problem format with field details',lang:'text',code:`HTTP/1.1 422   Content-Type: application/problem+json
{"type": "about:blank", "title": "Validation failed", "status": 422, "instance": "/v1/orders",
 "errors": [{"field": "customer", "message": "String should have at least 1 character"}]}`}],
 say:`I return every failure in one problem+json shape with the right status, field-level detail for validation and a trace id, and no internals.`},

{id:'idempotency',short:'Idempotency keys',title:`Idempotency keys: making POST safe to retry`,
 body:[
  `A client that times out on a POST cannot know whether the order was created. In the lab the server needed 1.0 s to answer and the client gave up after 0.3 s; two attempts without a key created 2 orders (the customer is charged twice). With an Idempotency-Key header the server stored the key with a fingerprint of the request, the retry returned the original order with 200 and an Idempotent-Replay header, and the pair of attempts created 1 order.`,
  `Rules that make it work: the key is chosen by the client per operation (a UUID), scoped to the caller (bob's identical key made his own order), stored for a window long enough to cover retries, checked against the request body (the same key with a different body returned 422) and applied atomically with the work. Payment APIs and any create-or-charge call should require it.`],
 analogy:`Like a cheque number: presenting the same cheque twice cannot pay twice, however many times the bank clerk asks.`,
 codes:[
  {file:'Instead of: retrying a POST blindly',lang:'py',code:`for _ in range(3):
    try: return client.post("/v1/orders", json=body); break
    except ReadTimeout: continue         # may create three orders`},
  {file:'Try: one key per operation, reused on every retry',lang:'py',code:`key = str(uuid4())
for _ in range(3):
    try: return client.post("/v1/orders", json=body, headers={"Idempotency-Key": key})
    except ReadTimeout: continue         # the server replays the first result`}],
 say:`I make unsafe operations retryable with a client-chosen idempotency key, scoped to the caller and checked against the request body.`},

{id:'paging',short:'Pagination',title:`Pagination: offset against cursor`,
 body:[
  `Never return an unbounded list. Offset pagination (limit and offset) is simple and supports jumping to a page, but it is unstable when data changes between requests: in the lab, after one order was deleted and one added between page 1 and page 2, the offset pages were [1..5] and [7..11] and id 6 was never seen. Cursor (keyset) pagination asks for rows after the last id seen: the same changes produced every id exactly once (no skips, no duplicates) over three pages.`,
  `Cursors are also faster on large tables because the database seeks to the cursor instead of counting past an offset. Bound the page size (the lab's limit allowed 1 to 50 and rejected 500 with 422), return a next cursor and total only if you can afford it (X-Total-Count), sort on a stable unique key, and make cursors opaque so you can change them later.`],
 analogy:`An offset is "start at line 6 of the list as it is now"; a cursor is "continue after the entry you last saw", which survives the list changing.`,
 codes:[
  {file:'Instead of: offset over data that changes, and an unbounded limit',lang:'text',code:`GET /v1/orders?limit=100000&offset=5000          # skips and repeats rows, can read the whole table`},
  {file:'Try: bounded keyset pages',lang:'text',code:`GET /v1/orders-cursor?limit=5&after=10
-> {"items": [...], "next_cursor": 15}`}],
 say:`I bound page sizes and prefer cursor pagination on changing data, because offsets skip and repeat rows when the list moves.`},

{id:'caching',short:'ETags, caching',title:`Caching and validation with ETags`,
 body:[
  `HTTP has caching built in. A response can carry an ETag (a validator for the exact representation) and Cache-Control rules; the client repeats the request with If-None-Match, and the server answers 304 Not Modified with no body when nothing changed. In the lab the second GET returned 304 and 0 bytes instead of 88, and after a PATCH the old ETag no longer matched and the full body came back with a new ETag.`,
  `Choose Cache-Control deliberately: private for user-specific data, max-age for data that can be stale, no-store for secrets. The lab used private with must-revalidate so the client always checks but saves the transfer. Remember Vary when the response depends on headers, and never let a shared cache store personal data under a public key.`],
 analogy:`Like asking a colleague "has the report changed since version 7?" and getting a one-word "no" instead of a re-sent report.`,
 codes:[
  {file:'Instead of: re-downloading everything every time',lang:'text',code:`GET /v1/orders/7   -> 200, full body, no validator`},
  {file:'Try: validators and conditional requests',lang:'text',code:`GET /v1/orders/7                          -> 200, ETag: "ed0a1d10c4ac"
GET /v1/orders/7  If-None-Match: "ed0a..." -> 304 Not Modified (no body)`}],
 say:`I send ETags with an explicit Cache-Control, and clients revalidate with If-None-Match so unchanged data costs a 304.`},

{id:'concurrency',short:'Lost updates',title:`Optimistic concurrency with If-Match`,
 body:[
  `Two clients read the same order, both edit it and both write back: the second write silently destroys the first (last write wins). In the lab two PATCHes left the status at "cancelled" after "paid" was set, with no error. The fix is a precondition: PUT must carry If-Match with the ETag the client read. Client A's write succeeded, client B's returned 412 Precondition Failed because the order had changed, and a client that sent no If-Match got 428 Precondition Required.`,
  `A 412 is not a failure to retry blindly: the client must re-read, merge the changes and send again with the new ETag (the lab's retries with the stale ETag returned 412 twice and the fresh one 200). Version numbers in the body can serve the same purpose. Use it wherever people or services can edit the same resource.`],
 analogy:`Like editing a shared document that refuses your save and says "somebody changed this since you opened it", rather than overwriting their work.`,
 codes:[
  {file:'Instead of: blind overwrites',lang:'text',code:`PUT /v1/orders/7      (no precondition: whoever writes last wins)`},
  {file:'Try: require the version you read',lang:'text',code:`PUT /v1/orders/7   If-Match: "4e7bea8d365c"
-> 200 (updated)     or 412 (it changed; re-read)     or 428 (header missing)`}],
 say:`I protect shared resources with ETags and If-Match, answering 412 on a stale write and 428 when the precondition is missing.`},

{id:'versioning',short:'Versioning, evolution',title:`Versioning and evolving an API without breaking clients`,
 body:[
  `Clients are written once and run for years, so changes must not break them. Additive changes (a new optional field, a new endpoint, a new enum value that clients must tolerate) are safe; removing, renaming, retyping, tightening validation or changing meaning is breaking. In the lab v2 renamed customer to customer_id and items to lines: a v1 client reading o["customer"] failed with a KeyError, while adding a gift_wrap field to v1 left it working.`,
  `Version in the URL or a header, keep old versions running during a deprecation window, and announce it in the response: the lab's v1 responses carried Deprecation: true, Sunset: Wed, 30 Jun 2027 and a Link to the successor. Write clients as tolerant readers (ignore unknown fields) and servers as conservative writers, and detect breaking changes automatically from the OpenAPI document.`],
 analogy:`Like changing a building's door number: adding a new entrance is fine, renaming the old one strands every visitor with the old address.`,
 codes:[
  {file:'Instead of: silently renaming a field',lang:'text',code:`v1: {"customer": "Acme", "items": [...]}      ->      (same URL) {"customer_id": "Acme", "lines": [...]}`},
  {file:'Try: add, deprecate with dates, version the break',lang:'text',code:`GET /v1/orders/7  -> Deprecation: true, Sunset: Wed, 30 Jun 2027 00:00:00 GMT, Link: </v2/orders>; rel="successor-version"
GET /v2/orders/7  -> {"customer_id": ..., "lines": [...]}`}],
 say:`I make only additive changes within a version, version breaking ones, and announce deprecations with dates and headers.`},

{id:'authn',short:'401, 403, tokens',title:`Authentication, authorisation and the 401, 403, 404 distinction`,
 body:[
  `Authentication asks who you are; authorisation asks what you may do. A bearer token carries signed claims: the lab's token held the subject and scopes plus an HMAC signature, and a token with edited claims but the old signature got 401 "Invalid token signature". No token or a bad one is 401 (with WWW-Authenticate); a valid token without the needed scope is 403 (a read-only token tried to POST). Real systems use a standard (OAuth 2.0 and OpenID Connect, JWT with a vetted library) and never roll their own crypto; the hand-written token here only shows the shape.`,
  `Scopes are not enough. Broken object-level authorisation, the most common API flaw, is when an endpoint checks that you are logged in but not that the object is yours. On the lab's insecure endpoint alice read bob's order (200), and walking ids 1 to 3 read two orders, one of them not hers; the secure endpoint checked ownership and returned 404 for the same ids, which does not even confirm that they exist. Check authorisation on every object, on the server, every time.`],
 analogy:`Authentication is showing your pass at the door; authorisation is whether the lift takes you to the floor you ask for, and the floor's door must check again.`,
 codes:[
  {file:'Instead of: checking only that the caller is logged in',lang:'py',code:`@app.get("/orders/{oid}")
def get(oid: int, user=Depends(current_user)): return ORDERS[oid]         # any user can read any id`},
  {file:'Try: check the object against the caller',lang:'py',code:`def get(oid: int, user=Depends(need("orders:read"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != user["sub"]: raise ApiError(404, "Not found", "...")      # same answer for missing and not yours
    return o`}],
 say:`401 means not authenticated, 403 means not allowed, and every endpoint must check that the caller may access this object, not just that they are signed in.`},

{id:'ratelimit',short:'Rate limits, retries',title:`Rate limiting, 429 and well-behaved retries`,
 body:[
  `A token bucket allows bursts and a steady rate: the lab's bucket held 5 tokens and refilled at 2 a second, so 8 immediate requests gave five 200s and three 429s, with Retry-After telling the client when to return and a separate bucket for each caller (bob's first request was answered). Limits protect the service, the other callers and the bill; they should be per caller, documented, and visible in headers.`,
  `Clients matter as much as servers. A tight retry loop of 200 immediate requests got 5 answers and 195 rejections in 0.12 s, load the server still had to parse, authenticate and answer. A client that honoured Retry-After with a little random jitter got its 15 answers with 20 requests in 5.6 s. Retry only idempotent or keyed requests, back off exponentially with jitter, cap the attempts, and treat 5xx and 429 differently from 4xx errors that will never succeed.`],
 analogy:`Like a restaurant that seats a party of five immediately and then one table every half second: arriving all at once only builds a queue at the door.`,
 codes:[
  {file:'Instead of: retrying immediately and forever',lang:'py',code:`while True:
    r = client.get(url)
    if r.status_code != 429: break          # hammering a limited endpoint`},
  {file:'Try: honour Retry-After with jitter and a cap',lang:'py',code:`for attempt in range(5):
    r = client.get(url)
    if r.status_code != 429: break
    time.sleep(float(r.headers["Retry-After"]) + random.uniform(0, 0.2))`}],
 say:`Servers rate-limit per caller with 429 and Retry-After; clients back off with jitter, cap their retries and only retry what is safe.`},

{id:'openapi',short:'OpenAPI, contracts',title:`OpenAPI and contract testing`,
 body:[
  `An OpenAPI document describes paths, methods, parameters, request and response schemas and error shapes in a machine-readable form. FastAPI generated version 3.1.0 of it from the lab service's code: 7 paths, the Item and OrderIn schemas with their length and range limits, and the parameters of each operation. From it you can build documentation, client SDKs, mocks and tests.`,
  `The contract is also a safety net. A small diff of two documents found the three breaking changes the lab introduced (a removed PATCH operation, Item.qty's maximum lowered from 100 to 10 and a new required field), and an additive change produced none. A contract test sends real requests and compares the observed status codes and shapes to the document (4 requests, 0 mismatches). Run both in continuous integration, so a breaking change is a decision, not a surprise.`],
 analogy:`Like the architect's drawing that both the builders and the inspectors work from: when the building and the drawing disagree, one of them is wrong, and you want to know before handover.`,
 codes:[
  {file:'Instead of: documentation written by hand and forgotten',lang:'text',code:`wiki page "API v1 (last edited 2023)"`},
  {file:'Try: generate the contract, diff it, test against it',lang:'py',code:`spec = client.get("/openapi.json").json()
breaking = diff(old_spec, spec)            # removed operations, new required fields, tighter limits
assert not breaking, breaking`}],
 say:`I generate an OpenAPI contract from the code, diff it in CI to catch breaking changes, and test the running service against it.`},

{id:'operations',short:'Long tasks, webhooks',title:`Beyond request and response: long tasks, bulk work and webhooks`,
 body:[
  `Some work does not fit a single request. For a long-running operation return 202 Accepted with a Location for a status resource the client polls (and a Retry-After hint), then redirect to the result when done; for large reads and writes provide bulk endpoints with partial-success reporting; for events that happen later let clients register a webhook, which the server calls with a signed payload. These patterns reuse the same rules: idempotency, clear status codes and the problem format.`,
  `Webhooks add their own hazards: the receiver must verify the signature, answer quickly with 2xx, process idempotently (events can arrive twice or out of order) and be retried by the sender with backoff. Design the receiving side as if every event were duplicated, because eventually it will be.`],
 analogy:`Like ordering a custom suit: you get a receipt now, a status page to check, and a message when it is ready, not a two-week queue at the counter.`,
 codes:[
  {file:'Instead of: a request that runs for two minutes',lang:'text',code:`POST /reports  -> (connection open for 120 s, then a timeout; a retry starts a second report)`},
  {file:'Try: accept now, report status, notify when done',lang:'text',code:`POST /v1/reports            -> 202 Accepted, Location: /v1/reports/55, Retry-After: 5
GET  /v1/reports/55         -> 200 {"status": "running"}   ...   303 See Other -> /v1/reports/55/result`}],
 say:`I return 202 with a status resource for long work, offer bulk and webhook options where needed, and treat every event as potentially duplicated.`},

{id:'design',short:'Design checklist',title:`A design checklist: consistency, safety, evolvability`,
 body:[
  `Good APIs are boring and predictable. Before releasing, check: resources and names follow one convention; each operation's safety and idempotency are stated; errors share one format; every list is bounded and paginated stably; write endpoints are retry-safe (idempotency keys, preconditions); every object is authorised, not just the caller; limits and quotas are documented; changes are additive within a version; and the contract is generated, diffed and tested.`,
  `Then treat the API as a product: measure latency, error rates by status code, the most common 4xx (they show where clients are confused), and who still uses deprecated versions before you switch them off. An API outlives the team that wrote it, so the decisions you can make cheaply now (naming, errors, pagination, versioning) are the ones that cost most to change later.`],
 analogy:`Like a public road system: signs, lanes and junction rules are dull, and everyone's journey depends on them being the same everywhere.`,
 codes:[
  {file:'Instead of: shipping when the happy path works',lang:'text',code:`demo passes; no limit on lists, no auth check on ids, no way to retry safely`},
  {file:'Try: a short checklist in the pull-request template',lang:'text',code:`[ ] naming and shapes follow the guide   [ ] unsafe operations are retry-safe   [ ] lists bounded and cursor-paged
[ ] object-level auth tested             [ ] errors use problem+json         [ ] OpenAPI diff reviewed`}],
 say:`I treat API design as a checklist of consistency, retry safety, authorisation and evolvability, and I monitor how clients actually use it.`}
];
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
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'restapi-q-01',short:`Resource naming`,q:`Which URL and method best follow REST conventions for cancelling order 7?`,
 opts:["PATCH /v1/orders/7 with the body {\"status\": \"cancelled\"}","POST /api/cancelOrder?id=7, because every action should be a POST call","GET /v1/orders/7/cancel, since a link is easy to click and share","DELETE /v1/orders/7/status, as removing a status cancels the whole order"],ans:0,
 exp:`State change belongs to an unsafe method on the resource (PATCH), and it is idempotent: repeating it leaves the same state. A GET that changes state can be triggered by crawlers and prefetchers.`},
{id:'restapi-q-02',short:`Idempotent`,q:`Which statement matches the lab's results for repeating requests?`,
 opts:["POST is idempotent, because three POSTs create the same order every time","DELETE gives the same final state on repeat","GET is not safe, since each call may change the stored order data","PUT and PATCH are never idempotent, because they modify the resource"],ans:1,
 exp:`Three POSTs took the order count from 1 to 4; three GETs returned identical bodies; the second DELETE returned 404 but the order was gone either way.`},
{id:'restapi-q-03',short:`Status line`,q:`A service returns 200 OK with {"success": false, "error": "order not found"}. What is the main problem?`,
 opts:["Nothing: clients should always read the body to find out what happened","JSON bodies may not contain the word error under the HTTP standard","The 200 hides the failure from monitoring and retries; use 404","The body is too small, because errors must carry a stack trace"],ans:2,
 exp:`The status line is for the outcome. A 404 with a problem+json body lets gateways count errors, caches avoid storing the response as a success and clients branch without parsing prose.`},
{id:'restapi-q-04',short:`401 or 403`,q:`A request carries a valid token whose scopes are orders:read only, and it tries to POST /v1/orders. What does the lab's API return?`,
 opts:["401 Unauthorized, because the token cannot create orders","422 Unprocessable Entity, since the body was not accepted for the call","404 Not Found, so the endpoint appears not to exist for this caller","403 Forbidden: the caller is known but lacks the orders:write scope"],ans:3,
 exp:`401 means not authenticated (missing or invalid credentials, with WWW-Authenticate); 403 means authenticated but not permitted. The read-only token got 403.`},
{id:'restapi-q-05',short:`Problem format`,q:`Why return every error as application/problem+json with the same fields?`,
 opts:["Clients can handle failures through one code path","It is required for HTTPS to work, so that errors are sent encrypted","It hides the status code from the client, so internals stay private","It makes responses smaller than plain text, which saves bandwidth"],ans:0,
 exp:`One format (type, title, status, detail, instance, plus extensions such as an errors array) lets clients display messages, highlight fields and decide on retries uniformly. Keep stack traces and internals out of it.`},
{id:'restapi-q-06',short:`Duplicate orders`,q:`A client times out on POST /v1/orders and retries; two orders exist. What prevents this?`,
 opts:["Retrying only once, since a second retry is the dangerous one","An Idempotency-Key the client reuses on every retry","Switching the call to GET, which can be retried without any limit","A longer server timeout, so no client ever gives up"],ans:1,
 exp:`Without a key, both attempts created orders (2). With one key, the retry returned the stored result with Idempotent-Replay: true, and only 1 order existed.`},
{id:'restapi-q-07',short:`Key reuse`,q:`The same Idempotency-Key arrives with a different request body. What should the server do?`,
 opts:["Return the first result, since the key matches the stored one","Create a second order, because the body is different from the first","Reject it (422 in the lab): the key identifies one specific request","Delete the stored key and accept the new request as the first one"],ans:2,
 exp:`A key identifies one operation. Fingerprint the body and refuse a mismatch, and scope keys to the caller (bob's identical key created his own order).`},
{id:'restapi-q-08',short:`Offset skips`,q:`Why did offset pagination skip id 6 in the lab?`,
 opts:["The server cached page 2, so old ids were shown for a while","The page size was too small, which causes ids to be skipped","Id 6 was invalid, and invalid ids are always removed from lists","Deleting an earlier row between requests shifted later rows up"],ans:3,
 exp:`Offsets count rows as they are now, so insertions and deletions move the window. A cursor ("after id 10") returned every id exactly once.`},
{id:'restapi-q-09',short:`Page bounds`,q:`Why does the list endpoint reject limit=500 with 422?`,
 opts:["One request could read an entire large table","Large numbers are not valid integers in JSON, so they fail","Clients are only allowed to read one page per minute in this API","500 is reserved for server errors, so it cannot be a page size"],ans:0,
 exp:`Validate and bound every list parameter (the lab allows 1 to 50, default 5). An unbounded limit is an easy way to take a service down.`},
{id:'restapi-q-10',short:`304`,q:`A client repeats a GET with If-None-Match set to the ETag it holds, and nothing has changed. What does the server return?`,
 opts:["200 with the full body, because the cache has to be refreshed","304 Not Modified with no body, so the client reuses its copy","204 No Content, because there is nothing new to say about it","412 Precondition Failed, since the validator should not be sent"],ans:1,
 exp:`The lab returned 304 and 0 bytes instead of 88. After a PATCH the old ETag no longer matched and a full 200 came back.`},
{id:'restapi-q-11',short:`Lost update`,q:`Two clients read an order and both write back; the second silently overwrites the first. What fixes it?`,
 opts:["Add a delay before every write, so that the writes are spread out","Make PUT idempotent, since idempotent writes never lose an update","Require If-Match with the ETag that was read","Use PATCH instead of PUT, which prevents any conflict between clients"],ans:2,
 exp:`A precondition turns last-write-wins into a detectable conflict: A got 200, B got 412, and a write without If-Match got 428. B must re-read, merge and resend.`},
{id:'restapi-q-12',short:`412 handling`,q:`A client keeps resending the same PUT and always gets 412. What is wrong?`,
 opts:["The server is down, so it should wait and try again later","The method should be POST, since PUT cannot be retried","The body is too large, which is rejected with this status code","The client is not refreshing its ETag: it must re-read"],ans:3,
 exp:`412 means the resource changed since the version you read. In the lab, two retries with the old ETag failed and one with the fresh ETag returned 200.`},
{id:'restapi-q-13',short:`Breaking change`,q:`Which change is breaking for existing clients of v1?`,
 opts:["Renaming customer to customer_id in responses","Adding a new optional field gift_wrap to responses","Adding a new endpoint under /v1/orders/export","Adding a new header to responses, such as X-Request-Id"],ans:0,
 exp:`Renaming, removing or retyping fields breaks readers (the lab's v1 client raised KeyError on v2). Additive changes are safe if clients ignore unknown fields.`},
{id:'restapi-q-14',short:`Deprecation`,q:`How should a service announce that v1 will be switched off?`,
 opts:["Switch it off on the planned date; a wiki page is notice enough","Deprecation and Sunset headers, a Link to the successor","Return 500 on a random sample of requests, so teams notice","Rename v1 to v0, which warns clients that it is old"],ans:1,
 exp:`The lab's v1 responses carried Deprecation: true, Sunset: Wed, 30 Jun 2027 and a successor Link. Watch who still calls v1 before turning it off.`},
{id:'restapi-q-15',short:`BOLA`,q:`Alice reads bob's order by changing the id in the URL on an endpoint that checks only that she is logged in. What is this flaw called?`,
 opts:["Cross-site scripting, since the id came from the URL","SQL injection, because ids are numbers inside a database query","Broken object-level authorisation","Token expiry, since alice's token was too old to be trusted"],ans:2,
 exp:`The insecure lab endpoint returned bob's order (200) to alice. The secure one compared the order's owner with the caller and returned 404, which also avoids confirming that the id exists.`},
{id:'restapi-q-16',short:`404 for others`,q:`Why does the secure endpoint return 404, not 403, for another user's order?`,
 opts:["A 403 is slower to produce than a 404, so 404 is used","Browsers cache 403 responses forever, which makes them unusable","403 is only valid for admin users, so normal callers cannot get it","It does not reveal that the id exists, so ids cannot be enumerated"],ans:3,
 exp:`Answering the same for missing and not-yours objects avoids an existence oracle. Use 403 where the caller legitimately knows the resource exists.`},
{id:'restapi-q-17',short:`429`,q:`A client receives 429 Too Many Requests with Retry-After: 1. What should it do?`,
 opts:["Wait the stated time (plus a little jitter) before trying again","Retry immediately, since the next request may be allowed","Switch to another token and keep the same speed to avoid the limit","Treat it as permanent failure and never call the endpoint again"],ans:0,
 exp:`A client that honoured Retry-After with jitter got 15 answers from 20 requests in 5.6 s; a tight loop sent 200 requests for 5 answers.`},
{id:'restapi-q-18',short:`Token bucket`,q:`A bucket holds 5 tokens and refills at 2 a second. Eight requests arrive at once. What happens?`,
 opts:["All eight succeed, because the average rate is within the limit","Five succeed and three get 429","None succeed, since the burst exceeds the bucket for the whole group","Four succeed and four are queued by the server for later delivery"],ans:1,
 exp:`That is exactly what the lab produced: [200 x5, 429 x3]. A token bucket allows bursts up to its capacity and a steady rate afterwards.`},
{id:'restapi-q-19',short:`OpenAPI diff`,q:`Which of these would a breaking-change check on two OpenAPI documents flag?`,
 opts:["A new optional field in a response schema","A changed description string on an existing parameter","A new required field in a request schema","A new tag added to group operations in the documentation"],ans:2,
 exp:`The lab's diff found a removed PATCH operation, Item.qty's maximum lowered from 100 to 10 and a new required field "currency". Additive changes produced no lines.`},
{id:'restapi-q-20',short:`Long task`,q:`A report takes two minutes to generate. How should the API expose it?`,
 opts:["Keep the connection open for two minutes and return 200 at the end","Split the report across several GET requests, one for each minute","Return 200 immediately with an empty body, then email the user","202 Accepted with a Location to a status resource to poll"],ans:3,
 exp:`Long work becomes a resource: 202 with a status URL and Retry-After, then the result. Keep the same rules: idempotency keys to avoid duplicate reports, clear codes, and optionally a webhook.`},
{id:'restapi-q-21',short:`405 and Allow`,q:`A client sends GET to a path that only accepts POST. What should the response contain?`,
 opts:["404 Not Found, since the path does not exist for GET", "200 with an empty body, as the request is harmless", "400 Bad Request, with the reason in the body text", "405 Method Not Allowed, with an Allow header"],ans:3,
 exp:`The lab's FastAPI app returned 405 with Allow: POST, which tells the client what it may use.`},
{id:'restapi-q-22',short:`Framework codes`,q:`A FastAPI endpoint receives a text/plain body where JSON is expected. Which status did the lab get?`,
 opts:["422, although the RFC says 415 here", "415, exactly as RFC 9110 defines for it", "400, since the body syntax is not valid JSON", "500, since the framework cannot parse the body"],ans:0,
 exp:`The text/plain body, the missing field and malformed JSON all gave 422: test what your framework returns and document it.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'restapi-d-01',title:`The customer was charged twice after a timeout`,
 symptom:`Client timeout 0.3 s, server needs 1.0 s.
Without an Idempotency-Key, two timed-out POSTs created 2 orders.
The payment provider shows two charges for one checkout.`,
 file:`client.py`,lang:`py`,code:`for _ in range(2):
    try: client.post("/v1/orders", json=body); break       # look here: the retry carries no key
    except ReadTimeout: continue`,
 opts:["The server created the order even though the client never saw the reply","The server is slow, so the timeout should be removed from the client","POST requests are never retried by clients, so a bug must exist elsewhere","The database has duplicates, and a unique index would fix all duplicates"],ans:0,
 exp:`A timeout does not mean the request failed. Send one key per operation on every attempt; the server replays the first result.`},
{id:'restapi-d-02',title:`One order never shows up in the paged export`,
 symptom:`offset pages while data changed: [1, 2, 3, 4, 5] then [7, 8, 9, 10, 11]
id 6 appears in neither page; an earlier order was deleted between the requests`,
 file:`export.py`,lang:`py`,code:`page = get("/v1/orders", params={"limit": 5, "offset": n * 5})        # look here: offsets move when rows are deleted`,
 opts:["Order 6 was corrupted in storage, so it cannot be read by clients","Offsets count rows as they are now","The page size is too small, which hides one row from every page","The API sorts ids randomly, so any page may omit an order"],ans:1,
 exp:`A cursor (after the last id seen) gave every id exactly once under the same changes.`},
{id:'restapi-d-03',title:`The status that two agents set, and one vanished`,
 symptom:`both agents read status "new"; A sets "paid", B sets "cancelled"
final status "cancelled"; no error was returned to A or B`,
 file:`update.py`,lang:`py`,code:`client.patch(f"/v1/orders/{oid}", json={"status": new})        # look here: no version or precondition`,
 opts:["PATCH is not allowed to run twice, so the second call corrupted the data","The server dropped the first request, because it is busy with another","Last write wins: nothing detects that the order changed","The status field is read-only, so the first update was ignored by design"],ans:2,
 exp:`Optimistic concurrency (ETag with If-Match, 412 on a stale write, 428 when missing) makes the conflict visible so one client can re-read and merge.`},
{id:'restapi-d-04',title:`A customer saw another customer's order`,
 symptom:`GET /v1/insecure/orders/2 as alice -> 200 {"id":2,"customer":"Bob Ltd",...}
alice walked ids 1 to 3 and read two orders, one not hers
the secure endpoint answered 404 for the same id`,
 file:`orders.py`,lang:`py`,code:`def get_order_insecure(oid: int, u=Depends(need("orders:read"))):
    return public(ORDERS[oid])        # look here: the owner is never compared with the caller`,
 opts:["The token was stolen, so the signature check failed to catch it","The database is not encrypted, so any user can read any row","Alice has the orders:read scope, so reading any order is intended","Object-level authorisation is missing"],ans:3,
 exp:`Scopes say what kind of thing a caller may do, not which objects. Compare the owner on every access and answer 404 for others' objects.`},
{id:'restapi-d-05',title:`Every mobile client crashed after a "minor" release`,
 symptom:`v1: {"customer": "Acme", "items": [...]}  ->  after the change: {"customer_id": "Acme", "lines": [...]}
old clients: KeyError: 'customer'`,
 file:`schemas.py`,lang:`py`,code:`class OrderOut(BaseModel):
    customer_id: str      # look here: renamed in place, on the same URL
    lines: List[Item]`,
 opts:["A rename is a breaking change; add the new field, keep the old","The mobile clients are out of date, so only they need to be updated","The JSON library is old, so it cannot read the new field names","Field names do not matter to clients, which read fields by position"],ans:0,
 exp:`Additive changes are safe; renames, removals and retypings are not. Version the break, add Deprecation and Sunset headers and watch usage.`},
{id:'restapi-d-06',title:`The retry loop that turned a blip into an outage`,
 symptom:`200 immediate retries to a limited endpoint: 5 answered, 195 rejected in 0.12 s
the service logs show thousands of 429 per second from a few clients`,
 file:`client.py`,lang:`py`,code:`while True:
    r = get(url)
    if r.status_code != 429: break        # look here: immediate, unbounded, no Retry-After, no jitter`,
 opts:["The rate limit is too low; raising it would remove the load completely","Clients retry at once and forever","429 means the server crashed, so retrying is the only possible action","The server should close the connection, which stops clients from retrying"],ans:1,
 exp:`A client that honoured Retry-After got 15 answers from 20 requests in 5.6 s. Rejections still cost the server work.`},
{id:'restapi-d-07',title:`The cleanup job reports a failure for a successful delete`,
 symptom:`first DELETE /v1/orders/7 -> 204; the job retried after a timeout; second DELETE -> 404
the job logs "delete failed" and pages someone`,
 file:`cleanup.py`,lang:`py`,code:`r = delete(f"/v1/orders/{oid}")
if r.status_code != 204: raise Failed(oid)        # look here: a retry's 404 is also a success`,
 opts:["DELETE is not idempotent, so the API should be redesigned completely","The server returned the wrong code, since 204 must be returned every time","DELETE is idempotent in effect: 404 after a retry means it is gone","Retries must be forbidden for DELETE, so the first timeout is final"],ans:2,
 exp:`Idempotent means the same final state, not the same status code. Treat 404 after a retried DELETE as success (or return 204 again by design).`},
{id:'restapi-d-08',title:`The editor that cannot save, however often it retries`,
 symptom:`PUT with the ETag read earlier -> 412, 412, 412
after re-reading the order and sending the new ETag -> 200`,
 file:`editor.py`,lang:`py`,code:`for _ in range(5):
    r = put(url, json=doc, headers={"If-Match": etag})          # look here: the etag is never refreshed
    if r.status_code != 412: break`,
 opts:["The server is overloaded, so the request should be repeated later","The document is too large for PUT, so the method must be PATCH","If-Match must be removed from the request, since PUT does not need it","The ETag is stale: re-read, merge the changes and send the new ETag"],ans:3,
 exp:`412 reports that the resource changed. Repeating the same precondition cannot succeed; the client has to refresh and reconcile.`},
{id:'restapi-d-09',title:`A "small" validation change broke the partner integration`,
 symptom:`POST /v1/orders {"customer": "Acme"} -> 422 ['items Field required']
the partner's integration has not sent items for two years; contract diff: "OrderIn: new required field"`,
 file:`schemas.py`,lang:`py`,code:`class OrderIn(BaseModel):
    customer: str
    items: List[Item] = Field(min_length=1)        # look here: newly required in a minor release`,
 opts:["A new required request field is breaking","The partner should read the changelog more carefully before releasing","422 is the wrong status, and the API should have returned 200 instead","Validation can only be added in a major release of the operating system"],ans:0,
 exp:`Tightening validation or requiring new fields breaks existing callers. A contract diff in CI flags it before release.`},
{id:'restapi-d-10',title:`One key for the whole session`,
 symptom:`first order with Idempotency-Key "session-1": 201
a different order with the same key: 422 "Idempotency key reused"`,
 file:`client.py`,lang:`py`,code:`KEY = "session-1"          # look here: a constant for every call
client.post("/v1/orders", json=order, headers={"Idempotency-Key": KEY})`,
 opts:["The server is wrong to refuse a second request from the same session","A key must be unique per operation","Idempotency keys expire immediately, so they cannot be reused","The body is invalid, so the server rejected the key itself"],ans:1,
 exp:`One key identifies one operation. Reusing it for a different body is an error by design; reusing it for a retry of the same body is the point.`}
];
