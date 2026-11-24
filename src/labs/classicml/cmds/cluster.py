from common import *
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
print("share of variance per component:", np.round(var, 3)); print("first two components keep %.1f%% of the variance" % (100 * var[:2].sum()))
