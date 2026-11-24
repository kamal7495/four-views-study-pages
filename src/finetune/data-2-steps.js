/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Pretrain a small base model and show that it cannot follow the task`,
 what:`Train (or load from cache) a 211,777-parameter character-level GPT on TinyShakespeare for 1,500 steps, then define two tasks in a prompt format it has never seen: "up: word" must answer in capitals and "rot: word" with ROT13. Held-out test words are kept out of every training set. Predict the base model's exact-match score on each task before you run it.`,
 files:[{name:`common.py (pretraining, tasks and exact match)`,lang:`py`,code:`# ---- pretraining (cached) ----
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
...
# ---- the fine-tuning tasks: a prompt format the base model has never seen ----
WORDS = sorted(set(re.findall(r"\\b[a-z]{3,8}\\b", TEXT)))
_r = random.Random(0); _r.shuffle(WORDS)
TEST_WORDS, TRAIN_WORDS = WORDS[:300], WORDS[300:]
def rot13(w): return "".join(chr((ord(c) - 97 + 13) % 26 + 97) for c in w)
TASKS = {"up": (lambda w: w.upper()), "rot": rot13}
def prompt(task, w): return f"{task}: {w}\\n"
def answer(task, w): return TASKS[task](w) + "\\n"
def make_stream(task, words, seed=0, noise=0.0):
    """Concatenated examples and a mask that is 1 on answer characters (and the newline that ends them)."""
    r = random.Random(seed); ids, mask = [], []
    for w in words:
        a = answer(task, w)
        if noise and r.random() < noise:                 # label noise: a wrong answer for a random word of the same length
            w2 = r.choice([x for x in TRAIN_WORDS if len(x) == len(w)]); a = answer(task, w2)
        p = prompt(task, w); ids += enc(p + a); mask += [0] * len(p) + [1] * len(a)
    return torch.tensor(ids), torch.tensor(mask)`},
  {name:`cmds/base.py`,lang:`py`,code:`import time
from common import *
if not os.path.exists(CKPT):
    m, secs = pretrain(); print("pretrained the base model for 1500 steps in %.0f s and cached it" % secs)
m = load_base()
print("base model: %s parameters, character vocabulary %d, trained on TinyShakespeare (%s characters)" % (format(nparams(m), ","), V, format(len(TEXT), ",")))
v = shakes_val(m); print("validation loss on held-out Shakespeare windows: %.3f nats per character (uniform guessing would be %.3f)" % (v, math.log(V)))
print("task words: %d training words, %d held-out test words (never trained on)" % (len(TRAIN_WORDS), len(TEST_WORDS)))
print()
for task in ("up", "rot"):
    print("task '%s' example: %r -> %r" % (task, prompt(task, "sweet"), answer(task, "sweet")))
print()
for task in ("up", "rot"):
    ok, n = exact_match(m, task, TEST_WORDS); print("base model, task '%s', exact match on %d held-out words: %s" % (task, n, pct(ok, n)))
print("what the base model writes after the prompt 'up: sweet\\\\n': %r" % generate(m, prompt("up", "sweet"), 30))
save_results("base", {"val": v})`}],
 hood:`The base model reaches a validation loss of 1.831 nats per character on held-out Shakespeare (uniform guessing would be 4.174) after about 22 seconds of CPU training on the first run (the checkpoint is cached afterwards). The 8,035 training words and 300 held-out test words come from the same text. On both tasks the base model scores 0 of 300 exact matches, and after the prompt "up: sweet" it simply continues in Shakespeare style ("The the strue the world the st"). That zero is the baseline everything after this has to beat.`,
 run:{cmd:`$ python lab.py base
base model: 211,777 parameters, character vocabulary 65, trained on TinyShakespeare (1,115,394 characters)
validation loss on held-out Shakespeare windows: 1.831 nats per character (uniform guessing would be 4.174)
task words: 8035 training words, 300 held-out test words (never trained on)

task 'up' example: 'up: sweet\\n' -> 'SWEET\\n'
task 'rot' example: 'rot: sweet\\n' -> 'fjrrg\\n'

base model, task 'up', exact match on 300 held-out words: 0/300 = 0.0%
base model, task 'rot', exact match on 300 held-out words: 0/300 = 0.0%
what the base model writes after the prompt 'up: sweet\\n': 'The the strue the world the st'`}},

