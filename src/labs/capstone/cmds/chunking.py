print("documents:", len(DOCS), "| words in the longest:", max(len(d[2].split()) for d in DOCS))
for size, overlap in [(60, 0), (24, 6), (12, 3), (8, 2)]:
    idx = Index(DOCS, size=size, overlap=overlap)
    print(f"chunk size {size:2d}, overlap {overlap}: {len(idx.chunks):2d} chunks | eval hit@3 {evaluate(idx)['hit_at_k']:.2f} | answer accuracy {evaluate(idx)['answer_acc']:.2f}")
d = DOCS[0]; cs = chunk(d[0], d[1], d[2], size=12, overlap=3)
print("== one document at size 12, overlap 3")
for c in cs: print("  ", c[1], "|", c[3])
print("each chunk keeps its document id and title, so every answer can cite its source")
