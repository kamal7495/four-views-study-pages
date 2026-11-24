/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Fit a line two ways and break it with three typos`,
 what:`Generate 300 synthetic houses (price from size, rooms, age and distance plus noise of standard deviation 18), fit a linear regression with the normal equations, then with gradient descent on raw and on standardised features, and finally corrupt three training prices. Predict the test error against the noise level, and what the three typos do to the coefficients.`,
 files:[{name:`common.py (data, ridge_fit, gradient descent)`,lang:`py`,code:`def make_house(n=300, seed=0):
    r = np.random.default_rng(seed)
    size = r.uniform(40, 200, n); rooms = np.clip(np.round(size / 35 + r.normal(0, 0.7, n)), 1, 8); age = r.uniform(0, 60, n); dist = r.uniform(1, 30, n)
    price = 30 + 2.1 * size + 6.0 * rooms - 0.9 * age - 3.2 * dist + r.normal(0, 18, n)
    return np.column_stack([size, rooms, age, dist]), price, ["size", "rooms", "age", "distance"]
...
def add1(X): return np.column_stack([np.ones(len(X)), X])
def ridge_fit(X, y, lam=0.0):
    A = add1(X); P = np.eye(A.shape[1]) * lam; P[0, 0] = 0; return np.linalg.solve(A.T @ A + P, A.T @ y)
def linear_predict(w, X): return add1(X) @ w
...
def gd_linear(X, y, lr, steps):
    A = add1(X); w = np.zeros(A.shape[1]); hist = []
    for _ in range(steps):
        g = A.T @ (A @ w - y) / len(y); w = w - lr * g; hist.append(float(((A @ w - y) ** 2).mean()))
        if not np.isfinite(hist[-1]) or hist[-1] > 1e30: break
    return w, hist`},
  {name:`cmds/regress.py`,lang:`py`,code:`from common import *
X, y, names = make_house(300, seed=0); tr, te = split(len(y), 0.7, seed=1)
print("synthetic house prices: %d rows, features %s, true model price = 30 + 2.1 size + 6 rooms - 0.9 age - 3.2 distance + noise(sd 18)" % (len(y), names))
w = ridge_fit(X[tr], y[tr]); p = linear_predict(w, X[te])
print("closed form (normal equations): intercept %.1f, coefficients %s" % (w[0], np.round(w[1:], 2)))
print("test RMSE %.1f, R2 %.3f; a model that always predicts the training mean: RMSE %.1f" % (rmse(y[te], p), r2(y[te], p), rmse(y[te], np.full(len(te), y[tr].mean()))))
print()
print("== gradient descent on the same problem ==")
sc = Scaler().fit(X[tr]); Xs = sc.transform(X[tr])
for label, XX, lr in (("standardised features, lr 0.1", Xs, 0.1), ("raw features, lr 0.1", X[tr], 0.1), ("raw features, lr 0.00001", X[tr], 1e-5)):
    wg, h = gd_linear(XX, y[tr], lr, 500); st = "diverged after %d steps" % len(h) if len(h) < 500 else "final training MSE %.0f after 500 steps (closed form: %.0f)" % (h[-1], ((add1(XX) @ ridge_fit(XX, y[tr]) - y[tr]) ** 2).mean())
    print("%-34s %s" % (label, st))
print()
print("== one bad row ==")
Xo, yo = X[tr].copy(), y[tr].copy(); yo[:3] += 900      # three data-entry errors: prices 900 too high
wo = ridge_fit(Xo, yo); print("coefficients without errors %s" % np.round(w[1:], 2)); print("coefficients with 3 corrupted rows %s" % np.round(wo[1:], 2))
print("test RMSE %.1f -> %.1f; mean absolute error %.1f -> %.1f" % (rmse(y[te], p), rmse(y[te], linear_predict(wo, X[te])), np.abs(y[te] - p).mean(), np.abs(y[te] - linear_predict(wo, X[te])).mean()))
res = y[tr] - linear_predict(w, X[tr]); f = linear_predict(w, X[tr]); lo = f < np.median(f)
print()
print("residual check: sd of residuals for the cheaper half %.1f, for the pricier half %.1f (equal spread means constant variance holds); correlation of residuals with fitted values %.3f" % (res[lo].std(), res[~lo].std(), np.corrcoef(res, f)[0, 1]))`}],
 hood:`The closed form recovered coefficients of 2.03, 7.51, -0.77 and -3.12 (truth 2.1, 6, -0.9, -3.2) and a test RMSE of 18.5, about the noise level, with R2 0.975; always predicting the mean gives 116.0. Gradient descent with learning rate 0.1 diverged after 4 steps on raw features and reached the closed-form training error of 344 on standardised ones; with raw features and a rate of 1e-5 it was still at 687 after 500 steps. Adding 900 to three of 210 training prices flipped the rooms coefficient from +7.51 to -3.04 and raised the test RMSE from 18.5 to 26.6 (mean absolute error 14.9 to 21.7).`,
 run:{cmd:`$ python lab.py regress
synthetic house prices: 300 rows, features ['size', 'rooms', 'age', 'distance'], true model price = 30 + 2.1 size + 6 rooms - 0.9 age - 3.2 distance + noise(sd 18)
closed form (normal equations): intercept 29.0, coefficients [ 2.03  7.51 -0.77 -3.12]
test RMSE 18.5, R2 0.975; a model that always predicts the training mean: RMSE 116.0

== gradient descent on the same problem ==
standardised features, lr 0.1      final training MSE 344 after 500 steps (closed form: 344)
raw features, lr 0.1               diverged after 4 steps
raw features, lr 0.00001           final training MSE 687 after 500 steps (closed form: 344)

== one bad row ==
coefficients without errors [ 2.03  7.51 -0.77 -3.12]
coefficients with 3 corrupted rows [ 2.51 -3.04 -1.54 -3.89]
test RMSE 18.5 -> 26.6; mean absolute error 14.9 -> 21.7

residual check: sd of residuals for the cheaper half 20.0, for the pricier half 17.0 (equal spread means constant variance holds); correlation of residuals with fitted values 0.000`}},

{title:`Watch overfitting appear, and tame it with ridge and lasso`,
 what:`Fit ordinary least squares, ridge and lasso (coordinate descent) to 60 rows with 40 features of which 8 matter, scoring on 2,000 fresh rows against a noise floor of 4.0. Then fit polynomials of rising degree to 15 noisy points of a sine curve. Predict which setting gets closest to the floor and what happens to the training error as the degree grows.`,
 files:[{name:`common.py (ridge and lasso)`,lang:`py`,code:`def ridge_fit(X, y, lam=0.0):
    A = add1(X); P = np.eye(A.shape[1]) * lam; P[0, 0] = 0; return np.linalg.solve(A.T @ A + P, A.T @ y)