{title:`Fine-tune every weight, and mask the prompt`,
 what:`Fine-tune all parameters on 1,600 examples of the "up" task for 600 steps, in three variants: loss on the answer characters only, loss on every character, and answers only with half of each batch replaced by ordinary Shakespeare ("replay"). Measure exact match on the 300 held-out words and the Shakespeare validation loss. Predict which variant forgets least and which learns the task best.`,
 files:[{name:`common.py (finetune loop with a loss mask)`,lang:`py`,code:`def batch_from(stream, mask, g):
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
@torch.no_grad()`},
  {name:`cmds/sft.py`,lang:`py`,code:`import time
from common import *
N, STEPS, LR = 1600, 600, 3e-4
words = TRAIN_WORDS[:N]; stream, mask = make_stream("up", words)
print("SFT data: %d examples of task 'up', %d characters, %.0f%% of them are answer characters (the rest are prompts)" % (N, len(stream), 100 * mask.float().mean()))
print("one training window of 64 characters, answer characters in capitals:")
g = torch.Generator().manual_seed(0); x, y, mk = batch_from(stream, mask, g)
print("  " + "".join(ITOS[int(c)] if not mk[0][i] else ITOS[int(c)].upper() for i, c in enumerate(y[0])).replace("\\n", "|"))
print()
base = load_base(); v0 = shakes_val(base)
print("%-38s %6s %10s %12s %10s %8s" % ("setup", "steps", "final loss", "exact match", "Shakes val", "seconds"))
res = {}
for label, masked, rep in (("full fine-tune, loss on answers only", True, 0.0), ("full fine-tune, loss on every token", False, 0.0), ("answers only + 50% Shakespeare replay", True, 0.5)):
    m = load_base(); t0 = time.time(); losses = finetune(m, list(m.parameters()), stream, mask, steps=STEPS, lr=LR, masked=masked, replay=rep)
    ok, n = exact_match(m, "up", TEST_WORDS); v = shakes_val(m)
    print("%-38s %6d %10.3f %12s %10.3f %8.0f" % (label, STEPS, sum(losses[-20:]) / 20, pct(ok, n), v, time.time() - t0)); res[label] = {"em": ok, "n": n, "val": v}
print("%-38s %6s %10s %12s %10.3f" % ("base model, no fine-tuning", "-", "-", "0/300 = 0.0%", v0))
print()
m = load_base(); finetune(m, list(m.parameters()), stream, mask, steps=STEPS, lr=LR)
print("after tuning (answers only, no replay), 'up: sweet\\\\n' ->", repr(generate(m, prompt("up", "sweet"), 6)), "| a word never seen in training, 'up: forsooth\\\\n' ->", repr(generate(m, prompt("up", "forsooth"), 9)))
print("the same tuned model asked for Shakespeare-style text from the start of a line: %r" % generate(m, "\\n", 40))
save_results("sft", res)`}],
 hood:`Loss on answers only reached 277 of 300 (92.3%); loss on every token reached 247 (82.3%), because it spends capacity learning to produce prompts. Both forgot the original task: Shakespeare loss rose from 1.831 to 4.166 and 3.855, close to uniform guessing (4.174). Replay kept the Shakespeare loss at 1.870 but cut exact match to 24.3% in the same 600 steps. After tuning, "up: forsooth", a word it had never seen, gave FORSOOTH, and asked to write from a newline the model produced task-shaped fragments ("SEN, STIL, TED").`,
 run:{cmd:`$ python lab.py sft
SFT data: 1600 examples of task 'up', 28850 characters, 39% of them are answer characters (the rest are prompts)
one training window of 64 characters, answer characters in capitals:
  ain|TRAIN|up: slily|SLILY|up: rises|RISES|up: key|KEY|up: hits|H

setup                                   steps final loss  exact match Shakes val  seconds
full fine-tune, loss on answers only      600      0.291 277/300 = 92.3%      4.166       11
full fine-tune, loss on every token       600      0.872 247/300 = 82.3%      3.855       11
answers only + 50% Shakespeare replay     600      1.462 73/300 = 24.3%      1.870       11
base model, no fine-tuning                  -          - 0/300 = 0.0%      1.831

after tuning (answers only, no replay), 'up: sweet\\n' -> 'SWEET\\n' | a word never seen in training, 'up: forsooth\\n' -> 'FORSOOTH\\n'
the same tuned model asked for Shakespeare-style text from the start of a line: 'SEN\\nSTIL\\nTED\\nTED\\nTED\\nTED\\nTED\\nTED\\nTED\\nTED'`}},

