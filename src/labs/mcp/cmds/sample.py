# Step 7: sampling: the server asks the CLIENT's model to summarise a stack trace. The server holds no API key.
from wire import Stdio, meta
CAPS = {"sampling": {}}
s = Stdio()
print("# the client did not declare sampling: the server may not ask for it")
s.call({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "summarize_trace", "arguments": {"log_id": 1}, "_meta": meta({})}})
print("\n# the client declares sampling (protocol 2026-07-28): the request arrives inside an InputRequiredResult")
r = s.call({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "summarize_trace", "arguments": {"log_id": 1}, "_meta": meta(CAPS)}})["result"]
key, state = next(iter(r["inputRequests"])), r["requestState"]
print("   -> the host shows the request to the user, runs ITS model (a scripted one here), and retries with the completion")
s.call({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "summarize_trace", "arguments": {"log_id": 1}, "_meta": meta(CAPS),
        "inputResponses": {key: {"role": "assistant", "content": {"type": "text", "text": "A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError in checkout."}, "model": "scripted-llm", "stopReason": "endTurn"}},
        "requestState": state}})
s.close()
print("\n# the same exchange with the SDK client: a callback is all the host writes")
import anyio, mcp_types as t
from mcp.client.client import Client
import runbook_server
async def sampling_cb(ctx, params):
    print("   host callback received: maxTokens", params.max_tokens, "| prompt starts:", params.messages[0].content.text[:42].replace("\n", " "))
    return t.CreateMessageResult(role="assistant", content=t.TextContent(type="text", text="A missing GBP entry in the FX cache raised KeyError, surfaced as PaymentError."), model="scripted-llm", stop_reason="endTurn")
async def main():
    async with Client(runbook_server.mcp, mode="auto", sampling_callback=sampling_cb) as c:
        r = await c.call_tool("summarize_trace", {"log_id": 2})
        print("   tool result:", r.content[0].text)
anyio.run(main)
