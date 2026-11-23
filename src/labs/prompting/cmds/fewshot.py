from collections import Counter
from common import est_tokens
from prompts import *
base = est_tokens(system_prompt() + "\n\n" + build(TICKETS[0][0]))
print("zero-shot prompt: ~%d tokens (system + user, estimate)" % base)
print()
print("examples  ~tokens  x zero-shot   labels used")
for k in (0, 1, 3, 6, 10):
    ex = TICKETS[1:1 + k]
    n = est_tokens(system_prompt() + "\n\n" + build(TICKETS[0][0], ex))
    print("%8d %8d %10.2fx   %s" % (k, n, n / base, dict(Counter(l for _, l in ex)) or "-"))
print()
def balance(examples):
    c = Counter(l for _, l in examples); top, n = c.most_common(1)[0]
    return "OK" if n / len(examples) <= 0.5 else "SKEWED: %d of %d examples are '%s'" % (n, len(examples), top)
good = [TICKETS[i] for i in (1, 2, 3, 4, 5, 6)]
bad = [t for t in TICKETS if t[1] == "billing"] + [TICKETS[1], TICKETS[2]]
print("six varied examples :", dict(Counter(l for _, l in good)), "->", balance(good))
print("3 billing + 2 more:", dict(Counter(l for _, l in bad)), "->", balance(bad))
