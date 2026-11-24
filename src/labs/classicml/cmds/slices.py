from common import *
X, y, names, month, leak = make_loans(); yf = y.astype(float); old = np.where(month <= 12)[0]; new = np.where(month > 12)[0]
r = np.random.default_rng(8); o = r.permutation(old); trn, tst = o[:int(0.7 * len(o))], o[int(0.7 * len(o)):]
g = Boost(100, 0.1, 3, 20).fit(X[trn], yf[trn]); s = g.predict(X[tst]); yt = y[tst]
th = np.sort(s)[::-1][int(0.15 * len(s))]                                 # flag the riskiest 15% of applicants
print("model trained on months 1-12 rows; evaluated on a held-out part of months 1-12 (%d rows, %d defaults); flag the riskiest 15%% (score >= %.3f)" % (len(tst), int(yt.sum()), th))
p = (s >= th).astype(int); pr, rc, f1 = prf(yt, p); print("overall: AUC %.3f, precision %.1f%%, recall %.1f%%" % (auc(yt, s), 100 * pr, 100 * rc))
print()
print("%-14s %6s %8s %7s %8s %20s" % ("slice", "rows", "defaults", "AUC", "recall", "recall 95% interval"))
for label, m in (("region 0", X[tst, 4] == 0), ("region 1", X[tst, 4] == 1), ("region 2", X[tst, 4] == 2), ("region 3", X[tst, 4] == 3), ("income < 28k", X[tst, 0] < 28), ("age < 30", X[tst, 2] < 30), ("age >= 60", X[tst, 2] >= 60)):
    n, k = int(yt[m].sum()), int((p[m] * yt[m]).sum()); lo, hi = wilson(k, n) if n else (0, 1)
    print("%-14s %6d %8d %7.3f %7.1f%% %12.1f%% to %.1f%%" % (label, int(m.sum()), n, auc(yt[m], s[m]) if 0 < n < m.sum() else float("nan"), 100 * k / max(n, 1), 100 * lo, 100 * hi))
print()
def psi(a, b, bins=10):
    e = np.quantile(a, np.linspace(0, 1, bins + 1)); e[0], e[-1] = -np.inf, np.inf; pa = np.histogram(a, e)[0] / len(a) + 1e-4; pb = np.histogram(b, e)[0] / len(b) + 1e-4
    return float(((pb - pa) * np.log(pb / pa)).sum())
print("== drift monitoring: population stability index of each input, months 13-24 against months 1-12 ==")
print("%-14s %8s   (rule of thumb: below 0.1 stable, 0.1 to 0.25 watch, above 0.25 investigate)" % ("feature", "PSI"))
for j, n_ in enumerate(names[:5]): print("%-14s %8.3f" % (n_, psi(X[old, j], X[new, j])))
print()
print("== model quality by two-month period after training (months 1-12 model) ==")
print("%-10s %6s %8s %12s %12s" % ("months", "rows", "AUC", "mean score", "default rate"))
for a, b in ((1, 12), (13, 14), (15, 16), (17, 18), (19, 20), (21, 22), (23, 24)):
    m = np.where((month >= a) & (month <= b))[0]
    if a == 1: m = tst
    sc_ = g.predict(X[m]); print("%-10s %6d %8.3f %12.3f %12.3f" % ("%d-%d%s" % (a, b, " (held out)" if a == 1 else ""), len(m), auc(y[m], sc_), sc_.mean(), y[m].mean()))
