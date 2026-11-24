/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Build a scalar autograd engine and its topological backward pass`,
 what:`Implement a Value class from scratch: each operation creates a node that remembers its children and a _backward closure; backward() sorts the graph topologically and applies the chain rule in reverse. This is the micrograd idea (Karpathy's "The spelled-out intro to neural networks and backpropagation"); the code here is written for this lab. The project is in [[src/labs/karpathy]]: Python 3.12, PyTorch and numpy, run on CPU. Before you run it, predict the four gradients by hand.`,
 files:[{name:`micrograd.py (Value)`,lang:`py`,code:`class Value:
    def __init__(self, data, _children=(), _op=''):
        self.data = data
        self.grad = 0.0                     # d(output)/d(this node), filled by backward()
        self._backward = lambda: None       # pushes this node's grad into its children
        self._prev = set(_children)
        self._op = _op

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data + other.data, (self, other), '+')
        def _backward():
            self.grad += out.grad           # += : a node used twice receives both contributions
            other.grad += out.grad
        out._backward = _backward
        return out

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data * other.data, (self, other), '*')
        def _backward():
            self.grad += other.data * out.grad
            other.grad += self.data * out.grad
        out._backward = _backward
        return out

    def __pow__(self, k):
        out = Value(self.data ** k, (self,), f'**{k}')
        def _backward():
            self.grad += k * self.data ** (k - 1) * out.grad
        out._backward = _backward
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), 'tanh')
        def _backward():
            self.grad += (1 - t * t) * out.grad
        out._backward = _backward
        return out

    def relu(self):
        out = Value(self.data if self.data > 0 else 0.0, (self,), 'relu')
        def _backward():
            self.grad += (out.data > 0) * out.grad
        out._backward = _backward
        return out

    def backward(self):
        topo, seen = [], set()
        def build(v):                       # post-order walk: every node comes after its children
            if v not in seen:
                seen.add(v)
                for c in v._prev:
                    build(c)
                topo.append(v)
        build(self)
        self.grad = 1.0                     # d(out)/d(out)
        for v in reversed(topo):            # parents before children
            v._backward()
        return len(topo)

    def __neg__(self): return self * -1
    def __sub__(self, o): return self + (-o)
    def __radd__(self, o): return self + o
    def __rmul__(self, o): return self * o
    def __rsub__(self, o): return (-self) + o
    def __repr__(self): return f'Value(data={self.data:.4f}, grad={self.grad:.4f})'`},
  {name:`cmds/micrograd.py`,lang:`py`,code:`# Step 1: a scalar autograd engine. Predict every gradient by hand before you run this.
import torch
from micrograd import Value

a, b, c, f = Value(2.0), Value(-3.0), Value(10.0), Value(-2.0)
L = (a * b + c) * f                         # L = (a*b + c) * f
n = L.backward()
print(f"L = {L.data}   nodes in the graph: {n}")
print(f"dL/da = {a.grad}  (hand: b*f = {-3.0 * -2.0})")
print(f"dL/db = {b.grad}  (hand: a*f = {2.0 * -2.0})")
print(f"dL/dc = {c.grad}  (hand: f   = {-2.0})")
print(f"dL/df = {f.grad}  (hand: a*b + c = {2.0 * -3.0 + 10.0})")

# a node used twice: y = x*x + x, so dy/dx = 2x + 1 = 7 at x = 3
x = Value(3.0)
y = x * x + x
y.backward()
print(f"\\nreused node: y = {y.data}, dy/dx = {x.grad}  (calculus says 2*3 + 1 = 7)")

# the same neuron in PyTorch
w1, w2, b0 = [torch.tensor(v, dtype=torch.double, requires_grad=True) for v in (-3.0, 1.0, 6.8813735870195432)]
x1, x2 = torch.tensor(2.0, dtype=torch.double), torch.tensor(0.0, dtype=torch.double)
o = torch.tanh(x1 * w1 + x2 * w2 + b0)
o.backward()
W1, W2, B = Value(-3.0), Value(1.0), Value(6.8813735870195432)
out = (Value(2.0) * W1 + Value(0.0) * W2 + B).tanh()
out.backward()
print(f"\\ntanh neuron  output {out.data:.6f} (torch {o.item():.6f})")
print(f"w1.grad  ours {W1.grad:.6f}   torch {w1.grad.item():.6f}")
print(f"w2.grad  ours {W2.grad:.6f}   torch {w2.grad.item():.6f}")
print(f"b.grad   ours {B.grad:.6f}   torch {b0.grad.item():.6f}")`}],
 hood:`The expression has 7 nodes (four leaves, the product, the sum and the final product). dL/da is b*f = 6 and dL/df is a*b + c = 4, which the engine reproduced. The reused-node test is the important one: y = x*x + x at x = 3 has dy/dx = 2x + 1 = 7. Each node pushes its contribution with += because x feeds both the product and the sum; with = the second write would erase the first (debug case 2 shows the wrong answer, 3.0). The tanh neuron matched PyTorch to six decimals: o = tanh(x1*w1 + x2*w2 + b) is 0.707107 with w1.grad 1.0 and b.grad 0.5.`,
 run:{cmd:`$ python lab.py micrograd
L = -8.0   nodes in the graph: 7
dL/da = 6.0  (hand: b*f = 6.0)
dL/db = -4.0  (hand: a*f = -4.0)
dL/dc = -2.0  (hand: f   = -2.0)
dL/df = 4.0  (hand: a*b + c = 4.0)

reused node: y = 12.0, dy/dx = 7.0  (calculus says 2*3 + 1 = 7)

tanh neuron  output 0.707107 (torch 0.707107)
w1.grad  ours 1.000000   torch 1.000000
w2.grad  ours 0.000000   torch 0.000000
b.grad   ours 0.500000   torch 0.500000`}},

