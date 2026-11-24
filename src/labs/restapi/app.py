"""The Orders API used by the REST lab: a small FastAPI service with the behaviours the page teaches. In-memory storage, lab use only."""
import base64, hashlib, hmac, json, time, threading
from fastapi import FastAPI, Header, HTTPException, Request, Response, Depends, Query
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from typing import Optional, List

SECRET = b"lab-secret-not-for-production"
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
    response.headers["Location"] = "/v1/orders/%d" % oid; return public(ORDERS[oid])
@app.get("/v1/orders")
def list_orders(u=Depends(need("orders:read")), limit: int = Query(5, ge=1, le=50), offset: int = Query(0, ge=0), status: Optional[str] = None, response: Response = None):
    mine = [o for o in sorted(ORDERS.values(), key=lambda x: x["id"]) if o["owner"] == u["sub"] and (status is None or o["status"] == status)]
    page = mine[offset: offset + limit]; response.headers["X-Total-Count"] = str(len(mine)); return {"items": [public(o) for o in page], "total": len(mine), "limit": limit, "offset": offset}
@app.get("/v1/orders-cursor")
def cursor_list(u=Depends(need("orders:read")), limit: int = Query(5, ge=1, le=50), after: int = Query(0, ge=0)):
    mine = [o for o in sorted(ORDERS.values(), key=lambda x: x["id"]) if o["owner"] == u["sub"] and o["id"] > after]; page = mine[:limit]
    return {"items": [public(o) for o in page], "next_cursor": page[-1]["id"] if len(mine) > limit else None}
@app.get("/v1/orders/{oid}")
def get_order(oid: int, request: Request, response: Response, u=Depends(need("orders:read"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)       # 404, not 403, so ids of other users are not revealed
    tag = etag(public(o)); response.headers["ETag"] = tag; response.headers["Cache-Control"] = "private, max-age=0, must-revalidate"
    if request.headers.get("if-none-match") == tag: return Response(status_code=304, headers={"ETag": tag})
    return public(o)
@app.get("/v1/insecure/orders/{oid}")
def get_order_insecure(oid: int, u=Depends(need("orders:read"))):
    o = ORDERS.get(oid)
    if not o: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    return public(o)                                                                  # BUG on purpose: no ownership check (broken object-level authorisation)
@app.put("/v1/orders/{oid}")
def replace_order(oid: int, body: OrderIn, response: Response, if_match: Optional[str] = Header(default=None), u=Depends(need("orders:write"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    if if_match is None: raise ApiError(428, "Precondition required", "Send If-Match with the ETag you last read.")
    if if_match != etag(public(o)): raise ApiError(412, "Precondition failed", "The order changed since you read it.")
    o.update(customer=body.customer, items=[i.model_dump() for i in body.items], version=o["version"] + 1); response.headers["ETag"] = etag(public(o)); return public(o)
@app.patch("/v1/orders/{oid}")
def patch_order(oid: int, body: OrderPatch, u=Depends(need("orders:write"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    if body.status and body.status != o["status"]: o["status"] = body.status; o["version"] += 1
    return public(o)
@app.delete("/v1/orders/{oid}", status_code=204)
def delete_order(oid: int, u=Depends(need("orders:write"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    del ORDERS[oid]; return Response(status_code=204)
@app.get("/v2/orders/{oid}")
def get_order_v2(oid: int, u=Depends(need("orders:read"))):
    o = ORDERS.get(oid)
    if not o or o["owner"] != u["sub"]: raise ApiError(404, "Not found", "Order %d does not exist." % oid)
    p = public(o); return {"id": p["id"], "customer_id": p["customer"], "lines": p["items"], "status": p["status"], "version": p["version"]}     # renamed and restructured: a breaking change
BUCKETS = {}
@app.get("/v1/limited")
def limited(u=Depends(user)):
    b = BUCKETS.setdefault(u["sub"], {"t": time.monotonic(), "n": 5.0}); now = time.monotonic(); b["n"] = min(5.0, b["n"] + (now - b["t"]) * 2.0); b["t"] = now
    if b["n"] < 1: wait = (1 - b["n"]) / 2.0; raise ApiError(429, "Too many requests", "Rate limit: 5 burst, 2 per second.", {"Retry-After": str(max(1, int(wait + 0.999)))})
    b["n"] -= 1; return {"ok": True}
@app.post("/admin/reset")
def reset(): ORDERS.clear(); IDEM.clear(); BUCKETS.clear(); NEXT[0] = 1; return {"reset": True}
