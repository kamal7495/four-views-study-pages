import json
from common import *
replies = {
 "clean JSON":        '{"category":"billing","priority":"urgent","summary":"Charged twice for March","needs_human":true}',
 "markdown fence":    'Here is the result:\n```json\n{"category":"bug","priority":"normal","summary":"Export returns 500","needs_human":false}\n```',
 "chatty wrapper":    'Sure! {"category":"feature","priority":"low","summary":"Dark mode request","needs_human":false} Let me know if you need more.',
 "wrong enum":        '{"category":"payment","priority":"urgent","summary":"Charged twice","needs_human":true}',
 "missing field":     '{"category":"account","priority":"urgent","summary":"Cannot log in"}',
 "extra field":       '{"category":"other","priority":"low","summary":"Office question","needs_human":false,"confidence":0.97}',
 "truncated":         '{"category":"billing","priority":"urgent","summary":"Charged twice for the March inv',
 "string for bool":   '{"category":"billing","priority":"normal","summary":"Refund request","needs_human":"yes"}',
}
print("schema: category is an enum of", TICKET_SCHEMA["properties"]["category"]["enum"], "| required:", TICKET_SCHEMA["required"], "| additionalProperties: false")
print()
ok = 0
for name, text in replies.items():
    try:
        json.loads(text); plain = "json.loads ok"
    except json.JSONDecodeError as e:
        plain = "json.loads fails (%s)" % e.msg
    obj, note = extract_json(text)
    if obj is None:
        verdict = "REJECT  " + note
    else:
        errs = schema_errors(obj)
        verdict = "ACCEPT" if not errs else "REJECT  " + " | ".join(errs)
        ok += not errs
    print("%-15s %-34s extract: %-14s %s" % (name, plain, note if obj else "-", verdict))
print()
print("accepted %d of %d replies" % (ok, len(replies)))
