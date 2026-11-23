import json
from common import *
from prompts import *
def triage(model, ticket, max_attempts=3):
    messages = [{"role": "user", "content": build(ticket)}]
    for attempt in range(1, max_attempts + 1):
        text = model(messages)
        obj, note = extract_json(text)
        errs = ["no usable JSON: " + note] if obj is None else schema_errors(obj)
        print("attempt %d: %s -> %s" % (attempt, text[:70].replace("\n", " "), "valid" if not errs else "; ".join(errs)))
        if not errs: return obj, attempt
        messages += [{"role": "assistant", "content": text},
                     {"role": "user", "content": "Your reply failed validation: " + "; ".join(errs) + ". Reply again with only the corrected JSON object."}]
    return None, max_attempts
print("== A. one repair with the error fed back ==")
m = ScriptedModel(['{"category":"payment","priority":"urgent","summary":"Charged twice","needs_human":true}',
                   '{"category":"billing","priority":"urgent","summary":"Charged twice","needs_human":true}'])
obj, n = triage(m, TICKETS[0][0]); print("result:", obj, "after", n, "attempt(s)")
print("the repair turn sent to the model:"); print("  " + m.sent[1][-1]["content"])
print("messages in the second request:", len(m.sent[1]), "(the failed reply stays in the transcript)")
print()
print("== B. a model that keeps making the same mistake ==")
m = ScriptedModel(['{"category":"payment","priority":"urgent","summary":"x","needs_human":true}'] * 3)
obj, n = triage(m, TICKETS[0][0]); print("result:", obj, "after", n, "attempts -> give up, route to a human or a fallback")
print()
print("== C. retrying without telling the model why ==")
m = ScriptedModel(['{"category":"payment","priority":"urgent","summary":"x","needs_human":true}'] * 3)
fails = 0
for _ in range(3):
    obj, _n = extract_json(m([{"role": "user", "content": build(TICKETS[0][0])}]))
    fails += bool(schema_errors(obj))
print("identical request sent 3 times, %d of 3 replies invalid; messages per request: %d" % (fails, len(m.sent[-1])))
