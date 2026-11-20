# Step 9: assemble a small GPT and train it on TinyShakespeare, tracking train and validation loss.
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
print('sample:\n' + ''.join(itos[i] for i in out))