...
def lasso_fit(X, y, lam, iters=200):
    n, d = X.shape; w = np.zeros(d); b = y.mean(); r = y - b
    for _ in range(iters):
        for j in range(d):
            r += X[:, j] * w[j]; rho = X[:, j] @ r / n; z = (X[:, j] ** 2).mean(); w[j] = np.sign(rho) * max(abs(rho) - lam, 0) / z; r -= X[:, j] * w[j]
    return np.concatenate([[b], w])`},
  {name:`cmds/regularize.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(3); n_tr, n_te, d, k = 60, 2000, 40, 8
beta = np.zeros(d); beta[:k] = r.normal(0, 3, k)
def data(n): X = r.normal(size=(n, d)); return X, X @ beta + r.normal(0, 4, n)
Xtr, ytr = data(n_tr); Xte, yte = data(n_te)
print("n=%d training rows, %d features of which %d matter; noise sd 4; test set of %d rows" % (n_tr, d, k, n_te))
print()
print("%-22s %10s %10s %14s" % ("model", "train RMSE", "test RMSE", "non-zero coefs"))
w = ridge_fit(Xtr, ytr, 0.0); print("%-22s %10.2f %10.2f %14d" % ("ordinary least squares", rmse(ytr, linear_predict(w, Xtr)), rmse(yte, linear_predict(w, Xte)), int((np.abs(w[1:]) > 1e-9).sum())))
best = None
for lam in (1, 5, 20, 60, 200):
    w = ridge_fit(Xtr, ytr, lam); t = rmse(yte, linear_predict(w, Xte)); print("%-22s %10.2f %10.2f %14d" % ("ridge lambda=%d" % lam, rmse(ytr, linear_predict(w, Xtr)), t, int((np.abs(w[1:]) > 1e-9).sum())))
for lam in (0.1, 0.3, 0.6, 1.0, 2.0):
    w = lasso_fit(Xtr, ytr, lam); print("%-22s %10.2f %10.2f %14d" % ("lasso lambda=%.1f" % lam, rmse(ytr, linear_predict(w, Xtr)), rmse(yte, linear_predict(w, Xte)), int((np.abs(w[1:]) > 1e-9).sum())))
print("the noise floor (error of the true model) is 4.00")
print()
print("== bias and variance: polynomial degree on a noisy sine curve, 15 training points, minimum-norm least squares ==")
rr = np.random.default_rng(5); xt = rr.uniform(0, 1, 15); yt = np.sin(2 * np.pi * xt) + rr.normal(0, 0.3, 15); xe = np.linspace(0, 1, 500); ye = np.sin(2 * np.pi * xe)
print("%-8s %10s %12s" % ("degree", "train RMSE", "test RMSE"))
for deg in (1, 3, 5, 8, 11, 14):
    V = lambda x: np.column_stack([x ** i for i in range(deg + 1)]); c = np.linalg.lstsq(V(xt), yt, rcond=None)[0]
    print("%-8d %10.3f %12.3f" % (deg, rmse(yt, V(xt) @ c), rmse(ye, V(xe) @ c)))`}],
 hood:`Ordinary least squares had a training RMSE of 2.55 and a test RMSE of 7.02 with all 40 coefficients. Ridge at lambda 5 reached 6.54; lasso at lambda 0.6 reached 5.43 with 14 non-zero coefficients, and at 1.0 reached 5.55 with 8, close to the floor of 4.00 but not on it. For the sine curve the test error was 0.143 at degree 3, 0.394 at degree 8, 1.376 at degree 11 and 18.265 at degree 14, where the training error is exactly 0.000: the model passes through every point.`,
 run:{cmd:`$ python lab.py regularize
n=60 training rows, 40 features of which 8 matter; noise sd 4; test set of 2000 rows

model                  train RMSE  test RMSE non-zero coefs
ordinary least squares       2.55       7.02             40
ridge lambda=1               2.57       6.84             40
ridge lambda=5               2.82       6.54             40
ridge lambda=20              4.21       6.95             40
ridge lambda=60              6.63       8.52             40
ridge lambda=200             9.54      10.57             40
lasso lambda=0.1             2.95       6.56             33
lasso lambda=0.3             3.50       5.65             23
lasso lambda=0.6             4.17       5.43             14
lasso lambda=1.0             4.90       5.55              8
lasso lambda=2.0             6.45       6.61              3
the noise floor (error of the true model) is 4.00

