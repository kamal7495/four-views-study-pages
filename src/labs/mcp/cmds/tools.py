# Step 3: parameterised query execution and a destructive rollback, described by JSON Schema and annotations.
from wire import Stdio, meta
s = Stdio()
m = s.call({"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {"_meta": meta()}}, show=False)
print("-> tools/list")
for t in m["result"]["tools"]:
    print(f"<- tool {t['name']}: annotations {t['annotations']}")
print("   query_database inputSchema:", __import__("json").dumps({k: v for k, v in m["result"]["tools"][0]["inputSchema"].items() if k != "title"}, separators=(",", ":")))
print("   result envelope keys:", sorted(k for k in m["result"] if k != "tools"))
print()
s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select name, env from services where env = 'prod'", "limit": 5}, "_meta": meta()}})
print("\n# a call with the wrong argument type is rejected before the query runs (limit must be an integer 1..100)")
s.call({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select 1", "limit": 500}, "_meta": meta()}})
s.close()
