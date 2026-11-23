from common import wilson, binom_two_sided
from evalset import *
print("golden set: %d tickets, labels %s" % (len(GOLD), dict(Counter(GOLD))))
print()
for name, pred in (("v1", V1), ("v2", V2)):
    k = acc(pred); lo, hi = wilson(k, len(GOLD))
    print("%s accuracy %d/%d = %.1f%%   95%% interval (Wilson) %.1f%% to %.1f%%" % (name, k, len(GOLD), 100 * k / len(GOLD), 100 * lo, 100 * hi))
print()
print("v2 per class     tp  fp  fn   recall")
for c, (tp, fp, fn) in per_class(V2).items():
    print("%-15s %3d %3d %3d   %s" % (c, tp, fp, fn, ("%.0f%%" % (100 * tp / (tp + fn))) if tp + fn else "-"))
print("v2 misses:", ["#%d %s->%s" % (i + 1, GOLD[i], V2[i]) for i in range(len(GOLD)) if V2[i] != GOLD[i]])
print()
b = sum(p1 != g and p2 == g for p1, p2, g in zip(V1, V2, GOLD)); c = sum(p1 == g and p2 != g for p1, p2, g in zip(V1, V2, GOLD))
print("paired comparison: v2 fixes %d tickets v1 got wrong, v2 breaks %d tickets v1 got right" % (b, c))
print("exact two-sided sign test on the %d changed tickets: p = %.3f" % (b + c, binom_two_sided(c, b + c)))
lo, hi = wilson(110, 120)
print("same 91.7%% on 120 tickets would be 110/120: interval %.1f%% to %.1f%% (width %.1f points, was %.1f)" % (100 * lo, 100 * hi, 100 * (hi - lo), 100 * (wilson(11, 12)[1] - wilson(11, 12)[0])))
