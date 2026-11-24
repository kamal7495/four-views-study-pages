import time
from common import *
X, y, names, month, leak = make_loans(); tr, te = split(len(y), 0.7, seed=1); y = y.astype(float)
a, b = tr[:int(0.75 * len(tr))], tr[int(0.75 * len(tr)):]       # inner split of the training part for choosing depth
print("depth of a single tree, chosen on a validation split of the training data (test rows untouched)")
print("%-6s %10s %10s %8s" % ("depth", "train AUC", "valid AUC", "leaves"))
bestd, bestv = 1, 0
for d in (1, 2, 3, 4, 6, 8, 12):
    t = Tree(d, 10).fit(X[a], y[a]); ta, vb = auc(y[a], t.predict(X[a])), auc(y[b], t.predict(X[b]))
    nl = lambda nd: 1 if "j" not in nd else nl(nd["l"]) + nl(nd["r"])
    print("%-6d %10.3f %10.3f %8d" % (d, ta, vb, nl(t.root)))
    if vb > bestv: bestd, bestv = d, vb
print("best validation depth: %d" % bestd)
t = Tree(bestd, 10).fit(X[tr], y[tr]); print()
def show(nd, depth=0, maxd=2):
    pad = "  " * depth
    if "j" not in nd or depth > maxd: print("%sleaf: %.1f%% default (n=%d)" % (pad, 100 * nd["value"], nd["n"])); return
    print("%sif %s <= %.2f  (n=%d)" % (pad, names[nd["j"]], nd["t"], nd["n"])); show(nd["l"], depth + 1, maxd); print("%selse" % pad); show(nd["r"], depth + 1, maxd)
print("the top of the chosen tree:"); show(t.root)
print()
sc = Scaler().fit(X[tr]); w = logistic_fit(sc.transform(X[tr]), y[tr]); f = Forest(60, 8).fit(X[tr], y[tr]); g = Boost(100, 0.1, 3, 20).fit(X[tr], y[tr])
def hand(Z): return np.column_stack([Z, ((Z[:, 1] > 0.45) & (Z[:, 3] >= 2)).astype(float), (Z[:, 0] < 28).astype(float), (Z[:, 4][:, None] == np.arange(1, 4)).astype(float)])
sc2 = Scaler().fit(hand(X[tr])); w2 = logistic_fit(sc2.transform(hand(X[tr])), y[tr]); s2 = logistic_proba(w2, sc2.transform(hand(X[te])))
print("%-50s %10s %14s" % ("model", "test AUC", "avg precision"))
for name, s in (("logistic regression", logistic_proba(w, sc.transform(X[te]))), ("logistic + 2 hand-made features + one-hot region", s2), ("single tree (depth %d)" % bestd, t.predict(X[te])), ("random forest, 60 trees", f.predict(X[te])), ("gradient boosting, 100 trees", g.predict(X[te]))):
    print("%-50s %10.3f %14.3f" % (name, auc(y[te], s), avg_precision(y[te], s)))
print()
print("permutation importance of the boosted model (drop in test AUC when one column is shuffled, mean of 5 shuffles):")
r = np.random.default_rng(0); base = auc(y[te], g.predict(X[te]))
for j, n_ in enumerate(names):
    d = []
    for _ in range(5): Xp = X[te].copy(); Xp[:, j] = r.permutation(Xp[:, j]); d.append(base - auc(y[te], g.predict(Xp)))
    print("  %-14s %+7.3f" % (n_, np.mean(d)))
