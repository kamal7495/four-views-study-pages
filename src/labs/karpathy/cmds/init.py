# Step 5: dead tanh neurons, initial loss, Kaiming initialisation and BatchNorm.
import torch, torch.nn.functional as F
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
block_size, V = 3, 27
X, Y = [], []
for w in words:
    ctx = [0] * block_size
    for ch in w + '.':
        ix = stoi[ch]; X.append(ctx); Y.append(ix); ctx = ctx[1:] + [ix]
X, Y = torch.tensor(X), torch.tensor(Y)

print(f"expected initial loss for a uniform guess: -ln(1/{V}) = {-torch.log(torch.tensor(1 / V)).item():.4f}")
def run(w2_scale, w1_scale, label):
    g = torch.Generator().manual_seed(2147483647)
    C = torch.randn((V, 10), generator=g)
    W1 = torch.randn((30, 200), generator=g) * w1_scale
    W2 = torch.randn((200, V), generator=g) * w2_scale
    ix = torch.randint(0, X.shape[0], (32,), generator=g)
    h = torch.tanh(C[X[ix]].view(32, -1) @ W1)
    loss = F.cross_entropy(h @ W2, Y[ix])
    big = torch.tanh(C[X[torch.randint(0, X.shape[0], (2000,), generator=g)]].view(2000, -1) @ W1)   # 2,000 examples
    sat = (big.abs() > 0.99).float().mean().item()
    dead = ((big.abs() > 0.99).float().mean(0) == 1.0).sum().item()   # saturated for every example
    print(f"{label:46s} initial loss {loss.item():8.4f}   |h|>0.99: {sat * 100:5.1f}%   dead neurons: {dead}")
run(1.0, 1.0, "W2 ~ N(0,1), W1 ~ N(0,1)")
run(0.01, 1.0, "W2 scaled to 0.01, W1 ~ N(0,1)")
run(0.01, (5 / 3) / 30 ** 0.5, "W2 scaled to 0.01, W1 Kaiming (5/3)/sqrt(30)")

# gradient through a saturated tanh is (1 - h^2): zero when |h| = 1
g = torch.Generator().manual_seed(2147483647)
x = torch.randn(1000, 30, generator=g)
for label, scale in [("W1 ~ N(0,1)", 1.0), ("W1 Kaiming", (5 / 3) / 30 ** 0.5)]:
    pre = x @ (torch.randn(30, 200, generator=g) * scale)
    h = torch.tanh(pre)
    print(f"{label:14s} pre-activation std {pre.std().item():5.2f}   mean tanh-gradient {(1 - h ** 2).mean().item():.3f}")

# BatchNorm1d written out, with the running buffers
class BatchNorm1d:
    def __init__(self, dim, eps=1e-5, momentum=0.1):
        self.eps, self.momentum, self.training = eps, momentum, True
        self.gamma, self.beta = torch.ones(dim), torch.zeros(dim)
        self.running_mean, self.running_var = torch.zeros(dim), torch.ones(dim)
    def __call__(self, x):
        if self.training:
            mean, var = x.mean(0, keepdim=True), x.var(0, keepdim=True)
        else:
            mean, var = self.running_mean, self.running_var
        out = self.gamma * (x - mean) / torch.sqrt(var + self.eps) + self.beta
        if self.training:
            with torch.no_grad():
                self.running_mean = (1 - self.momentum) * self.running_mean + self.momentum * mean
                self.running_var = (1 - self.momentum) * self.running_var + self.momentum * var
        return out

bn = BatchNorm1d(200)
for _ in range(200):
    bn(torch.randn(32, 200, generator=g) * 3 + 5)
print(f"\nafter 200 train-mode batches of N(5, 3^2): running_mean[0] = {bn.running_mean[0, 0].item():.3f}, running_var[0] = {bn.running_var[0, 0].item():.3f}")
sample = (torch.randn(1, 200, generator=g) * 3 + 5)
bn.training = False
print(f"eval mode on one example (no batch statistics): output mean {bn(sample).mean().item():+.3f}")
