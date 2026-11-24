import os, sys, math, time, json, random, re
import torch, torch.nn as nn
from torch.nn import functional as F
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "karpathy"))
from gpt import GPT
torch.set_num_threads(4)
TEXT = open(os.path.join(HERE, "..", "karpathy", "data", "input.txt")).read()
CHARS = sorted(set(TEXT)); V = len(CHARS); STOI = {c: i for i, c in enumerate(CHARS)}; ITOS = {i: c for c, i in STOI.items()}
BLOCK, BATCH = 64, 32
def enc(s): return [STOI[c] for c in s]
def dec(ids): return "".join(ITOS[i] for i in ids)
DATA = torch.tensor(enc(TEXT)); NTR = int(0.9 * len(DATA)); TRAIN, VAL = DATA[:NTR], DATA[NTR:]
def new_model(): return GPT(V, BLOCK, n_embd=64, n_head=4, n_layer=4)
def nparams(m, trainable=False): return sum(p.numel() for p in m.parameters() if (p.requires_grad or not trainable))

# ---- pretraining (cached) ----
CKPT = os.path.join(HERE, "ckpt", "base.pt")
def pretrain(steps=1500):
    torch.manual_seed(1337); m = new_model(); lr_max, lr_min, warm = 3e-3, 3e-4, 100
    opt = torch.optim.AdamW(m.parameters(), lr=lr_max, weight_decay=0.01); t0 = time.time()
    for it in range(steps + 1):
        lr = lr_max * (it + 1) / warm if it < warm else lr_min + 0.5 * (lr_max - lr_min) * (1 + math.cos(math.pi * (it - warm) / (steps - warm)))
        for g in opt.param_groups: g["lr"] = lr
        ix = torch.randint(len(TRAIN) - BLOCK, (BATCH,)); x = torch.stack([TRAIN[i:i + BLOCK] for i in ix]); y = torch.stack([TRAIN[i + 1:i + BLOCK + 1] for i in ix])
        _, loss = m(x, y); opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    torch.save(m.state_dict(), CKPT); return m, time.time() - t0
def load_base():
    m = new_model()
    if not os.path.exists(CKPT): pretrain()
    m.load_state_dict(torch.load(CKPT)); return m

# ---- fixed evaluation batches of the original (Shakespeare) task: used to measure forgetting ----
_g = torch.Generator().manual_seed(2024)
_IX = torch.randint(len(VAL) - BLOCK, (40, BATCH), generator=_g)
@torch.no_grad()
def shakes_val(m):
    m.eval(); ls = []
    for ix in _IX:
        x = torch.stack([VAL[i:i + BLOCK] for i in ix]); y = torch.stack([VAL[i + 1:i + BLOCK + 1] for i in ix]); ls.append(m(x, y)[1].item())
    m.train(); return sum(ls) / len(ls)

# ---- the fine-tuning tasks: a prompt format the base model has never seen ----
WORDS = sorted(set(re.findall(r"\b[a-z]{3,8}\b", TEXT)))
_r = random.Random(0); _r.shuffle(WORDS)
TEST_WORDS, TRAIN_WORDS = WORDS[:300], WORDS[300:]
def rot13(w): return "".join(chr((ord(c) - 97 + 13) % 26 + 97) for c in w)
TASKS = {"up": (lambda w: w.upper()), "rot": rot13}
def prompt(task, w): return f"{task}: {w}\n"
def answer(task, w): return TASKS[task](w) + "\n"
def make_stream(task, words, seed=0, noise=0.0):
    """Concatenated examples and a mask that is 1 on answer characters (and the newline that ends them)."""
    r = random.Random(seed); ids, mask = [], []
    for w in words:
        a = answer(task, w)
        if noise and r.random() < noise:                 # label noise: a wrong answer for a random word of the same length
            w2 = r.choice([x for x in TRAIN_WORDS if len(x) == len(w)]); a = answer(task, w2)
        p = prompt(task, w); ids += enc(p + a); mask += [0] * len(p) + [1] * len(a)
    return torch.tensor(ids), torch.tensor(mask)
def batch_from(stream, mask, g):
    ix = torch.randint(len(stream) - BLOCK - 1, (BATCH,), generator=g)
    x = torch.stack([stream[i:i + BLOCK] for i in ix]); y = torch.stack([stream[i + 1:i + BLOCK + 1] for i in ix]); mk = torch.stack([mask[i + 1:i + BLOCK + 1] for i in ix])
    return x, y, mk.float()
def finetune(m, params, stream, mask, steps=300, lr=3e-4, masked=True, seed=0, warm=20, replay=0.0):
    g = torch.Generator().manual_seed(seed); opt = torch.optim.AdamW([p for p in params], lr=lr, weight_decay=0.0); losses = []
    for it in range(steps):
        for gr in opt.param_groups: gr["lr"] = lr * min(1.0, (it + 1) / warm)
        x, y, mk = batch_from(stream, mask, g)
        if replay:                                   # replace part of the batch with ordinary Shakespeare windows (loss on every token)
            k = int(BATCH * replay); ix = torch.randint(len(TRAIN) - BLOCK - 1, (k,), generator=g)
            x[:k] = torch.stack([TRAIN[i:i + BLOCK] for i in ix]); y[:k] = torch.stack([TRAIN[i + 1:i + BLOCK + 1] for i in ix]); mk[:k] = 1.0
        logits, _ = m(x)
        ce = F.cross_entropy(logits.view(-1, V), y.view(-1), reduction="none"); w = mk.view(-1) if masked else torch.ones_like(ce)
        loss = (ce * w).sum() / w.sum(); opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(params, 1.0); opt.step(); losses.append(loss.item())
    return losses
