# Step 6: elicitation: ask the user to confirm the environment and a reason before a destructive tool runs.
from wire import Stdio, meta
import json
CAPS = {"elicitation": {"form": {}}}
def call(s, i, extra=None):
    p = {"name": "rollback_service", "arguments": {"service": "checkout"}, "_meta": meta(CAPS)}; p.update(extra or {})
    return s.call({"jsonrpc": "2.0", "id": i, "method": "tools/call", "params": p})

print("# protocol 2026-07-28: the server answers tools/call with an InputRequiredResult; the client retries with inputResponses")
s = Stdio()
r1 = call(s, 1)["result"]
key = next(iter(r1["inputRequests"])); state = r1["requestState"]
print("   -> the client asks the user, then retries (new id) with the answer and the exact requestState")
call(s, 2, {"inputResponses": {key: {"action": "accept", "content": {"environment": "prod", "reason": "FX rate missing after v1.42.0"}}}, "requestState": state})
print("\n# the user declines on a second attempt")
r = call(s, 3)["result"]; k2, st2 = next(iter(r["inputRequests"])), r["requestState"]
call(s, 4, {"inputResponses": {k2: {"action": "decline"}}, "requestState": st2})
print("\n# the user confirms the wrong environment: the tool refuses and says why (isError)")
r = call(s, 5)["result"]; k3, st3 = next(iter(r["inputRequests"])), r["requestState"]
call(s, 6, {"inputResponses": {k3: {"action": "accept", "content": {"environment": "staging", "reason": "trying staging for a prod service"}}}, "requestState": st3})
print("\n# a client that edits requestState is rejected: the server sealed it")
r = call(s, 7)["result"]; k4, st4 = next(iter(r["inputRequests"])), r["requestState"]
call(s, 8, {"inputResponses": {k4: {"action": "accept", "content": {"environment": "prod", "reason": "tampered state test"}}}, "requestState": st4[:-6] + "AAAAAA"})
s.close()

print("\n# protocol 2025-11-25 (legacy): the server sends elicitation/create as its own request, mid-call, on the same connection")
s = Stdio()
s.call({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {"elicitation": {}}, "clientInfo": {"name": "lab-client", "version": "1.0"}}}, show=False)
s.send({"jsonrpc": "2.0", "method": "notifications/initialized"}, show=False)
print("-> initialize (capabilities: elicitation) and notifications/initialized sent")
s.send({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "rollback_service", "arguments": {"service": "checkout"}}})
req = s.recv()
print("   -> the client answers the server's request (same id), then waits for the tool result")
s.send({"jsonrpc": "2.0", "id": req["id"], "result": {"action": "accept", "content": {"environment": "prod", "reason": "FX rate missing after v1.42.0"}}})
s.recv()
s.close()