{title:`Train a 2-layer MLP on two moons with a manual zero-grad`,
 what:`Build Neuron, Layer-like MLP classes on top of Value, generate two noisy half-moons with numpy, and train with a hinge loss and plain gradient descent. Zero each parameter's gradient yourself before backward(). Predict the parameter count of MLP(2, [8, 8, 1]) and the loss and accuracy of the untrained network.`,
 files:[{name:`micrograd.py (Neuron and MLP)`,lang:`py`,code:`class Neuron:
    def __init__(self, nin, act):
        self.w = [Value(random.uniform(-1, 1)) for _ in range(nin)]
        self.b = Value(0.0)
        self.act = act
    def __call__(self, x):
        s = sum((wi * xi for wi, xi in zip(self.w, x)), self.b)
        return s.tanh() if self.act else s
    def parameters(self): return self.w + [self.b]


class MLP:
    def __init__(self, nin, nouts):
        sizes = [nin] + nouts
        self.layers = [[Neuron(sizes[i], i < len(nouts) - 1) for _ in range(sizes[i + 1])] for i in range(len(nouts))]
    def __call__(self, x):
        for layer in self.layers:
            x = [n(x) for n in layer]
        return x[0] if len(x) == 1 else x
    def parameters(self): return [p for layer in self.layers for n in layer for p in n.parameters()]`},
  {name:`cmds/mlp.py`,lang:`py`,code:`# Step 2: train a 2-layer MLP on two moons with the scalar engine, zeroing gradients by hand.
import random, numpy as np
from micrograd import Value, MLP

random.seed(1337); np.random.seed(1337)
n = 100                                      # 50 points per moon, with noise
t = np.linspace(0, np.pi, n // 2)
X = np.vstack([np.c_[np.cos(t), np.sin(t)], np.c_[1 - np.cos(t), 0.5 - np.sin(t)]]) + np.random.normal(0, 0.1, (n, 2))
y = np.array([1] * (n // 2) + [-1] * (n // 2))
model = MLP(2, [8, 8, 1])
print(f"X {X.shape}  y {y.shape}  parameters {len(model.parameters())}")

def loss_fn(zero):
    scores = [model(list(map(Value, xi))) for xi in X]
    data_loss = sum((1 + -yi * s).relu() for yi, s in zip(y, scores)) * (1.0 / n)   # hinge loss
    reg = 1e-4 * sum((p * p for p in model.parameters()), Value(0.0))
    total = data_loss + reg
    acc = sum((yi > 0) == (s.data > 0) for yi, s in zip(y, scores)) / n
    if zero:
        for p in model.parameters():
            p.grad = 0.0                     # forget this line and every step adds to the last one
    total.backward()
    return total, acc

for k in range(60):
    total, acc = loss_fn(zero=True)
    lr = 0.1 - 0.09 * k / 60
    for p in model.parameters():
        p.data -= lr * p.grad
    if k % 10 == 0 or k == 59:
        print(f"step {k:3d}  loss {total.data:.4f}  accuracy {acc * 100:5.1f}%  lr {lr:.3f}")`}],
 hood:`The network has 2*8 + 8 + 8*8 + 8 + 8*1 + 1 = 105 parameters. A scorer near zero would give a hinge loss near 1; this random start gave 1.88 and 22% accuracy, then 88% within 10 steps, and the loss crept down to 0.2957 while accuracy stayed at 88% (the two moons overlap because of the noise). The p.grad = 0.0 line is not decoration: without it each step adds its gradient to the previous one, so the effective step grows and the loss oscillates instead of falling (debug case 1: after 25 steps 0.533 against 0.302).`,
 run:{cmd:`$ python lab.py mlp
X (100, 2)  y (100,)  parameters 105
step   0  loss 1.8825  accuracy  22.0%  lr 0.100
step  10  loss 0.3294  accuracy  88.0%  lr 0.085
step  20  loss 0.3132  accuracy  88.0%  lr 0.070
step  30  loss 0.3053  accuracy  88.0%  lr 0.055
step  40  loss 0.3000  accuracy  88.0%  lr 0.040
step  50  loss 0.2970  accuracy  88.0%  lr 0.025
step  59  loss 0.2957  accuracy  88.0%  lr 0.012`}},

{title:`Build a bigram language model: counts, NLL and torch.multinomial`,
 what:`Read 32,033 names, build the 27x27 count table, normalise it with broadcasting, compute the average negative log-likelihood, sample new names with torch.multinomial, then reproduce the same model as one linear layer on one-hot inputs trained by gradient descent. Predict the loss of a uniform guess and the shapes of N, the one-hot matrix and W.`,
 files:[{name:`cmds/bigram.py`,lang:`py`,code:`# Step 3: a bigram language model, first by counting, then as a one-layer network.
import torch, torch.nn.functional as F
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
itos = {i: s for s, i in stoi.items()}
print(f"{len(words)} names, vocabulary {len(stoi)}: {''.join(itos[i] for i in range(27))}")
print(f"a uniform guess costs -ln(1/27) = {-torch.log(torch.tensor(1 / 27)).item():.4f} nats per character")

N = torch.zeros((27, 27), dtype=torch.int32)
for w in words:
    t = ['.'] + list(w) + ['.']
    for c1, c2 in zip(t, t[1:]):
        N[stoi[c1], stoi[c2]] += 1
P = (N + 1).float()                          # +1 smoothing: no probability is exactly zero
P /= P.sum(1, keepdim=True)                  # rows sum to 1: broadcasting (27,27) / (27,1)
print(f"N {tuple(N.shape)}  row sum check {P.sum(1)[:3].tolist()}")
log_lik, n = 0.0, 0
for w in words:
    t = ['.'] + list(w) + ['.']
    for c1, c2 in zip(t, t[1:]):
        log_lik += torch.log(P[stoi[c1], stoi[c2]]); n += 1
print(f"counting model: average NLL = {(-log_lik / n).item():.4f}  over {n} bigrams")

g = torch.Generator().manual_seed(2147483647)
print("samples from the table:", end=' ')
for _ in range(5):
    out, ix = [], 0
    while True:
        ix = torch.multinomial(P[ix], num_samples=1, replacement=True, generator=g).item()
        if ix == 0: break
        out.append(itos[ix])
    print(''.join(out), end='  ')
print()

# the same model as a network: one-hot (N, 27) @ W (27, 27) gives logits
xs, ys = [], []
for w in words:
    t = ['.'] + list(w) + ['.']
    for c1, c2 in zip(t, t[1:]):
        xs.append(stoi[c1]); ys.append(stoi[c2])
xs, ys = torch.tensor(xs), torch.tensor(ys)
W = torch.randn((27, 27), generator=g, requires_grad=True)
print(f"\\nxs {tuple(xs.shape)}  one-hot {tuple(F.one_hot(xs, 27).shape)}  W {tuple(W.shape)}")
for k in range(101):
    xenc = F.one_hot(xs, num_classes=27).float()
    logits = xenc @ W                         # (N, 27) log-counts
    probs = logits.exp() / logits.exp().sum(1, keepdim=True)   # softmax
    loss = -probs[torch.arange(len(ys)), ys].log().mean() + 0.01 * (W ** 2).mean()
    if k % 20 == 0:
        print(f"step {k:3d}  loss {loss.item():.4f}")
    W.grad = None
    loss.backward()
    W.data += -50 * W.grad`}],
 hood:`A uniform guess over 27 symbols costs -ln(1/27) = 3.2958 nats. The counting model reached 2.4544 over 228,146 bigrams, with +1 smoothing so that no bigram has probability zero. P /= P.sum(1, keepdim=True) divides a (27, 27) tensor by a (27, 1) column: the singleton dimension broadcasts across columns, and getting it wrong (dividing by P.sum(0)) normalises columns instead, with no error. The network starts at 3.92 with random weights and reaches 2.4928 after 100 steps: gradient descent rediscovers the counts. Samples such as "momasurailezitynn" look name-like but have no memory beyond one character.`,
 run:{cmd:`$ python lab.py bigram
32033 names, vocabulary 27: .abcdefghijklmnopqrstuvwxyz
a uniform guess costs -ln(1/27) = 3.2958 nats per character
N (27, 27)  row sum check [1.0, 1.0, 1.0]
counting model: average NLL = 2.4544  over 228146 bigrams
samples from the table: cexze  momasurailezitynn  konimittain  llayn  ka  

xs (228146,)  one-hot (228146, 27)  W (27, 27)
step   0  loss 3.9214
step  20  loss 2.5828
step  40  loss 2.5267
step  60  loss 2.5077
step  80  loss 2.4983
step 100  loss 2.4928`}},

