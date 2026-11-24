from common import *
r = np.random.default_rng(8)
print("== shapes of attention: (B, T, d) ==")
B, T, d = 2, 5, 8; Q, K, V = r.normal(size=(B, T, d)), r.normal(size=(B, T, d)), r.normal(size=(B, T, d))
S = Q @ K.transpose(0, 2, 1); mask = np.triu(np.ones((T, T), bool), 1); S2 = np.where(mask, -np.inf, S / math.sqrt(d)); A = softmax(S2); out = A @ V
print("Q, K, V %s -> scores %s -> weights %s (rows sum to %.1f) -> output %s" % (Q.shape, S.shape, A.shape, A.sum(-1)[0, 0], out.shape))
print("with the causal mask the weight a token gives to later tokens: %.1f" % A[0][mask].max())
print()
print("== why divide by sqrt(d)? ==")
print("a dot product of two vectors with unit-variance entries has variance d. With d = 64 the scores have sd 8, and softmax is nearly one-hot")
print("%-6s %20s %20s %26s" % ("d", "sd of q.k", "sd of q.k / sqrt(d)", "mean largest weight (T=16): unscaled | scaled"))
for d in (4, 16, 64, 256, 1024):
    q = r.normal(size=(4000, d)); k = r.normal(size=(4000, 16, d)); s = np.einsum("nd,ntd->nt", q, k)
    big = softmax(s).max(1).mean(); small = softmax(s / math.sqrt(d)).max(1).mean(); print("%-6d %20.2f %20.2f %17.3f | %.3f" % (d, s.std(), (s / math.sqrt(d)).std(), big, small))
print("uniform attention over 16 tokens would give a largest weight of %.3f; unscaled scores approach 1.0 as d grows" % (1 / 16))
print()
print("== gradients through a saturated softmax (mean over 2,000 random queries and 16 keys each) ==")
for d in (4, 64, 1024):
    for scaled in (False, True):
        mx, jn = [], []
        for _ in range(2000):
            q = r.normal(size=d); k = r.normal(size=(16, d)); s_ = k @ q / (math.sqrt(d) if scaled else 1.0); p = softmax(s_); J = np.diag(p) - np.outer(p, p); mx.append(p.max()); jn.append(np.linalg.norm(J))
        print("d = %-5d %-9s mean largest weight %.3f, mean norm of the softmax Jacobian %.4f" % (d, "scaled" if scaled else "unscaled", np.mean(mx), np.mean(jn)))
print("a saturated softmax passes almost no gradient back, which stalls training; scaling keeps it healthy")