{title:`Write LoRA from scratch and check it starts at the base model`,
 what:`Implement a LoRA layer (frozen W plus (alpha/r) B A with B starting at zero), attach it to the query and value matrices or to all linear layers, and train four adapters. Check that the adapted model equals the base before training and that merging the adapter back into W gives the same outputs. Predict how exact match changes with rank.`,
 files:[{name:`common.py (LoRALinear, add_lora, merge_lora)`,lang:`py`,code:`class LoRALinear(nn.Module):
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
    return m`},
  {name:`cmds/lora.py`,lang:`py`,code:`import time
from common import *
N, STEPS, LR = 1600, 600, 2e-3
stream, mask = make_stream("up", TRAIN_WORDS[:N])
base = load_base(); total = nparams(base)
print("base model: %s parameters. LoRA freezes all of them and adds W + (alpha/r) * B @ A to chosen linear layers (A: r x in, B: out x r, B starts at zero)" % format(total, ","))
# 1. zero initialisation: the adapted model must equal the base model before training
m = load_base(); add_lora(m, r=4, targets="qv"); x = torch.stack([VAL[i:i + BLOCK] for i in range(0, 640, 64)])
with torch.no_grad(): d = (m(x)[0] - base(x)[0]).abs().max().item()
print("before training, max |logit difference| between the adapted model and the base model: %.1e (B is zero)" % d)
print()
print("%-22s %9s %8s %12s %10s %8s" % ("setup", "trainable", "of model", "exact match", "Shakes val", "seconds"))
res = {}
for label, r, tg, lr in (("LoRA r=1, q and v", 1, "qv", LR), ("LoRA r=4, q and v", 4, "qv", LR), ("LoRA r=16, q and v", 16, "qv", LR), ("LoRA r=4, all linear", 4, "all", LR)):
    torch.manual_seed(0); m = load_base(); params = add_lora(m, r=r, targets=tg); t0 = time.time()
    finetune(m, params, stream, mask, steps=STEPS, lr=lr); ok, n = exact_match(m, "up", TEST_WORDS)
    print("%-22s %9s %7.2f%% %12s %10.3f %8.0f" % (label, format(sum(p.numel() for p in params), ","), 100 * sum(p.numel() for p in params) / total, pct(ok, n), shakes_val(m), time.time() - t0))
    res[label] = {"em": ok, "n": n, "params": sum(p.numel() for p in params)}
f = load_results("sft")["full fine-tune, loss on answers only"]
print("%-22s %9s %8s %12s %10.3f" % ("full fine-tune (step 2)", format(total, ","), "100.00%", pct(f["em"], f["n"]), f["val"]))
# 2. merging: W' = W + (alpha/r) B A must give the same logits as the adapter
torch.manual_seed(0); m = load_base(); params = add_lora(m, r=4, targets="qv"); finetune(m, params, stream, mask, steps=STEPS, lr=LR)
with torch.no_grad(): before = m(x)[0].clone()
merge_lora(m)
with torch.no_grad(): diff = (m(x)[0] - before).abs().max().item()
print()
print("after merging the adapter into the weights: max |logit difference| %.1e, parameters back to %s, no extra layers at inference" % (diff, format(nparams(m), ",")))
ok, n = exact_match(m, "up", TEST_WORDS); print("merged model exact match: %s" % pct(ok, n))
save_results("lora", res)`}],
 hood:`Before training the maximum logit difference between the adapted and the base model is 0.0, because B is zero. Rank 1 on query and value (2,560 trainable parameters, 1.21%) reached 0 of 300; rank 4 (10,240, 4.84%) reached 73 (24.3%); rank 16 (40,960, 19.34%) reached 245 (81.7%); rank 4 on all linear layers (27,648, 13.06%) reached 250 (83.3%); full fine-tuning reached 92.3%. The percentages are large only because this model is tiny (hidden size 64). Merging the rank-4 adapter changed the logits by at most 3.2e-05, floating point noise, and kept its 24.3%.`,
 run:{cmd:`$ python lab.py lora
base model: 211,777 parameters. LoRA freezes all of them and adds W + (alpha/r) * B @ A to chosen linear layers (A: r x in, B: out x r, B starts at zero)
before training, max |logit difference| between the adapted model and the base model: 0.0e+00 (B is zero)

setup                  trainable of model  exact match Shakes val  seconds
LoRA r=1, q and v          2,560    1.21% 0/300 = 0.0%      4.578       12
LoRA r=4, q and v         10,240    4.84% 73/300 = 24.3%      4.714       11
LoRA r=16, q and v        40,960   19.34% 245/300 = 81.7%      4.057       11
LoRA r=4, all linear      27,648   13.06% 250/300 = 83.3%      4.278       14
full fine-tune (step 2)   211,777  100.00% 277/300 = 92.3%      4.166

after merging the adapter into the weights: max |logit difference| 3.2e-05, parameters back to 211,777, no extra layers at inference
merged model exact match: 73/300 = 24.3%`}},

{title:`Sweep the learning rate for full tuning and for LoRA`,
 what:`Run five learning rates for full fine-tuning and five for a rank-16 LoRA on the same 1,600 examples and 600 steps, and record exact match and the Shakespeare loss for each. Predict whether LoRA wants a higher or lower learning rate than full tuning.`,
 files:[{name:`cmds/lrate.py`,lang:`py`,code:`import time
from common import *
N, STEPS = 1600, 600
stream, mask = make_stream("up", TRAIN_WORDS[:N]); v0 = shakes_val(load_base()); res = {"full": {}, "lora": {}}
print("learning-rate sweep, %d examples, %d steps, base Shakespeare validation loss %.3f" % (N, STEPS, v0))
print()
print("full fine-tune         lr  final loss  exact match  Shakes val")
for lr in (3e-5, 1e-4, 3e-4, 1e-3, 3e-3):
    m = load_base(); l = finetune(m, list(m.parameters()), stream, mask, steps=STEPS, lr=lr); ok, n = exact_match(m, "up", TEST_WORDS); v = shakes_val(m)
    print("                  %8.0e  %10.3f  %11s  %10.3f" % (lr, sum(l[-20:]) / 20, pct(ok, n)[-6:] if False else "%.1f%%" % (100 * ok / n), v)); res["full"][str(lr)] = {"em": ok, "val": v}
print()
print("LoRA r=16, q and v     lr  final loss  exact match  Shakes val")
for lr in (1e-4, 3e-4, 1e-3, 3e-3, 1e-2):
    torch.manual_seed(0); m = load_base(); p = add_lora(m, r=16, targets="qv"); l = finetune(m, p, stream, mask, steps=STEPS, lr=lr); ok, n = exact_match(m, "up", TEST_WORDS); v = shakes_val(m)
    print("                  %8.0e  %10.3f  %11s  %10.3f" % (lr, sum(l[-20:]) / 20, "%.1f%%" % (100 * ok / n), v)); res["lora"][str(lr)] = {"em": ok, "val": v}
save_results("lrate", res)`}],
 hood:`Full fine-tuning gave 0.3% at 3e-5, 31.7% at 1e-4, 92.3% at 3e-4, 93.3% at 1e-3 and 90.3% at 3e-3, while the Shakespeare loss climbed from 3.25 to 6.39, far above the 4.174 of uniform guessing, so high rates did more damage than good. LoRA gave 0.0% at 1e-4, 1.0% at 3e-4, 50.0% at 1e-3, 84.3% at 3e-3 and 83.0% at 1e-2. LoRA needed a rate about ten times higher, and the final training loss alone (2.5 for the 0.0% run) would not have told you the task had not been learned.`,
 run:{cmd:`$ python lab.py lrate
learning-rate sweep, 1600 examples, 600 steps, base Shakespeare validation loss 1.831

full fine-tune         lr  final loss  exact match  Shakes val
                     3e-05       2.057         0.3%       3.253
                     1e-04       0.732        31.7%       3.689
                     3e-04       0.291        92.3%       4.166
                     1e-03       0.270        93.3%       5.830
                     3e-03       0.285        90.3%       6.387

LoRA r=16, q and v     lr  final loss  exact match  Shakes val
                     1e-04       2.497         0.0%       4.841
                     3e-04       1.762         1.0%       3.818
                     1e-03       0.624        50.0%       3.739
                     3e-03       0.410        84.3%       4.329
                     1e-02       0.401        83.0%       5.278`}},

