# Step 8: move from stdio to Streamable HTTP with OAuth 2.1 bearer-token validation (resource-server side).
import httpx, json
from wire import Server, post, http_headers, meta, short
import lab_auth
URL = lab_auth.RESOURCE
LIST = {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {"_meta": meta()}}
print("# every request is its own POST to one endpoint; the headers mirror the body so gateways can route without parsing it")
h = http_headers("tools/list", token="<access token>")
print("POST /mcp")
for k, v in h.items(): print(f"  {k}: {v}")

with Server(auth=True):
    print("\n# 1. no token: 401, and WWW-Authenticate points at the protected resource metadata (RFC 9728)")
    r = post(URL, LIST, http_headers("tools/list"), label="", n=120)
    print("\n# 2. the protected resource metadata names the authorization server and the scopes")
    m = httpx.get("http://127.0.0.1:8781/.well-known/oauth-protected-resource/mcp")
    print(f"GET /.well-known/oauth-protected-resource/mcp -> {m.status_code}\n   {m.text}")
    print("\n# 3. a token minted for another API (audience mismatch) is refused, even though the signature is valid")
    post(URL, LIST, http_headers("tools/list", token=lab_auth.mint("alice", "runbook:read", aud="https://billing.example.com/api")), n=90)
    print("\n# 4. an expired token")
    post(URL, LIST, http_headers("tools/list", token=lab_auth.mint("alice", "runbook:read", ttl=-10)), n=90)
    print("\n# 5. a valid token without the required scope: 403 insufficient_scope (a step-up challenge)")
    post(URL, LIST, http_headers("tools/list", token=lab_auth.mint("alice", "other:scope")), n=90)
    print("\n# 6. a valid token: 200, and no Mcp-Session-Id anywhere (the 2026-07-28 transport has no sessions)")
    tok = lab_auth.mint("alice", "runbook:read runbook:write")
    r = httpx.post(URL, json=LIST, headers=http_headers("tools/list", token=tok))
    print(r.status_code, r.headers["content-type"], "| Mcp-Session-Id header present:", "mcp-session-id" in r.headers, "| tools:", [t["name"] for t in r.json()["result"]["tools"]])
    print("\n# 7. the access token must never travel in the query string")
    post(URL + "?access_token=" + tok, LIST, http_headers("tools/list"), n=90)
    print("\n# 8. the elicitation round trip over HTTP is two ordinary POSTs")
    p = {"name": "rollback_service", "arguments": {"service": "pricing"}, "_meta": meta({"elicitation": {"form": {}}})}
    r1 = httpx.post(URL, json={"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": p}, headers=http_headers("tools/call", "rollback_service", tok)).json()["result"]
    key = next(iter(r1["inputRequests"]))
    print("POST tools/call ->", r1["resultType"], "| input request:", r1["inputRequests"][key]["method"])
    p2 = {**p, "inputResponses": {key: {"action": "accept", "content": {"environment": "prod", "reason": "slow rates query after deploy"}}}, "requestState": r1["requestState"]}
    r2 = httpx.post(URL, json={"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": p2}, headers=http_headers("tools/call", "rollback_service", tok)).json()["result"]
    print("POST tools/call (retry) ->", r2["resultType"], "|", r2["content"][0]["text"])

print("\n# legacy clients (protocol 2025-11-25) use the same endpoint with a session")
with Server(port=8767), Server(port=8768):
    A, B = "http://127.0.0.1:8767/mcp", "http://127.0.0.1:8768/mcp"
    LH = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
    INIT = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "old-client", "version": "1"}}}
    r = httpx.post(A, json=INIT, headers=LH)
    sid = r.headers["mcp-session-id"]
    print("initialize ->", r.status_code, r.headers["content-type"].split(";")[0], "| Mcp-Session-Id:", sid)
    S = {**LH, "Mcp-Session-Id": sid, "MCP-Protocol-Version": "2025-11-25"}
    httpx.post(A, json={"jsonrpc": "2.0", "method": "notifications/initialized"}, headers=S)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, headers=S)
    print("tools/list on replica A with the session ->", r.status_code)
    r = httpx.post(B, json={"jsonrpc": "2.0", "id": 3, "method": "tools/list"}, headers=S)
    print("same session id on replica B (another process) ->", r.status_code, r.text)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 4, "method": "tools/list"}, headers={**S, "Accept": "application/json"})
    print("Accept: application/json only ->", r.status_code, r.text)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 5, "method": "tools/list"}, headers={k: v for k, v in S.items() if k != "Mcp-Session-Id"})
    print("no Mcp-Session-Id after initialize ->", r.status_code, r.text)
    r = httpx.delete(A, headers=S)
    print("DELETE /mcp ends the session ->", r.status_code)
    r = httpx.post(A, json={"jsonrpc": "2.0", "id": 6, "method": "tools/list"}, headers=S)
    print("use the ended session ->", r.status_code, r.text)
