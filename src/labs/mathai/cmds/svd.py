from common import *
r = np.random.default_rng(2)
n = 200; U = r.normal(size=(n, 5)); V = r.normal(size=(5, n)); M = U @ V + 0.5 * r.normal(size=(n, n))       # rank-5 signal plus noise
s = np.linalg.svd(M, compute_uv=False)
print("a %d x %d matrix: true rank-5 structure plus noise (sd 0.5)" % (n, n))
print("largest singular values: %s ... then a plateau near %.1f" % (np.round(s[:7], 1), s[10]))
print()
Uu, ss, Vt = np.linalg.svd(M, full_matrices=False); fro = np.linalg.norm(M)
print("%-6s %12s %14s %18s" % ("rank", "rel. error", "energy kept", "parameters (%)"))
for k in (1, 2, 5, 10, 50, 200):
    Mk = (Uu[:, :k] * ss[:k]) @ Vt[:k]; print("%-6d %12.3f %13.1f%% %17.1f%%" % (k, np.linalg.norm(M - Mk) / fro, 100 * (ss[:k] ** 2).sum() / (ss ** 2).sum(), 100 * k * (2 * n + 1) / (n * n)))
print("Eckart-Young: the rank-k truncation is the best rank-k approximation; error beyond rank 5 is the noise")
print()
print("== power iteration (from scratch) against the library ==")
x = r.normal(size=n)
for it in range(1, 31):
    x = M.T @ (M @ x); x /= np.linalg.norm(x)
    if it in (1, 3, 10, 30): print("after %2d iterations: estimate of top singular value %.4f   (library %.4f)" % (it, np.linalg.norm(M @ x), s[0]))
print()
print("== a weight update that is nearly low-rank: why LoRA works when it does ==")
true_rank = 4; dW = r.normal(size=(256, true_rank)) @ r.normal(size=(true_rank, 256)) / 10 + 0.01 * r.normal(size=(256, 256)); Ud, sd, Vd = np.linalg.svd(dW, full_matrices=False)
for k in (1, 2, 4, 8, 16): print("rank-%-2d approximation of the update: relative error %.3f, parameters %.1f%% of the full matrix" % (k, np.linalg.norm(dW - (Ud[:, :k] * sd[:k]) @ Vd[:k]) / np.linalg.norm(dW), 100 * k * 512 / 65536))