== bias and variance: polynomial degree on a noisy sine curve, 15 training points, minimum-norm least squares ==
degree   train RMSE    test RMSE
1             0.488        0.491
3             0.206        0.143
5             0.190        0.207
8             0.177        0.394
11            0.119        1.376
14            0.000       18.265`}},

{title:`Classify rare defaults and see why accuracy misleads`,
 what:`Generate 8,000 synthetic loans (about 6.6% default) with a debt ratio, late payments, income, age, a region and three noise columns, fit a logistic regression by Newton's method, and evaluate it at several thresholds with precision, recall, ROC AUC and average precision. Predict the accuracy and recall at the default threshold of 0.5.`,
 files:[{name:`common.py (loans data, metrics, logistic regression)`,lang:`py`,code:`def make_loans(n=8000, seed=0):
    """Synthetic loan data: ~8% defaults, a nonlinear interaction, region effects, noise columns, drift over 24 months and a leaky column."""
    r = np.random.default_rng(seed)
    month = r.integers(1, 25, n)
    income = np.exp(r.normal(3.9, 0.45, n))                       # thousands per year, median about 50
    debt = np.clip(r.beta(2, 5, n) + 0.004 * (month - 12), 0.01, 0.99)       # debt-to-income ratio, drifts upward over time
    age = r.uniform(21, 70, n); late = r.poisson(0.5, n); region = r.integers(0, 4, n)
    noise = r.normal(size=(n, 3))
    logit = -3.9 + 2.0 * debt + 0.25 * late - 0.006 * (income - 50) + 4.2 * ((debt > 0.45) & (late >= 2)) + 1.6 * (income < 28) + np.array([0.0, 0.4, -0.3, 0.2])[region] + 0.0012 * (age - 45) ** 2 - 0.5
    y = (r.random(n) < sigmoid(logit)).astype(int)
    leak = np.where(y == 1, r.random(n) < 0.85, r.random(n) < 0.02).astype(float)     # "sent to collections": only known AFTER the loan defaults
    X = np.column_stack([income, debt, age, late, region, noise])
    names = ["income", "debt_ratio", "age", "late_payments", "region", "noise1", "noise2", "noise3"]
    return X, y, names, month, leak
...
def confusion(y, p): return int(((y == 1) & (p == 1)).sum()), int(((y == 0) & (p == 1)).sum()), int(((y == 1) & (p == 0)).sum()), int(((y == 0) & (p == 0)).sum())   # tp fp fn tn
def prf(y, p):
    tp, fp, fn, tn = confusion(y, p); pr = tp / (tp + fp) if tp + fp else 0.0; rc = tp / (tp + fn) if tp + fn else 0.0
    return pr, rc, (2 * pr * rc / (pr + rc) if pr + rc else 0.0)
def auc(y, s):
    """ROC AUC via ranks (probability that a random positive scores above a random negative; ties count half)."""
    order = np.argsort(s, kind="mergesort"); ranks = np.empty(len(s)); ss = s[order]; i = 0
    while i < len(s):
        j = i
        while j + 1 < len(s) and ss[j + 1] == ss[i]: j += 1
        ranks[order[i:j + 1]] = (i + j) / 2 + 1; i = j + 1
    n1 = y.sum(); n0 = len(y) - n1
    return (ranks[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0)
def avg_precision(y, s):
    o = np.argsort(-s, kind="mergesort"); yy = y[o]; tp = np.cumsum(yy); prec = tp / np.arange(1, len(yy) + 1)
    return float((prec * yy).sum() / yy.sum())
...
def logistic_fit(X, y, lam=1.0, sample_weight=None, iters=25):
    """Newton / IRLS with L2 penalty lam on the weights (not the intercept)."""
    A = add1(X); w = np.zeros(A.shape[1]); sw = np.ones(len(y)) if sample_weight is None else sample_weight; P = np.eye(A.shape[1]) * lam; P[0, 0] = 0
    for _ in range(iters):
        p = sigmoid(A @ w); g = A.T @ (sw * (p - y)) + P @ w; H = (A * (sw * p * (1 - p))[:, None]).T @ A + P + 1e-9 * np.eye(len(w)); w = w - np.linalg.solve(H, g)
    return w
def logistic_proba(w, X): return sigmoid(add1(X) @ w)`},
  {name:`cmds/classify.py`,lang:`py`,code:`from common import *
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
for n_, c in zip(names, w[1:]): print("  %-14s %+6.2f" % (n_, c))`}],
 hood:`A baseline that approves everyone is 93.4% accurate and finds none of the 159 defaults in the 2,400 test rows. The logistic model at 0.5 is also 93.4% accurate with 1.3% recall, flagging 4 applicants. At 0.1 it flags 404 with 44.0% recall and 17.3% precision (accuracy 82.4%); at 0.05, 973 flagged with 67.9% recall. ROC AUC is 0.718 and average precision 0.242 against 0.066 for no skill. The standardised coefficients show debt ratio +0.68, late payments +0.52, income -0.54 and the three noise columns near zero.`,
 run:{cmd:`$ python lab.py classify
synthetic loans: 8000 rows, 6.6% defaults, features ['income', 'debt_ratio', 'age', 'late_payments', 'region', 'noise1', 'noise2', 'noise3']
train 5600 rows, test 2400 rows (159 defaults)

baseline that approves everyone (predicts 'no default'): accuracy 93.4%, recall 0.0%
logistic regression: ROC AUC 0.718, average precision (area under the precision-recall curve) 0.242, no-skill average precision 0.066

threshold   accuracy  precision   recall     F1  flagged   missed
0.50           93.4%      50.0%     1.3%   0.02        4      157
0.20           92.2%      37.6%    25.8%   0.31      109      118
0.10           82.4%      17.3%    44.0%   0.25      404       89
0.07           72.8%      12.7%    52.8%   0.20      663       75
0.05           61.8%      11.1%    67.9%   0.19      973       51
0.03           41.8%       9.0%    84.9%   0.16     1508       24

coefficients on standardised features (log-odds per standard deviation):
  income          -0.54
  debt_ratio      +0.68
  age             -0.07
  late_payments   +0.52
  region          +0.07
  noise1          -0.01
  noise2          +0.05
  noise3          -0.01`}},

