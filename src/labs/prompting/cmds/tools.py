import json
from common import ScriptedModel
from tools_impl import *
def tu(i, name, **inp): return {"type": "tool_use", "id": i, "name": name, "input": inp}
def reply(*blocks, stop="tool_use"): return {"stop_reason": stop, "content": list(blocks)}
def text(t): return {"type": "text", "text": t}
print("tool definitions sent to the model:", [t["name"] for t in tool_defs()])
print()
print("== A. two independent tool calls in one turn ==")
m = ScriptedModel([reply(tu("toolu_01", "get_invoice", invoice_id="INV-1042"), tu("toolu_02", "list_payments", invoice_id="INV-1042")),
                   reply(text("INV-1042 (1,200 EUR) was paid twice: pay-1 and pay-2. A refund of one payment needs a human."), stop="end_turn")])
msgs, turns, how = agent_loop(m, "Customer says INV-1042 was charged twice. Check it.")
print("messages in the final transcript:", len(msgs), "| turns:", turns, "|", how)
print("the second request carried one user message with %d tool_result blocks, matching ids %s" % (len(msgs[2]["content"]), [b["tool_use_id"] for b in msgs[2]["content"]]))
print()
print("== B. a bad call is an is_error result, and the model recovers ==")
m = ScriptedModel([reply(tu("toolu_03", "get_invoice", invoice_id="1042")),
                   reply(tu("toolu_04", "lookup_invoice", invoice_id="INV-1042")),
                   reply(tu("toolu_05", "get_invoice", invoice_id="INV-1042")),
                   reply(text("INV-1042 is paid, 1,200 EUR."), stop="end_turn")])
msgs, turns, how = agent_loop(m, "What is the status of invoice 1042?")
print("turns:", turns, "|", how)
print()
print("== C. a model that never stops calling tools ==")
m = ScriptedModel([reply(tu("toolu_%02d" % i, "get_invoice", invoice_id="INV-1042")) for i in range(1, 9)])
msgs, turns, how = agent_loop(m, "Keep checking INV-1042.", max_turns=4, trace=False)
print("turns used: %d | %s | scripted replies left unused: %d" % (turns, how, len(m.replies)))
