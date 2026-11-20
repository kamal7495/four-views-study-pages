# Step 2: read-only schema inspection as resources and a URI template (db://schemas/{table}).
from wire import Stdio, meta
s = Stdio(); M = {"_meta": meta()}
s.call({"jsonrpc": "2.0", "id": 1, "method": "resources/list", "params": M})
s.call({"jsonrpc": "2.0", "id": 2, "method": "resources/templates/list", "params": M})
s.call({"jsonrpc": "2.0", "id": 3, "method": "resources/read", "params": {"uri": "db://schemas/services", "_meta": meta()}})
print("\n# a table that does not exist: the server's own message listed the valid tables, but what reaches the client?")
s.call({"jsonrpc": "2.0", "id": 4, "method": "resources/read", "params": {"uri": "db://schemas/nope", "_meta": meta()}})
s.close()