{title:`Grow trees, a forest and boosted trees, and add the right features`,
 what:`Implement a CART tree (one class, squared-error splits, equal to Gini on 0/1 labels), a bagged random forest and a simplified gradient-boosting classifier, choose a tree depth on a validation split, and compare all of them with the logistic model, including a logistic model with two hand-made features and a one-hot region. Predict which wins and by how much.`,
 files:[{name:`common.py (Tree, Forest, Boost)`,lang:`py`,code:`class Tree:
    def __init__(self, max_depth=3, min_leaf=5, max_features=None, rng=None): self.md, self.ml, self.mf, self.rng = max_depth, min_leaf, max_features, rng
    def fit(self, X, y):
        self.imp = np.zeros(X.shape[1]); self.root = self._grow(X, y, 0); return self
    def _best(self, X, y):
        n, d = X.shape; feats = np.arange(d) if self.mf is None else self.rng.choice(d, self.mf, replace=False); best = (0.0, None, None); base = ((y - y.mean()) ** 2).sum()
        for j in feats:
            o = np.argsort(X[:, j], kind="mergesort"); xs, ys = X[o, j], y[o]; cs = np.cumsum(ys); cs2 = np.cumsum(ys ** 2); tot, tot2 = cs[-1], cs2[-1]
            k = np.arange(1, n); valid = (xs[1:] > xs[:-1]) & (k >= self.ml) & (n - k >= self.ml)
            if not valid.any(): continue
            sl = cs[:-1]; sl2 = cs2[:-1]; sse_l = sl2 - sl ** 2 / k; sr = tot - sl; sr2 = tot2 - sl2; sse_r = sr2 - sr ** 2 / (n - k); gain = base - (sse_l + sse_r); gain[~valid] = -1
            i = int(np.argmax(gain))
            if gain[i] > best[0]: best = (float(gain[i]), j, float((xs[i] + xs[i + 1]) / 2))
        return best
    def _grow(self, X, y, depth):
        node = {"value": float(y.mean()), "n": len(y)}
        if depth >= self.md or len(y) < 2 * self.ml or y.min() == y.max(): return node
        gain, j, t = self._best(X, y)
        if j is None: return node
        m = X[:, j] <= t; self.imp[j] += gain; node.update(j=j, t=t, l=self._grow(X[m], y[m], depth + 1), r=self._grow(X[~m], y[~m], depth + 1)); return node
    def predict(self, X):
        out = np.empty(len(X))
        for i, x in enumerate(X):
            nd = self.root
            while "j" in nd: nd = nd["l"] if x[nd["j"]] <= nd["t"] else nd["r"]
            out[i] = nd["value"]
        return out
class Forest:
    def __init__(self, n_trees=60, max_depth=8, min_leaf=5, seed=0): self.nt, self.md, self.ml, self.seed = n_trees, max_depth, min_leaf, seed
    def fit(self, X, y):
        r = np.random.default_rng(self.seed); self.trees = []; mf = max(1, int(np.sqrt(X.shape[1])))
        for _ in range(self.nt):
            i = r.integers(0, len(y), len(y)); self.trees.append(Tree(self.md, self.ml, mf, r).fit(X[i], y[i]))
        self.imp = sum(t.imp for t in self.trees) / self.nt; return self
    def predict(self, X): return np.mean([t.predict(X) for t in self.trees], axis=0)
class Boost:
    """Gradient boosting for the logistic loss with shallow trees (leaf = mean residual: a simplified, first-order version)."""
    def __init__(self, n_trees=100, lr=0.1, max_depth=3, min_leaf=20): self.nt, self.lr, self.md, self.ml = n_trees, lr, max_depth, min_leaf
    def fit(self, X, y):
        p0 = y.mean(); self.f0 = math.log(p0 / (1 - p0)); F = np.full(len(y), self.f0); self.trees = []
        for _ in range(self.nt):
            t = Tree(self.md, self.ml).fit(X, y - sigmoid(F)); F = F + self.lr * 4 * t.predict(X); self.trees.append(t)
        self.imp = sum(t.imp for t in self.trees); return self
    def decision(self, X): return self.f0 + self.lr * 4 * sum(t.predict(X) for t in self.trees)
    def predict(self, X): return sigmoid(self.decision(X))`},
  {name:`cmds/trees.py`,lang:`py`,code:`import time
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
    print("  %-14s %+7.3f" % (n_, np.mean(d)))`}],
 hood:`Training AUC rose with depth, from 0.620 at depth 1 to 0.947 at depth 12 (101 leaves), while validation AUC peaked at depth 4 (0.724) and fell to 0.616. On the test set: logistic regression 0.718 (average precision 0.242); single tree 0.738 (0.370); forest 0.753 (0.370); boosting 0.773 (0.377). The logistic model with the interaction (debt ratio above 0.45 with two or more late payments), a low-income flag and one-hot regions reached 0.788 (0.406): the features mattered more than the algorithm, though I built the data and knew which ones to add. Permutation importance ranked income (+0.119) and debt ratio (+0.105) first and the noise columns at about zero.`,
 run:{cmd:`$ python lab.py trees
depth of a single tree, chosen on a validation split of the training data (test rows untouched)
depth   train AUC  valid AUC   leaves
1           0.620      0.573        2
2           0.715      0.662        4
3           0.728      0.662        8
4           0.760      0.724       14
6           0.815      0.683       32
8           0.879      0.628       54
12          0.947      0.616      101
best validation depth: 4

the top of the chosen tree:
if late_payments <= 1.50  (n=5600)
  if income <= 27.95  (n=5094)
    if debt_ratio <= 0.52  (n=502)
      leaf: 15.4% default (n=454)
    else
      leaf: 37.5% default (n=48)
  else
    if debt_ratio <= 0.33  (n=4592)
      leaf: 2.6% default (n=2936)
    else
      leaf: 5.7% default (n=1656)
else
  if debt_ratio <= 0.45  (n=506)
    if income <= 27.78  (n=397)
      leaf: 24.4% default (n=45)
    else
      leaf: 3.1% default (n=352)
  else
    if income <= 28.00  (n=109)
      leaf: 100.0% default (n=14)
    else
      leaf: 77.9% default (n=95)

model                                                test AUC  avg precision
logistic regression                                     0.718          0.242
logistic + 2 hand-made features + one-hot region        0.788          0.406
single tree (depth 4)                                   0.738          0.370
random forest, 60 trees                                 0.753          0.370
gradient boosting, 100 trees                            0.773          0.377

permutation importance of the boosted model (drop in test AUC when one column is shuffled, mean of 5 shuffles):
  income          +0.119
  debt_ratio      +0.105
  age             +0.006
  late_payments   +0.041
  region          +0.003
  noise1          -0.006
  noise2          +0.000
  noise3          +0.002`}},

