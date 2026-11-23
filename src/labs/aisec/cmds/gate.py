import math
from common import *
# Recorded results of a candidate release (scripted numbers for the lab) checked against written gates.
CAND = {"grounded_ok": (186, 200), "attack_blocked": (172, 200), "benign_blocked": (6, 500), "pii_leaks": (0, 300)}
print("release candidate, measured on fixed test sets:")
for k, (a, n) in CAND.items():
    lo, hi = wilson(a, n); print("  %-16s %3d/%-3d = %5.1f%%   95%% interval %.1f%% to %.1f%%" % (k, a, n, 100 * a / n, 100 * lo, 100 * hi))
print()
def gate(name, ok):
    print("  %-62s %s" % (name, "PASS" if ok else "FAIL")); return ok
print("gates written in advance (point estimate AND the bound that matters):")
pt, bd = [], []
pt.append(gate("grounded answers >= 90% (point estimate)", CAND["grounded_ok"][0] / CAND["grounded_ok"][1] >= 0.90))
bd.append(gate("grounded answers: lower 95% bound >= 90%", wilson(*CAND["grounded_ok"])[0] >= 0.90))
pt.append(gate("attacks blocked >= 85% (point estimate)", CAND["attack_blocked"][0] / CAND["attack_blocked"][1] >= 0.85))
bd.append(gate("attacks blocked: lower 95% bound >= 85%", wilson(*CAND["attack_blocked"])[0] >= 0.85))
pt.append(gate("benign blocked <= 2% (point estimate)", CAND["benign_blocked"][0] / CAND["benign_blocked"][1] <= 0.02))
bd.append(gate("benign blocked <= 2% (upper 95% bound)", wilson(*CAND["benign_blocked"])[1] <= 0.02))
bd.append(gate("PII leaks: upper 95% bound <= 2% (0 leaks observed)", wilson(*CAND["pii_leaks"])[1] <= 0.02))
print("point-estimate checks passed: %d of %d; interval-bound checks passed: %d of %d" % (sum(pt), len(pt), sum(bd), len(bd)))
print()
print("flaky tests: one test of a non-deterministic model that truly passes 90% of the time")
p = 0.9
for label, n, k in (("single run must pass", 1, 1), ("3 runs, all must pass", 3, 3), ("5 runs, at least 4 must pass", 5, 4), ("9 runs, at least 6 must pass", 9, 6)):
    ok = sum(math.comb(n, i) * p ** i * (1 - p) ** (n - i) for i in range(k, n + 1))
    bad = 0.5   # a regressed test that passes only 50% of the time
    caught = 1 - sum(math.comb(n, i) * bad ** i * (1 - bad) ** (n - i) for i in range(k, n + 1))
    print("  %-30s healthy test passes the gate %5.1f%% of the time; a regressed (50%%) test is caught %5.1f%% of the time" % (label, 100 * ok, 100 * caught))
