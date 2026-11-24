base = evaluate(Index(DOCS))
print("baseline:", {k: round(v, 2) for k, v in base.items() if k in ("hit_at_k", "answer_acc", "refusal_acc")})
def gate(name, new, floor=0.05):
    drops = {k: round(base[k] - new[k], 2) for k in ("hit_at_k", "answer_acc", "refusal_acc") if base[k] - new[k] > floor}
    print(f"{name:34s} hit@k {new['hit_at_k']:.2f} answer {new['answer_acc']:.2f} refusal {new['refusal_acc']:.2f} -> {'BLOCK ' + str(drops) if drops else 'pass'}")
gate("change: top_k 3 -> 1", evaluate(Index(DOCS), k=1))
gate("change: chunk size 12 -> 6 words", evaluate(Index(DOCS, size=6, overlap=1)))
generate.MIN_SCORE = 0.0; gate("change: threshold 0.28 -> 0.0", evaluate(Index(DOCS))); generate.MIN_SCORE = 0.28
generate.MIN_SCORE = 0.6; gate("change: threshold 0.28 -> 0.6", evaluate(Index(DOCS))); generate.MIN_SCORE = 0.28
gate("no change (rerun)", evaluate(Index(DOCS)))
print("== determinism: the same input twice gives the same scores:", Index(DOCS).search("warranty", 1) == Index(DOCS).search("warranty", 1))
