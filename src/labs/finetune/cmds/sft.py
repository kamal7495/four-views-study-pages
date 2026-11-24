import time
from common import *
N, STEPS, LR = 1600, 600, 3e-4
words = TRAIN_WORDS[:N]; stream, mask = make_stream("up", words)
print("SFT data: %d examples of task 'up', %d characters, %.0f%% of them are answer characters (the rest are prompts)" % (N, len(stream), 100 * mask.float().mean()))
print("one training window of 64 characters, answer characters in capitals:")
g = torch.Generator().manual_seed(0); x, y, mk = batch_from(stream, mask, g)
print("  " + "".join(ITOS[int(c)] if not mk[0][i] else ITOS[int(c)].upper() for i, c in enumerate(y[0])).replace("\n", "|"))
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
print("after tuning (answers only, no replay), 'up: sweet\\n' ->", repr(generate(m, prompt("up", "sweet"), 6)), "| a word never seen in training, 'up: forsooth\\n' ->", repr(generate(m, prompt("up", "forsooth"), 9)))
print("the same tuned model asked for Shakespeare-style text from the start of a line: %r" % generate(m, "\n", 40))
save_results("sft", res)