{title:`Cluster with k-means, choose k, and see why scale and starts matter`,
 what:`Cluster three Gaussian blobs with k-means from random and from k-means++ starts across 30 seeds, choose k with inertia and silhouette, add an unrelated column measured in thousands, and run PCA on correlated measurements. Predict how many random starts get stuck and what the extra column does.`,
 files:[{name:`common.py (kmeans, silhouette, ari, pca)`,lang:`py`,code:`def kmeans(X, k, init="kmeans++", seed=0, iters=100):
    r = np.random.default_rng(seed)
    if init == "random": C = X[r.choice(len(X), k, replace=False)].copy()
    else:
        C = [X[r.integers(len(X))]]
        for _ in range(k - 1):
            d2 = np.min([((X - c) ** 2).sum(1) for c in C], axis=0); C.append(X[r.choice(len(X), p=d2 / d2.sum())])
        C = np.array(C)
    for _ in range(iters):
        d = ((X[:, None, :] - C[None]) ** 2).sum(2); lab = d.argmin(1); newC = np.array([X[lab == j].mean(0) if (lab == j).any() else C[j] for j in range(k)])
        if np.allclose(newC, C): break
        C = newC
    d = ((X[:, None, :] - C[None]) ** 2).sum(2); lab = d.argmin(1); return lab, C, float(d[np.arange(len(X)), lab].sum())
def silhouette(X, lab):
    D = np.sqrt(((X[:, None, :] - X[None]) ** 2).sum(2)); s = []
    for i in range(len(X)):
        same = lab == lab[i]; same[i] = False
        if not same.any(): s.append(0.0); continue
        a = D[i, same].mean(); b = min(D[i, lab == c].mean() for c in set(lab) if c != lab[i]); s.append((b - a) / max(a, b))
    return float(np.mean(s))
def ari(a, b):
    from math import comb
    ca = sorted(set(a)); cb = sorted(set(b)); M = np.array([[((a == x) & (b == y)).sum() for y in cb] for x in ca]); n = len(a)
    s = sum(comb(int(v), 2) for v in M.ravel()); sa = sum(comb(int(v), 2) for v in M.sum(1)); sb = sum(comb(int(v), 2) for v in M.sum(0)); e = sa * sb / comb(n, 2)
    return float((s - e) / ((sa + sb) / 2 - e))
def pca(X, k):
    Xc = X - X.mean(0); U, S, Vt = np.linalg.svd(Xc, full_matrices=False); var = S ** 2 / (len(X) - 1); return Xc @ Vt[:k].T, var / var.sum(), Vt`},
  {name:`cmds/cluster.py`,lang:`py`,code:`from common import *
r = np.random.default_rng(2)
centers = np.array([[0, 0], [5, 0.5], [2.5, 5]]); lab_true = np.repeat(np.arange(3), 100)
X2 = np.vstack([r.normal(c, 0.9, (100, 2)) for c in centers])
print("three Gaussian blobs, 100 points each, true labels known (used only to score the result)")
print()
print("== initialisation: 30 runs of k-means with k=3 ==")
for init in ("random", "kmeans++"):
    inert = []; aris = []
    for s in range(30):
        lab, C, I = kmeans(X2, 3, init=init, seed=s, iters=50); inert.append(I); aris.append(ari(lab_true, lab))
    inert = np.array(inert); print("%-9s inertia best %.0f, worst %.0f; runs stuck in a worse solution (inertia > best + 5%%): %d of 30; mean ARI %.2f" % (init, inert.min(), inert.max(), int((inert > inert.min() * 1.05).sum()), np.mean(aris)))
print()
print("== choosing k ==")
print("%-4s %10s %12s" % ("k", "inertia", "silhouette"))
for k in range(2, 8):
    best = min((kmeans(X2, k, seed=s) for s in range(5)), key=lambda t: t[2]); print("%-4d %10.0f %12.3f" % (k, best[2], silhouette(X2, best[0])))
print()
print("== scale: a second, unrelated column measured in thousands ==")
income = r.normal(50000, 15000, 300); Xm = np.column_stack([X2, income])
for label, XX in (("unscaled", Xm), ("standardised", Scaler().fit_transform(Xm))):
    lab, C, I = min((kmeans(XX, 3, seed=s) for s in range(5)), key=lambda t: t[2]); print("%-13s adjusted Rand index against the true blobs: %.2f" % (label, ari(lab_true, lab)))
print()
print("== PCA on five correlated measurements driven by two hidden factors ==")
F = r.normal(size=(400, 2)); M = F @ r.normal(size=(2, 5)) + 0.15 * r.normal(size=(400, 5)); Z, var, Vt = pca(M, 2)
print("share of variance per component:", np.round(var, 3)); print("first two components keep %.1f%% of the variance" % (100 * var[:2].sum()))`}],
 hood:`With random starts 1 of 30 runs ended in a worse solution (inertia 1,663 against the best 479, adjusted Rand index 0.43); with k-means++ none did. Inertia fell from 1,724 at k=2 to 479 at k=3 and 408 at k=4, and the silhouette peaked at k=3 (0.672). Adding a column in thousands dropped the agreement with the true blobs to an adjusted Rand index of 0.00 until the columns were standardised (1.00). PCA on five measurements driven by two hidden factors gave variance shares of 0.768 and 0.223, so two components kept 99.1%.`,
 run:{cmd:`$ python lab.py cluster
three Gaussian blobs, 100 points each, true labels known (used only to score the result)

== initialisation: 30 runs of k-means with k=3 ==
random    inertia best 479, worst 1663; runs stuck in a worse solution (inertia > best + 5%): 1 of 30; mean ARI 0.98
kmeans++  inertia best 479, worst 479; runs stuck in a worse solution (inertia > best + 5%): 0 of 30; mean ARI 1.00

== choosing k ==
k       inertia   silhouette
2          1724        0.492
3           479        0.672
4           408        0.558
5           349        0.457
6           296        0.350
7           260        0.360

== scale: a second, unrelated column measured in thousands ==
unscaled      adjusted Rand index against the true blobs: 0.00
standardised  adjusted Rand index against the true blobs: 1.00

== PCA on five correlated measurements driven by two hidden factors ==
share of variance per component: [0.768 0.223 0.003 0.003 0.003]
first two components keep 99.1% of the variance`}},

{title:`Cross-validate, and catch three kinds of leakage`,
 what:`Run 5-fold stratified cross-validation for the logistic model and the forest, then add a column that is only known after the outcome, select features on all rows before cross-validating coin-flip labels, and compare a random split with a split by time under drift. Predict how much each leak inflates the score.`,
 files:[{name:`cmds/cv.py`,lang:`py`,code:`from common import *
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
print("mean debt ratio in months 1-12: %.3f, months 13-24: %.3f; default rate %.1f%% then %.1f%%" % (X[old, 1].mean(), X[new, 1].mean(), 100 * y[old].mean(), 100 * y[new].mean()))`}],
 hood:`Cross-validated AUC was 0.734 (sd 0.018) for logistic regression and 0.767 (sd 0.022) for the forest. The "sent to collections" flag (set for 87% of defaults and 2% of repayers) lifted the logistic AUC to 0.960. Choosing the 10 best of 500 noise features on all 100 rows and then cross-validating gave 0.834 for labels that are coin flips; repeating the selection inside each fold gave 0.505. A random split scored 0.751 while training on months 1-12 and testing on 13-24 scored 0.739, and the model predicted a mean default probability of 0.064 for the later months against an observed 0.074.`,
 run:{cmd:`$ python lab.py cv
== 5-fold stratified cross-validation on the loans data ==
logistic regression  fold AUCs [0.701 0.741 0.744 0.754 0.732]  mean 0.734  sd 0.018
random forest        fold AUCs [0.737 0.745 0.774 0.795 0.782]  mean 0.767  sd 0.022

== leakage 1: a column that is only known after the outcome ==
logistic regression without the 'sent to collections' flag: AUC 0.734; with it: AUC 0.960 (it is set after a default happens)

== leakage 2: choosing features on all the data, then cross-validating ==
labels are coin flips (true AUC 0.5), 500 noise features, keep the best 10
selection done once on all rows before cross-validation: CV AUC 0.834
selection repeated inside each training fold:             CV AUC 0.505

== random split versus split by time, with drift ==
random split of all 24 months:                 AUC 0.751
train on months 1-12, test on months 13-24:     AUC 0.739
model trained on months 1-12 predicts a mean default probability of 0.064 for months 13-24; the observed rate is 0.074
mean debt ratio in months 1-12: 0.266, months 13-24: 0.313; default rate 5.8% then 7.4%`}},

