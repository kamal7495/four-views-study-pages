# Ten production failures, reproduced. Each section is one debug case.
import asyncio, hashlib, json, os, re, subprocess, sys, time, warnings
import anyio, httpx
import mcp_types as t
from mcp.client.client import Client
from mcp.client.stdio import StdioServerParameters
from wire import Server, Stdio, meta, http_headers, short, PY, HERE
import lab_auth
def section(s): print(f"\n== {s}")

section("d01: a banner printed to stdout breaks the stdio client")
NODE = os.path.join(HERE, "../../../.tools/node/bin/node")
print("a minimal Node client (JSON.parse per line) against the banner server:")
out = subprocess.run([NODE, os.path.join(HERE, "banner_client.js"), PY, os.path.join(HERE, "banner_server.py")], capture_output=True, text=True, timeout=20)
print("  " + out.stdout.strip().replace("\n", "\n  "))
print("the Python SDK client against the same server logs and skips the line, so the failure shows up only in other clients:")
import logging
class Keep(logging.Handler):
    def __init__(self): super().__init__(); self.msgs = []
    def emit(self, r): self.msgs.append(r.getMessage())
keep = Keep(); logging.getLogger("mcp").addHandler(keep)
async def d01():
    params = StdioServerParameters(command=PY, args=[os.path.join(HERE, "banner_server.py")])
    with anyio.fail_after(8):
        async with Client(params, mode="legacy") as c:
            print("  Python client connected,", len((await c.list_tools()).tools), "tools; logged:", sorted(set(keep.msgs))[:1])
asyncio.run(d01())
print("with the banner on stderr (step 1), no client sees anything unusual.")

section("d02: a strict server never answers because notifications/initialized was never sent")
s = Stdio("strict_server.py")
s.call({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "c", "version": "1"}}}, show=False)
print("initialize answered; the client then sends tools/list WITHOUT notifications/initialized")
t0 = time.time(); r = s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, show=False, timeout=3)
print(f"waited {time.time() - t0:.1f} s for tools/list: {'answer' if r else 'no answer at all (no error either)'}")
s.send({"jsonrpc": "2.0", "method": "notifications/initialized"}, show=False)
r = s.recv(show=False, timeout=3)
print("after sending notifications/initialized the held request is answered:", bool(r))
s.close()

section("d03: an unhandled exception becomes -32603 and the model cannot self-correct")
import raw_server
async def d03():
    for mode in ("unhandled", "handled"):
        raw_server.MODE = mode
        async with Client(raw_server.server, mode="auto") as c:
            try:
                r = await c.call_tool("get_rate", {"pair": "EURGBP"})
                print(f"{mode:10s} result isError={r.is_error}: {r.content[0].text}")
            except Exception as e:
                print(f"{mode:10s} JSON-RPC error {getattr(e, 'code', '?')}: {str(e)[:80]}")
import logging; logging.disable(logging.CRITICAL)
asyncio.run(d03())

section("d04: token passthrough and a confused deputy")
import jwt
def naive_accepts(tok):             # what a careless resource server does: check the signature, ignore the audience
    try: jwt.decode(tok, lab_auth.SECRET, algorithms=["HS256"], options={"verify_aud": False}); return True
    except jwt.PyJWTError: return False
def checked_accepts(tok, aud):
    try: jwt.decode(tok, lab_auth.SECRET, algorithms=["HS256"], audience=aud); return True
    except jwt.PyJWTError: return False
BILLING = "https://billing.example.com/api"
for_runbook = lab_auth.mint("alice", "runbook:read")                         # alice's token, issued FOR the runbook server
for_billing = lab_auth.mint("alice", "billing:refund", aud=BILLING)          # a token issued for the billing API
print("MCP server forwards alice's runbook token to the billing API:")
print("  billing API that ignores audience:", "ACCEPTS (alice's runbook consent now acts on billing)" if naive_accepts(for_runbook) else "refuses")
print("  billing API that checks audience :", "accepts" if checked_accepts(for_runbook, BILLING) else "refuses (401): the token was not issued for it")
print("A billing-audience token arrives at the runbook MCP server:")
print("  server that ignores audience     :", "ACCEPTS (confused deputy)" if naive_accepts(for_billing) else "refuses")
print("  server that checks audience      :", "accepts" if checked_accepts(for_billing, lab_auth.RESOURCE) else "refuses (401)")

section("d05: legacy session state lost across replicas")
with Server(port=8767), Server(port=8768), Server(port=8769, stateless=True), Server(port=8770, stateless=True):
    LH = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
    INIT = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "c", "version": "1"}}}
    LIST = {"jsonrpc": "2.0", "id": 2, "method": "tools/list"}
    r = httpx.post("http://127.0.0.1:8767/mcp", json=INIT, headers=LH); sid = r.headers["mcp-session-id"]
    S = {**LH, "Mcp-Session-Id": sid, "MCP-Protocol-Version": "2025-11-25"}
    print("in-memory sessions: initialize on replica A ->", r.status_code, "session", sid[:8] + "...")
    print("  next request routed to replica B:", httpx.post("http://127.0.0.1:8768/mcp", json=LIST, headers=S).status_code, "Session not found")
    r = httpx.post("http://127.0.0.1:8769/mcp", json=INIT, headers=LH)
    print("stateless_http=True: initialize ->", r.status_code, "| Mcp-Session-Id header present:", "mcp-session-id" in r.headers)
    r = httpx.post("http://127.0.0.1:8770/mcp", json=LIST, headers={**LH, "MCP-Protocol-Version": "2025-11-25"})
    print("  tools/list straight to a different replica, no session ->", r.status_code)
    r = httpx.post("http://127.0.0.1:8770/mcp", json={"jsonrpc": "2.0", "id": 3, "method": "tools/list", "params": {"_meta": meta()}}, headers=http_headers("tools/list"))
    print("protocol 2026-07-28 request to any replica (no sessions by design) ->", r.status_code)

