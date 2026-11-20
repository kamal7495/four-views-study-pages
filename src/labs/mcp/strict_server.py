"""d02: a deliberately strict legacy (2025-11-25) stdio server written for this lab. It enforces the lifecycle literally:
after answering initialize it does nothing until it has received notifications/initialized (the operation phase)."""
import json, sys
phase = "init"
queue = []
for line in sys.stdin:
    msg = json.loads(line)
    if msg.get("method") == "initialize":
        print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": {"protocolVersion": "2025-11-25", "capabilities": {"tools": {}}, "serverInfo": {"name": "strict", "version": "1"}}}), flush=True)
        phase = "initializing"
    elif msg.get("method") == "notifications/initialized":
        phase = "operating"
        for q in queue:                                  # release what was held back
            print(json.dumps({"jsonrpc": "2.0", "id": q["id"], "result": {"tools": []}}), flush=True)
        queue.clear()
    elif msg.get("method") == "tools/list":
        if phase == "operating":
            print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": {"tools": []}}), flush=True)
        else:
            queue.append(msg)                            # not operating yet: hold the request, answer nothing, raise no error
