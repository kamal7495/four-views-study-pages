from common import *
r = np.random.default_rng(3); n_tr, n_te, d, k = 60, 2000, 40, 8
beta = np.zeros(d); beta[:k] = r.normal(0, 3, k)
def data(n): X = r.normal(size=(n, d)); return X, X @ beta + r.normal(0, 4, n)
Xtr, ytr = data(n_tr); Xte, yte = data(n_te)
print("n=%d training rows, %d features of which %d matter; noise sd 4; test set of %d rows" % (n_tr, d, k, n_te))
print()
print("%-22s %10s %10s %14s" % ("model", "train RMSE", "test RMSE", "non-zero coefs"))
w = ridge_fit(Xtr, ytr, 0.0); print("%-22s %10.2f %10.2f %14d" % ("ordinary least squares", rmse(ytr, linear_predict(w, Xtr)), rmse(yte, linear_predict(w, Xte)), int((np.abs(w[1:]) > 1e-9).sum())))
best = None
for lam in (1, 5, 20, 60, 200):
    w = ridge_fit(Xtr, ytr, lam); t = rmse(yte, linear_predict(w, Xte)); print("%-22s %10.2f %10.2f %14d" % ("ridge lambda=%d" % lam, rmse(ytr, linear_predict(w, Xtr)), t, int((np.abs(w[1:]) > 1e-9).sum())))
for lam in (0.1, 0.3, 0.6, 1.0, 2.0):
    w = lasso_fit(Xtr, ytr, lam); print("%-22s %10.2f %10.2f %14d" % ("lasso lambda=%.1f" % lam, rmse(ytr, linear_predict(w, Xtr)), rmse(yte, linear_predict(w, Xte)), int((np.abs(w[1:]) > 1e-9).sum())))
print("the noise floor (error of the true model) is 4.00")
print()
print("== bias and variance: polynomial degree on a noisy sine curve, 15 training points, minimum-norm least squares ==")
rr = np.random.default_rng(5); xt = rr.uniform(0, 1, 15); yt = np.sin(2 * np.pi * xt) + rr.normal(0, 0.3, 15); xe = np.linspace(0, 1, 500); ye = np.sin(2 * np.pi * xe)
print("%-8s %10s %12s" % ("degree", "train RMSE", "test RMSE"))
for deg in (1, 3, 5, 8, 11, 14):
    V = lambda x: np.column_stack([x ** i for i in range(deg + 1)]); c = np.linalg.lstsq(V(xt), yt, rcond=None)[0]
    print("%-8d %10.3f %12.3f" % (deg, rmse(yt, V(xt) @ c), rmse(ye, V(xe) @ c)))