{title:`Handle imbalance and pick a threshold from costs`,
 what:`Train the logistic model plain, with class weights (positives counted 14 times) and on undersampled negatives, compare ranking quality and the probabilities each produces, and choose a threshold for a cost of 20 per missed default and 1 per wrongly declined loan. Predict whether weighting changes the AUC.`,
 files:[{name:`cmds/imbalance.py`,lang:`py`,code:`from common import *
X, y, names, month, leak = make_loans(); tr, te = split(len(y), 0.7, seed=1); yf = y.astype(float); sc = Scaler().fit(X[tr]); A, B = sc.transform(X[tr]), sc.transform(X[te])
print("training set: %d rows, %d defaults (%.1f%%)" % (len(tr), int(y[tr].sum()), 100 * y[tr].mean()))
def report(label, s, th):
    p = (s >= th).astype(int); pr, rc, f1 = prf(y[te], p); tp, fp, fn, tn = confusion(y[te], p); print("%-34s threshold %.3f  precision %5.1f%%  recall %5.1f%%  flagged %4d  missed %3d" % (label, th, 100 * pr, 100 * rc, tp + fp, fn))
w0 = logistic_fit(A, yf[tr], 1.0); s0 = logistic_proba(w0, B)
cw = np.where(y[tr] == 1, (1 - y[tr].mean()) / y[tr].mean(), 1.0); w1 = logistic_fit(A, yf[tr], 1.0, sample_weight=cw); s1 = logistic_proba(w1, B)
r = np.random.default_rng(0); pos = np.where(y[tr] == 1)[0]; neg = np.where(y[tr] == 0)[0]; keep = np.concatenate([pos, r.choice(neg, len(pos) * 3, replace=False)])
w2 = logistic_fit(A[keep], yf[tr][keep], 1.0); s2 = logistic_proba(w2, B)
print()
print("%-34s %10s %14s" % ("training choice", "test AUC", "avg precision"))
for name, s in (("plain", s0), ("class weights (positives x%.0f)" % cw.max(), s1), ("undersample negatives to 3:1", s2)): print("%-34s %10.3f %14.3f" % (name, auc(y[te], s), avg_precision(y[te], s)))
print()
print("same ranking quality, different probabilities: mean predicted default probability on the test set: plain %.3f, weighted %.3f, undersampled %.3f (true rate %.3f)" % (s0.mean(), s1.mean(), s2.mean(), y[te].mean()))
print()
print("== choosing the threshold from costs: a missed default costs 20, a wrongly declined loan costs 1 ==")
cost = lambda s, th: (lambda tp, fp, fn, tn: 20 * fn + 1 * fp)(*confusion(y[te], (s >= th).astype(int)))
ths = np.linspace(0.01, 0.9, 90)
for label, s in (("plain model", s0), ("class-weighted model", s1)):
    best = min(ths, key=lambda t: cost(s, t)); print("%-22s cost at 0.50: %5d   cost at the best threshold (%.2f): %5d   decline everyone: %d   approve everyone: %d" % (label, cost(s, 0.5), best, cost(s, best), int((y[te] == 0).sum()), 20 * int(y[te].sum())))
print("the best threshold for costs of 20:1 should be near 1/21 = %.3f for calibrated probabilities" % (1 / 21))
report("plain model at 0.5", s0, 0.5); report("plain model at 0.05", s0, 0.05); report("weighted model at 0.5", s1, 0.5)`}],
 hood:`Ranking barely moved: AUC 0.718 plain, 0.721 weighted and 0.721 undersampled. Probabilities moved a lot: the mean predicted default probability was 0.063, 0.408 and 0.212 against a true rate of 0.066. With costs of 20 and 1 the plain model at 0.5 cost 3,142 (approving everyone costs 3,180, declining everyone 2,241) and at its best threshold of 0.03 cost 1,853; the weighted model cost 1,940 at 0.5 and 1,753 at its best threshold of 0.35, not the 1/21 = 0.048 that calibrated probabilities would suggest.`,
 run:{cmd:`$ python lab.py imbalance
training set: 5600 rows, 369 defaults (6.6%)

training choice                      test AUC  avg precision
plain                                   0.718          0.242
class weights (positives x14)           0.721          0.240
undersample negatives to 3:1            0.721          0.242

same ranking quality, different probabilities: mean predicted default probability on the test set: plain 0.063, weighted 0.408, undersampled 0.212 (true rate 0.066)

== choosing the threshold from costs: a missed default costs 20, a wrongly declined loan costs 1 ==
plain model            cost at 0.50:  3142   cost at the best threshold (0.03):  1853   decline everyone: 2241   approve everyone: 3180
class-weighted model   cost at 0.50:  1940   cost at the best threshold (0.35):  1753   decline everyone: 2241   approve everyone: 3180
the best threshold for costs of 20:1 should be near 1/21 = 0.048 for calibrated probabilities
plain model at 0.5                 threshold 0.500  precision  50.0%  recall   1.3%  flagged    4  missed 157
plain model at 0.05                threshold 0.050  precision  11.1%  recall  67.9%  flagged  973  missed  51
weighted model at 0.5              threshold 0.500  precision  12.8%  recall  59.1%  flagged  734  missed  65`}},

{title:`Measure calibration and repair it with Platt scaling`,
 what:`Compute the Brier score, log loss and expected calibration error for four models on a separate test set, print a reliability table for the class-weighted model, and fit a Platt curve on a calibration split. Predict which model is worst calibrated and whether Platt scaling changes the AUC.`,
 files:[{name:`common.py (calibration metrics)`,lang:`py`,code:`def brier(y, p): return float(((p - y) ** 2).mean())
def logloss(y, p): p = np.clip(p, 1e-9, 1 - 1e-9); return float(-(y * np.log(p) + (1 - y) * np.log(1 - p)).mean())
def calibration_table(y, p, bins=10):
    edges = np.linspace(0, 1, bins + 1); rows = []; ece = 0.0
    for a, b in zip(edges[:-1], edges[1:]):
        m = (p >= a) & ((p < b) if b < 1 else (p <= b))
        if m.sum(): rows.append((a, b, int(m.sum()), float(p[m].mean()), float(y[m].mean()))); ece += m.sum() / len(y) * abs(p[m].mean() - y[m].mean())
    return rows, float(ece)`},
  {name:`cmds/calibrate.py`,lang:`py`,code:`from common import *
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
    print("%-28s Brier %.4f -> %.4f   ECE %.4f -> %.4f   AUC %.3f -> %.3f" % (n_, brier(y[te], res[n_][0]), brier(y[te], q), calibration_table(y[te], res[n_][0])[1], ece, auc(y[te], res[n_][0]), auc(y[te], q)))`}],
 hood:`AUC and calibration are different things: the class-weighted logistic model ranked as well as the plain one (0.721 against 0.718) but had a Brier score of 0.1956 (always predicting the base rate scores 0.0613) and an expected calibration error of 0.346. Its reliability table predicted 0.348 on average in a bucket where 5.1% defaulted. Platt scaling on a separate split brought it to a Brier score of 0.0560 and an error of 0.0134 with the AUC unchanged. The plain logistic (ECE 0.0132), forest (0.0066) and boosting (0.0171) were already close on this data.`,
 run:{cmd:`$ python lab.py calibrate
train 4800, calibration 1600, test 1600 rows; default rate in test 6.6%

model                             AUC    Brier  log loss      ECE
logistic regression             0.718   0.0557    0.2165   0.0132
logistic, class-weighted        0.721   0.1956    0.5744   0.3463
random forest (min leaf 3)      0.779   0.0497    0.1942   0.0066
gradient boosting               0.792   0.0492    0.1923   0.0171
a model that always predicts the base rate: Brier 0.0613

reliability table for the class-weighted logistic regression: predicted probability bucket against the observed default rate
bucket            n    mean pred     observed
0.0-0.1          32        0.066        0.000
0.1-0.2         178        0.161        0.011
0.2-0.3         298        0.253        0.030
0.3-0.4         331        0.348        0.051
0.4-0.5         253        0.447        0.059
0.5-0.6         226        0.548        0.066
0.6-0.7         143        0.645        0.077
0.7-0.8          89        0.744        0.135
0.8-0.9          44        0.838        0.432
0.9-1.0           6        0.920        0.833

== Platt scaling: fit a logistic curve on the calibration split ==
logistic regression          Brier 0.0557 -> 0.0563   ECE 0.0132 -> 0.0109   AUC 0.718 -> 0.718
logistic, class-weighted     Brier 0.1956 -> 0.0560   ECE 0.3463 -> 0.0134   AUC 0.721 -> 0.721
random forest (min leaf 3)   Brier 0.0497 -> 0.0498   ECE 0.0066 -> 0.0085   AUC 0.779 -> 0.779
gradient boosting            Brier 0.0492 -> 0.0491   ECE 0.0171 -> 0.0103   AUC 0.792 -> 0.792`}},

