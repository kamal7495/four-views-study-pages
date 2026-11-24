idx = Index(DOCS)
for q in ["How long do I have to return something?", "Do gift cards expire?", "What is the CEO's salary?", "Which colours does the blue jacket come in?"]:
    out = generate.answer(q, idx.search(q, 3)); print("Q:", q); print("  ->", out["answer"], "| sources:", out["sources"], "| declined:", out["declined"], "| score:", out.get("score"))
print("== the threshold decides between answering and declining:")
for th in [0.0, 0.15, 0.28, 0.5]:
    generate.MIN_SCORE = th; r = evaluate(idx); print(f"  MIN_SCORE {th:.2f}: answer accuracy {r['answer_acc']:.2f} | refusal accuracy {r['refusal_acc']:.2f}")
generate.MIN_SCORE = 0.28
print("scores of the unanswerable questions:", [round(idx.search(q, 1)[0][0], 3) if idx.search(q, 1) else 0 for q, e in GOLD if e is None])
print("lowest score among answerable questions that were answered correctly:", min(idx.search(q, 1)[0][0] for q, e in GOLD if e))
