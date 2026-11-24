import math, torch, torch.nn as nn, torch.nn.functional as F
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
print({s: round(lr_at(s) * 1e4, 3) for s in (0, 49, 99, 100, 300, 550, 800, 999)}, "(values in units of 1e-4)")