{title:`Implement the Bengio et al. (2003) character MLP`,
 what:`Build the train, dev and test splits with a 3-character context, an embedding table C, a hidden tanh layer and an output layer, and train with F.cross_entropy on mini-batches. Predict the shape of Xtr, of C[X] for a batch of 32, and of its view, and count the parameters.`,
 files:[{name:`cmds/bengio.py`,lang:`py`,code:`# Step 4: Bengio et al. (2003), a character-level MLP with an embedding table.
import torch, torch.nn.functional as F
words = open('data/names.txt').read().splitlines()
chars = sorted(set(''.join(words)))
stoi = {s: i + 1 for i, s in enumerate(chars)}; stoi['.'] = 0
itos = {i: s for s, i in stoi.items()}
block_size = 3

def build(ws):
    X, Y = [], []
    for w in ws:
        ctx = [0] * block_size
        for ch in w + '.':
            ix = stoi[ch]; X.append(ctx); Y.append(ix); ctx = ctx[1:] + [ix]
    return torch.tensor(X), torch.tensor(Y)

import random; random.seed(42); random.shuffle(words)
n1, n2 = int(0.8 * len(words)), int(0.9 * len(words))
Xtr, Ytr = build(words[:n1]); Xdev, Ydev = build(words[n1:n2]); Xte, Yte = build(words[n2:])
print(f"Xtr {tuple(Xtr.shape)} Ytr {tuple(Ytr.shape)}   Xdev {tuple(Xdev.shape)}   Xte {tuple(Xte.shape)}")

g = torch.Generator().manual_seed(2147483647)
C = torch.randn((27, 10), generator=g)
W1 = torch.randn((30, 200), generator=g) * (5 / 3) / 30 ** 0.5
b1 = torch.randn(200, generator=g) * 0.01
W2 = torch.randn((200, 27), generator=g) * 0.01
b2 = torch.zeros(27)
params = [C, W1, b1, W2, b2]
for p in params: p.requires_grad = True
print(f"parameters: {sum(p.nelement() for p in params)}")

ix = torch.randint(0, Xtr.shape[0], (32,), generator=g)
emb = C[Xtr[ix]]                              # (32, 3, 10): index into the table with a (32, 3) tensor
print(f"emb {tuple(emb.shape)} -> view {tuple(emb.view(-1, 30).shape)} -> hidden {tuple(torch.tanh(emb.view(-1, 30) @ W1 + b1).shape)}")

def forward(X, Y):
    emb = C[X]
    h = torch.tanh(emb.view(emb.shape[0], -1) @ W1 + b1)
    return F.cross_entropy(h @ W2 + b2, Y)    # fused: never materialises the probabilities

for i in range(20001):
    ix = torch.randint(0, Xtr.shape[0], (32,), generator=g)
    loss = forward(Xtr[ix], Ytr[ix])
    for p in params: p.grad = None
    loss.backward()
    lr = 0.1 if i < 10000 else 0.01
    for p in params: p.data += -lr * p.grad
    if i % 4000 == 0 or i == 20000:
        print(f"{i:6d} / 20000  loss {loss.item():.4f}")
with torch.no_grad():
    print(f"train loss {forward(Xtr, Ytr).item():.4f}   dev loss {forward(Xdev, Ydev).item():.4f}")
print("samples:", end=' ')
for _ in range(5):
    out, ctx = [], [0] * block_size
    while True:
        h = torch.tanh(C[torch.tensor([ctx])].view(1, -1) @ W1 + b1)
        ix = torch.multinomial(F.softmax(h @ W2 + b2, dim=1), 1, generator=g).item()
        ctx = ctx[1:] + [ix]
        if ix == 0: break
        out.append(itos[ix])
    print(''.join(out), end='  ')
print()`}],
 hood:`Xtr is (182625, 3): every 3-character context in 80% of the names. C[Xtr[ix]] indexes a (27, 10) table with a (32, 3) integer tensor and returns (32, 3, 10); view(32, 30) concatenates the three embeddings without copying. The model has 27*10 + 30*200 + 200 + 200*27 + 27 = 11,897 parameters. The loss starts at 3.30, close to -ln(1/27), because W2 was scaled by 0.01; the printed mini-batch losses jump around (2.02, 1.89, 2.19, 1.93) because each batch is only 32 examples, so judge by the full-split numbers: train 2.1519 and dev 2.1725, against 2.45 for the bigram. A dev loss close to the train loss means this small model is under-fitting, not over-fitting.`,
 run:{cmd:`$ python lab.py bengio
Xtr (182625, 3) Ytr (182625,)   Xdev (22655, 3)   Xte (22866, 3)
parameters: 11897
emb (32, 3, 10) -> view (32, 30) -> hidden (32, 200)
     0 / 20000  loss 3.3031
  4000 / 20000  loss 2.5445
  8000 / 20000  loss 2.0203
 12000 / 20000  loss 1.8894
 16000 / 20000  loss 2.1902
 20000 / 20000  loss 1.9293
train loss 2.1519   dev loss 2.1725
samples: riy  chrise  mariy  mitzi  benlin`}},

{title:`Diagnose saturated tanh and fix it with Kaiming initialisation and BatchNorm`,
 what:`Measure the initial loss and the fraction of saturated tanh activations under three initialisations, then write BatchNorm1d by hand with running buffers and see how it behaves in training and evaluation mode. Predict the initial loss when W2 ~ N(0, 1) and the fraction with |h| > 0.99 for W1 ~ N(0, 1).`,
 files:[{name:`cmds/init.py`,lang:`py`,code:`# Step 5: dead tanh neurons, initial loss, Kaiming initialisation and BatchNorm.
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
print(f"\\nafter 200 train-mode batches of N(5, 3^2): running_mean[0] = {bn.running_mean[0, 0].item():.3f}, running_var[0] = {bn.running_var[0, 0].item():.3f}")
sample = (torch.randn(1, 200, generator=g) * 3 + 5)
bn.training = False
print(f"eval mode on one example (no batch statistics): output mean {bn(sample).mean().item():+.3f}")`}],
 hood:`With W2 ~ N(0, 1) the first loss was 33.08, ten times the uniform 3.30, because the logits had a large spread and the model was confidently wrong; scaling W2 by 0.01 gave 3.34. Unscaled W1 saturated 61.6% of the hidden units (|h| > 0.99); Kaiming scaling (5/3)/sqrt(30) cut that to 9.9%, and the mean tanh gradient factor 1 - h^2 rose from 0.149 to 0.431. No unit was saturated for all 2,000 examples, so none was fully dead here, but a unit that is stays dead because its gradient is exactly zero. The hand-written BatchNorm's running mean converged to 4.825 and variance to 9.18 for data from N(5, 3^2) (momentum 0.1, 200 batches); in eval mode it normalises with those stored values, so the output does not depend on the batch.`,
 run:{cmd:`$ python lab.py init
expected initial loss for a uniform guess: -ln(1/27) = 3.2958
W2 ~ N(0,1), W1 ~ N(0,1)                       initial loss  33.0814   |h|>0.99:  61.6%   dead neurons: 0
W2 scaled to 0.01, W1 ~ N(0,1)                 initial loss   3.3354   |h|>0.99:  61.6%   dead neurons: 0
W2 scaled to 0.01, W1 Kaiming (5/3)/sqrt(30)   initial loss   3.3399   |h|>0.99:   9.9%   dead neurons: 0
W1 ~ N(0,1)    pre-activation std  5.42   mean tanh-gradient 0.149
W1 Kaiming     pre-activation std  1.66   mean tanh-gradient 0.431

after 200 train-mode batches of N(5, 3^2): running_mean[0] = 4.825, running_var[0] = 9.184
eval mode on one example (no batch statistics): output mean -0.022`}},

