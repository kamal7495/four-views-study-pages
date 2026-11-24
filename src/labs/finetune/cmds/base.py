import time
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
print("what the base model writes after the prompt 'up: sweet\\n': %r" % generate(m, prompt("up", "sweet"), 30))
save_results("base", {"val": v})