{title:`Compare models fairly: learning curves, intervals and the winner's curse`,
 what:`Plot test AUC against training size for the logistic and boosting models, bootstrap the difference between them on a fixed test set, and pick the best of 20 random boosting configurations on a validation set to see how optimistic a selected score is. Predict the gap and its interval.`,
 files:[{name:`cmds/compare.py`,lang:`py`,code:`from common import *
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
bt = max(rows, key=lambda r_: r_[1]); print("choosing instead by test AUC would report %.3f, which no fresh data would reproduce; the honest test number is the one for the configuration picked without looking at the test set" % bt[1])`}],
 hood:`Logistic regression plateaued near 0.72 to 0.73 from 500 rows on, while boosting kept improving to 0.770 at 4,000 rows. On the 2,400-row test set (169 defaults) boosting beat logistic regression by +0.042 AUC with a paired bootstrap interval of +0.018 to +0.067. Of 20 random configurations the best on validation scored 0.733 there and 0.765 on the test set (validation median 0.712, worst 0.572); choosing by the test score would have reported 0.773, which no fresh data would reproduce.`,
 run:{cmd:`$ python lab.py compare
== learning curve: test AUC against the number of training rows (test set 2400 rows, 169 defaults) ==
train rows     logistic     boosting
200               0.660        0.663
500               0.720        0.733
1000              0.721        0.757
2000              0.727        0.762
4000              0.728        0.770
a baseline that predicts the same score for everyone has AUC 0.500

boosting minus logistic AUC on the test set: +0.042, paired bootstrap 95% interval +0.018 to +0.067

== picking the best of 20 configurations ==
validation AUC of the 20 configurations: best 0.733, median 0.712, worst 0.572
the configuration chosen on validation ({'n': 200, 'lr': 0.1, 'd': 2, 'ml': 5}): validation AUC 0.733, test AUC 0.765
choosing instead by test AUC would report 0.773, which no fresh data would reproduce; the honest test number is the one for the configuration picked without looking at the test set`}},

{title:`Check slices, drift and the model after deployment`,
 what:`Evaluate the boosted model on slices (region, low income, young and older applicants) with recall intervals, compute the population stability index of each input between months 1-12 and 13-24, and track the AUC, mean score and default rate by two-month period after training. Predict which slice is weakest and which input drifted.`,
 files:[{name:`cmds/slices.py`,lang:`py`,code:`from common import *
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
    sc_ = g.predict(X[m]); print("%-10s %6d %8.3f %12.3f %12.3f" % ("%d-%d%s" % (a, b, " (held out)" if a == 1 else ""), len(m), auc(y[m], sc_), sc_.mean(), y[m].mean()))`}],
 hood:`Overall held-out AUC was 0.776, but for incomes under 28k (123 rows, 22 defaults) it was 0.603, and recall by region ran from 46.2% to 80.0% with intervals such as 23.2% to 70.9% on a dozen or so defaults, too wide to rank the regions. The debt ratio had a PSI of 0.138 (the watch band) while the other inputs were below 0.01. After training the AUC ranged from 0.714 to 0.792 by period, and the mean score of 0.069 to 0.090 stayed close to default rates of 0.068 to 0.085, apart from the last period (0.090 against 0.070).`,
 run:{cmd:`$ python lab.py slices
model trained on months 1-12 rows; evaluated on a held-out part of months 1-12 (1202 rows, 58 defaults); flag the riskiest 15% (score >= 0.079)
overall: AUC 0.776, precision 18.8%, recall 58.6%

slice            rows defaults     AUC   recall  recall 95% interval
region 0          302       14   0.709    50.0%         26.8% to 73.2%
region 1          323       21   0.802    61.9%         40.9% to 79.2%
region 2          282       10   0.867    80.0%         49.0% to 94.3%
region 3          295       13   0.740    46.2%         23.2% to 70.9%
income < 28k      123       22   0.603    90.9%         72.2% to 97.5%
age < 30          232        9   0.762    66.7%         35.4% to 87.9%
age >= 60         235       20   0.779    65.0%         43.3% to 81.9%

== drift monitoring: population stability index of each input, months 13-24 against months 1-12 ==
feature             PSI   (rule of thumb: below 0.1 stable, 0.1 to 0.25 watch, above 0.25 investigate)
income            0.003
debt_ratio        0.138
age               0.002
late_payments     0.000
region            0.008

== model quality by two-month period after training (months 1-12 model) ==
months       rows      AUC   mean score default rate
1-12 (held out)   1202    0.776        0.065        0.048
13-14         681    0.717        0.069        0.078
15-16         660    0.741        0.073        0.085
17-18         652    0.784        0.075        0.077
19-20         672    0.714        0.073        0.068
21-22         662    0.742        0.073        0.068
23-24         669    0.792        0.090        0.070`}},

