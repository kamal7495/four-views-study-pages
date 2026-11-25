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
