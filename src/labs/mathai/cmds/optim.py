from common import *
def run(grad, x0, lr, steps, tol=1e-6, f=None, mom=0.0, adam=False, b1=0.9, b2=0.999, eps=1e-8):
    x = x0.copy(); v = np.zeros_like(x); m = np.zeros_like(x); s = np.zeros_like(x)
    for t in range(1, steps + 1):
        g = grad(x)
        if adam: m = b1 * m + (1 - b1) * g; s = b2 * s + (1 - b2) * g * g; x = x - lr * (m / (1 - b1 ** t)) / (np.sqrt(s / (1 - b2 ** t)) + eps)
        else: v = mom * v + g; x = x - lr * v
        if not np.all(np.isfinite(x)) or np.abs(x).max() > 1e12: return t, None
        if np.linalg.norm(x) < tol: return t, x
    return steps, x
print("== gradient descent on f(x) = 0.5 (x1^2 + kappa x2^2): steps to reach |x| < 1e-6 from (1, 1) ==")
print("the Hessian has eigenvalues 1 and kappa, so the largest stable step is 2/kappa and the best fixed step is 2/(1+kappa)")
print("%-8s %12s %12s %18s %10s" % ("kappa", "plain GD", "momentum 0.9", "Adam (lr 0.1)", "Newton"))
for kappa in (1, 10, 100, 1000):
    H = np.diag([1.0, kappa]); grad = lambda x: H @ x; x0 = np.array([1.0, 1.0])
    gd, _ = run(grad, x0, 2 / (1 + kappa), 200000)
    mo, _ = run(grad, x0, 1 / kappa, 200000, mom=0.9) if kappa > 1 else (None, None)
    ad, _ = run(grad, x0, 0.1, 200000, adam=True)
    nt = 1                                                  # Newton: x - H^-1 g = 0 in one step on a quadratic
    print("%-8d %12d %12s %18s %10d" % (kappa, gd, "-" if mo is None else str(mo), str(ad) if ad < 200000 else ">200000", nt))
print()
print("== the learning rate: kappa = 100, step sizes around the stability limit 2/kappa = 0.02 ==")
H = np.diag([1.0, 100.0]); grad = lambda x: H @ x
for lr in (0.001, 0.01, 0.0199, 0.0201, 0.05):
    n, x = run(grad, np.array([1.0, 1.0]), lr, 5000)
    print("lr %-7.4f %s" % (lr, "diverges after %d steps" % n if x is None else ("converged in %d steps" % n if n < 5000 else "not converged after 5000 steps (|x| = %.1e)" % np.linalg.norm(x))))
print()
print("== Rosenbrock valley f = (1-x)^2 + 100 (y - x^2)^2, start (-1.2, 1), optimum (1, 1) ==")
fr = lambda p: (1 - p[0]) ** 2 + 100 * (p[1] - p[0] ** 2) ** 2
gr = lambda p: np.array([-2 * (1 - p[0]) - 400 * p[0] * (p[1] - p[0] ** 2), 200 * (p[1] - p[0] ** 2)])
for label, kw in (("plain GD lr 0.001", dict(lr=0.001)), ("momentum 0.9, lr 0.0005", dict(lr=0.0005, mom=0.9)), ("Adam lr 0.02", dict(lr=0.02, adam=True))):
    x = np.array([-1.2, 1.0]); v = np.zeros(2); m = np.zeros(2); s = np.zeros(2)
    for t in range(1, 5001):
        g = gr(x)
        if kw.get("adam"): m = 0.9 * m + 0.1 * g; s = 0.999 * s + 0.001 * g * g; x = x - kw["lr"] * (m / (1 - 0.9 ** t)) / (np.sqrt(s / (1 - 0.999 ** t)) + 1e-8)
        else: v = kw.get("mom", 0.0) * v + g; x = x - kw["lr"] * v
    print("%-26s after 5,000 steps: f = %.2e, position (%.3f, %.3f)" % (label, fr(x), x[0], x[1]))
print()
print("== stochastic gradients: logistic regression on 2,000 rows, 5 epochs, lr 0.05 ==")
r = np.random.default_rng(4); X = r.normal(size=(2000, 5)); wt = np.array([1.5, -2.0, 0.5, 0.0, 1.0]); y = (r.random(2000) < 1 / (1 + np.exp(-(X @ wt)))).astype(float)
def loss(w): p = 1 / (1 + np.exp(-(X @ w))); return float(-(y * np.log(p + 1e-12) + (1 - y) * np.log(1 - p + 1e-12)).mean())
for bs in (1, 32, 2000):
    ls = []
    for seed in range(5):
        rr = np.random.default_rng(seed); w = np.zeros(5)
        for ep in range(5):
            idx = rr.permutation(2000)
            for i in range(0, 2000, bs): b = idx[i:i + bs]; p = 1 / (1 + np.exp(-(X[b] @ w))); w -= 0.05 * X[b].T @ (p - y[b]) / len(b)
        ls.append(loss(w))
    print("batch size %-5d final loss mean %.4f, spread across 5 seeds %.4f, updates per epoch %d" % (bs, np.mean(ls), max(ls) - min(ls), 2000 // bs))