{title:`Vary the amount and the quality of the data`,
 what:`Train a rank-16 LoRA on 25, 100, 400, 1,600 and 6,400 examples, scoring held-out words and training words separately, then add label noise (a share of answers replaced by another word's answer) to 1,600 examples. Predict how large the gap between training and held-out accuracy is for 100 examples.`,
 files:[{name:`cmds/data.py`,lang:`py`,code:`import time
from common import *
STEPS, LR = 600, 2e-3
def run(N, noise=0.0, seed=0):
    stream, mask = make_stream("up", TRAIN_WORDS[:N], noise=noise, seed=seed); torch.manual_seed(seed); m = load_base(); p = add_lora(m, r=16, targets="qv")
    l = finetune(m, p, stream, mask, steps=STEPS, lr=LR, seed=seed); ok, n = exact_match(m, "up", TEST_WORDS); okt, nt = exact_match(m, "up", TRAIN_WORDS[:min(N, 300)]); return ok, n, okt, nt, sum(l[-20:]) / 20
res = {"size": {}, "noise": {}}
print("LoRA r=16 on q and v, %d steps, lr %.0e. Test = 300 held-out words; train = up to 300 words that were in the training set" % (STEPS, LR))
print()
print("examples  final loss  exact match (test)  exact match (train words)")
for N in (25, 100, 400, 1600, 6400):
    ok, n, okt, nt, l = run(N); lo, hi = wilson(ok, n); print("%8d  %10.3f  %6.1f%% (%4.1f-%4.1f%%)  %6.1f%%" % (N, l, 100 * ok / n, 100 * lo, 100 * hi, 100 * okt / nt)); res["size"][str(N)] = {"em": ok, "train_em": okt / nt}
print()
print("1,600 examples, a share of answers replaced by the answer for a different word of the same length:")
print("label noise  final loss  exact match (test)")
for nz in (0.0, 0.1, 0.3, 0.5):
    ok, n, okt, nt, l = run(1600, noise=nz); print("%10.0f%%  %10.3f  %6.1f%%" % (100 * nz, l, 100 * ok / n)); res["noise"][str(nz)] = {"em": ok}
save_results("data", res)`}],
 hood:`With 25 examples the model got 84.0% of its training words right and 0.0% of new words; with 100 examples 95.0% against 1.0%; with 400, 54.0% (interval 48.3% to 59.6%) on new words; with 1,600, 81.7% (76.9% to 85.6%); with 6,400, 79.0%, no better, because the 600-step budget and the adapter capacity had become the limit. Label noise did more damage than the data shortage: 10% wrong answers gave 71.3%, 30% gave 37.0% and 50% gave 15.7%.`,
 run:{cmd:`$ python lab.py data
LoRA r=16 on q and v, 600 steps, lr 2e-03. Test = 300 held-out words; train = up to 300 words that were in the training set

examples  final loss  exact match (test)  exact match (train words)
      25       0.083     0.0% ( 0.0- 1.3%)    84.0%
     100       0.319     1.0% ( 0.3- 2.9%)    95.0%
     400       0.419    54.0% (48.3-59.6%)    89.0%
    1600       0.461    81.7% (76.9-85.6%)    84.3%
    6400       0.475    79.0% (74.0-83.2%)    83.0%

1,600 examples, a share of answers replaced by the answer for a different word of the same length:
label noise  final loss  exact match (test)
         0%       0.461    81.7%
        10%       0.772    71.3%
        30%       1.357    37.0%
        50%       1.754    15.7%`}},