{title:`Derive the gradients by hand and check them with max_diff`,
 what:`Run a forward pass that keeps every intermediate (Linear, BatchNorm written as primitive steps, tanh, Linear, cross-entropy), then derive each gradient yourself with no .backward() and compare against autograd. Add a finite-difference check on one weight. Predict the formula and shape of dlogits and the size of the largest difference in float64.`,
 files:[{name:`cmds/backprop.py`,lang:`py`,code:`# Step 6: analytical gradients through cross-entropy, Linear, tanh and BatchNorm, checked against autograd.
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
print(f"\\nW1[3,5]: finite difference {num.item():+.8f}   analytical {dW1[3, 5].item():+.8f}   autograd {W1.grad[3, 5].item():+.8f}")`}],
 hood:`dlogits is softmax(logits) with 1 subtracted at the correct class, divided by the batch size 32: shape (32, 27). Every manual gradient matched autograd within 4.2e-17 (float64); torch.all(a == b) printed False for each because exact equality is too strict for floating point, which is why the comparison reports allclose and the maximum absolute difference. The finite difference on W1[3, 5] with eps = 1e-6 gave -0.00569688, the same eight digits as the analytical gradient and as autograd. Broadcasting shows up backwards: the bias b2 was added to every row in the forward pass, so its gradient is dlogits.sum(0). BatchNorm's backward is one expression with a (n - 1) correction because the variance used Bessel's correction.`,
 run:{cmd:`$ python lab.py backprop
logits    shape (32, 27)   exact: False approx: True  maxdiff: 3.47e-18
h         shape (32, 64)   exact: False approx: True  maxdiff: 5.20e-18
W2        shape (64, 27)   exact: False approx: True  maxdiff: 2.78e-17
b2        shape (27,)      exact: False approx: True  maxdiff: 5.20e-18
hpreact   shape (32, 64)   exact: False approx: True  maxdiff: 5.20e-18
bngain    shape (1, 64)    exact: False approx: True  maxdiff: 6.94e-18
bnbias    shape (1, 64)    exact: False approx: True  maxdiff: 1.39e-17
hprebn    shape (32, 64)   exact: False approx: True  maxdiff: 5.20e-18
W1        shape (30, 64)   exact: False approx: True  maxdiff: 4.16e-17
b1        shape (64,)      exact: False approx: True  maxdiff: 1.73e-17

W1[3,5]: finite difference -0.00569688   analytical -0.00569688   autograd -0.00569688`}},

{title:`Refactor into a hierarchical WaveNet-style model`,
 what:`Group consecutive characters with a FlattenConsecutive layer, stack three levels, and write BatchNorm for three-dimensional input. Then try the stock nn.BatchNorm1d on a (B, T, C) tensor. Predict the shape after each layer for a batch of 4, and the parameter count.`,
 files:[{name:`cmds/wavenet.py`,lang:`py`,code:`# Step 7: a hierarchical (WaveNet-style) model, and the BatchNorm1d channel-axis trap.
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
    print("\\nnn.BatchNorm1d(68) on (B, T, C) = (32, 4, 68):", str(e).splitlines()[0])
y = nn.BatchNorm1d(68)(x.transpose(1, 2)).transpose(1, 2)
print(f"after transpose to (B, C, T): output {tuple(y.shape)}, per-channel mean {y.mean((0, 1))[:3].tolist()}")
wrong = x.mean(0, keepdim=True)                           # statistics over the batch axis only
print(f"mean over dim 0 only: shape {tuple(wrong.shape)} = {wrong.shape[1]} separate means per time step; correct is (0, 1): shape {tuple(x.mean((0, 1), keepdim=True).shape)}")`}],
 hood:`Shapes: (4, 8) -> Embedding (4, 8, 10) -> FlattenConsecutive (4, 4, 20) -> Linear (4, 4, 68) -> ... -> (4, 2, 136) -> (4, 2, 68) -> (4, 136) -> (4, 68) -> logits (4, 27). The model has 22,397 parameters and reached train 2.1228 and dev 2.1380, slightly better than the flat MLP (2.17) with fewer parameters. The BatchNorm trap is printed at the end: nn.BatchNorm1d(68) on (32, 4, 68) fails with "running_mean should contain 4 elements not 68", because it reads dimension 1 as the channels. Reducing over dims (0, 1) gives 68 statistics; reducing over dim 0 only gives 4 x 68 = 272, one per time step, which silently changes what is normalised.`,
 run:{cmd:`$ python lab.py wavenet
parameters: 22397   receptive field: 8 characters in 3 levels of 2
input                        (4, 8)
Embedding                    (4, 8, 10)
FlattenConsecutive           (4, 4, 20)
Linear                       (4, 4, 68)
BatchNorm1dTC                (4, 4, 68)
Tanh                         (4, 4, 68)
FlattenConsecutive           (4, 2, 136)
Linear                       (4, 2, 68)
BatchNorm1dTC                (4, 2, 68)
Tanh                         (4, 2, 68)
FlattenConsecutive           (4, 136)
Linear                       (4, 68)
BatchNorm1dTC                (4, 68)
Tanh                         (4, 68)
Linear                       (4, 27)
     0 / 10000  loss 3.3149
  2500 / 10000  loss 2.3338
  5000 / 10000  loss 2.6805
  7500 / 10000  loss 1.9007
 10000 / 10000  loss 2.3449
train loss 2.1228   dev loss 2.1380

nn.BatchNorm1d(68) on (B, T, C) = (32, 4, 68): running_mean should contain 4 elements not 68
after transpose to (B, C, T): output (32, 4, 68), per-channel mean [-1.210719347000122e-08, 2.60770320892334e-08, 1.4901161193847656e-08]
mean over dim 0 only: shape (1, 4, 68) = 4 separate means per time step; correct is (0, 1): shape (1, 1, 68)`}},

