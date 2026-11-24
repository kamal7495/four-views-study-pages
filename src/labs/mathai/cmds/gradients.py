from common import *
r = np.random.default_rng(3)
print("== derivative by finite differences: step size ==")
f = lambda x: np.sin(x) * np.exp(x); df = lambda x: (np.cos(x) + np.sin(x)) * np.exp(x); x0 = 1.0
print("f(x) = sin(x) exp(x) at x = 1; exact derivative %.12f" % df(x0))
print("%-10s %16s %16s" % ("step h", "forward error", "central error"))
for h in (1e-1, 1e-3, 1e-5, 1e-8, 1e-11, 1e-14):
    print("%-10.0e %16.2e %16.2e" % (h, abs((f(x0 + h) - f(x0)) / h - df(x0)), abs((f(x0 + h) - f(x0 - h)) / (2 * h) - df(x0))))
print("truncation error falls as h shrinks, rounding error grows; central differences are far better at the same step")
print()
print("== a two-layer network: backpropagation by hand, checked numerically ==")
X = r.normal(size=(8, 3)); y = r.normal(size=(8, 1)); W1 = r.normal(size=(3, 4)) * 0.5; b1 = np.zeros(4); W2 = r.normal(size=(4, 1)) * 0.5; b2 = np.zeros(1)
def forward(W1, b1, W2, b2):
    z = X @ W1 + b1; h = np.tanh(z); out = h @ W2 + b2; return z, h, out, 0.5 * ((out - y) ** 2).mean()
def backward(W1, b1, W2, b2, bug=False):
    z, h, out, L = forward(W1, b1, W2, b2); n = len(X); dout = (out - y) / n; dW2 = h.T @ dout; db2 = dout.sum(0); dh = dout @ W2.T; dz = dh * (1 - h ** 2) * (0.5 if bug else 1.0); dW1 = X.T @ dz; db1 = dz.sum(0); return dW1, db1, dW2, db2
params = [W1, b1, W2, b2]
def numeric(i, idx, eps=1e-6):
    p = [q.copy() for q in params]; p[i][idx] += eps; hi = forward(*p)[3]; p[i][idx] -= 2 * eps; lo = forward(*p)[3]; return (hi - lo) / (2 * eps)
for label, bug in (("correct backward pass", False), ("one factor wrong (0.5 on the tanh derivative)", True)):
    g = backward(*params, bug=bug); worst = 0.0
    for i, q in enumerate(params):
        for idx in np.ndindex(*q.shape):
            a, nmr = g[i][idx], numeric(i, idx); worst = max(worst, abs(a - nmr) / max(abs(a) + abs(nmr), 1e-12))
    print("%-48s largest relative difference between analytic and numeric gradient: %.1e" % (label, worst))
print("a correct implementation agrees to about 1e-7 or better here; a wrong one disagrees by orders of magnitude more")
print()
print("== softmax with cross-entropy: the gradient is p - y ==")
z = r.normal(size=5); t = 2; p = softmax(z); loss = lambda z: -np.log(softmax(z)[t]); g = p.copy(); g[t] -= 1
num = np.array([(loss(z + 1e-6 * np.eye(5)[i]) - loss(z - 1e-6 * np.eye(5)[i])) / 2e-6 for i in range(5)])
print("analytic p - y: %s" % np.round(g, 6)); print("numeric:       %s" % np.round(num, 6)); print("max difference %.1e" % np.abs(g - num).max())