{title:`Freeze a 4-bit base and train an adapter on top`,
 what:`Quantise every linear layer except the output head to 4 bits (blocks of 64 weights, one fp16 scale per block, uniform levels: a simplification of the NF4 format used by QLoRA), measure the weight error, memory and effect on the untuned model, then train the same rank-16 adapter on the 4-bit base and on the fp32 base. Predict the exact-match cost.`,
 files:[{name:`common.py (4-bit blocks and QuantLinear)`,lang:`py`,code:`def quantize4(w, block=64):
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
    return err, nb, fb`},
  {name:`cmds/quant.py`,lang:`py`,code:`import time
from common import *
STEPS, LR, N = 600, 2e-3, 1600
stream, mask = make_stream("up", TRAIN_WORDS[:N])
base = load_base(); v0 = shakes_val(base)
q = load_base(); err, nb, fb = quantize_model(q)
print("4-bit blockwise quantisation of every linear layer except the output head (block of 64 weights, one fp16 scale per block; simplified uniform levels, not NF4)")
print("linear layers quantised: %d | relative weight error per layer: mean %.1f%%, worst %.1f%%" % (len(err), 100 * sum(err) / len(err), 100 * max(err)))
print("linear weight memory: %s bytes in fp32 -> %s bytes packed in 4 bits plus scales (%.1fx smaller)" % (format(fb, ","), format(nb, ","), fb / nb))
print("Shakespeare validation loss: base %.3f -> quantised %.3f" % (v0, shakes_val(q)))
print()
print("%-34s %12s %10s" % ("setup", "exact match", "Shakes val"))
res = {}
for label, quant in (("LoRA r=16 on the fp32 base", False), ("LoRA r=16 on the 4-bit base (QLoRA-style)", True)):
    torch.manual_seed(0); m = load_base()
    if quant: quantize_model(m)
    p = add_lora(m, r=16, targets="qv"); finetune(m, p, stream, mask, steps=STEPS, lr=LR); ok, n = exact_match(m, "up", TEST_WORDS)
    print("%-34s %12s %10.3f" % (label, "%.1f%%" % (100 * ok / n), shakes_val(m))); res[label] = {"em": ok, "n": n}
print("trainable parameters are identical in both (%s); only the frozen base differs" % format(sum(p.numel() for p in p), ","))
save_results("quant", res)`}],
 hood:`Sixty linear layers were quantised at a mean relative weight error of 11.8% (worst 14.6%), and the linear weights shrank from 786,432 bytes to 104,448 (7.5 times smaller). The untuned model's Shakespeare loss moved only from 1.831 to 1.863. The adapter trained on the 4-bit base reached 77.0% exact match against 81.7% on the fp32 base, with exactly the same 40,960 trainable parameters; the cost was about five points here.`,
 run:{cmd:`$ python lab.py quant
4-bit blockwise quantisation of every linear layer except the output head (block of 64 weights, one fp16 scale per block; simplified uniform levels, not NF4)
linear layers quantised: 60 | relative weight error per layer: mean 11.8%, worst 14.6%
linear weight memory: 786,432 bytes in fp32 -> 104,448 bytes packed in 4 bits plus scales (7.5x smaller)
Shakespeare validation loss: base 1.831 -> quantised 1.863

setup                               exact match Shakes val
LoRA r=16 on the fp32 base                81.7%      4.057
LoRA r=16 on the 4-bit base (QLoRA-style)        77.0%      4.379
trainable parameters are identical in both (40,960); only the frozen base differs`}},

