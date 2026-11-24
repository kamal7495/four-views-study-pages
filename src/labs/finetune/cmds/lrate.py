import time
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
save_results("lrate", res)
