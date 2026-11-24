rng = np.random.default_rng(0)
n = 2000
X = rng.normal(size=(n, 5)); y = (X[:, 0] + 0.5 * rng.normal(size=n) > 0).astype(int)
def fit_threshold(x, y):
    best = (0, 0.0)
    for th in np.linspace(-2, 2, 81):
        acc = ((x > th).astype(int) == y).mean()
        if acc > best[0]: best = (acc, th)
    return best
acc, th = fit_threshold(X[:1500, 0], y[:1500])
print(f"honest: threshold {th:.2f} fitted on 1,500 training rows | train accuracy {acc:.3f} | held-out accuracy {((X[1500:, 0] > th).astype(int) == y[1500:]).mean():.3f}")
print("== leakage 1: a feature that is derived from the label")
leak = y + rng.normal(scale=0.05, size=n)
a2, t2 = fit_threshold(leak[:1500], y[:1500]); print(f"with a leaked feature: held-out accuracy {((leak[1500:] > t2).astype(int) == y[1500:]).mean():.3f} (looks perfect; it will not exist at prediction time)")
print("== leakage 2: fitting the scaler on all the data")
big = rng.normal(0, 1, 1000); small = rng.normal(5, 1, 10)
data = np.concatenate([big, small]); train, test = data[:1000], data[1000:]
print("mean fitted on train only:", round(float(train.mean()), 3), "| mean fitted on train+test:", round(float(data.mean()), 3), "<- test information leaked into the scaler")
print("== leakage 3: a random split of time-ordered data")
walk = np.cumsum(rng.normal(size=1000))   # a random walk: each value is close to its neighbours in time
def nearest_pred(train_idx, test_idx):
    ti = np.sort(train_idx); pos = np.clip(np.searchsorted(ti, test_idx), 1, len(ti) - 1)
    pick = np.where(np.abs(ti[pos] - test_idx) < np.abs(ti[pos - 1] - test_idx), ti[pos], ti[pos - 1]); return walk[pick]
rand_idx = rng.permutation(1000); tr, te = rand_idx[:800], rand_idx[800:]
err_rand = np.abs(nearest_pred(tr, te) - walk[te]).mean(); err_time = np.abs(nearest_pred(np.arange(800), np.arange(800, 1000)) - walk[800:]).mean()
print(f"nearest-in-time model: error with a random split {err_rand:.2f} | error predicting the future from the past {err_time:.2f}")
print("== duplicates across the split")
d = np.concatenate([X[:100], X[:100]]); idx = rng.permutation(200); print("100 rows duplicated, then split at random: test rows that also appear in train:", int(len(set(map(tuple, d[idx[:150]].round(6))) & set(map(tuple, d[idx[150:]].round(6))))), "of 50")
