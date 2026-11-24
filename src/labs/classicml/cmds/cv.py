from common import *
X, y, names, month, leak = make_loans(); yf = y.astype(float)
def cv_auc(fit_pred, X, y, k=5, seed=0):
    out = []
    for f in kfold(len(y), k, seed, y):
        trn = np.setdiff1d(np.arange(len(y)), f); out.append(auc(y[f], fit_pred(X[trn], y[trn].astype(float), X[f])))
    return np.array(out)
def logit_fp(Xa, ya, Xb):
    sc = Scaler().fit(Xa); return logistic_proba(logistic_fit(sc.transform(Xa), ya), sc.transform(Xb))
def forest_fp(Xa, ya, Xb): return Forest(40, 8).fit(Xa, ya).predict(Xb)
print("== 5-fold stratified cross-validation on the loans data ==")
for name, fp in (("logistic regression", logit_fp), ("random forest", forest_fp)):
    a = cv_auc(fp, X, y); print("%-20s fold AUCs %s  mean %.3f  sd %.3f" % (name, np.round(a, 3), a.mean(), a.std()))
print()
print("== leakage 1: a column that is only known after the outcome ==")
Xl = np.column_stack([X, leak])
a = cv_auc(logit_fp, X, y); b = cv_auc(logit_fp, Xl, y)
print("logistic regression without the 'sent to collections' flag: AUC %.3f; with it: AUC %.3f (it is set after a default happens)" % (a.mean(), b.mean()))
print()
print("== leakage 2: choosing features on all the data, then cross-validating ==")
r = np.random.default_rng(11); n, p = 100, 500; Xn = r.normal(size=(n, p)); yn = (r.random(n) < 0.5).astype(int)
def top_features(Xa, ya, k=10): c = np.abs((Xa - Xa.mean(0)).T @ (ya - ya.mean())); return np.argsort(-c)[:k]
def cv_select(inside):
    out = []; sel_all = top_features(Xn, yn.astype(float))
    for f in kfold(n, 5, 0, yn):
        trn = np.setdiff1d(np.arange(n), f); sel = top_features(Xn[trn], yn[trn].astype(float)) if inside else sel_all
        out.append(auc(yn[f], logit_fp(Xn[trn][:, sel], yn[trn].astype(float), Xn[f][:, sel])))
    return np.mean(out)
print("labels are coin flips (true AUC 0.5), 500 noise features, keep the best 10")
print("selection done once on all rows before cross-validation: CV AUC %.3f" % cv_select(False))
print("selection repeated inside each training fold:             CV AUC %.3f" % cv_select(True))
print()
print("== random split versus split by time, with drift ==")
rand_tr, rand_te = split(len(y), 0.7, seed=1); old = np.where(month <= 12)[0]; new = np.where(month > 12)[0]
a = auc(y[rand_te], forest_fp(X[rand_tr], yf[rand_tr], X[rand_te])); b = auc(y[new], forest_fp(X[old], yf[old], X[new]))
print("random split of all 24 months:                 AUC %.3f" % a); print("train on months 1-12, test on months 13-24:     AUC %.3f" % b)
mp = Forest(40, 8).fit(X[old], yf[old]).predict(X[new]).mean()
print("model trained on months 1-12 predicts a mean default probability of %.3f for months 13-24; the observed rate is %.3f" % (mp, y[new].mean()))
print("mean debt ratio in months 1-12: %.3f, months 13-24: %.3f; default rate %.1f%% then %.1f%%" % (X[old, 1].mean(), X[new, 1].mean(), 100 * y[old].mean(), 100 * y[new].mean()))