@torch.no_grad()
def generate(m, text, n):
    m.eval(); idx = torch.tensor([enc(text)])
    for _ in range(n):
        logits, _ = m(idx[:, -BLOCK:]); idx = torch.cat([idx, logits[:, -1, :].argmax(-1, keepdim=True)], 1)
    m.train(); return dec(idx[0].tolist())[len(text):]
def exact_match(m, task, words):
    ok = 0
    for w in words:
        out = generate(m, prompt(task, w), len(w) + 1)
        ok += out == answer(task, w)
    return ok, len(words)
def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - h, c + h
def pct(k, n): return "%d/%d = %.1f%%" % (k, n, 100 * k / n)

# ---- 4-bit blockwise quantisation (simplified: uniform levels with a per-block absmax scale, not NF4) ----
def quantize4(w, block=64):
    flat = w.reshape(-1); pad = (-len(flat)) % block; fp = F.pad(flat, (0, pad)).view(-1, block)
    scale = (fp.abs().amax(1, keepdim=True) / 7).clamp_min(1e-12); q = torch.round(fp / scale).clamp(-8, 7).to(torch.int8)
    return q, scale.half(), w.shape, pad
def dequantize4(q, scale, shape, pad):
    flat = (q.float() * scale.float()).reshape(-1); flat = flat[:len(flat) - pad] if pad else flat
    return flat.view(shape)
class QuantLinear(nn.Module):
    def __init__(self, lin, block=64):
        super().__init__(); self.in_features, self.out_features = lin.in_features, lin.out_features
        self.q, self.scale, self.shape, self.pad = quantize4(lin.weight.data, block)
        self.bias = None if lin.bias is None else nn.Parameter(lin.bias.data.clone(), requires_grad=False)
        self.nbytes = self.q.numel() // 2 + self.scale.numel() * 2          # 4 bits per weight when packed, plus fp16 scales
    @property
    def weight(self): return dequantize4(self.q, self.scale, self.shape, self.pad)
    def forward(self, x): return F.linear(x, self.weight, self.bias)
def quantize_model(m, block=64):
    err, nb, fb = [], 0, 0
    for parent in list(m.modules()):
        for cn, child in list(parent.named_children()):
            if isinstance(child, nn.Linear) and cn != "head" and not isinstance(parent, LoRALinear):
                ql = QuantLinear(child, block); err.append(((ql.weight - child.weight.data).norm() / child.weight.data.norm()).item()); nb += ql.nbytes; fb += child.weight.numel() * 4
                setattr(parent, cn, ql)
    return err, nb, fb
LINEARS = (nn.Linear, QuantLinear)

# ---- LoRA ----
class LoRALinear(nn.Module):
    def __init__(self, base, r, alpha):
        super().__init__(); self.base, self.r, self.scale = base, r, alpha / r
        self.A = nn.Parameter(torch.empty(r, base.in_features)); nn.init.kaiming_uniform_(self.A, a=math.sqrt(5))
        self.B = nn.Parameter(torch.zeros(base.out_features, r))
    def forward(self, x): return self.base(x) + (x @ self.A.t() @ self.B.t()) * self.scale
    def merged(self):
        lin = nn.Linear(self.base.in_features, self.base.out_features, bias=self.base.bias is not None)
        lin.weight.data = self.base.weight.data + self.scale * (self.B.data @ self.A.data)
        if self.base.bias is not None: lin.bias.data = self.base.bias.data.clone()
        return lin
TARGETS = {"qv": ("query", "value"), "all": ("query", "key", "value", "proj", "0", "2")}
def add_lora(m, r=4, alpha=None, targets="qv"):
    alpha = alpha or 2 * r; names = TARGETS[targets]
    for p in m.parameters(): p.requires_grad_(False)
    for parent in list(m.modules()):
        for cn, child in list(parent.named_children()):
            if isinstance(child, LINEARS) and cn in names and not isinstance(parent, LoRALinear) and not (cn in ("0", "2") and not isinstance(parent, nn.Sequential)):
                setattr(parent, cn, LoRALinear(child, r, alpha))
    return [p for p in m.parameters() if p.requires_grad]
def merge_lora(m):
    for parent in list(m.modules()):
        for cn, child in list(parent.named_children()):
            if isinstance(child, LoRALinear): setattr(parent, cn, child.merged())
    for p in m.parameters(): p.requires_grad_(True)
    return m
def lora_state(m): return {k: v.clone() for k, v in m.state_dict().items() if k.endswith(".A") or k.endswith(".B")}
def save_results(name, d): json.dump(d, open(os.path.join(HERE, "out", name + ".json"), "w"), indent=1)
def load_results(name): return json.load(open(os.path.join(HERE, "out", name + ".json")))
