from common import *
X, y, names, month, leak = make_loans(); yf = y.astype(float); idx = np.random.default_rng(6).permutation(len(y)); tr, va, te = idx[:4000], idx[4000:5600], idx[5600:]
def logit_fp(Xa, ya, Xb): sc = Scaler().fit(Xa); return logistic_proba(logistic_fit(sc.transform(Xa), ya), sc.transform(Xb))
print("== learning curve: test AUC against the number of training rows (test set %d rows, %d defaults) ==" % (len(te), int(y[te].sum())))
print("%-10s %12s %12s" % ("train rows", "logistic", "boosting"))
for n in (200, 500, 1000, 2000, 4000):
    sub = tr[:n]; print("%-10d %12.3f %12.3f" % (n, auc(y[te], logit_fp(X[sub], yf[sub], X[te])), auc(y[te], Boost(100, 0.1, 3, 20).fit(X[sub], yf[sub]).predict(X[te]))))
print("a baseline that predicts the same score for everyone has AUC 0.500")
print()
pl, pb = logit_fp(X[tr], yf[tr], X[te]), Boost(100, 0.1, 3, 20).fit(X[tr], yf[tr]).predict(X[te])
r = np.random.default_rng(0); diffs = []
for _ in range(1000):
    i = r.integers(0, len(te), len(te))
    if y[te][i].sum() == 0: continue
    diffs.append(auc(y[te][i], pb[i]) - auc(y[te][i], pl[i]))
diffs = np.sort(diffs); print("boosting minus logistic AUC on the test set: %+.3f, paired bootstrap 95%% interval %+.3f to %+.3f" % (auc(y[te], pb) - auc(y[te], pl), diffs[24], diffs[974]))
print()
print("== picking the best of 20 configurations ==")
rng = np.random.default_rng(1); rows = []
for c in range(20):
    cfg = dict(n=int(rng.choice([20, 50, 100, 200])), lr=float(rng.choice([0.03, 0.1, 0.3])), d=int(rng.choice([1, 2, 3, 4, 6])), ml=int(rng.choice([5, 20, 50])))
    m = Boost(cfg["n"], cfg["lr"], cfg["d"], cfg["ml"]).fit(X[tr], yf[tr]); rows.append((auc(y[va], m.predict(X[va])), auc(y[te], m.predict(X[te])), cfg))
rows.sort(key=lambda t: -t[0]); v, t, cfg = rows[0]
print("validation AUC of the 20 configurations: best %.3f, median %.3f, worst %.3f" % (rows[0][0], rows[10][0], rows[-1][0]))
print("the configuration chosen on validation (%s): validation AUC %.3f, test AUC %.3f" % (cfg, v, t))
bt = max(rows, key=lambda r_: r_[1]); print("choosing instead by test AUC would report %.3f, which no fresh data would reproduce; the honest test number is the one for the configuration picked without looking at the test set" % bt[1])
