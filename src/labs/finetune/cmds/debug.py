"""Evidence for the ten debug cases on the page. Reads results saved by the earlier commands, and re-runs three small experiments."""
import time
from common import *
sft = load_results("sft"); lora = load_results("lora"); lr_ = load_results("lrate"); da = load_results("data"); qu = load_results("quant"); se = load_results("seeds"); ad = load_results("adapters"); base = load_results("base")["val"]
f = sft["full fine-tune, loss on answers only"]; fa = sft["full fine-tune, loss on every token"]
print("## d01  loss computed on the prompt as well")
print("answers only: %s exact match; every token: %s exact match (same data, same steps)" % (pct(f["em"], f["n"]), pct(fa["em"], fa["n"])))
print("\n## d02  the tuned model forgot everything else")
print("Shakespeare validation loss: base %.3f -> full fine-tune %.3f (uniform guessing is %.3f)" % (base, f["val"], math.log(V)))
print("\n## d03  the adapter rank is too small")
for k in ("LoRA r=1, q and v", "LoRA r=4, q and v", "LoRA r=16, q and v"): print("  %-20s %s" % (k, pct(lora[k]["em"], lora[k]["n"])))
print("\n## d04  the learning rate was copied from a different setup")
for lr in ("0.0003", "0.001", "0.003"): print("  full fine-tune lr %-7s exact match %5.1f%%  Shakes val %.3f" % (lr, 100 * lr_["full"][lr]["em"] / 300, lr_["full"][lr]["val"]))
print("\n## d05  too few examples")
for N in ("25", "100", "400", "1600"): print("  %5s examples: exact match on new words %5.1f%%, on training words %5.1f%%" % (N, 100 * da["size"][N]["em"] / 300, 100 * da["size"][N]["train_em"]))
print("\n## d06  noisy labels")
for nz in ("0.0", "0.1", "0.3", "0.5"): print("  %3.0f%% wrong answers: exact match %5.1f%%" % (100 * float(nz), 100 * da["noise"][nz]["em"] / 300))
print("\n## d07  an adapter used on the wrong base model")
other = os.path.join(HERE, "ckpt", "base_other.pt")
if not os.path.exists(other):
    torch.manual_seed(4242); mo = new_model(); opt = torch.optim.AdamW(mo.parameters(), lr=3e-3)
    for it in range(600):
        ix = torch.randint(len(TRAIN) - BLOCK, (BATCH,)); x = torch.stack([TRAIN[i:i + BLOCK] for i in ix]); y = torch.stack([TRAIN[i + 1:i + BLOCK + 1] for i in ix])
        _, loss = mo(x, y); opt.zero_grad(); loss.backward(); opt.step()
    torch.save(mo.state_dict(), other)
stream, mask = make_stream("up", TRAIN_WORDS[:1600]); torch.manual_seed(0); m = load_base(); p = add_lora(m, r=16, targets="qv"); finetune(m, p, stream, mask, steps=600, lr=2e-3); st = lora_state(m)
ok, n = exact_match(m, "up", TEST_WORDS); print("  adapter on the base it was trained on: %s" % pct(ok, n))
mo = new_model(); mo.load_state_dict(torch.load(other)); add_lora(mo, r=16, targets="qv"); mo.load_state_dict(st, strict=False); ok, n = exact_match(mo, "up", TEST_WORDS)
print("  the same adapter on a different base (same architecture, other weights): %s" % pct(ok, n))
print("\n## d08  fine-tuned on a base that was then quantised")
mq = load_base(); quantize_model(mq); okq, nq = exact_match(mq, "up", TEST_WORDS)
print("  4-bit base with no tuning: %s; LoRA trained on the 4-bit base (step 6): %s" % (pct(okq, nq), pct(qu["LoRA r=16 on the 4-bit base (QLoRA-style)"]["em"], 300)))
m = load_base(); torch.manual_seed(0); p = add_lora(m, r=16, targets="qv"); finetune(m, p, stream, mask, steps=600, lr=2e-3); merge_lora(m); quantize_model(m); ok, n = exact_match(m, "up", TEST_WORDS)
print("  adapter merged into the weights and then quantised to 4 bits: %s (quantising after the merge, with no adapter-aware training)" % pct(ok, n))
print("\n## d09  one seed reported as the result")
print("  LoRA r=16, three seeds: %s" % ", ".join("%.1f%%" % (100 * r["em"] / r["n"]) for r in se["lora"]))
print("\n## d10  a tuned model is checked only on its own task")
print("  with the 'up' adapter on: exact match on task 'up' %.1f%%, general Shakespeare loss %.3f; with the adapters off: loss %.3f (base %.3f)" % (100 * ad["em"]["up"]["up"] / 300, ad["val_on"], ad["val_off"], base))
print("  a test suite that only runs the new task would report a clear win and miss the %.2f nat rise in general loss" % (ad["val_on"] - base))