{title:`Do the memory and break-even arithmetic`,
 what:`Count the bytes needed to train the toy model fully and with LoRA, then redo the arithmetic for an assumed 7-billion-parameter architecture (full tuning, LoRA at three ranks, QLoRA-style), and compute when replacing a long prompt with a tuned model pays back at two traffic levels. All sizes, prices and volumes in the second and third parts are assumptions printed at the top of the output.`,
 files:[{name:`cmds/memory.py`,lang:`py`,code:`from common import *
GB = 1e9
print("== measured on the toy model (fp32 everywhere, Adam) ==")
m = load_base(); N = nparams(m); base_b = 4 * N
print("full fine-tune : weights %s B + gradients %s B + Adam states %s B = %s B (16 bytes per parameter)" % (format(4 * N, ","), format(4 * N, ","), format(8 * N, ","), format(16 * N, ",")))
p = add_lora(load_base(), r=16, targets="qv"); L = sum(x.numel() for x in p)
print("LoRA r=16 q,v  : frozen weights %s B + trainable %s params x 16 B = %s B (%.0f%% of full fine-tune)" % (format(4 * N, ","), format(L, ","), format(4 * N + 16 * L, ","), 100 * (4 * N + 16 * L) / (16 * N)))
print()
print("== arithmetic for a 7-billion-parameter model, ASSUMED architecture (32 layers, hidden 4096, MLP 11008, 4 attention + 3 MLP matrices per layer) ==")
Np = 7e9; layers, h, ff = 32, 4096, 11008
def lora_params(r): return layers * (4 * r * (h + h) + 3 * r * (h + ff))
print("weights in 16-bit: %.0f GB | gradients in 16-bit: %.0f GB | Adam moments in 32-bit: %.0f GB | fp32 master copy: %.0f GB" % (2 * Np / GB, 2 * Np / GB, 8 * Np / GB, 4 * Np / GB))
print("full fine-tune, mixed precision: %.0f GB before activations" % ((2 + 2 + 8 + 4) * Np / GB))
for r in (8, 16, 64):
    L = lora_params(r); tot = 2 * Np + (2 + 2 + 8 + 4) * L
    print("LoRA r=%-2d on all linear layers: %5.1f M trainable (%.2f%% of the model); 16-bit base %.0f GB + adapter training state %.2f GB = %.1f GB" % (r, L / 1e6, 100 * L / Np, 2 * Np / GB, (2 + 2 + 8 + 4) * L / GB, tot / GB))
L = lora_params(16); q = 0.5 * Np + 2 * Np / 64
print("QLoRA-style r=16: 4-bit base %.1f GB (incl. fp16 block scales) + adapter state %.2f GB = %.1f GB before activations" % (q / GB, (2 + 2 + 8 + 4) * L / GB, (q + (2 + 2 + 8 + 4) * L) / GB))
print("activations and the optimizer's temporary buffers come on top and grow with batch size and sequence length; at long sequences they can dominate")
print()
print("== when does fine-tuning pay for itself? ASSUMED numbers, replace with yours ==")
calls = 2_000_000; saved = 2500; price_in = 3.0; train_cost = 400.0; extra_hosting = 1200.0; retrain_per_year = 3
saving = calls * saved * price_in / 1e6
print("a long prompt of %d tokens that the tuned model no longer needs: %s calls a month x %d tokens x %.1f USD per million = %.0f USD a month saved" % (saved, format(calls, ","), saved, price_in, saving))
print("one-off tuning run %.0f USD, extra serving cost %.0f USD a month, %d retrains a year (new base model or data)" % (train_cost, extra_hosting, retrain_per_year))
net = saving - extra_hosting - retrain_per_year * train_cost / 12
print("net saving per month %.0f USD; the one-off tuning cost is recovered in about %.0f days" % (net, 30 * train_cost / net if net > 0 else float("inf")))
low = 100_000; s2 = low * saved * price_in / 1e6 - extra_hosting - retrain_per_year * train_cost / 12
print("at %s calls a month instead, the net is %.0f USD a month (%s)" % (format(low, ","), s2, "never pays back" if s2 <= 0 else "pays back"))`}],
 hood:`On the toy model full fine-tuning needs 16 bytes per parameter, 3,388,432 bytes in all, while LoRA at rank 16 needs 1,502,468 (44%). For the assumed 7B model full mixed-precision tuning needs 112 GB before activations; LoRA at rank 16 on all linear layers trains 40.0 million parameters (0.57%) and needs 14.6 GB; a 4-bit base brings it to about 4.4 GB. In the cost example 2,000,000 calls a month saves 15,000 USD against 1,200 USD extra serving and three 400 USD retrains a year, so it pays back in about a day; at 100,000 calls a month the net is minus 550 USD and it never does.`,
 run:{cmd:`$ python lab.py memory
== measured on the toy model (fp32 everywhere, Adam) ==
full fine-tune : weights 847,108 B + gradients 847,108 B + Adam states 1,694,216 B = 3,388,432 B (16 bytes per parameter)
LoRA r=16 q,v  : frozen weights 847,108 B + trainable 40,960 params x 16 B = 1,502,468 B (44% of full fine-tune)

== arithmetic for a 7-billion-parameter model, ASSUMED architecture (32 layers, hidden 4096, MLP 11008, 4 attention + 3 MLP matrices per layer) ==
weights in 16-bit: 14 GB | gradients in 16-bit: 14 GB | Adam moments in 32-bit: 56 GB | fp32 master copy: 28 GB
full fine-tune, mixed precision: 112 GB before activations
LoRA r=8  on all linear layers:  20.0 M trainable (0.29% of the model); 16-bit base 14 GB + adapter training state 0.32 GB = 14.3 GB
LoRA r=16 on all linear layers:  40.0 M trainable (0.57% of the model); 16-bit base 14 GB + adapter training state 0.64 GB = 14.6 GB
LoRA r=64 on all linear layers: 159.9 M trainable (2.28% of the model); 16-bit base 14 GB + adapter training state 2.56 GB = 16.6 GB
QLoRA-style r=16: 4-bit base 3.7 GB (incl. fp16 block scales) + adapter state 0.64 GB = 4.4 GB before activations
activations and the optimizer's temporary buffers come on top and grow with batch size and sequence length; at long sequences they can dominate

== when does fine-tuning pay for itself? ASSUMED numbers, replace with yours ==
a long prompt of 2500 tokens that the tuned model no longer needs: 2,000,000 calls a month x 2500 tokens x 3.0 USD per million = 15000 USD a month saved
one-off tuning run 400 USD, extra serving cost 1200 USD a month, 3 retrains a year (new base model or data)
net saving per month 13700 USD; the one-off tuning cost is recovered in about 1 days
at 100,000 calls a month instead, the net is -550 USD a month (never pays back)`}},

