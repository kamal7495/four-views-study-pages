# Step 5: a parameterised prompt a user picks (a slash command), carrying recent errors into the conversation.
from wire import Stdio, meta
s = Stdio()
s.call({"jsonrpc": "2.0", "id": 1, "method": "prompts/list", "params": {"_meta": meta()}})
s.call({"jsonrpc": "2.0", "id": 2, "method": "prompts/get", "params": {"name": "triage_incident", "arguments": {"service": "checkout"}, "_meta": meta()}})
s.close()
