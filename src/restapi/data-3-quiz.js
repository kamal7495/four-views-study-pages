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