{title:`Repeat with several seeds and report an interval`,
 what:`Run the same rank-16 LoRA and the same full fine-tune with three seeds each, scoring held-out words and training words, and pool the runs. Predict how far apart the best and worst LoRA seeds will be.`,
 files:[{name:`cmds/seeds.py`,lang:`py`,code:`import time
from common import *
N, STEPS = 1600, 600
stream, mask = make_stream("up", TRAIN_WORDS[:N]); res = {"lora": [], "full": []}
print("%d examples, %d steps. Same data; only the seed (adapter initialisation and batch order) changes" % (N, STEPS))
print()
print("setup                seed  exact match (test)  exact match (train words)  Shakes val")
for name, mk_ in (("LoRA r=16, q and v", "lora"), ("full fine-tune", "full")):
    for seed in (0, 1, 2):
        torch.manual_seed(seed); m = load_base()
        if mk_ == "lora": p = add_lora(m, r=16, targets="qv"); lr = 2e-3
        else: p = list(m.parameters()); lr = 3e-4
        finetune(m, p, stream, mask, steps=STEPS, lr=lr, seed=seed); ok, n = exact_match(m, "up", TEST_WORDS); okt, nt = exact_match(m, "up", TRAIN_WORDS[:300]); v = shakes_val(m)
        print("%-20s %4d  %18s  %24s  %10.3f" % (name, seed, "%.1f%%" % (100 * ok / n), "%.1f%%" % (100 * okt / nt), v)); res[mk_].append({"em": ok, "n": n, "train_em": okt, "val": v})
for mk_, name in (("lora", "LoRA r=16"), ("full", "full fine-tune")):
    e = [r["em"] for r in res[mk_]]; k = sum(e); n = 3 * res[mk_][0]["n"]; lo, hi = wilson(k, n)
    print("%-16s mean exact match %.1f%% (range %.1f%% to %.1f%% across seeds); pooled 95%% interval %.1f%% to %.1f%%" % (name, 100 * k / n, 100 * min(e) / 300, 100 * max(e) / 300, 100 * lo, 100 * hi))
save_results("seeds", res)`}],
 hood:`LoRA scored 81.7%, 73.0% and 73.0% on the held-out words, a spread of 8.7 points from nothing but the seed, with a pooled 95% interval of 73.0% to 78.6% and a mean of 75.9%. Full fine-tuning scored 92.3%, 92.0% and 90.0% (mean 91.4%, interval 89.4% to 93.1%). Reporting the first LoRA run would have said 81.7%; the three-seed mean says 75.9%. Shakespeare loss after tuning stayed between 3.93 and 4.32 for every run.`,
 run:{cmd:`$ python lab.py seeds
1600 examples, 600 steps. Same data; only the seed (adapter initialisation and batch order) changes

setup                seed  exact match (test)  exact match (train words)  Shakes val
LoRA r=16, q and v      0               81.7%                     84.3%       4.057
LoRA r=16, q and v      1               73.0%                     83.3%       4.107
LoRA r=16, q and v      2               73.0%                     83.3%       3.927
full fine-tune          0               92.3%                     97.3%       4.166
full fine-tune          1               92.0%                     96.3%       4.271
full fine-tune          2               90.0%                     97.3%       4.315
LoRA r=16        mean exact match 75.9% (range 73.0% to 81.7% across seeds); pooled 95% interval 73.0% to 78.6%
full fine-tune   mean exact match 91.4% (range 90.0% to 92.3% across seeds); pooled 95% interval 89.4% to 93.1%`}},

{title:`Keep two adapters on one base and route by task`,
 what:`Train a rank-16 adapter for "up" and another for "rot" on the same frozen base, attach adapter slots to one model, load each adapter by name, and score every adapter on both tasks, then switch the adapters off and measure the original task. Predict the cross-task scores and the loss with adapters off.`,
 files:[{name:`cmds/adapters.py`,lang:`py`,code:`import time, io
from common import *
N, STEPS, LR = 1600, 600, 2e-3
def train_adapter(task):
    stream, mask = make_stream(task, TRAIN_WORDS[:N]); torch.manual_seed(0); m = load_base(); p = add_lora(m, r=16, targets="qv")
    finetune(m, p, stream, mask, steps=STEPS, lr=LR); return lora_state(m)
states = {t: train_adapter(t) for t in ("up", "rot")}
def nbytes(sd): return sum(v.numel() * 4 for v in sd.values())
base_bytes = 4 * nparams(load_base())
print("two adapters trained on the same frozen base (tasks 'up' and 'rot' = ROT13)")
for t, sd in states.items(): print("  adapter '%s': %s tensors, %s bytes (%.0f%% of the %s-byte base)" % (t, len(sd), format(nbytes(sd), ","), 100 * nbytes(sd) / base_bytes, format(base_bytes, ",")))
print()
m = load_base(); add_lora(m, r=16, targets="qv")             # one base in memory, adapter slots attached
def use(task):
    m.load_state_dict(states[task], strict=False)
def off():
    for mod in m.modules():
        if isinstance(mod, LoRALinear): mod.scale = 0.0
def on():
    for mod in m.modules():
        if isinstance(mod, LoRALinear): mod.scale = 2.0
print("exact match on 300 held-out words, one shared base, adapter chosen per request:")
print("%-22s %10s %10s" % ("adapter loaded", "task up", "task rot"))
res = {}
for t in ("up", "rot"):
    use(t); on(); a = exact_match(m, "up", TEST_WORDS); b = exact_match(m, "rot", TEST_WORDS); print("%-22s %9.1f%% %9.1f%%" % ("'%s' adapter" % t, 100 * a[0] / a[1], 100 * b[0] / b[1])); res[t] = {"up": a[0], "rot": b[0]}
off(); a = exact_match(m, "up", TEST_WORDS); b = exact_match(m, "rot", TEST_WORDS); v = shakes_val(m); on()
print("%-22s %9.1f%% %9.1f%%   (scale 0: adapters switched off)" % ("none", 100 * a[0] / a[1], 100 * b[0] / b[1]))
print()
print("Shakespeare validation loss with the adapters switched off: %.3f (base model %.3f): general traffic is untouched" % (v, shakes_val(load_base())))
use("up"); on(); von = shakes_val(m); print("with the 'up' adapter on: %.3f" % von)
print("storage for 10 tasks: %s bytes as adapters vs %s bytes as ten full copies of the model" % (format(10 * nbytes(states["up"]), ","), format(10 * base_bytes, ",")))
save_results("adapters", {"em": res, "val_off": v, "val_on": von})`}],
 hood:`Each adapter file is 163,840 bytes, 19% of the 847,108-byte base. The "up" adapter scored 81.7% on "up" and 0.0% on "rot"; the "rot" adapter scored 36.3% on "rot" and 0.0% on "up" (a harder mapping that needs more training or capacity). With the adapters off both tasks scored 0.0% and the Shakespeare loss was exactly the base model's 1.831, while with the "up" adapter on it was 4.057. Ten adapters would need 1,638,400 bytes against 8,471,080 for ten full copies.`,
 run:{cmd:`$ python lab.py adapters
two adapters trained on the same frozen base (tasks 'up' and 'rot' = ROT13)
  adapter 'up': 64 tensors, 163,840 bytes (19% of the 847,108-byte base)
  adapter 'rot': 64 tensors, 163,840 bytes (19% of the 847,108-byte base)

exact match on 300 held-out words, one shared base, adapter chosen per request:
adapter loaded            task up   task rot
'up' adapter                81.7%       0.0%
'rot' adapter                0.0%      36.3%
none                         0.0%       0.0%   (scale 0: adapters switched off)

Shakespeare validation loss with the adapters switched off: 1.831 (base model 1.831): general traffic is untouched
with the 'up' adapter on: 4.057
storage for 10 tasks: 1,638,400 bytes as adapters vs 8,471,080 bytes as ten full copies of the model`}},

