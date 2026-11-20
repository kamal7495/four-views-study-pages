# Step 8: single-head and multi-head causal self-attention, and why the scores are scaled.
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
print(f"\nunit-variance q, k with head_size {hs}:  var(q@k^T) = {raw.var().item():5.2f}   var(q@k^T / sqrt({hs})) = {(raw * hs ** -0.5).var().item():.2f}")
for name, s in [("unscaled", raw), ("scaled", raw * hs ** -0.5)]:
    p = F.softmax(s, dim=-1)
    print(f"  {name:9s} largest softmax weight per row, averaged: {p.max(-1).values.mean().item():.3f}   entropy {(-(p * p.log()).sum(-1)).mean().item():.3f} nats (uniform over {T}: {torch.log(torch.tensor(float(T))).item():.3f})")

tril = torch.tril(torch.ones(T, T))
w = (wei * hs ** -0.5).masked_fill(tril == 0, float('-inf'))
w = F.softmax(w, dim=-1)
out = w @ v
print(f"\nmasked weights, batch 0 row 3: {[round(a, 3) for a in w[0, 3].tolist()]}   (sum {w[0, 3].sum().item():.3f})")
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
print(f"\n{n_head} heads of size {C // n_head}: each {tuple(outs[0].shape)}, concatenated {tuple(cat.shape)}, projected {tuple(nn.Linear(C, C)(cat).shape)}")
print(f"parameters: attention block {4 * C * C + C} (q,k,v and output projection), same as one head of size {C}")
