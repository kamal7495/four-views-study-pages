import time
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
save_results("quant", res)
