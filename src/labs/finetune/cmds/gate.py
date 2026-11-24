from common import *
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
print("reading: no candidate passes every gate. The full fine-tune meets the task gates but forgets the original text (G2). The adapter protects general traffic when it is routed per task, but its task score is not yet high enough (G1) and three seeds averaged 75.9% for the merged variant. The next step is more capacity or data for the adapter (for example all linear layers, which reached 83.3% at rank 4), then a rerun of the gates, not relaxing them")