{title:`Apply release gates to the tuned model`,
 what:`Write three gates before looking at the results (a lower interval bound on held-out exact match, a budget for how much general loss may rise, and every seed above a floor) and apply them to the merged LoRA, the full fine-tune and the routed adapter, using the numbers measured in the earlier steps.`,
 files:[{name:`cmds/gate.py`,lang:`py`,code:`from common import *
sft = load_results("sft"); seeds = load_results("seeds"); ad = load_results("adapters"); base = load_results("base")["val"]
print("release gates for a tuned model, written before the numbers (all thresholds are choices for this lab):")
print("  G1 task: lower 95% bound of exact match on held-out words >= 80%")
print("  G2 general: Shakespeare validation loss may rise by at most 0.30 nats over the base (%.3f)" % base)
print("  G3 stability: every seed must reach exact match >= 80%")
print()
cands = []
pool = lambda rs: (sum(r["em"] for r in rs), sum(r["n"] for r in rs))
for name, rs in (("LoRA r=16, merged into the base", seeds["lora"]), ("full fine-tune", seeds["full"])):
    k, n = pool(rs); lo, hi = wilson(k, n); worst = min(r["em"] / r["n"] for r in rs); val = max(r["val"] for r in rs)
    g1 = lo >= 0.80; g2 = val - base <= 0.30; g3 = worst >= 0.80
    print("%-34s pooled EM %.1f%% (lower bound %.1f%%) -> G1 %s | worst-case Shakes val %.3f (+%.2f) -> G2 %s | worst seed %.1f%% -> G3 %s" % (name, 100 * k / n, 100 * lo, "PASS" if g1 else "FAIL", val, val - base, "PASS" if g2 else "FAIL", 100 * worst, "PASS" if g3 else "FAIL"))
v = ad["val_off"]; r = ad["em"]["up"]; lo, hi = wilson(r["up"], 300)
print("%-34s EM %.1f%% (lower bound %.1f%%) -> G1 %s | general route val %.3f (+%.2f) -> G2 %s | single seed, no G3 evidence" % ("LoRA r=16 as a swappable adapter", 100 * r["up"] / 300, 100 * lo, "PASS" if lo >= 0.80 else "FAIL", v, v - base, "PASS" if v - base <= 0.30 else "FAIL"))
print()
print("reading: no candidate passes every gate. The full fine-tune meets the task gates but forgets the original text (G2). The adapter protects general traffic when it is routed per task, but its task score is not yet high enough (G1) and three seeds averaged 75.9% for the merged variant. The next step is more capacity or data for the adapter (for example all linear layers, which reached 83.3% at rank 4), then a rerun of the gates, not relaxing them")`}],
 hood:`No candidate passed every gate. The full fine-tune passed the task gate (pooled 91.4%, lower bound 89.4%) and the stability gate (worst seed 90.0%) but failed the general-loss budget: Shakespeare loss rose by 2.48 nats against a 0.30 allowance. The merged LoRA failed all three (lower bound 73.0%, +2.28 nats, worst seed 73.0%). The routed adapter kept general loss at exactly the base value (+0.00) but its single-seed 81.7% had a lower bound of 76.9%, below 80%, and with one seed there is no stability evidence. The right response is more capacity or data, not looser gates.`,
 run:{cmd:`$ python lab.py gate
release gates for a tuned model, written before the numbers (all thresholds are choices for this lab):
  G1 task: lower 95% bound of exact match on held-out words >= 80%
  G2 general: Shakespeare validation loss may rise by at most 0.30 nats over the base (1.831)
  G3 stability: every seed must reach exact match >= 80%

LoRA r=16, merged into the base    pooled EM 75.9% (lower bound 73.0%) -> G1 FAIL | worst-case Shakes val 4.107 (+2.28) -> G2 FAIL | worst seed 73.0% -> G3 FAIL
full fine-tune                     pooled EM 91.4% (lower bound 89.4%) -> G1 PASS | worst-case Shakes val 4.315 (+2.48) -> G2 FAIL | worst seed 90.0% -> G3 PASS
LoRA r=16 as a swappable adapter   EM 81.7% (lower bound 76.9%) -> G1 FAIL | general route val 1.831 (+0.00) -> G2 PASS | single seed, no G3 evidence

reading: no candidate passes every gate. The full fine-tune meets the task gates but forgets the original text (G2). The adapter protects general traffic when it is routed per task, but its task score is not yet high enough (G1) and three seeds averaged 75.9% for the merged variant. The next step is more capacity or data for the adapter (for example all linear layers, which reached 83.3% at rank 4), then a rerun of the gates, not relaxing them`}}
];
