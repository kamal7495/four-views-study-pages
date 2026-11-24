from common import *
X, y, names, month, leak = make_loans(); tr, te = split(len(y), 0.7, seed=1); y = y.astype(float)
print("synthetic loans: %d rows, %.1f%% defaults, features %s" % (len(y), 100 * y.mean(), names)); print("train %d rows, test %d rows (%d defaults)" % (len(tr), len(te), int(y[te].sum())))
print()
base = (np.zeros(len(te))).astype(int); print("baseline that approves everyone (predicts 'no default'): accuracy %.1f%%, recall %.1f%%" % (100 * (base == y[te]).mean(), 0))
sc = Scaler().fit(X[tr]); w = logistic_fit(sc.transform(X[tr]), y[tr], lam=1.0); s = logistic_proba(w, sc.transform(X[te]))
print("logistic regression: ROC AUC %.3f, average precision (area under the precision-recall curve) %.3f, no-skill average precision %.3f" % (auc(y[te], s), avg_precision(y[te], s), y[te].mean()))
print()
print("%-10s %9s %10s %8s %6s %8s %8s" % ("threshold", "accuracy", "precision", "recall", "F1", "flagged", "missed"))
for th in (0.5, 0.2, 0.1, 0.07, 0.05, 0.03):
    p = (s >= th).astype(int); pr, rc, f1 = prf(y[te], p); tp, fp, fn, tn = confusion(y[te], p); print("%-10.2f %8.1f%% %9.1f%% %7.1f%% %6.2f %8d %8d" % (th, 100 * (p == y[te]).mean(), 100 * pr, 100 * rc, f1, tp + fp, fn))
print()
print("coefficients on standardised features (log-odds per standard deviation):")
for n_, c in zip(names, w[1:]): print("  %-14s %+6.2f" % (n_, c))
