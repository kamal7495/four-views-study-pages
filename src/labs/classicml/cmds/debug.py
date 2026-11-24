"""Evidence for the ten debug cases on the page (small recomputations with the same code as the lab steps)."""
from common import *
X, y, names, month, leak = make_loans(); yf = y.astype(float); tr, te = split(len(y), 0.7, seed=1)
def logit_fp(Xa, ya, Xb): sc = Scaler().fit(Xa); return logistic_proba(logistic_fit(sc.transform(Xa), ya), sc.transform(Xb))
s = logit_fp(X[tr], yf[tr], X[te])
print("## d01  93% accurate and useless")
print("always predicting 'no default': accuracy %.1f%%, defaults found 0 of %d; logistic regression at threshold 0.5: accuracy %.1f%%, recall %.1f%%, ROC AUC %.3f" % (100 * (y[te] == 0).mean(), int(y[te].sum()), 100 * ((s >= 0.5) == y[te]).mean(), 100 * prf(y[te], (s >= 0.5).astype(int))[1], auc(y[te], s)))
print("\n## d02  gradient descent that blows up")
Xh, yh, _ = make_house(300); trh, _ = split(300, 0.7, seed=1)
for label, XX in (("raw features", Xh[trh]), ("standardised", Scaler().fit_transform(Xh[trh]))):
    w, h = gd_linear(XX, yh[trh], 0.1, 500); print("%-14s learning rate 0.1: %s" % (label, "diverged after %d steps (MSE reached %.1e)" % (len(h), h[-1]) if len(h) < 500 else "converged, training MSE %.0f" % h[-1]))
print("feature ranges: size %.0f-%.0f, rooms %.0f-%.0f, age %.0f-%.0f, distance %.0f-%.0f" % (Xh[:, 0].min(), Xh[:, 0].max(), Xh[:, 1].min(), Xh[:, 1].max(), Xh[:, 2].min(), Xh[:, 2].max(), Xh[:, 3].min(), Xh[:, 3].max()))
print("\n## d03  the deepest tree wins on training data")
a, b = tr[:int(0.75 * len(tr))], tr[int(0.75 * len(tr)):]
for d in (4, 12): t = Tree(d, 10).fit(X[a], yf[a]); print("depth %-2d train AUC %.3f, validation AUC %.3f" % (d, auc(y[a], t.predict(X[a])), auc(y[b], t.predict(X[b]))))
print("\n## d04  three typos move every coefficient")
Xt, yt, _ = make_house(300); trt, tet = split(300, 0.7, seed=1); w = ridge_fit(Xt[trt], yt[trt]); yo = yt[trt].copy(); yo[:3] += 900; wo = ridge_fit(Xt[trt], yo)
print("coefficients clean %s -> with 3 rows 900 too high %s; test RMSE %.1f -> %.1f" % (np.round(w[1:], 2), np.round(wo[1:], 2), rmse(yt[tet], linear_predict(w, Xt[tet])), rmse(yt[tet], linear_predict(wo, Xt[tet]))))
print("\n## d05  a feature that is known only after the outcome")
def cv_auc(Xm):
    out = []
    for f in kfold(len(y), 5, 0, y): trn = np.setdiff1d(np.arange(len(y)), f); out.append(auc(y[f], logit_fp(Xm[trn], yf[trn], Xm[f])))
    return np.mean(out)
print("cross-validated AUC without the collections flag %.3f, with it %.3f; the flag is set for %.0f%% of defaults and %.0f%% of repayers" % (cv_auc(X), cv_auc(np.column_stack([X, leak])), 100 * leak[y == 1].mean(), 100 * leak[y == 0].mean()))
print("\n## d06  feature selection before cross-validation")
r = np.random.default_rng(11); n, p = 100, 500; Xn = r.normal(size=(n, p)); yn = (r.random(n) < 0.5).astype(int)
top = lambda Xa, ya: np.argsort(-np.abs((Xa - Xa.mean(0)).T @ (ya - ya.mean())))[:10]
def cvs(inside):
    out = []; sa = top(Xn, yn.astype(float))
    for f in kfold(n, 5, 0, yn):
        trn = np.setdiff1d(np.arange(n), f); sel = top(Xn[trn], yn[trn].astype(float)) if inside else sa; out.append(auc(yn[f], logit_fp(Xn[trn][:, sel], yn[trn].astype(float), Xn[f][:, sel])))
    return np.mean(out)
print("coin-flip labels, 500 noise features: selection before CV gives AUC %.3f, selection inside each fold gives %.3f" % (cvs(False), cvs(True)))
print("\n## d07  validated randomly, deployed on the future")
old = np.where(month <= 12)[0]; new = np.where(month > 12)[0]; f = Forest(40, 8).fit(X[old], yf[old]); pn = f.predict(X[new])
print("random-split AUC %.3f; months 13-24 AUC after training on months 1-12: %.3f; predicted default rate %.3f against observed %.3f" % (auc(y[te], Forest(40, 8).fit(X[tr], yf[tr]).predict(X[te])), auc(y[new], pn), pn.mean(), y[new].mean()))
print("\n## d08  one k-means run, one unlucky start")
r2 = np.random.default_rng(2); Xb = np.vstack([r2.normal(c, 0.9, (100, 2)) for c in np.array([[0, 0], [5, 0.5], [2.5, 5]])]); lt = np.repeat(np.arange(3), 100)
runs = [kmeans(Xb, 3, init="random", seed=s_, iters=50) for s_ in range(30)]; worst = max(runs, key=lambda t: t[2]); best = min(runs, key=lambda t: t[2])
print("random init, 30 seeds: best inertia %.0f (ARI %.2f), worst inertia %.0f (ARI %.2f)" % (best[2], ari(lt, best[0]), worst[2], ari(lt, worst[0])))
print("\n## d09  class weights turn probabilities into nonsense")
sc = Scaler().fit(X[tr]); cw = np.where(y[tr] == 1, (1 - y[tr].mean()) / y[tr].mean(), 1.0); wb = logistic_fit(sc.transform(X[tr]), yf[tr], 1.0, sample_weight=cw); pb = logistic_proba(wb, sc.transform(X[te]))
print("class-weighted model: AUC %.3f, mean predicted default probability %.3f, observed rate %.3f, Brier %.4f (unweighted: %.4f)" % (auc(y[te], pb), pb.mean(), y[te].mean(), brier(y[te], pb), brier(y[te], s)))
print("\n## d10  a good average hides a weak slice")
o = np.random.default_rng(8).permutation(old); trn, tst = o[:int(0.7 * len(o))], o[int(0.7 * len(o)):]; g = Boost(100, 0.1, 3, 20).fit(X[trn], yf[trn]); sg = g.predict(X[tst]); m = X[tst, 0] < 28
print("held-out AUC overall %.3f; for income under 28k (%d rows, %d defaults) %.3f" % (auc(y[tst], sg), int(m.sum()), int(y[tst][m].sum()), auc(y[tst][m], sg[m])))
