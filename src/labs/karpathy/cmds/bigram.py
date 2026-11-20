# Step 3: a bigram language model, first by counting, then as a one-layer network.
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
print(f"\nxs {tuple(xs.shape)}  one-hot {tuple(F.one_hot(xs, 27).shape)}  W {tuple(W.shape)}")
for k in range(101):
    xenc = F.one_hot(xs, num_classes=27).float()
    logits = xenc @ W                         # (N, 27) log-counts
    probs = logits.exp() / logits.exp().sum(1, keepdim=True)   # softmax
    loss = -probs[torch.arange(len(ys)), ys].log().mean() + 0.01 * (W ** 2).mean()
    if k % 20 == 0:
        print(f"step {k:3d}  loss {loss.item():.4f}")
    W.grad = None
    loss.backward()
    W.data += -50 * W.grad
