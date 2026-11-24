from common import *
r = np.random.default_rng(1)
print("== shapes: (n x k) @ (k x m) = (n x m) ==")
A, B = r.normal(size=(3, 4)), r.normal(size=(4, 2)); print("A %s @ B %s -> %s; B @ A raises: " % (A.shape, B.shape, (A @ B).shape), end="")
try: B @ A
except ValueError as e: print("ValueError (%s)" % str(e)[:60])
U, V = r.normal(size=(100, 3)), r.normal(size=(3, 80)); M = U @ V
print("a 100 x 80 matrix built as (100 x 3) @ (3 x 80): rank %d, parameters in the factors %d against %d in the matrix (%.0f%%)" % (np.linalg.matrix_rank(M), 100 * 3 + 3 * 80, 100 * 80, 100 * (100 * 3 + 3 * 80) / (100 * 80)))
print()
print("== solving Ax = b: conditioning ==")
def hilbert(n): return 1.0 / (np.arange(1, n + 1)[:, None] + np.arange(1, n + 1)[None, :] - 1)
print("%-4s %14s %22s %22s" % ("n", "cond(A)", "rel. error float64", "rel. error float32"))
for n in (4, 8, 10, 12):
    H = hilbert(n); x = np.ones(n); b = H @ x
    e64 = np.linalg.norm(np.linalg.solve(H, b) - x) / np.linalg.norm(x); H32 = H.astype(np.float32); e32 = np.linalg.norm(np.linalg.solve(H32, (H32 @ x.astype(np.float32))) - x) / np.linalg.norm(x)
    print("%-4d %14.2e %22.2e %22.2e" % (n, np.linalg.cond(H), e64, e32))
print("rule of thumb: you lose about log10(cond) digits; float64 has about 16, float32 about 7")
print()
print("== least squares: normal equations square the condition number ==")
x = np.linspace(0, 1, 40); V = np.vander(x, 12, increasing=True); w_true = r.normal(size=12); y = V @ w_true
print("polynomial design matrix 40 x 12: cond(A) = %.2e, cond(A^T A) = %.2e" % (np.linalg.cond(V), np.linalg.cond(V.T @ V)))
w_ne = np.linalg.solve(V.T @ V, V.T @ y); Q, R = np.linalg.qr(V); w_qr = np.linalg.solve(R, Q.T @ y); w_ls = np.linalg.lstsq(V, y, rcond=None)[0]
for name, w in (("normal equations", w_ne), ("QR decomposition", w_qr), ("lstsq (SVD)", w_ls)): print("%-18s residual %.2e   coefficient error %.2e" % (name, np.linalg.norm(V @ w - y), np.linalg.norm(w - w_true) / np.linalg.norm(w_true)))
