import time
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
save_results("lora", res)