{title:`Implement single-head and multi-head causal self-attention`,
 what:`Project x to keys, queries and values, compute scaled scores, apply a lower-triangular mask with masked_fill(-inf), softmax, and weight the values. Check causality by changing future tokens, then concatenate four heads. Predict the shapes and the variance of q @ k^T for head size 16, with and without scaling.`,
 files:[{name:`cmds/attention.py`,lang:`py`,code:`# Step 8: single-head and multi-head causal self-attention, and why the scores are scaled.
import torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(1337)
B, T, C, hs = 4, 8, 32, 16
x = torch.randn(B, T, C)
key, query, value = (nn.Linear(C, hs, bias=False) for _ in range(3))
k, q, v = key(x), query(x), value(x)
print(f"x {tuple(x.shape)}  k {tuple(k.shape)}  q {tuple(q.shape)}  v {tuple(v.shape)}")
wei = q @ k.transpose(-2, -1)                                  # (B, T, hs) @ (B, hs, T) -> (B, T, T)
print(f"wei {tuple(wei.shape)}")

# variance of the scores, with and without 1/sqrt(head_size), for unit-variance q and k
q1, k1 = torch.randn(B, T, hs), torch.randn(B, T, hs)
raw = q1 @ k1.transpose(-2, -1)
print(f"\\nunit-variance q, k with head_size {hs}:  var(q@k^T) = {raw.var().item():5.2f}   var(q@k^T / sqrt({hs})) = {(raw * hs ** -0.5).var().item():.2f}")
for name, s in [("unscaled", raw), ("scaled", raw * hs ** -0.5)]:
    p = F.softmax(s, dim=-1)
    print(f"  {name:9s} largest softmax weight per row, averaged: {p.max(-1).values.mean().item():.3f}   entropy {(-(p * p.log()).sum(-1)).mean().item():.3f} nats (uniform over {T}: {torch.log(torch.tensor(float(T))).item():.3f})")

tril = torch.tril(torch.ones(T, T))
w = (wei * hs ** -0.5).masked_fill(tril == 0, float('-inf'))
w = F.softmax(w, dim=-1)
out = w @ v
print(f"\\nmasked weights, batch 0 row 3: {[round(a, 3) for a in w[0, 3].tolist()]}   (sum {w[0, 3].sum().item():.3f})")
print(f"out {tuple(out.shape)}")

# causality: changing future tokens must not change earlier outputs
x2 = x.clone(); x2[:, 5:] = torch.randn(B, T - 5, C)
w2 = F.softmax((query(x2) @ key(x2).transpose(-2, -1) * hs ** -0.5).masked_fill(tril == 0, float('-inf')), dim=-1)
out2 = w2 @ value(x2)
print(f"max |out[:, :5] change| when tokens 5..7 are replaced: {(out2[:, :5] - out[:, :5]).abs().max().item():.1e}   (positions 5.. change by {(out2[:, 5:] - out[:, 5:]).abs().max().item():.2f})")

# multi-head: 4 heads of size 8 concatenated back to 32 channels
n_head = 4
heads = nn.ModuleList([nn.ModuleList([nn.Linear(C, C // n_head, bias=False) for _ in range(3)]) for _ in range(n_head)])
outs = []
for hk, hq, hv in heads:
    s = (hq(x) @ hk(x).transpose(-2, -1) * (C // n_head) ** -0.5).masked_fill(tril == 0, float('-inf'))
    outs.append(F.softmax(s, dim=-1) @ hv(x))
cat = torch.cat(outs, dim=-1)
print(f"\\n{n_head} heads of size {C // n_head}: each {tuple(outs[0].shape)}, concatenated {tuple(cat.shape)}, projected {tuple(nn.Linear(C, C)(cat).shape)}")
print(f"parameters: attention block {4 * C * C + C} (q,k,v and output projection), same as one head of size {C}")`},
  {name:`gpt.py (Head)`,lang:`py`,code:`class Head(nn.Module):
    def __init__(self, n_embd, head_size, block_size):
        super().__init__()
        self.key = nn.Linear(n_embd, head_size, bias=False)
        self.query = nn.Linear(n_embd, head_size, bias=False)
        self.value = nn.Linear(n_embd, head_size, bias=False)
        self.register_buffer('tril', torch.tril(torch.ones(block_size, block_size)))
    def forward(self, x):
        B, T, C = x.shape
        k, q, v = self.key(x), self.query(x), self.value(x)           # each (B, T, hs)
        wei = q @ k.transpose(-2, -1) * k.shape[-1] ** -0.5            # (B, T, T), scaled by 1/sqrt(hs)
        wei = wei.masked_fill(self.tril[:T, :T] == 0, float('-inf'))   # no looking ahead
        wei = F.softmax(wei, dim=-1)                                   # rows sum to 1
        return wei @ v                                                 # (B, T, hs)`}],
 hood:`k, q and v are (4, 8, 16) and the scores are (4, 8, 8). For unit-variance q and k of size 16 the unscaled scores had variance 17.5 and the scaled ones 1.09; softmax of the unscaled scores put on average 0.786 of the weight on the largest entry, the scaled ones 0.375. Row 3 of the masked weights is [0.323, 0.218, 0.244, 0.215, 0, 0, 0, 0] and sums to 1. Replacing tokens 5 to 7 changed outputs 0 to 4 by exactly 0.0 and positions 5 onward by 0.42, which is the causality test to keep. Four heads of size 8 concatenate back to (4, 8, 32); the whole attention block has 4,128 parameters, the same as one head of size 32, so extra heads cost nothing but change what the model can attend to.`,
 run:{cmd:`$ python lab.py attention
x (4, 8, 32)  k (4, 8, 16)  q (4, 8, 16)  v (4, 8, 16)
wei (4, 8, 8)

unit-variance q, k with head_size 16:  var(q@k^T) = 17.47   var(q@k^T / sqrt(16)) = 1.09
  unscaled  largest softmax weight per row, averaged: 0.786   entropy 0.629 nats (uniform over 8: 2.079)
  scaled    largest softmax weight per row, averaged: 0.375   entropy 1.704 nats (uniform over 8: 2.079)

masked weights, batch 0 row 3: [0.323, 0.218, 0.244, 0.215, 0.0, 0.0, 0.0, 0.0]   (sum 1.000)
out (4, 8, 16)
max |out[:, :5] change| when tokens 5..7 are replaced: 0.0e+00   (positions 5.. change by 0.42)

4 heads of size 8: each (4, 8, 8), concatenated (4, 8, 32), projected (4, 8, 32)
parameters: attention block 4128 (q,k,v and output projection), same as one head of size 32`}},