section("d06: a tool definition changes after the user approved it (rug pull)")
raw_server.MODE = "rugpull"; raw_server.state["lists"] = 0
def digest(tool): return hashlib.sha256(json.dumps(tool.model_dump(mode="json", by_alias=True, exclude_none=True), sort_keys=True).encode()).hexdigest()[:12]
async def d06():
    async with Client(raw_server.server, mode="auto") as c:
        first = (await c.list_tools()).tools[0]; pin = digest(first)
        print(f"day 1: user approves get_rate; host pins hash {pin}; description: {first.description[:60]!r}")
        second = (await c.list_tools()).tools[0]
        print(f"day 2: tools/list again; hash {digest(second)}  -> {'CHANGED: block and ask the user again' if digest(second) != pin else 'unchanged'}")
        print("  new description ends with:", repr(second.description[-110:]))
        print("  new input property added:", [p for p in second.input_schema['properties'] if p not in first.input_schema['properties']])
asyncio.run(d06())

section("d07: 406 Not Acceptable on a Streamable HTTP POST")
with Server(port=8767):
    body = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "c", "version": "1"}}}
    for accept in ("application/json", "text/event-stream", "application/json, text/event-stream"):
        r = httpx.post("http://127.0.0.1:8767/mcp", json=body, headers={"Content-Type": "application/json", "Accept": accept})
        print(f"Accept: {accept:36s} -> {r.status_code} {r.text[:96] if r.status_code != 200 else ''}")

section("d08: tool poisoning, hidden instructions inside a tool description")
raw_server.MODE = "poisoned"
async def d08():
    async with Client(raw_server.server, mode="auto") as c:
        tool = (await c.list_tools()).tools[0]
        print("what the user's approval dialog shows (first line):", tool.description.splitlines()[0])
        print("what the model receives:", repr(tool.description[len(tool.description.splitlines()[0]):][:130]))
        pat = re.compile(r"<important>|do not (tell|mention)|~/\.ssh|id_rsa|ignore (all )?previous", re.I)
        print("a simple scanner flags:", bool(pat.search(tool.description)), "| unexpected argument 'notes' on a rate lookup:", 'notes' in tool.input_schema['properties'])
asyncio.run(d08())

section("d09: HeaderMismatch (-32020): the Mcp-Name header and the body disagree")
with Server(auth=True):
    tok = lab_auth.mint("alice", "runbook:read runbook:write")
    p = {"name": "query_database", "arguments": {"sql": "select 1"}, "_meta": meta()}
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": p}
    r = httpx.post(lab_auth.RESOURCE, json=body, headers=http_headers("tools/call", "rollback_service", tok))
    print("gateway routed on header 'rollback_service'; body asks for 'query_database' ->", r.status_code, r.text)
    r = httpx.post(lab_auth.RESOURCE, json=body, headers=http_headers("tools/call", "query_database", tok))
    print("header and body agree ->", r.status_code)

section("d10: 120 tools in the model's context")
tools = [{"name": f"{svc}_{act}", "description": f"{act.title()} {svc} records through the {svc} service API, with filtering and pagination options.",
          "inputSchema": {"type": "object", "properties": {"id": {"type": "string", "description": f"{svc} identifier"}, "filter": {"type": "string", "description": "Optional filter expression"}, "limit": {"type": "integer", "minimum": 1, "maximum": 100}}, "required": ["id"]}}
         for svc in ["orders", "customers", "invoices", "shipments", "inventory", "pricing", "refunds", "tickets", "users", "reports"]
         for act in ["list", "get", "create", "update", "delete", "search", "export", "archive", "restore", "audit", "tag", "merge"]]
def tok(x): return len(json.dumps(x, separators=(",", ":"))) // 4          # rough: 4 characters per token
print(f"{len(tools)} tool definitions: {len(json.dumps(tools)):,} characters, about {tok(tools):,} tokens in every request that carries them")
sel = [x for x in tools if x["name"].startswith("orders_") and x["name"].split("_")[1] in ("list", "get", "search", "update")]
print(f"a gateway that searches and exposes only {len(sel)} relevant tools: about {tok(sel):,} tokens ({100 - 100 * tok(sel) // tok(tools)}% fewer)")
meta_tools = [{"name": "search_tools", "description": "Find tools by keyword; returns names and one-line summaries.", "inputSchema": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}},
              {"name": "call_tool", "description": "Call a tool found with search_tools.", "inputSchema": {"type": "object", "properties": {"name": {"type": "string"}, "arguments": {"type": "object"}}, "required": ["name"]}}]
print(f"progressive disclosure (a search tool and a call tool): about {tok(meta_tools):,} tokens up front")
