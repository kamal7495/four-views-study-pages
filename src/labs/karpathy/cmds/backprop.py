# Step 6: analytical gradients through cross-entropy, Linear, tanh and BatchNorm, checked against autograd.
import torch, torch.nn.functional as F
torch.manual_seed(42)
n, V, H = 32, 27, 64
x = torch.randn(n, 30)
Y = torch.randint(0, V, (n,))
W1, b1 = torch.randn(30, H, dtype=torch.double) * 0.3, torch.randn(H, dtype=torch.double) * 0.1
W2, b2 = torch.randn(H, V, dtype=torch.double) * 0.3, torch.randn(V, dtype=torch.double) * 0.1
bng, bnb = torch.randn(1, H, dtype=torch.double) * 0.1 + 1.0, torch.randn(1, H, dtype=torch.double) * 0.1
x = x.double()
tensors = dict(W1=W1, b1=b1, W2=W2, b2=b2, bng=bng, bnb=bnb)
for t in tensors.values(): t.requires_grad = True

# forward, keeping every intermediate
hprebn = x @ W1 + b1
bnmean = hprebn.mean(0, keepdim=True)
bndiff = hprebn - bnmean
bnvar = (bndiff ** 2).sum(0, keepdim=True) / (n - 1)       # Bessel's correction
bnvar_inv = (bnvar + 1e-5) ** -0.5
bnraw = bndiff * bnvar_inv
hpreact = bng * bnraw + bnb
h = torch.tanh(hpreact)
logits = h @ W2 + b2
loss = F.cross_entropy(logits, Y)
for t in [hprebn, bnmean, bndiff, bnvar, bnvar_inv, bnraw, hpreact, h, logits]: t.retain_grad()
loss.backward()                                            # the reference answer

def cmp(name, dt, t):
    exact = torch.all(dt == t.grad).item()
    maxdiff = (dt - t.grad).abs().max().item()
    print(f"{name:9s} shape {str(tuple(dt.shape)):10s} exact: {str(exact):5s} approx: {str(torch.allclose(dt, t.grad)):5s} maxdiff: {maxdiff:.2e}")

with torch.no_grad():                                      # now by hand, no .backward()
    dlogits = F.softmax(logits, 1)
    dlogits[range(n), Y] -= 1                              # softmax minus one-hot ...
    dlogits /= n                                           # ... divided by the batch size
    cmp('logits', dlogits, logits)
    dh = dlogits @ W2.T;           cmp('h', dh, h)
    dW2 = h.T @ dlogits;           cmp('W2', dW2, W2)
    db2 = dlogits.sum(0);          cmp('b2', db2, b2)
    dhpreact = (1.0 - h ** 2) * dh; cmp('hpreact', dhpreact, hpreact)
    dbng = (bnraw * dhpreact).sum(0, keepdim=True); cmp('bngain', dbng, bng)
    dbnb = dhpreact.sum(0, keepdim=True);           cmp('bnbias', dbnb, bnb)
    # batchnorm in one expression
    dhprebn = bng * bnvar_inv / n * (n * dhpreact - dhpreact.sum(0) - n / (n - 1) * bnraw * (dhpreact * bnraw).sum(0))
    cmp('hprebn', dhprebn, hprebn)
    dW1 = x.T @ dhprebn;           cmp('W1', dW1, W1)
    db1 = dhprebn.sum(0);          cmp('b1', db1, b1)

# the same check by finite differences on one weight
eps = 1e-6
def f(w):
    W = W1.detach().clone(); W[3, 5] = w
    hp = x @ W + b1.detach()
    m, v = hp.mean(0, keepdim=True), ((hp - hp.mean(0, keepdim=True)) ** 2).sum(0, keepdim=True) / (n - 1)
    hh = torch.tanh(bng.detach() * (hp - m) * (v + 1e-5) ** -0.5 + bnb.detach())
    return F.cross_entropy(hh @ W2.detach() + b2.detach(), Y)
w0 = W1[3, 5].item()
num = (f(w0 + eps) - f(w0 - eps)) / (2 * eps)
print(f"\nW1[3,5]: finite difference {num.item():+.8f}   analytical {dW1[3, 5].item():+.8f}   autograd {W1.grad[3, 5].item():+.8f}")
