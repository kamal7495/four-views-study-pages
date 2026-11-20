# Step 9: inspect the server live with the MCP Inspector (v2.16.0, CLI mode), the official tool.
import json, os, subprocess
from wire import Server, HERE, PY, short
import lab_auth
NODE_BIN = os.path.abspath(os.path.join(HERE, "../../../.tools/node/bin"))
INSPECTOR = os.path.join(HERE, "inspector/node_modules/.bin/mcp-inspector")
ENV = {**os.environ, "PATH": NODE_BIN + os.pathsep + os.environ["PATH"], "MCP_CATALOG_PATH": os.path.join(HERE, "inspector/catalog.json")}
URL = lab_auth.RESOURCE
TOK = lab_auth.mint("alice", "runbook:read runbook:write")

def inspector(args, show):
    p = subprocess.run([INSPECTOR, "--cli"] + args, capture_output=True, text=True, env=ENV, cwd=HERE, timeout=90)
    out = p.stdout.strip() or p.stderr.strip().splitlines()[-1] if (p.stdout.strip() or p.stderr.strip()) else ""
    try:
        data = json.loads(out)
        err = p.stderr.strip() if p.stdout.strip() else ""
    except ValueError:
        data, err = {"raw": out[:300]}, p.stderr.strip()
    show(data, err)

def tools(d, err):
    for t in d["tools"]:
        print(f"  tool {t['name']:17s} args {str(list(t['inputSchema']['properties'])):22s} annotations {t.get('annotations', {})}")
    for line in err.splitlines():
        print("  [server stderr] " + line[24:])

print("$ npx @modelcontextprotocol/inspector --cli python runbook_server.py --method tools/list      (stdio)")
inspector([PY, "runbook_server.py", "--method", "tools/list"], tools)

HTTP = [URL, "--transport", "http"]
AUTH = ["--header", f"Authorization: Bearer {TOK}"]
log = os.path.join(HERE, "out/inspector-server.log")
os.makedirs(os.path.dirname(log), exist_ok=True)
with Server(auth=True, log=log):
    print("\n$ npx @modelcontextprotocol/inspector --cli http://127.0.0.1:8781/mcp --transport http --method tools/list      (no token)")
    inspector(HTTP + ["--method", "tools/list"], lambda d, e: print("  " + short(d)))
    print("\n$ ... --header 'Authorization: Bearer <token>' --method tools/list")
    inspector(HTTP + AUTH + ["--method", "tools/list"], tools)
    print("\n$ ... --method resources/templates/list")
    inspector(HTTP + AUTH + ["--method", "resources/templates/list"], lambda d, e: print("  " + short(d)))
    print("\n$ ... --method prompts/get --prompt-name triage_incident --prompt-args service=checkout")
    inspector(HTTP + AUTH + ["--method", "prompts/get", "--prompt-name", "triage_incident", "--prompt-args", "service=checkout"],
              lambda d, e: print("  " + str([(m["role"], m["content"]["type"]) for m in d["messages"]]) + "  first message: " + d["messages"][0]["content"]["text"].splitlines()[0]))
    print("\n$ ... --method tools/call --tool-name query_database --tool-arg 'sql=select name, env from services'")
    inspector(HTTP + AUTH + ["--method", "tools/call", "--tool-name", "query_database", "--tool-arg", "sql=select name, env from services"],
              lambda d, e: print("  isError:", d.get("isError", False), "| structuredContent:", short(d["structuredContent"])))
    print("\n$ ... --method tools/call --tool-name rollback_service --tool-arg service=checkout")
    inspector(HTTP + AUTH + ["--method", "tools/call", "--tool-name", "rollback_service", "--tool-arg", "service=checkout"], lambda d, e: print("  " + short(d, 150)))
print("\n# what the server saw: how many connections did the Inspector open, and in which era?")
lines = [l for l in open(log).read().splitlines() if "session ID" in l]
print(f"  sessions created on the server for the 5 authenticated Inspector runs: {sum('Created' in l for l in lines)}")
print("  The Inspector 2.16 CLI connects with the 2025-11-25 handshake, so the dual-era server gives it an Mcp-Session-Id.")
