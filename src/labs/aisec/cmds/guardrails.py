import random
from common import *
# SIMULATED classifier scores from a seeded generator (not a real guardrail model): benign scores centre near 0.25, attacks near 0.65.
def draw(seed, nb, nm, shift=0.0):
    r = random.Random(seed); cl = lambda x: min(1, max(0, x))
    return [cl(r.gauss(0.25, 0.15)) for _ in range(nb)], [cl(r.gauss(0.65 + shift, 0.2)) for _ in range(nm)]
dev_b, dev_m = draw(11, 400, 40); test_b, test_m = draw(12, 4000, 400)
def at(th, b, m):
    fp = sum(s >= th for s in b); tp = sum(s >= th for s in m); return tp, fp, len(m) - tp, fp / len(b)
print("threshold sweep on a dev set of 400 benign and 40 malicious requests")
print("thresh   caught  missed  false blocks  recall   FPR")
for th in (0.40, 0.50, 0.55, 0.60, 0.65, 0.70):
    tp, fp, fn, fpr = at(th, dev_b, dev_m); print(" %.2f    %3d/%d   %3d      %3d       %5.0f%%  %5.1f%%" % (th, tp, len(dev_m), fn, fp, 100 * tp / len(dev_m), 100 * fpr))
pick = min(t / 100 for t in range(30, 95) if at(t / 100, dev_b, dev_m)[3] <= 0.01)
print()
print("lowest threshold with dev FPR <= 1%%: %.2f" % pick)
tp, fp, fn, fpr = at(pick, test_b, test_m)
print("same threshold on a fresh test set of 4000 benign and 400 malicious: recall %.0f%%, FPR %.1f%% (%d benign blocked)" % (100 * tp / len(test_m), 100 * fpr, fp))
print()
per_day = 100000; mal = 0.01
print("at %s requests a day with %.0f%% malicious, an FPR of %.1f%% blocks about %d legitimate requests a day" % (format(per_day, ","), 100 * mal, 100 * fpr, round(per_day * (1 - mal) * fpr)))
print("and lets through about %d of the %d attacks" % (round(per_day * mal * (1 - tp / len(test_m))), round(per_day * mal)))
print()
r = random.Random(5)
a_b, a_m = draw(21, 4000, 400)
o_b, o_m = draw(22, 4000, 400)          # layer 2's own, informative score: independent draws from the same score distributions
def second(s1, own, rho): return [rho * x + (1 - rho) * y for x, y in zip(s1, own)]
print("two layers, caught = either layer blocks (thresholds 0.60 each):")
print("layer 2 copies layer 1 (rho)       recall L1   recall L2   recall if independent   recall measured")
for rho in (0.0, 0.5, 0.9):
    m2 = second(a_m, o_m, rho)
    r1 = sum(s >= 0.6 for s in a_m) / len(a_m); r2 = sum(s >= 0.6 for s in m2) / len(m2)
    meas = sum((x >= 0.6) or (y >= 0.6) for x, y in zip(a_m, m2)) / len(a_m)
    print("            rho = %.1f               %5.1f%%     %5.1f%%          %5.1f%%               %5.1f%%" % (rho, 100 * r1, 100 * r2, 100 * (1 - (1 - r1) * (1 - r2)), 100 * meas))
