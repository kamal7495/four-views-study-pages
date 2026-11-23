from collections import Counter, defaultdict
from prompts import TICKETS
GOLD = [l for _, l in TICKETS]
# Recorded outputs of two prompt variants on the 12 golden tickets (scripted for the lab: no model was called).
V1 = ["billing","bug","feature","account","billing","other","bug","feature","account","other","account","feature"]
V2 = ["billing","bug","feature","account","billing","billing","bug","feature","account","other","billing","bug"]
V3 = ["billing","bug","feature","account","other","other","bug","feature","account","other","billing","bug"]   # fixes ticket 5 but breaks ticket 6 (billing)
CLASSES = ["billing", "bug", "feature", "account", "other"]
def acc(pred): return sum(p == g for p, g in zip(pred, GOLD))
def per_class(pred):
    out = {}
    for c in CLASSES:
        tp = sum(p == c and g == c for p, g in zip(pred, GOLD)); fp = sum(p == c and g != c for p, g in zip(pred, GOLD)); fn = sum(p != c and g == c for p, g in zip(pred, GOLD))
        out[c] = (tp, fp, fn)
    return out
