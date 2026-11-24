import time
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
save_results("seeds", res)
