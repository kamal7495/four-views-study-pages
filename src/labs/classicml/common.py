import math
import numpy as np

# ------------------------------------------------------------------ data
def sigmoid(z): return 1 / (1 + np.exp(-np.clip(z, -30, 30)))
def make_loans(n=8000, seed=0):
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
def make_house(n=300, seed=0):
    r = np.random.default_rng(seed)
    size = r.uniform(40, 200, n); rooms = np.clip(np.round(size / 35 + r.normal(0, 0.7, n)), 1, 8); age = r.uniform(0, 60, n); dist = r.uniform(1, 30, n)
    price = 30 + 2.1 * size + 6.0 * rooms - 0.9 * age - 3.2 * dist + r.normal(0, 18, n)
    return np.column_stack([size, rooms, age, dist]), price, ["size", "rooms", "age", "distance"]
def split(n, frac=0.7, seed=0):
    idx = np.random.default_rng(seed).permutation(n); k = int(frac * n); return idx[:k], idx[k:]

# ------------------------------------------------------------------ preprocessing
class Scaler:
    def fit(self, X): self.m, self.s = X.mean(0), X.std(0) + 1e-12; return self
    def transform(self, X): return (X - self.m) / self.s
    def fit_transform(self, X): return self.fit(X).transform(X)

# ------------------------------------------------------------------ metrics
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
def brier(y, p): return float(((p - y) ** 2).mean())
def logloss(y, p): p = np.clip(p, 1e-9, 1 - 1e-9); return float(-(y * np.log(p) + (1 - y) * np.log(1 - p)).mean())
def calibration_table(y, p, bins=10):
    edges = np.linspace(0, 1, bins + 1); rows = []; ece = 0.0
    for a, b in zip(edges[:-1], edges[1:]):
        m = (p >= a) & ((p < b) if b < 1 else (p <= b))
        if m.sum(): rows.append((a, b, int(m.sum()), float(p[m].mean()), float(y[m].mean()))); ece += m.sum() / len(y) * abs(p[m].mean() - y[m].mean())
    return rows, float(ece)
def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return c - h, c + h
def rmse(a, b): return float(np.sqrt(((a - b) ** 2).mean()))
def r2(y, p): return float(1 - ((y - p) ** 2).sum() / ((y - y.mean()) ** 2).sum())

# ------------------------------------------------------------------ linear models
def add1(X): return np.column_stack([np.ones(len(X)), X])
def ridge_fit(X, y, lam=0.0):
    A = add1(X); P = np.eye(A.shape[1]) * lam; P[0, 0] = 0; return np.linalg.solve(A.T @ A + P, A.T @ y)
def linear_predict(w, X): return add1(X) @ w
def lasso_fit(X, y, lam, iters=200):
    n, d = X.shape; w = np.zeros(d); b = y.mean(); r = y - b
    for _ in range(iters):
        for j in range(d):
            r += X[:, j] * w[j]; rho = X[:, j] @ r / n; z = (X[:, j] ** 2).mean(); w[j] = np.sign(rho) * max(abs(rho) - lam, 0) / z; r -= X[:, j] * w[j]
    return np.concatenate([[b], w])
def gd_linear(X, y, lr, steps):
    A = add1(X); w = np.zeros(A.shape[1]); hist = []
    for _ in range(steps):
        g = A.T @ (A @ w - y) / len(y); w = w - lr * g; hist.append(float(((A @ w - y) ** 2).mean()))
        if not np.isfinite(hist[-1]) or hist[-1] > 1e30: break
    return w, hist
def logistic_fit(X, y, lam=1.0, sample_weight=None, iters=25):
    """Newton / IRLS with L2 penalty lam on the weights (not the intercept)."""
    A = add1(X); w = np.zeros(A.shape[1]); sw = np.ones(len(y)) if sample_weight is None else sample_weight; P = np.eye(A.shape[1]) * lam; P[0, 0] = 0
    for _ in range(iters):
        p = sigmoid(A @ w); g = A.T @ (sw * (p - y)) + P @ w; H = (A * (sw * p * (1 - p))[:, None]).T @ A + P + 1e-9 * np.eye(len(w)); w = w - np.linalg.solve(H, g)
    return w
def logistic_proba(w, X): return sigmoid(add1(X) @ w)

# ------------------------------------------------------------------ trees (CART, squared error; for 0/1 targets this equals the Gini split)
class Tree:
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
    def predict(self, X): return sigmoid(self.decision(X))

# ------------------------------------------------------------------ clustering and PCA
def kmeans(X, k, init="kmeans++", seed=0, iters=100):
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
    Xc = X - X.mean(0); U, S, Vt = np.linalg.svd(Xc, full_matrices=False); var = S ** 2 / (len(X) - 1); return Xc @ Vt[:k].T, var / var.sum(), Vt

# ------------------------------------------------------------------ resampling
def kfold(n, k=5, seed=0, y=None):
    r = np.random.default_rng(seed)
    if y is None: idx = r.permutation(n); return [idx[i::k] for i in range(k)]
    folds = [[] for _ in range(k)]
    for c in (0, 1):
        ii = r.permutation(np.where(y == c)[0])
        for i, v in enumerate(ii): folds[i % k].append(v)
    return [np.array(f) for f in folds]
