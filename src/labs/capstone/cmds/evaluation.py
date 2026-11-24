idx = Index(DOCS); r = evaluate(idx)
print(f"answerable: {r['n_answerable']} | unanswerable: {r['n_unanswerable']}")
print(f"hit@3 {r['hit_at_k']:.2f} | answer accuracy {r['answer_acc']:.2f} | refusal accuracy {r['refusal_acc']:.2f}")
print("failures:"); [print("  -", q, "->", why) for q, why in r["wrong"]] if r["wrong"] else print("  none")
print("== the numbers depend on the questions: a harder, paraphrased set")
HARD = [("Can I get my cash back?", "refund-time"), ("What happens if the box is crushed?", "damaged-items"), ("How many days to receive a parcel?", "delivery-times"), ("Do the points run out?", "loyalty"), ("Will you pay for the postage back?", "return-shipping"), ("Is there any cover if it breaks after a year?", "warranty")]
ok = 0
for q, e in HARD:
    out = generate.answer(q, idx.search(q, 3)); good = out["sources"] == [e]; ok += good
    print(f"  {'ok  ' if good else 'FAIL'} {q} -> {out['sources'] or 'declined'}")
print(f"paraphrased accuracy {ok}/{len(HARD)} against {r['n_answerable'] - len(r['wrong'])}/{r['n_answerable']} on the original set: a lexical retriever needs the same words")
print("a small eval set gives a wide interval: 17 questions, each one is worth", round(100 / 17, 1), "percentage points")
