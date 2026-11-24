"""Evidence for the ten debug cases on the page (small recomputations with the same code as the lab steps)."""
from common import *
r = np.random.default_rng(9)
print("## d01  retrieval returns the longest document, not the closest")
q = np.array([1.0, 1.0]); docs = {"short, same direction": np.array([0.5, 0.5]), "long, wrong direction": np.array([9.0, -2.0])}
for k, v in docs.items(): print("  %-24s dot %.2f  cosine %.3f" % (k, q @ v, cosine(q, v)))
print("\n## d02  nearest-neighbour search stops discriminating")
for d in (10, 1000, 10000):
    X = r.normal(size=(1000, d)); q0 = r.normal(size=d); dist = np.linalg.norm(X - q0, axis=1); print("  dim %-6d farthest/nearest distance ratio %.3f" % (d, dist.max() / dist.min()))
print("\n## d03  least squares by the normal equations returns garbage")
x = np.linspace(0, 1, 40); V = np.vander(x, 12, increasing=True); w = r.normal(size=12); y = V @ w; w_ne = np.linalg.solve(V.T @ V, V.T @ y); w_ls = np.linalg.lstsq(V, y, rcond=None)[0]
print("  cond(A) %.1e, cond(A^T A) %.1e; coefficient error: normal equations %.1e, lstsq %.1e" % (np.linalg.cond(V), np.linalg.cond(V.T @ V), np.linalg.norm(w_ne - w) / np.linalg.norm(w), np.linalg.norm(w_ls - w) / np.linalg.norm(w)))
print("\n## d04  the gradient check fails at the smallest step")
f = lambda x: np.sin(x) * np.exp(x); df = lambda x: (np.cos(x) + np.sin(x)) * np.exp(x)
for h in (1e-5, 1e-14): print("  central difference with h = %.0e: error %.1e" % (h, abs((f(1 + h) - f(1 - h)) / (2 * h) - df(1))))
print("\n## d05  a learning rate just above the stability limit")
H = np.diag([1.0, 100.0]); 
for lr in (0.0199, 0.0201):
    x = np.array([1.0, 1.0]); 
    for t in range(1, 5001):
        x = x - lr * (H @ x)
        if np.abs(x).max() > 1e12: break
    print("  lr %.4f (stability limit 2/100 = 0.0200): %s" % (lr, "diverged after %d steps" % t if np.abs(x).max() > 1e12 else "|x| = %.1e after %d steps" % (np.linalg.norm(x), t)))
print("\n## d06  plain gradient descent crawls on badly scaled problems")
for kappa in (1, 10, 100, 1000):
    Hk = np.diag([1.0, kappa]); x = np.array([1.0, 1.0]); lr = 2 / (1 + kappa)
    for t in range(1, 200001):
        x = x - lr * (Hk @ x)
        if np.linalg.norm(x) < 1e-6: break
    print("  condition number %-5d best fixed step needs %d iterations" % (kappa, t))
print("\n## d07  a positive test and a 16% chance")
prev, sens, fpr = 0.01, 0.95, 0.05; print("  P(disease | positive) = %.3f although sensitivity is %.0f%%" % (sens * prev / (sens * prev + fpr * (1 - prev)), 100 * sens))
print("\n## d08  the interval that is not 95%")
k = r.binomial(40, 0.02, 20000); ph = k / 40; se = np.sqrt(ph * (1 - ph) / 40); print("  Wald coverage for p = 0.02, n = 40: %.1f%% (zero successes give the interval [0, 0] in %.1f%% of runs)" % (100 * ((ph - 1.96 * se <= 0.02) & (0.02 <= ph + 1.96 * se)).mean(), 100 * (k == 0).mean()))
print("\n## d09  softmax returns NaN")
z = np.array([1000.0, 1001.0, 1002.0])
with np.errstate(all="ignore"): print("  naive: %s   shifted by the maximum: %s" % (np.exp(z) / np.exp(z).sum(), np.round(softmax(z), 4)))
print("\n## d10  twenty experiments, one winner")
print("  with 20 independent tests at alpha 0.05 and nothing real going on, P(at least one 'significant') = %.3f; simulated %.3f" % (1 - 0.95 ** 20, np.mean((r.random((20000, 20)) < 0.05).any(1))))
