import json
from jsonschema import Draft202012Validator
TOOLS = {
 "get_invoice": {"description": "Fetch one invoice by id.", "read_only": True,
   "input_schema": {"type": "object", "properties": {"invoice_id": {"type": "string", "pattern": "^INV-[0-9]{4}$"}}, "required": ["invoice_id"], "additionalProperties": False}},
 "list_payments": {"description": "List payments for an invoice.", "read_only": True,
   "input_schema": {"type": "object", "properties": {"invoice_id": {"type": "string", "pattern": "^INV-[0-9]{4}$"}}, "required": ["invoice_id"], "additionalProperties": False}},
 "refund_invoice": {"description": "Refund an invoice in full. Destructive.", "read_only": False,
   "input_schema": {"type": "object", "properties": {"invoice_id": {"type": "string", "pattern": "^INV-[0-9]{4}$"}, "reason": {"type": "string"}}, "required": ["invoice_id", "reason"], "additionalProperties": False}},
}
DATA = {"INV-1042": {"id": "INV-1042", "amount": 1200.0, "currency": "EUR", "status": "paid", "customer": "Northwind"}}
PAYMENTS = {"INV-1042": [{"id": "pay-1", "amount": 1200.0}, {"id": "pay-2", "amount": 1200.0}]}
IMPL = {"get_invoice": lambda a: DATA[a["invoice_id"]],
        "list_payments": lambda a: PAYMENTS[a["invoice_id"]],
        "refund_invoice": lambda a: {"refunded": a["invoice_id"], "reason": a["reason"]}}

def tool_defs(names=None):
    return [{"name": n, "description": t["description"], "input_schema": t["input_schema"]} for n, t in TOOLS.items() if names is None or n in names]

def run_tool(block, allowed=None):
    """Execute one tool_use block; every failure becomes an is_error tool_result the model can read, never an exception."""
    name, args = block["name"], block["input"]
    def res(content, err=False):
        r = {"type": "tool_result", "tool_use_id": block["id"], "content": json.dumps(content)}
        if err: r["is_error"] = True
        return r
    if name not in TOOLS: return res("Unknown tool '%s'. Available: %s" % (name, ", ".join(TOOLS)), True)
    if allowed is not None and name not in allowed: return res("Tool '%s' is not permitted for this task." % name, True)
    errs = sorted(e.message for e in Draft202012Validator(TOOLS[name]["input_schema"]).iter_errors(args))
    if errs: return res("Invalid arguments: " + "; ".join(errs), True)
    try: return res(IMPL[name](args))
    except KeyError as e: return res("Not found: %s" % e, True)

def agent_loop(model, user_text, max_turns=5, allowed=None, trace=True, approve=None):
    messages = [{"role": "user", "content": user_text}]
    for turn in range(1, max_turns + 1):
        reply = model(messages)
        messages.append({"role": "assistant", "content": reply["content"]})
        if trace:
            for b in reply["content"]:
                print("turn %d  assistant  %s" % (turn, b["text"] if b["type"] == "text" else "tool_use %s %s (id %s)" % (b["name"], json.dumps(b["input"]), b["id"])))
            print("turn %d  stop_reason = %s" % (turn, reply["stop_reason"]))
        if reply["stop_reason"] != "tool_use": return messages, turn, "done"
        results = []
        for b in [b for b in reply["content"] if b["type"] == "tool_use"]:
            if approve and not TOOLS.get(b["name"], {"read_only": True})["read_only"] and not approve(b):
                r = {"type": "tool_result", "tool_use_id": b["id"], "content": json.dumps("Denied by the human approver."), "is_error": True}
            else:
                r = run_tool(b, allowed)
            results.append(r)
            if trace: print("turn %d  tool_result %s%s" % (turn, r["content"][:90], "  [is_error]" if r.get("is_error") else ""))
        messages.append({"role": "user", "content": results})
    return messages, max_turns, "stopped: max_turns reached"
