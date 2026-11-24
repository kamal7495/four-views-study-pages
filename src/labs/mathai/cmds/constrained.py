from common import *
rng = np.random.default_rng(4)
print("== convexity: the chord test f(t a + (1-t) b) <= t f(a) + (1-t) f(b)")
def chord_violations(f, n=20000):
    a, b, t = rng.uniform(-3, 3, n), rng.uniform(-3, 3, n), rng.uniform(0, 1, n)
    return int((f(t * a + (1 - t) * b) > t * f(a) + (1 - t) * f(b) + 1e-12).sum()), n
for name, f in [("x^2", lambda x: x ** 2), ("|x|", np.abs), ("x^4 - 3x^2 + x", lambda x: x ** 4 - 3 * x ** 2 + x)]:
    v, n = chord_violations(f); print(f"  {name:16s} chord violations {v:5d} of {n}  -> {'convex' if v == 0 else 'not convex'}")
print("== gradient descent from several starts: one minimum for convex, several for non-convex")
g = lambda x: 4 * x ** 3 - 6 * x + 1
for x0 in (-2.0, -0.2, 0.2, 2.0):
    x = x0
    for _ in range(2000): x -= 0.01 * g(x)
    print(f"  start {x0:5.1f} -> x = {x:7.4f}, f = {x ** 4 - 3 * x ** 2 + x:7.4f}")
print("== equality constraint: minimise x^2 + y^2 subject to x + y = 1")
# Lagrangian L = x^2 + y^2 + lam (x + y - 1): grad = 0 gives 2x + lam = 0, 2y + lam = 0, x + y = 1
A = np.array([[2, 0, 1], [0, 2, 1], [1, 1, 0.0]]); sol = np.linalg.solve(A, np.array([0, 0, 1.0]))
print("  solving the stationarity system:", dict(zip(["x", "y", "lambda"], sol.round(4).tolist())), "| objective", round(float(sol[0] ** 2 + sol[1] ** 2), 4))
print("  gradient of f is (2x, 2y) =", (2 * sol[:2]).round(3).tolist(), "= -lambda times the constraint gradient (1, 1) =", (-sol[2] * np.ones(2)).round(3).tolist())
print("== inequality constraint x <= c on f(x) = (x - 2)^2: active or inactive?")
for c in (1.0, 3.0):
    xs = min(2.0, c); lam = max(0.0, -2 * (xs - 2)) if xs == c else 0.0
    print(f"  c = {c}: solution x = {xs} (constraint {'active' if xs == c else 'inactive'}), multiplier = {lam:.1f}")
print("== ridge regression is a constrained problem: minimise squared error subject to |w|^2 <= r^2")
X = rng.normal(size=(60, 5)); w_true = np.array([3.0, -2.0, 0.5, 0.0, 1.0]); y = X @ w_true + rng.normal(size=60)
w_ols = np.linalg.solve(X.T @ X, X.T @ y); print("  unconstrained least squares |w| =", round(float(np.linalg.norm(w_ols)), 4))
for lam in (1.0, 20.0, 200.0):
    w_r = np.linalg.solve(X.T @ X + lam * np.eye(5), X.T @ y); r = np.linalg.norm(w_r)
    w = np.zeros(5)
    for _ in range(20000):                       # projected gradient descent onto the ball of radius r
        w = w - 1e-3 * (X.T @ (X @ w - y))
        n = np.linalg.norm(w)
        if n > r: w = w * (r / n)
    print(f"  lambda {lam:6.1f}: ridge |w| = {r:.4f} | constrained solution with radius {r:.4f} differs by {np.abs(w - w_r).max():.1e}")
