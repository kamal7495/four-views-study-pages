import time, io
from common import *
N, STEPS, LR = 1600, 600, 2e-3
def train_adapter(task):
    stream, mask = make_stream(task, TRAIN_WORDS[:N]); torch.manual_seed(0); m = load_base(); p = add_lora(m, r=16, targets="qv")
    finetune(m, p, stream, mask, steps=STEPS, lr=LR); return lora_state(m)
states = {t: train_adapter(t) for t in ("up", "rot")}
def nbytes(sd): return sum(v.numel() * 4 for v in sd.values())
base_bytes = 4 * nparams(load_base())
print("two adapters trained on the same frozen base (tasks 'up' and 'rot' = ROT13)")
for t, sd in states.items(): print("  adapter '%s': %s tensors, %s bytes (%.0f%% of the %s-byte base)" % (t, len(sd), format(nbytes(sd), ","), 100 * nbytes(sd) / base_bytes, format(base_bytes, ",")))
print()
m = load_base(); add_lora(m, r=16, targets="qv")             # one base in memory, adapter slots attached
def use(task):
    m.load_state_dict(states[task], strict=False)
def off():
    for mod in m.modules():
        if isinstance(mod, LoRALinear): mod.scale = 0.0
def on():
    for mod in m.modules():
        if isinstance(mod, LoRALinear): mod.scale = 2.0
print("exact match on 300 held-out words, one shared base, adapter chosen per request:")
print("%-22s %10s %10s" % ("adapter loaded", "task up", "task rot"))
res = {}
for t in ("up", "rot"):
    use(t); on(); a = exact_match(m, "up", TEST_WORDS); b = exact_match(m, "rot", TEST_WORDS); print("%-22s %9.1f%% %9.1f%%" % ("'%s' adapter" % t, 100 * a[0] / a[1], 100 * b[0] / b[1])); res[t] = {"up": a[0], "rot": b[0]}
off(); a = exact_match(m, "up", TEST_WORDS); b = exact_match(m, "rot", TEST_WORDS); v = shakes_val(m); on()
print("%-22s %9.1f%% %9.1f%%   (scale 0: adapters switched off)" % ("none", 100 * a[0] / a[1], 100 * b[0] / b[1]))
print()
print("Shakespeare validation loss with the adapters switched off: %.3f (base model %.3f): general traffic is untouched" % (v, shakes_val(load_base())))
use("up"); on(); von = shakes_val(m); print("with the 'up' adapter on: %.3f" % von)
print("storage for 10 tasks: %s bytes as adapters vs %s bytes as ten full copies of the model" % (format(10 * nbytes(states["up"]), ","), format(10 * base_bytes, ",")))
save_results("adapters", {"em": res, "val_off": v, "val_on": von})
