import time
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
save_results("data", res)
