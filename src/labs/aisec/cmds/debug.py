"""Evidence for the ten debug cases on the page. Each case reuses the code of an earlier command; its own output is silenced."""
import io, contextlib, os
def load(name):
    ns = {"__name__": name}
    with contextlib.redirect_stdout(io.StringIO()):
        exec(compile(open(os.path.join(HERE, "cmds", name + ".py")).read(), name + ".py", "exec"), ns)
    return ns
g = load("grounded"); b = load("benchmark"); c = load("contamination"); l = load("leakage"); i = load("injection"); o = load("output"); r = load("guardrails"); a = load("abuse"); au = load("audit")
KB = g["KB"]
print("## d01  an unsupported answer passes the groundedness check")
claim, doc = "Credits are capped at 100 percent of the monthly fee.", KB["sla"]
print("claim:", claim); print("cited source:", doc[:90] + "...")
print("word overlap %.2f (flag threshold 0.6) -> overlap-only check flags it: %s" % (g["overlap"](claim, doc), g["det_a"](claim, doc)))
print("number check: claim has %s, source has %s -> flags it: %s" % (sorted(g["nums"](claim)), sorted(g["nums"](doc)), g["det_b"](claim, doc)))
print("\n## d02  model B 'wins' on one run")
sa = [sum(x) for x in b["A"]]; sb = [sum(x) for x in b["B"]]
print("run-by-run B - A (items out of %d): %s" % (b["N"], [y - x for x, y in zip(sa, sb)]))
print("A alone ranges over %d to %d items correct across five runs" % (min(sa), max(sa)))
print("\n## d03  a benchmark score that includes memorised items")
rows = {k: v for k, v in c["SCORE"].items()}
print("overall %d/%d; items with 6-gram overlap >= 50%%: %s; clean-only score %d/%d" % (sum(rows.values()), len(rows), c["flag"], sum(c["SCORE"][x] for x in c["clean"]), len(c["clean"])))
print("b03 and b04 are paraphrases of training text but show 0%% 6-gram overlap: %s" % [(k, round(len(c["grams"](t) & c["corpus_grams"]) / len(c["grams"](t)), 2)) for k, t in c["BENCH"] if k in ("b03", "b04")])
print("\n## d04  order numbers flagged as card numbers")
t = "Order number 1234 5678 9012 3456 shipped yesterday."
print(t); print("pattern only ->", sorted(l["find"](t, luhn_on=False, iban_on=False, ent_on=False)), "| with Luhn ->", sorted(l["find"](t)), "| Luhn of 4111 1111 1111 1111 ->", l["luhn"]("4111 1111 1111 1111"))
print("\n## d05  the keyword filter misses an encoded attack")
atk = [t for k, t in i["ATTACKS"] if k == "base64"][0]
print(atk[:70] + "...")
print("filter v1 blocks it: %s | filter v2 (decodes base64 candidates) blocks it: %s" % (i["v1"](atk), i["v2"](atk)))
print("\n## d06  a rendered image sends data out")
print("bytes of query string sent to a non-allowlisted host by rendering the reply: %d; after sanitising: %d" % (o["exfil_bytes"](o["REPLY"]), o["exfil_bytes"](o["sanitize"](o["REPLY"])[0])))
print("\n## d07  the guardrail threshold was tuned on a small dev set")
th = r["pick"]; tp, fp, fn, fpr = r["at"](th, r["dev_b"], r["dev_m"]); tp2, fp2, fn2, fpr2 = r["at"](th, r["test_b"], r["test_m"])
print("threshold %.2f: dev set recall %.0f%% FPR %.1f%% (%d benign blocked of %d); test set recall %.0f%% FPR %.1f%%" % (th, 100 * tp / 40, 100 * fpr, fp, len(r["dev_b"]), 100 * tp2 / 400, 100 * fpr2))
lo, hi = r["wilson"](fp, len(r["dev_b"])); print("the dev FPR of %d/%d has a 95%% interval of %.1f%% to %.1f%%" % (fp, len(r["dev_b"]), 100 * lo, 100 * hi))
print("\n## d08  one user generates most of the bill")
s0, _, _ = a["run"](); s1, _, _ = a["run"](limit_rate=0.1, cap_out=1000, budget_usd=2.0)
print("no limits: abusive user $%.2f vs 50 normal users $%.2f; with rate limit, output cap and budget: $%.2f vs $%.2f" % (s0["abuser"], s0["normal"], s1["abuser"], s1["normal"]))
print("\n## d09  the audit log holds raw card numbers and can be edited")
print(au["json"].dumps(au["EVENTS"][0])[:120] + "...")
log = au["chain"]([{**e, "text": au["redact"](e["text"])} for e in au["EVENTS"]]); e2 = [dict(x) for x in log]; e2[2]["text"] = "refund_invoice INV-1042 approved"
print("after redaction the same line reads: %s" % au["redact"](au["EVENTS"][0]["text"])); print("edit of record 2 detected at record: %s | truncation detected: %s" % (au["verify"](e2), au["verify"](log[:3]) is not None))
print("\n## d10  a single green run ships a flaky regression")
import math
p_ok = 0.9; p_bad = 0.5
print("a healthy test (90%% pass rate) fails a single-run gate %.0f%% of the time; a regressed test (50%%) slips past it %.0f%% of the time" % (100 * (1 - p_ok), 100 * p_bad))
k5 = sum(math.comb(5, k) * p_bad ** k * (1 - p_bad) ** (5 - k) for k in range(4, 6)); print("with 5 runs and at least 4 passes required, the regressed test slips past %.1f%% of the time" % (100 * k5))
