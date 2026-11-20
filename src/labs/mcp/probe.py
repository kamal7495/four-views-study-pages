"""mcp-probe: a small command line probe for an MCP server (a stand-in for the Inspector's CLI mode; NOT the MCP Inspector).
   python probe.py URL --token T [--call tool '{"json":"args"}']"""
import argparse, json, sys, httpx
from wire import meta, http_headers, short

ap = argparse.ArgumentParser(); ap.add_argument("url"); ap.add_argument("--token"); ap.add_argument("--call", nargs=2, metavar=("TOOL", "ARGS"))
a = ap.parse_args()
n = [0]
def rpc(method, params=None, name=None):
    n[0] += 1
    body = {"jsonrpc": "2.0", "id": n[0], "method": method, "params": {**(params or {}), "_meta": meta({"elicitation": {"form": {}}})}}
    r = httpx.post(a.url, json=body, headers=http_headers(method, name, a.token), timeout=10)
    if r.status_code != 200:
        print(f"  {method}: HTTP {r.status_code} {r.text[:120]}"); return None
    j = r.json()
    if "error" in j:
        print(f"  {method}: JSON-RPC error {j['error']['code']} {j['error']['message'][:80]}"); return None
    return j["result"]
d = rpc("server/discover")
if d:
    print(f"server: {d['_meta']['io.modelcontextprotocol/serverInfo']['name']}  versions {d['supportedVersions']}  capabilities {sorted(d['capabilities'])}")
t = rpc("tools/list")
for x in (t or {}).get("tools", []):
    hints = {k: v for k, v in x.get("annotations", {}).items()}
    print(f"tool  {x['name']:18s} args {str(list(x['inputSchema'].get('properties', {}))):22s} hints {hints}")
rt = rpc("resources/templates/list")
for x in (rt or {}).get("resourceTemplates", []): print(f"template {x['uriTemplate']}")
p = rpc("prompts/list")
for x in (p or {}).get("prompts", []): print(f"prompt {x['name']}({', '.join(arg['name'] for arg in x.get('arguments', []))})")
if a.call:
    tool, args = a.call
    r = rpc("tools/call", {"name": tool, "arguments": json.loads(args)}, name=tool)
    if r: print("call", tool, "->", r["resultType"], short(r.get("content") or list(r.get("inputRequests", {}).values())))
