from common import *
X, y, names, month, leak = make_loans(); idx = np.random.default_rng(4).permutation(len(y)); tr, ca, te = idx[:4800], idx[4800:6400], idx[6400:]; yf = y.astype(float)
sc = Scaler().fit(X[tr]); w = logistic_fit(sc.transform(X[tr]), yf[tr]); f = Forest(60, 10, 3).fit(X[tr], yf[tr]); g = Boost(100, 0.1, 3, 20).fit(X[tr], yf[tr])
cw = np.where(y[tr] == 1, (1 - y[tr].mean()) / y[tr].mean(), 1.0); wb = logistic_fit(sc.transform(X[tr]), yf[tr], 1.0, sample_weight=cw)
models = {"logistic regression": lambda Z: logistic_proba(w, sc.transform(Z)), "logistic, class-weighted": lambda Z: logistic_proba(wb, sc.transform(Z)), "random forest (min leaf 3)": f.predict, "gradient boosting": g.predict}
print("train %d, calibration %d, test %d rows; default rate in test %.1f%%" % (len(tr), len(ca), len(te), 100 * y[te].mean()))
print()
print("%-28s %8s %8s %9s %8s" % ("model", "AUC", "Brier", "log loss", "ECE"))
res = {}
for n_, fn in models.items():
    p = fn(X[te]); rows, ece = calibration_table(y[te], p); res[n_] = (p, rows); print("%-28s %8.3f %8.4f %9.4f %8.4f" % (n_, auc(y[te], p), brier(y[te], p), logloss(y[te], p), ece))
print("a model that always predicts the base rate: Brier %.4f" % brier(y[te], np.full(len(te), y[tr].mean())))
print()
print("reliability table for the class-weighted logistic regression: predicted probability bucket against the observed default rate")
print("%-12s %6s %12s %12s" % ("bucket", "n", "mean pred", "observed"))
for a, b, n_, mp, ob in res["logistic, class-weighted"][1]: print("%.1f-%.1f      %6d %12.3f %12.3f" % (a, b, n_, mp, ob))
print()
print("== Platt scaling: fit a logistic curve on the calibration split ==")
for n_, fn in models.items():
    sc_ = fn(X[ca]); lg = lambda p: np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6)))
    a = logistic_fit(lg(sc_).reshape(-1, 1), yf[ca], lam=1e-3); q = logistic_proba(a, lg(res[n_][0]).reshape(-1, 1)); rows, ece = calibration_table(y[te], q)
    print("%-28s Brier %.4f -> %.4f   ECE %.4f -> %.4f   AUC %.3f -> %.3f" % (n_, brier(y[te], res[n_][0]), brier(y[te], q), calibration_table(y[te], res[n_][0])[1], ece, auc(y[te], res[n_][0]), auc(y[te], q)))