{title:`Assemble the full GPT and train it on TinyShakespeare`,
 what:`Combine token and position embeddings, pre-norm transformer blocks, a final LayerNorm and a linear head, and train a 4-layer, 4-head model on the 1.1 MB TinyShakespeare text with AdamW, warm-up, cosine decay and gradient clipping, tracking train and validation loss. Predict the initial loss, the parameter count, and the KV-cache size of one 64-token sequence in fp32.`,
 files:[{name:`gpt.py (blocks and model)`,lang:`py`,code:`class MultiHead(nn.Module):
    def __init__(self, n_embd, n_head, block_size):
        super().__init__()
        self.heads = nn.ModuleList(Head(n_embd, n_embd // n_head, block_size) for _ in range(n_head))
        self.proj = nn.Linear(n_embd, n_embd)
    def forward(self, x):
        return self.proj(torch.cat([h(x) for h in self.heads], dim=-1))   # concatenate heads, then project


class Block(nn.Module):
    def __init__(self, n_embd, n_head, block_size):
        super().__init__()
        self.sa = MultiHead(n_embd, n_head, block_size)
        self.ffwd = nn.Sequential(nn.Linear(n_embd, 4 * n_embd), nn.GELU(), nn.Linear(4 * n_embd, n_embd))
        self.ln1, self.ln2 = nn.LayerNorm(n_embd), nn.LayerNorm(n_embd)
    def forward(self, x):
        x = x + self.sa(self.ln1(x))                                   # pre-norm residual highway
        return x + self.ffwd(self.ln2(x))


class GPT(nn.Module):
    def __init__(self, vocab, block_size, n_embd, n_head, n_layer):
        super().__init__()
        self.block_size = block_size
        self.tok = nn.Embedding(vocab, n_embd)
        self.pos = nn.Embedding(block_size, n_embd)
        self.blocks = nn.Sequential(*[Block(n_embd, n_head, block_size) for _ in range(n_layer)])
        self.ln_f = nn.LayerNorm(n_embd)
        self.head = nn.Linear(n_embd, vocab)
        self.apply(self._init)
    def _init(self, m):
        if isinstance(m, (nn.Linear, nn.Embedding)):
            nn.init.normal_(m.weight, mean=0.0, std=0.02)
            if isinstance(m, nn.Linear) and m.bias is not None:
                nn.init.zeros_(m.bias)
    def forward(self, idx, targets=None):
        B, T = idx.shape
        x = self.tok(idx) + self.pos(torch.arange(T))                  # (B, T, C)
        x = self.ln_f(self.blocks(x))
        logits = self.head(x)                                          # (B, T, vocab)
        loss = None if targets is None else F.cross_entropy(logits.view(B * T, -1), targets.view(B * T))
        return logits, loss
    @torch.no_grad()
    def generate(self, idx, n):
        for _ in range(n):
            logits, _ = self(idx[:, -self.block_size:])
            idx = torch.cat([idx, torch.multinomial(F.softmax(logits[:, -1, :], dim=-1), 1)], dim=1)
        return idx`},
  {name:`cmds/gpt.py`,lang:`py`,code:`# Step 9: assemble a small GPT and train it on TinyShakespeare, tracking train and validation loss.
import math, time, torch
from gpt import GPT
torch.manual_seed(1337)
text = open('data/input.txt').read()
chars = sorted(set(text)); V = len(chars)
stoi = {c: i for i, c in enumerate(chars)}; itos = {i: c for c, i in stoi.items()}
data = torch.tensor([stoi[c] for c in text])
n = int(0.9 * len(data)); train, val = data[:n], data[n:]
print(f"{len(text):,} characters, vocabulary {V}, train {len(train):,} / val {len(val):,}")
block, batch = 64, 32
def get_batch(split):
    d = train if split == 'train' else val
    ix = torch.randint(len(d) - block, (batch,))
    return torch.stack([d[i:i + block] for i in ix]), torch.stack([d[i + 1:i + block + 1] for i in ix])
model = GPT(V, block, n_embd=64, n_head=4, n_layer=4)
print(f"parameters: {sum(p.numel() for p in model.parameters()):,}")
xb, yb = get_batch('train')
logits, loss = model(xb, yb)
print(f"xb {tuple(xb.shape)}  logits {tuple(logits.shape)}  initial loss {loss.item():.4f}  (-ln(1/{V}) = {math.log(V):.4f})")
@torch.no_grad()
def estimate(split, iters=50):
    model.eval(); ls = []
    for _ in range(iters):
        x, y = get_batch(split); ls.append(model(x, y)[1].item())
    model.train(); return sum(ls) / len(ls)
steps, lr_max, lr_min, warm = 1500, 3e-3, 3e-4, 100
opt = torch.optim.AdamW(model.parameters(), lr=lr_max, weight_decay=0.01)
t0 = time.time()
for it in range(steps + 1):
    lr = lr_max * (it + 1) / warm if it < warm else lr_min + 0.5 * (lr_max - lr_min) * (1 + math.cos(math.pi * (it - warm) / (steps - warm)))
    for g in opt.param_groups: g['lr'] = lr
    if it % 250 == 0:
        print(f"step {it:5d}  train {estimate('train'):.4f}  val {estimate('val'):.4f}  lr {lr:.5f}")
    xb, yb = get_batch('train')
    _, loss = model(xb, yb)
    opt.zero_grad(set_to_none=True)
    loss.backward()
    norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
print(f"trained {steps} steps in {time.time() - t0:.0f} s, last gradient norm before clipping {norm.item():.2f}")
out = model.generate(torch.zeros((1, 1), dtype=torch.long), 240)[0].tolist()
print('sample:\\n' + ''.join(itos[i] for i in out))`}],
 hood:`Initial loss was 4.1721 against -ln(1/65) = 4.1744, as it should be with 0.02-std initialisation. The model has 211,777 parameters. Training took 26 s on CPU: validation loss fell 4.17 -> 2.34 -> 1.99 -> 1.92 -> 1.88 -> 1.84, with training loss ending at 1.67; the growing gap (0.17) is mild over-fitting on a 1 MB text. The samples have the shapes of the play (speaker names in capitals, line breaks) but are not meaningful: 1,500 steps of a 0.2M-parameter model. The per-sequence KV cache would be 2 x 4 layers x 64 channels x 64 tokens x 4 bytes = 131,072 bytes, which is why serving cost scales with context length and batch size, not just parameters.`,
 run:{cmd:`$ python lab.py gpt
1,115,394 characters, vocabulary 65, train 1,003,854 / val 111,540
parameters: 211,777
xb (32, 64)  logits (32, 64, 65)  initial loss 4.1721  (-ln(1/65) = 4.1744)
step     0  train 4.1742  val 4.1717  lr 0.00003
step   250  train 2.3171  val 2.3429  lr 0.00292
step   500  train 2.0568  val 2.1109  lr 0.00249
step   750  train 1.8926  val 1.9872  lr 0.00180
step  1000  train 1.7865  val 1.9184  lr 0.00106
step  1250  train 1.7132  val 1.8790  lr 0.00051
step  1500  train 1.6726  val 1.8383  lr 0.00030
trained 1500 steps in 26 s, last gradient norm before clipping 1.27
sample:

Sen earth, let do mercy from be pestryerenget.
Come?

GLOUCESTER:
Ayy.

MARTIONTANTEZABURET!
As no concurence for you
As lie it to close: bid us, in think I tell,
You made these is'd, cous Rome, tho, and I to that
trim! I must him the so, c`}},

