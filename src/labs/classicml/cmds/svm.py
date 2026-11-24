import numpy as np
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
print("  test accuracy unscaled", round(float(acc0), 3), "| after the 100x feature", round(float(np.mean(np.sign((Xte * scale) @ w + b) == yte)), 3), "(standardise features before a margin-based model)")
