import difflib
from common import sha, est_tokens
from evalset import *
from prompts import system_prompt
P1 = system_prompt()
P2 = P1.replace("Anything that needs a refund decision or a legal answer needs a human.", "Anything that needs a refund decision or a legal answer needs a human. A payment problem is billing even when the customer says 'card' or 'bank'.")
P3 = P2.replace("Use category billing", "Questions about dates, pickers and displays are bug. Use category billing")
PROMPTS = {"v1": (P1, V1), "v2": (P2, V2), "v3": (P3, V3)}   # recorded outputs (scripted) on the 12 golden tickets
print("version  hash      ~tokens  accuracy")
for v, (p, pred) in PROMPTS.items(): print("%-8s %-9s %7d  %2d/12" % (v, sha(p), est_tokens(p), acc(pred)))
print()
import re
print("diff v1 -> v2 (sentence level):")
for l in difflib.ndiff(re.split(r"(?<=[.])\s+", P1), re.split(r"(?<=[.])\s+", P2)):
    if l[0] in "+-": print("  " + l)
print()
def gate(base, cand, name):
    reasons = []
    if acc(cand) < acc(base): reasons.append("accuracy fell %d -> %d" % (acc(base), acc(cand)))
    pb, pc = per_class(base), per_class(cand)
    for c in CLASSES:
        rb = pb[c][0]; rc = pc[c][0]
        if rc < rb: reasons.append("%s recall fell: %d -> %d correct of %d tickets" % (c, rb, rc, pb[c][0] + pb[c][2]))
    print("gate %s: %s" % (name, "PASS" if not reasons else "FAIL  " + "; ".join(reasons)))
gate(V1, V2, "v2 against v1")
gate(V2, V3, "v3 against v2")
print("v3 accuracy %d/12 vs v2 %d/12: an accuracy-only gate would %s" % (acc(V3), acc(V2), "pass it" if acc(V3) >= acc(V2) else "block it"))
