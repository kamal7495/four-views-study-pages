from common import est_tokens
from prompts import *
ticket = TICKETS[0][0]
vague = "Look at this ticket and tell me what it is about: " + ticket
sections = [("role", ROLE), ("context", CONTEXT), ("rules", RULES), ("format", FORMAT)]
print("== the vague prompt (%d chars, ~%d tokens) ==" % (len(vague), est_tokens(vague)))
print(vague)
print()
print("== the structured prompt: system part ==")
print(system_prompt())
print()
print("== the structured prompt: user part ==")
print(build(ticket))
print()
print("section        chars  ~tokens")
total = 0
for name, text in sections + [("user turn", build(ticket))]:
    print("%-13s %6d %7d" % (name, len(text), est_tokens(text))); total += est_tokens(text)
print("%-13s %6s %7d   (estimate: chars / 4)" % ("total", "", total))