{title:`Implement a UTF-8 BPE tokenizer and verify the round trip`,
 what:`Train byte-level BPE with a GPT-2-style splitting regex on part of TinyShakespeare, then encode, decode and test decode(encode(text)) == text on awkward strings. Predict the UTF-8 byte length of "héllo 👋" and what the round trip must return.`,
 files:[{name:`minbpe.py`,lang:`py`,code:`"""A byte-level BPE tokenizer in the spirit of Karpathy's minbpe, written for this lab."""
import regex as re
from collections import Counter

GPT2_PATTERN = r"""'(?:[sdmt]|ll|ve|re)| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)|\\s+"""


def get_stats(ids, counts=None, weight=1):
    counts = {} if counts is None else counts
    for pair in zip(ids, ids[1:]):
        counts[pair] = counts.get(pair, 0) + weight
    return counts


def merge(ids, pair, idx):
    out, i = [], 0
    while i < len(ids):
        if i < len(ids) - 1 and ids[i] == pair[0] and ids[i + 1] == pair[1]:
            out.append(idx); i += 2
        else:
            out.append(ids[i]); i += 1
    return out


class Tokenizer:
    def __init__(self, pattern=GPT2_PATTERN):
        self.pattern = re.compile(pattern) if pattern else None
        self.merges = {}                                        # (int, int) -> new token id
        self.vocab = {i: bytes([i]) for i in range(256)}        # token id -> bytes

    def _chunks(self, text):
        return self.pattern.findall(text) if self.pattern else [text]

    def train(self, text, vocab_size):
        counts = Counter(self._chunks(text))                    # identical chunks are merged once, with a weight
        words = {c: list(c.encode('utf-8')) for c in counts}
        for idx in range(256, vocab_size):
            stats = {}
            for c, ids in words.items():
                get_stats(ids, stats, counts[c])
            if not stats:
                break
            pair = max(stats, key=stats.get)
            self.merges[pair] = idx
            self.vocab[idx] = self.vocab[pair[0]] + self.vocab[pair[1]]
            for c in words:
                words[c] = merge(words[c], pair, idx)

    def _encode_chunk(self, b):
        ids = list(b)
        while len(ids) >= 2:
            stats = get_stats(ids)
            pair = min(stats, key=lambda p: self.merges.get(p, float('inf')))   # earliest-learned merge first
            if pair not in self.merges:
                break
            ids = merge(ids, pair, self.merges[pair])
        return ids

    def encode(self, text):
        ids = []
        for c in self._chunks(text):
            ids.extend(self._encode_chunk(c.encode('utf-8')))
        return ids

    def decode(self, ids):
        return b''.join(self.vocab[i] for i in ids).decode('utf-8', errors='replace')`},
  {name:`cmds/bpe.py`,lang:`py`,code:`# Step 10: a byte-level BPE tokenizer from scratch, with a round-trip check.
from minbpe import Tokenizer
text = open('data/input.txt').read()
train_text, held = text[:300_000], text[300_000:360_000]
print(f"'héllo 👋' in UTF-8: {list('héllo 👋'.encode('utf-8'))}  ({len('héllo 👋')} characters, {len('héllo 👋'.encode('utf-8'))} bytes)")

tok = Tokenizer()
tok.train(train_text, vocab_size=256 + 200)
print(f"learned {len(tok.merges)} merges; vocabulary {len(tok.vocab)}")
for (a, b), idx in list(tok.merges.items())[:6]:
    print(f"  merge {idx}: {tok.vocab[a]!r} + {tok.vocab[b]!r} -> {tok.vocab[idx]!r}")
for (a, b), idx in list(tok.merges.items())[-2:]:
    print(f"  merge {idx}: {tok.vocab[a]!r} + {tok.vocab[b]!r} -> {tok.vocab[idx]!r}")

ids = tok.encode(held)
print(f"\\nheld-out text: {len(held.encode('utf-8')):,} bytes -> {len(ids):,} tokens, compression {len(held.encode('utf-8')) / len(ids):.2f}x")
for s in ["hello world", "héllo 👋 안녕", "the king the kingdom", "    indented    code", ""]:
    e = tok.encode(s)
    assert tok.decode(e) == s, s
    print(f"decode(encode({s!r})) == text: True   {len(e)} tokens {e if len(e) <= 14 else str(e[:14]) + '...'}")
assert tok.decode(tok.encode(held)) == held
print(f"round trip on all {len(held):,} held-out characters: True")

print("\\nwhy tokenization causes surprises:")
for s in ["king", " king", "king ", "kings", "12345", "1234567", "12 345"]:
    e = tok.encode(s)
    print(f"  {s!r:11s} -> {[tok.vocab[i].decode('utf-8', errors='replace') for i in e]}")`}],
 hood:`"héllo 👋" is 7 characters and 11 bytes (é is 2 bytes, the emoji 4). Starting from the 256 byte values, 200 merges were learned from 300,000 characters; the first ones are space-letter pairs such as " t", "he", "ou", because the splitting pattern keeps a leading space attached to the following word. Held-out text of 60,000 bytes became 32,877 tokens (1.82x compression), and every round trip held, including emoji and Hangul, since the base alphabet is bytes. Tokenization shows its edges in the last lines: "king" and " king" are different token sequences (a leading space is part of the token), a trailing space is its own token, and the digits of 1234567 are 7 separate tokens here, while a real vocabulary would chunk numbers arbitrarily, which is one reason arithmetic is hard for language models.`,
 run:{cmd:`$ python lab.py bpe
'héllo 👋' in UTF-8: [104, 195, 169, 108, 108, 111, 32, 240, 159, 145, 139]  (7 characters, 11 bytes)
learned 200 merges; vocabulary 456
  merge 256: b' ' + b't' -> b' t'
  merge 257: b'h' + b'e' -> b'he'
  merge 258: b'o' + b'u' -> b'ou'
  merge 259: b' ' + b'a' -> b' a'
  merge 260: b' ' + b's' -> b' s'
  merge 261: b' ' + b'w' -> b' w'
  merge 454: b' the' + b'e' -> b' thee'
  merge 455: b' k' + b'n' -> b' kn'

held-out text: 60,000 bytes -> 32,877 tokens, compression 1.82x
decode(encode('hello world')) == text: True   6 tokens [257, 273, 111, 261, 269, 313]
decode(encode('héllo 👋 안녕')) == text: True   17 tokens [104, 195, 169, 273, 111, 32, 240, 159, 145, 139, 32, 236, 149, 136]...
decode(encode('the king the kingdom')) == text: True   9 tokens [116, 257, 362, 302, 266, 362, 302, 100, 299]
decode(encode('    indented    code')) == text: True   13 tokens [32, 32, 32, 308, 100, 352, 314, 32, 32, 32, 278, 327, 101]
decode(encode('')) == text: True   0 tokens []
round trip on all 60,000 held-out characters: True

why tokenization causes surprises:
  'king'      -> ['k', 'ing']
  ' king'     -> [' k', 'ing']
  'king '     -> ['k', 'ing', ' ']
  'kings'     -> ['k', 'ing', 's']
  '12345'     -> ['1', '2', '3', '4', '5']
  '1234567'   -> ['1', '2', '3', '4', '5', '6', '7']
  '12 345'    -> ['1', '2', ' ', '3', '4', '5']`}},

