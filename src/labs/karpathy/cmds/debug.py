# Ten bugs from the series, reproduced with their numbers. Each section is one debug case.
import math, random, torch, torch.nn as nn, torch.nn.functional as F
import numpy as np
from micrograd import Value, MLP

def section(t): print(f"\n== {t}")

section("d01: no p.grad = 0.0 before backward (micrograd MLP on two moons)")
def moons(seed=1337, n=100):
    r = np.random.RandomState(seed); t = np.linspace(0, np.pi, n // 2)
    X = np.vstack([np.c_[np.cos(t), np.sin(t)], np.c_[1 - np.cos(t), 0.5 - np.sin(t)]]) + r.normal(0, 0.1, (n, 2))
    return X, np.array([1] * (n // 2) + [-1] * (n // 2))
X, y = moons()
def train(zero, steps=25):
    random.seed(1337); m = MLP(2, [8, 8, 1]); out = []
    for k in range(steps):
        sc = [m(list(map(Value, xi))) for xi in X]
        loss = sum((1 + -yi * s).relu() for yi, s in zip(y, sc)) * (1.0 / len(X))
        if zero:
            for p in m.parameters(): p.grad = 0.0
        loss.backward()
        for p in m.parameters(): p.data -= 0.1 * p.grad
        out.append(loss.data)
    return out
good, bad = train(True), train(False)
print("with zeroing   :", " ".join(f"{v:.3f}" for v in good[::6]), f"  final {good[-1]:.3f}")
print("without zeroing:", " ".join(f"{v:.3f}" for v in bad[::6]), f"  final {bad[-1]:.3f}")

section("d02: = instead of += in _backward (a node used twice)")
class BadValue(Value):
    def __mul__(self, other):
        other = other if isinstance(other, Value) else BadValue(other)
        out = BadValue(self.data * other.data, (self, other), '*')
        def _backward():
            self.grad = other.data * out.grad        # look here: overwrites instead of accumulating
            other.grad = self.data * out.grad
        out._backward = _backward
        return out
    def __add__(self, other):
        other = other if isinstance(other, Value) else BadValue(other)
        out = BadValue(self.data + other.data, (self, other), '+')
        def _backward():
            self.grad = out.grad; other.grad = out.grad
        out._backward = _backward
        return out
for cls in (Value, BadValue):
    x = cls(3.0); yv = x * x + x; yv.backward()
    print(f"{cls.__name__:9s} y = x*x + x at x = 3: dy/dx = {x.grad}  (correct: 7.0)")

section("d03: initial loss far above -ln(1/27) = 3.2958")
g = torch.Generator().manual_seed(2147483647)
h = torch.tanh(torch.randn(32, 200, generator=g))
Y = torch.randint(0, 27, (32,), generator=g)
for label, s in [("W2 ~ N(0,1)", 1.0), ("W2 * 0.1", 0.1), ("W2 * 0.01", 0.01), ("W2 = 0 (and b2 = 0)", 0.0)]:
    W2 = torch.randn(200, 27, generator=g) * s
    lg = h @ W2
    print(f"{label:22s} logits std {lg.std().item():6.3f}   initial loss {F.cross_entropy(lg, Y).item():8.4f}")

section("d04: saturated tanh neurons pass no gradient")
x = torch.randn(1000, 30, generator=g)
for label, s in [("W1 ~ N(0,1)", 1.0), ("W1 * 3 (too large)", 3.0), ("W1 Kaiming", (5 / 3) / 30 ** 0.5)]:
    hh = torch.tanh(x @ (torch.randn(30, 200, generator=g) * s))
    gr = 1 - hh ** 2
    print(f"{label:20s} |h|>0.99: {(hh.abs() > 0.99).float().mean().item() * 100:5.1f}%   mean gradient factor {gr.mean().item():.3f}   neurons whose gradient is under 0.01 for every example: {(gr.max(0).values < 0.01).sum().item()}")

section("d05: BatchNorm statistics over the wrong dimensions of a (B, T, C) tensor")
x = torch.randn(32, 4, 68) * torch.linspace(0.5, 3.0, 68) + torch.arange(4).view(1, 4, 1).float()
wrong, right = x.mean(0, keepdim=True), x.mean((0, 1), keepdim=True)
print(f"dim 0 only : statistics shape {tuple(wrong.shape)} ({wrong.shape[1] * wrong.shape[2]} numbers; one per time step per channel)")
print(f"dims (0, 1): statistics shape {tuple(right.shape)} ({right.shape[2]} numbers; one per channel)")
bn = nn.BatchNorm1d(4)
bn(x)                                                      # treats the 4 time steps as channels
print(f"nn.BatchNorm1d(4) on (32, 4, 68): normalises over channels of size {bn.running_mean.shape[0]} (the time axis), running_mean {[round(v, 3) for v in bn.running_mean.tolist()]}")

section("d06: model.eval() forgotten, so BatchNorm keeps using batch statistics")
torch.manual_seed(7)
net = nn.Sequential(nn.Linear(10, 20), nn.BatchNorm1d(20), nn.Tanh(), nn.Linear(20, 3))
for _ in range(100): net(torch.randn(32, 10) * 2 + 1)
sample = torch.randn(1, 10) * 2 + 1
others_a, others_b = torch.randn(31, 10) * 2 + 1, torch.randn(31, 10) * 2 + 4
with torch.no_grad():
    la = net(torch.cat([sample, others_a]))[0]; lb = net(torch.cat([sample, others_b]))[0]
    print(f"train mode: same input, batch A  {[round(v, 3) for v in la.tolist()]}")
    print(f"            same input, batch B  {[round(v, 3) for v in lb.tolist()]}   (the prediction depends on who else is in the batch)")
    try: net(sample)
    except ValueError as e: print("            batch of one example:", str(e).split(',')[0])
    net.eval()
    print(f"eval mode : same input alone     {[round(v, 3) for v in net(sample)[0].tolist()]}")

section("d07: causal mask applied after softmax (future tokens leak)")
torch.manual_seed(1337)
T, C = 8, 16
key, query, value = (nn.Linear(C, 8, bias=False) for _ in range(3))
tril = torch.tril(torch.ones(T, T))
def attn(x, after):
    s = query(x) @ key(x).transpose(-2, -1) * 8 ** -0.5
    if after:
        w = F.softmax(s, -1) * tril                         # look here: zeroes weights after normalising
    else:
        w = F.softmax(s.masked_fill(tril == 0, float('-inf')), -1)
    return w, w @ value(x)
x = torch.randn(1, T, C); x2 = x.clone(); x2[:, 5:] = torch.randn(1, T - 5, C)
for after in (True, False):
    w, o = attn(x, after); w2, o2 = attn(x2, after)
    print(f"mask {'after ' if after else 'before'} softmax: row 2 sums to {w[0, 2].sum().item():.3f}; changing tokens 5..7 moves outputs 0..4 by up to {(o2[:, :5] - o[:, :5]).abs().max().item():.1e}")

section("d08: BPE without a splitting regex merges across character classes")
from minbpe import Tokenizer
txt = open('data/input.txt').read()[:150_000]
def kinds(s):
    return {('L' if ch.isalpha() else 'D' if ch.isdigit() else 'P') for ch in s.strip() if not ch.isspace()}
for label, tk in [("with the GPT-2 pattern", Tokenizer()), ("without a pattern  ", Tokenizer(pattern=None))]:
    tk.train(txt if tk.pattern else txt[:30_000], 256 + 120)
    toks = [tk.vocab[i].decode('utf-8', errors='replace') for i in range(256, len(tk.vocab))]
    mixed = [t for t in toks if len(kinds(t)) > 1 or (t != t.strip() and len(t.strip()) and not t.startswith(' ') and not t.endswith(' ')) or ('\n' in t and t.strip())]
    print(f"{label}: {len(mixed)} of {len(toks)} merged tokens cross a class boundary (letters, digits, punctuation, newlines), for example {mixed[:6]}")

section("d09: softmax without subtracting the maximum")
logits = torch.tensor([[1000.0, 1001.0, 999.0]])
naive = logits.exp() / logits.exp().sum(1, keepdim=True)
stable = (logits - logits.max(1, keepdim=True).values).exp(); stable = stable / stable.sum(1, keepdim=True)
print(f"naive  exp(logits)/sum: {naive.tolist()}   exp(1000) = {logits.exp()[0, 0].item()}")
print(f"shifted by -max       : {[round(v, 4) for v in stable[0].tolist()]}   F.softmax agrees: {torch.allclose(stable, F.softmax(logits, 1))}")
print(f"F.cross_entropy with logits [1000, 1001, 999], target 1: {F.cross_entropy(logits, torch.tensor([1])).item():.4f}")

section("d10: attention scores without 1/sqrt(d_k)")
torch.manual_seed(0)
for d in (16, 64, 256):
    q, k = torch.randn(512, 8, d), torch.randn(512, 8, d)
    raw = q @ k.transpose(-2, -1)
    pr, ps = F.softmax(raw, -1), F.softmax(raw * d ** -0.5, -1)
    grad_factor = lambda p: (p * (1 - p)).sum(-1).mean().item()    # a softmax saturates when p*(1-p) is small
    print(f"d_k {d:3d}: var(scores) unscaled {raw.var().item():7.1f} scaled {(raw * d ** -0.5).var().item():.2f} | max weight {pr.max(-1).values.mean().item():.3f} vs {ps.max(-1).values.mean().item():.3f} | gradient factor sum(p(1-p)) {grad_factor(pr):.3f} vs {grad_factor(ps):.3f}")
