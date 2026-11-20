# Step 7: a hierarchical (WaveNet-style) model, and the BatchNorm1d channel-axis trap.
import torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(42)
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
block_size = 8
import random; random.seed(42); random.shuffle(words)
def build(ws):
    X, Y = [], []
    for w in ws:
        ctx = [0] * block_size
        for ch in w + '.':
            ix = stoi[ch]; X.append(ctx); Y.append(ix); ctx = ctx[1:] + [ix]
    return torch.tensor(X), torch.tensor(Y)
n1, n2 = int(0.8 * len(words)), int(0.9 * len(words))
Xtr, Ytr = build(words[:n1]); Xdev, Ydev = build(words[n1:n2])

class FlattenConsecutive(nn.Module):                      # (B, T, C) -> (B, T/n, C*n): group neighbours
    def __init__(self, n): super().__init__(); self.n = n
    def forward(self, x):
        B, T, C = x.shape
        x = x.view(B, T // self.n, C * self.n)
        return x.squeeze(1) if x.shape[1] == 1 else x

class BatchNorm1dTC(nn.Module):                           # normalise over (batch, time), keep one value per channel
    def __init__(self, C, eps=1e-5, mom=0.1):
        super().__init__(); self.eps, self.mom = eps, mom
        self.g, self.b = nn.Parameter(torch.ones(C)), nn.Parameter(torch.zeros(C))
        self.register_buffer('rm', torch.zeros(C)); self.register_buffer('rv', torch.ones(C))
    def forward(self, x):
        dims = (0,) if x.ndim == 2 else (0, 1)            # the bug is using (0,) on a (B, T, C) tensor
        if self.training:
            m, v = x.mean(dims, keepdim=True), x.var(dims, keepdim=True)
            with torch.no_grad():
                self.rm = (1 - self.mom) * self.rm + self.mom * m.view(-1); self.rv = (1 - self.mom) * self.rv + self.mom * v.view(-1)
        else:
            m, v = self.rm, self.rv
        return self.g * (x - m) / torch.sqrt(v + self.eps) + self.b

n_emb, n_hid = 10, 68
model = nn.Sequential(
    nn.Embedding(27, n_emb), FlattenConsecutive(2), nn.Linear(n_emb * 2, n_hid, bias=False), BatchNorm1dTC(n_hid), nn.Tanh(),
    FlattenConsecutive(2), nn.Linear(n_hid * 2, n_hid, bias=False), BatchNorm1dTC(n_hid), nn.Tanh(),
    FlattenConsecutive(2), nn.Linear(n_hid * 2, n_hid, bias=False), BatchNorm1dTC(n_hid), nn.Tanh(),
    nn.Linear(n_hid, 27))
with torch.no_grad(): model[-1].weight *= 0.1
print(f"parameters: {sum(p.nelement() for p in model.parameters())}   receptive field: {block_size} characters in 3 levels of 2")
x = Xtr[:4]
print(f"{'input':28s} {tuple(x.shape)}")
for layer in model:
    x = layer(x)
    print(f"{layer.__class__.__name__:28s} {tuple(x.shape)}")

opt = torch.optim.SGD(model.parameters(), lr=0.1)
for i in range(10001):
    ix = torch.randint(0, Xtr.shape[0], (32,))
    loss = F.cross_entropy(model(Xtr[ix]), Ytr[ix])
    opt.zero_grad(set_to_none=True); loss.backward()
    for g in opt.param_groups: g['lr'] = 0.1 if i < 7000 else 0.01
    opt.step()
    if i % 2500 == 0 or i == 10000:
        print(f"{i:6d} / 10000  loss {loss.item():.4f}")
model.eval()
with torch.no_grad():
    print(f"train loss {F.cross_entropy(model(Xtr[:50000]), Ytr[:50000]).item():.4f}   dev loss {F.cross_entropy(model(Xdev), Ydev).item():.4f}")

# the trap: nn.BatchNorm1d wants (B, C, T), not (B, T, C)
x = torch.randn(32, 4, 68)                                # (B, T, C) as produced above
try:
    nn.BatchNorm1d(68)(x)
except RuntimeError as e:
    print("\nnn.BatchNorm1d(68) on (B, T, C) = (32, 4, 68):", str(e).splitlines()[0])
y = nn.BatchNorm1d(68)(x.transpose(1, 2)).transpose(1, 2)
print(f"after transpose to (B, C, T): output {tuple(y.shape)}, per-channel mean {y.mean((0, 1))[:3].tolist()}")
wrong = x.mean(0, keepdim=True)                           # statistics over the batch axis only
print(f"mean over dim 0 only: shape {tuple(wrong.shape)} = {wrong.shape[1]} separate means per time step; correct is (0, 1): shape {tuple(x.mean((0, 1), keepdim=True).shape)}")