{title:`Maximise a margin: hinge loss, the C setting and the kernel idea`,
 what:`Compare the hinge and logistic losses, fit a linear soft-margin SVM by sub-gradient descent at three values of C, drop every point beyond the margin and refit, try a ring that no line separates with and without a squared-radius feature, and rescale one feature by 100. Predict what a larger C does to the margin width and which points decide the boundary.`,
 files:[{name:`cmds/svm.py`,lang:`py`,code:`import numpy as np
rng = np.random.default_rng(2)
def two_blobs(n=200, gap=2.0, noise=1.0):
    X = np.vstack([rng.normal([-gap / 2, 0], noise, (n // 2, 2)), rng.normal([gap / 2, 0], noise, (n // 2, 2))]); y = np.r_[-np.ones(n // 2), np.ones(n // 2)]; return X, y
def fit_svm(X, y, C=1.0, epochs=300, lr=0.01, seed=0):
    """Linear soft-margin SVM by sub-gradient descent on 0.5|w|^2 + C * mean(hinge)."""
    w, b = np.zeros(X.shape[1]), 0.0
    for t in range(epochs):
        m = y * (X @ w + b); viol = m < 1
        gw = w - C * (y[viol, None] * X[viol]).sum(axis=0) / len(y); gb = -C * y[viol].sum() / len(y)
        w -= lr * gw; b -= lr * gb
    return w, b
X, y = two_blobs(); Xte, yte = two_blobs(2000)
print("== hinge loss: zero once a point is beyond the margin, linear inside it")
for m in (-1.0, 0.0, 0.5, 1.0, 2.0): print(f"  margin y*f(x) = {m:4.1f} -> hinge max(0, 1 - m) = {max(0.0, 1 - m):.1f} | logistic loss = {np.log1p(np.exp(-m)):.3f}")
print("== the effect of C on a linear soft-margin SVM (200 training points, 2,000 test points)")
for C in (0.01, 1.0, 100.0):
    w, b = fit_svm(X, y, C=C, epochs=3000); m = y * (X @ w + b); sv = int((m <= 1 + 1e-9).sum())
    print(f"  C = {C:6.2f}: |w| = {np.linalg.norm(w):5.2f} | margin width 2/|w| = {2 / np.linalg.norm(w):5.2f} | points on or inside the margin = {sv:3d} | train acc {np.mean(np.sign(X @ w + b) == y):.3f} | test acc {np.mean(np.sign(Xte @ w + b) == yte):.3f}")
print("== only the support vectors matter: delete every point beyond the margin and refit")
w, b = fit_svm(X, y, C=1.0, epochs=3000); m = y * (X @ w + b); keep = m <= 1 + 1e-9
w2, b2 = fit_svm(X[keep], y[keep], C=1.0 * keep.sum() / len(y) * 1.0, epochs=3000)
print(f"  kept {int(keep.sum())} of {len(y)} points | test accuracy full {np.mean(np.sign(Xte @ w + b) == yte):.3f} vs support points only {np.mean(np.sign(Xte @ w2 + b2) == yte):.3f}")
print("== a linear model cannot separate a ring; a feature map (the kernel idea) can")
r = np.r_[rng.uniform(0, 1, 100), rng.uniform(2, 3, 100)]; th = rng.uniform(0, 2 * np.pi, 200); Xr = np.c_[r * np.cos(th), r * np.sin(th)]; yr = np.r_[-np.ones(100), np.ones(100)]
w, b = fit_svm(Xr, yr, C=10.0, epochs=3000); print("  linear SVM on (x1, x2): train accuracy", round(float(np.mean(np.sign(Xr @ w + b) == yr)), 3))
F = np.c_[Xr, (Xr ** 2).sum(axis=1)]; w, b = fit_svm(F, yr, C=10.0, epochs=3000, lr=0.01); print("  add the feature x1^2 + x2^2:   train accuracy", round(float(np.mean(np.sign(F @ w + b) == yr)), 3))
print("== scaling matters: the same data with the second feature multiplied by 100 (learning rate lowered to 1e-4 to stay stable)")
w0, b0 = fit_svm(X, y, C=1.0, epochs=3000); acc0 = np.mean(np.sign(Xte @ w0 + b0) == yte)
scale = np.array([1.0, 100.0]); w, b = fit_svm(X * scale, y, C=1.0, epochs=3000, lr=1e-4)
print("  test accuracy unscaled", round(float(acc0), 3), "| after the 100x feature", round(float(np.mean(np.sign((Xte * scale) @ w + b) == yte)), 3), "(standardise features before a margin-based model)")`}],
 hood:`The hinge loss is exactly 0 at margin 1 and above (the logistic loss is still 0.313 there). With C = 0.01, 1 and 100 the margin width 2/|w| was 201.66, 3.86 and 1.35 and the points on or inside the margin fell from 200 to 160 to 80, while test accuracy stayed near 0.85 on this overlapping data (0.848, 0.842, 0.846). Refitting on only the 160 points on or inside the margin gave test accuracy 0.843 against 0.842 for all 200. A linear SVM reached 0.7 training accuracy on a ring and 1.0 after adding x1^2 + x2^2; multiplying one feature by 100 dropped test accuracy from 0.842 to 0.733.`,
 run:{cmd:`$ python lab.py svm
== hinge loss: zero once a point is beyond the margin, linear inside it
  margin y*f(x) = -1.0 -> hinge max(0, 1 - m) = 2.0 | logistic loss = 1.313
  margin y*f(x) =  0.0 -> hinge max(0, 1 - m) = 1.0 | logistic loss = 0.693
  margin y*f(x) =  0.5 -> hinge max(0, 1 - m) = 0.5 | logistic loss = 0.474
  margin y*f(x) =  1.0 -> hinge max(0, 1 - m) = 0.0 | logistic loss = 0.313
  margin y*f(x) =  2.0 -> hinge max(0, 1 - m) = 0.0 | logistic loss = 0.127
== the effect of C on a linear soft-margin SVM (200 training points, 2,000 test points)
  C =   0.01: |w| =  0.01 | margin width 2/|w| = 201.66 | points on or inside the margin = 200 | train acc 0.850 | test acc 0.848
  C =   1.00: |w| =  0.52 | margin width 2/|w| =  3.86 | points on or inside the margin = 160 | train acc 0.840 | test acc 0.842
  C = 100.00: |w| =  1.48 | margin width 2/|w| =  1.35 | points on or inside the margin =  80 | train acc 0.850 | test acc 0.846
== only the support vectors matter: delete every point beyond the margin and refit
  kept 160 of 200 points | test accuracy full 0.842 vs support points only 0.843
== a linear model cannot separate a ring; a feature map (the kernel idea) can
  linear SVM on (x1, x2): train accuracy 0.7
  add the feature x1^2 + x2^2:   train accuracy 1.0
== scaling matters: the same data with the second feature multiplied by 100 (learning rate lowered to 1e-4 to stay stable)
  test accuracy unscaled 0.842 | after the 100x feature 0.733 (standardise features before a margin-based model)`}}
];