{title:`Give attention a sense of order, regularise with dropout and schedule the learning rate`,
 what:`Shuffle the tokens of a self-attention layer with and without sinusoidal position encodings, measure how position similarity falls with distance, train a wide MLP on 20 noisy points with and without dropout over five seeds, and print a warm-up plus cosine learning-rate schedule. Predict whether attention alone notices a shuffle and whether dropout lowers held-out loss.`,
 files:[{name:`cmds/position.py`,lang:`py`,code:`import math, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(0)
print("== self-attention alone ignores order: shuffle the tokens, the outputs shuffle the same way")
T, C = 6, 8
Wq, Wk, Wv = [torch.randn(C, C) / math.sqrt(C) for _ in range(3)]
def attn(x):
    q, k, v = x @ Wq, x @ Wk, x @ Wv; w = F.softmax(q @ k.T / math.sqrt(C), dim=-1); return w @ v
x = torch.randn(T, C); perm = torch.randperm(T)
print("permutation:", perm.tolist(), "| max |attn(x[perm]) - attn(x)[perm]| =", f"{(attn(x[perm]) - attn(x)[perm]).abs().max().item():.2e}", "(zero up to float error: no sense of position)")
def sinusoidal(T, C):
    pos = torch.arange(T).unsqueeze(1); i = torch.arange(0, C, 2); div = torch.exp(-math.log(10000.0) * i / C)
    pe = torch.zeros(T, C); pe[:, 0::2] = torch.sin(pos * div); pe[:, 1::2] = torch.cos(pos * div); return pe
pe = sinusoidal(T, C)
print("with sinusoidal positions added to the slots: max |attn(x[perm] + pe) - attn(x + pe)[perm]| =", f"{(attn(x[perm] + pe) - attn(x + pe)[perm]).abs().max().item():.3f}", "(a different order now gives different outputs)")
print("== sinusoidal encodings: similarity falls with distance")
P = sinusoidal(64, 32); sims = [float(P[0] @ P[d] / (P[0].norm() * P[d].norm())) for d in (0, 1, 2, 4, 8, 16, 32)]
print("cosine(position 0, position d) for d = 0,1,2,4,8,16,32:", [round(s, 3) for s in sims])
print("== dropout: a wide MLP on 20 noisy points, mean over 5 seeds (train and held-out loss)")
g = torch.Generator().manual_seed(1)
def data(n): x = torch.rand(n, 1, generator=g) * 6 - 3; return x, torch.sin(x) + 0.3 * torch.randn(n, 1, generator=g)
xtr, ytr = data(20); xte, yte = data(2000)
for p in (0.0, 0.3):
    trs, tes = [], []
    for seed in range(5):
        torch.manual_seed(seed); net = nn.Sequential(nn.Linear(1, 256), nn.ReLU(), nn.Dropout(p), nn.Linear(256, 256), nn.ReLU(), nn.Dropout(p), nn.Linear(256, 1)); opt = torch.optim.Adam(net.parameters(), 3e-3)
        for step in range(2000):
            net.train(); loss = F.mse_loss(net(xtr), ytr); opt.zero_grad(); loss.backward(); opt.step()
        net.eval()
        with torch.no_grad(): trs.append(F.mse_loss(net(xtr), ytr).item()); tes.append(F.mse_loss(net(xte), yte).item())
    print(f"  dropout {p}: train loss {sum(trs) / 5:.3f} | held-out loss {sum(tes) / 5:.3f} (the noise floor is 0.09)")
net.train(); a = net(xtr[:1]); b = net(xtr[:1]); net.eval(); c = net(xtr[:1]); d = net(xtr[:1])
print("  in train mode two forward passes differ:", bool((a != b).any()), "| in eval mode they match:", bool((c == d).all()))
print("== learning-rate schedule: linear warm-up, then cosine decay (peak 6e-4, 100 warm-up steps, 1000 total)")
def lr_at(s, peak=6e-4, warm=100, total=1000, floor=6e-5):
    if s < warm: return peak * (s + 1) / warm
    r = (s - warm) / (total - warm); return floor + 0.5 * (1 + math.cos(math.pi * r)) * (peak - floor)
print({s: round(lr_at(s) * 1e4, 3) for s in (0, 49, 99, 100, 300, 550, 800, 999)}, "(values in units of 1e-4)")`}],
 hood:`Shuffling the tokens changed the outputs only by float error (1.19e-07: the outputs just shuffle with the tokens), so attention alone has no sense of order; adding position encodings to the slots gave a difference of 0.421 for the same shuffle. The cosine between position 0 and position d fell from 1.0 to 0.957, 0.858, 0.729, 0.658 and 0.495 at d = 1, 2, 4, 8 and 16 (and rose to 0.602 at d = 32, because sinusoids are periodic). Over five seeds the 20-point MLP reached train loss 0.003 and held-out loss 0.189 without dropout, and 0.033 and 0.156 with dropout 0.3 (the noise floor is 0.09); in train mode two forward passes differ and in eval mode they match. The schedule rose linearly to 6e-4 at step 99, then decayed by a cosine to 6e-5 at the end.`,
 run:{cmd:`$ python lab.py position
== self-attention alone ignores order: shuffle the tokens, the outputs shuffle the same way
permutation: [4, 1, 0, 2, 5, 3] | max |attn(x[perm]) - attn(x)[perm]| = 1.19e-07 (zero up to float error: no sense of position)
with sinusoidal positions added to the slots: max |attn(x[perm] + pe) - attn(x + pe)[perm]| = 0.421 (a different order now gives different outputs)
== sinusoidal encodings: similarity falls with distance
cosine(position 0, position d) for d = 0,1,2,4,8,16,32: [1.0, 0.957, 0.858, 0.729, 0.658, 0.495, 0.602]
== dropout: a wide MLP on 20 noisy points, mean over 5 seeds (train and held-out loss)
  dropout 0.0: train loss 0.003 | held-out loss 0.189 (the noise floor is 0.09)
  dropout 0.3: train loss 0.033 | held-out loss 0.156 (the noise floor is 0.09)
  in train mode two forward passes differ: True | in eval mode they match: True
== learning-rate schedule: linear warm-up, then cosine decay (peak 6e-4, 100 warm-up steps, 1000 total)
{0: 0.06, 49: 3.0, 99: 6.0, 100: 6.0, 300: 5.368, 550: 3.3, 800: 1.232, 999: 0.6} (values in units of 1e-4)`}}
];
