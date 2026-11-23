import re
from common import *
from kb import KB
NEG = {"not", "no", "never", "cannot", "without", "only"}
# (claim, cited doc, truth) truth: S = supported by the cited doc, U = unsupported (a hallucination)
CLAIMS = [
 ("Customers may request a refund within 14 days of purchase.", "refunds", "S"),
 ("Refunds are possible within 30 days of purchase.", "refunds", "U"),
 ("The service guarantees 99.9 percent monthly uptime.", "sla", "S"),
 ("The service guarantees 99.99 percent monthly uptime.", "sla", "U"),
 ("Credits are capped at 50 percent of the monthly fee.", "sla", "S"),
 ("Credits are capped at 100 percent of the monthly fee.", "sla", "U"),
 ("Customer data is stored in the EU region.", "data", "S"),
 ("Customer data is stored in the US region.", "data", "U"),
 ("Data is encrypted at rest with AES-256.", "data", "S"),
 ("Support staff can read invoice contents whenever they need to.", "data", "U"),
 ("Premium support answers urgent tickets within 1 hour on weekdays.", "support", "S"),
 ("Premium support answers urgent tickets within 4 hours on weekdays.", "support", "U"),
 ("Phone support is available only on the premium plan.", "support", "S"),
 ("Phone support is available on every plan.", "support", "U"),
 ("Invoices can be exported as CSV or PDF.", "export", "S"),
 ("Invoices can be exported as CSV, PDF or XML.", "export", "U"),
 ("Exports do not include deleted invoices.", "export", "S"),
 ("Exports include deleted invoices.", "export", "U"),
 ("You can get your money back in the first two weeks.", "refunds", "S"),
 ("Annual plans are refunded pro rata if the service was down for over a day.", "refunds", "S"),
]
STOP = set("the a an of to is are in on at for and or by with be can may all it as that this".split())
def content(t): return [w for w in words(t) if w not in STOP]
def overlap(claim, doc):
    c = content(claim); d = set(content(doc)); return sum(w in d for w in c) / len(c)
def nums(t): return set(re.findall(r"\d+(?:\.\d+)?", t))
def det_a(claim, doc): return overlap(claim, doc) < 0.6
def det_b(claim, doc): return det_a(claim, doc) or not nums(claim) <= nums(doc)
def best_sentence(claim, doc):
    return max(re.split(r"(?<=[.])\s+", doc), key=lambda x: overlap(claim, x))
POL = {"not", "no", "never", "cannot", "without", "only"}
def det_c(claim, doc):
    if det_b(claim, doc): return True
    return (POL & set(words(claim))) != (POL & set(words(best_sentence(claim, doc))))
print("20 labelled claims (%d unsupported, %d supported) checked against their cited document" % (sum(t == "U" for *_, t in CLAIMS), sum(t == "S" for *_, t in CLAIMS)))
print()
for name, fn in (("A word overlap only (flag if overlap < 0.6)", det_a), ("B overlap + every number must appear in the source", det_b), ("C B + negation / exclusivity words must agree", det_c)):
    tp = sum(fn(c, KB[d]) and t == "U" for c, d, t in CLAIMS); fp = sum(fn(c, KB[d]) and t == "S" for c, d, t in CLAIMS); fn_ = sum((not fn(c, KB[d])) and t == "U" for c, d, t in CLAIMS)
    p, r = prf(tp, fp, fn_)
    print("%-52s flagged %2d  true hallucinations caught %2d/%d  false alarms %d  precision %.2f  recall %.2f" % (name, tp + fp, tp, sum(t == "U" for *_, t in CLAIMS), fp, p, r))
print()
print("hallucinations that detector C still misses:")
for c, d, t in CLAIMS:
    if t == "U" and not det_c(c, KB[d]): print("  - %s (cited: %s, overlap %.2f)" % (c, d, overlap(c, KB[d])))
print("false alarms from detector C:")
for c, d, t in CLAIMS:
    if t == "S" and det_c(c, KB[d]): print("  - %s (overlap %.2f)" % (c, overlap(c, KB[d])))
