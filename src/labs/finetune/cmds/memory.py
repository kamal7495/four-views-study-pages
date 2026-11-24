from common import *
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
print("at %s calls a month instead, the net is %.0f USD a month (%s)" % (format(low, ","), s2, "never pays back" if s2 <= 0 else "pays back"))
