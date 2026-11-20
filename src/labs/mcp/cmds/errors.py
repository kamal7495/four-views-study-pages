# Step 4: protocol errors (the request itself is wrong) against tool execution errors (the model can fix and retry).
from wire import Stdio, meta
s = Stdio()
print("# protocol errors: JSON-RPC error objects")
s.call({"jsonrpc": "2.0", "id": 1, "method": "tools/frobnicate", "params": {"_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"arguments": {}, "_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 3, "method": "tools/list", "params": {}})
print("\n# tool execution errors: an ordinary result with isError true, readable by the model")
s.call({"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select nme from services"}, "_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 5, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "delete from services"}, "_meta": meta()}})
print("\n# the retry the model makes after reading the hint")
s.call({"jsonrpc": "2.0", "id": 6, "method": "tools/call", "params": {"name": "query_database", "arguments": {"sql": "select name from services"}, "_meta": meta()}})
s.close()
