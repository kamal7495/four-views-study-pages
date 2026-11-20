# Step 4: Bengio et al. (2003), a character-level MLP with an embedding table.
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
print()
