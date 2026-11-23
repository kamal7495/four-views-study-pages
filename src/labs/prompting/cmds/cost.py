from common import est_tokens
from prompts import *
# ASSUMPTIONS, not quotes: illustrative USD per million tokens for three model tiers, and the discount multipliers
# Anthropic documents for prompt caching (read 0.1x, 5-minute write 1.25x) and batch (0.5x). Replace with the current price list.
TIERS = {"small": (1.0, 5.0), "medium": (3.0, 15.0), "large": (5.0, 25.0)}
CACHE_READ, CACHE_WRITE, BATCH = 0.10, 1.25, 0.5
REQ = 1_000_000; PREFIX = 3000; VAR = 150; OUT = 60; HIT = 0.95
print("workload: %s requests/month, stable prefix %d tokens, per-request input %d, output %d, cache hit rate %d%%" % (format(REQ, ","), PREFIX, VAR, OUT, HIT * 100))
print()
print("%-8s %-22s %12s" % ("tier", "setup", "USD / month"))
for t, (pin, pout) in TIERS.items():
    plain = REQ * ((PREFIX + VAR) * pin + OUT * pout) / 1e6
    cached = REQ * (HIT * PREFIX * pin * CACHE_READ + (1 - HIT) * PREFIX * pin * CACHE_WRITE + VAR * pin + OUT * pout) / 1e6
    print("%-8s %-22s %12s" % (t, "no caching", format(round(plain), ",")))
    print("%-8s %-22s %12s   (%.0f%% less)" % (t, "prefix cached", format(round(cached), ","), 100 * (1 - cached / plain)))
    print("%-8s %-22s %12s   (%.0f%% less)" % (t, "cached + batch", format(round(cached * BATCH), ","), 100 * (1 - cached * BATCH / plain)))
print()
pin, pout = TIERS["medium"]
EX = 150   # assumed tokens per realistic worked example (ticket + answer); the lab's toy examples are only ~30 tokens each
for label, pre in (("3,000-token prefix", PREFIX), ("+10 examples", PREFIX + 10 * EX)):
    print("%-20s %5d tokens -> %s USD / month input on medium, no caching" % (label, pre, format(round(REQ * (pre + VAR) * pin / 1e6), ",")))
print()
stable_first = "\n\n".join([system_prompt(), build(TICKETS[0][0])]); stable_second = "\n\n".join([system_prompt(), build(TICKETS[1][0])])
var_first_a = build(TICKETS[0][0]) + "\n\n" + system_prompt(); var_first_b = build(TICKETS[1][0]) + "\n\n" + system_prompt()
def common_prefix(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[n] == b[n]: n += 1
    return n
print("cacheable shared prefix between two consecutive requests (characters, ~tokens):")
for label, (a, b) in (("instructions first, ticket last", (stable_first, stable_second)), ("ticket first, instructions last", (var_first_a, var_first_b))):
    n = common_prefix(a, b); print("  %-32s %4d chars, ~%d tokens of %d" % (label, n, est_tokens(a[:n]), est_tokens(a)))
