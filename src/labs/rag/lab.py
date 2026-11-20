"""RAG lab: hybrid retrieval, GraphRAG, an agentic loop, caching, RAGAS-style metrics and latency. Usage: python lab.py <command>"""
import math, random, re, statistics, sys, time
from collections import Counter, defaultdict
from rag import corpus, retrieve as rt, graphrag

docs, qs, facts = corpus.build()
DOCBY = {d["id"]: d for d in docs}

def setup(size=2, overlap=1, ctx=False):
    ch = corpus.chunks(docs, size, overlap, ctx)
    return ch, rt.Dense(ch), rt.BM25(ch)

def pct(x): return f"{x * 100:.0f}%"
def docs_of(chunks, hits): return [chunks[i]["doc"] for _, i in hits]
def evidence(chunks, hits, gold): return all(g in set(docs_of(chunks, hits)) for g in gold)

def evaluate(retr, qs_, chunks):
    out = {}
    for typ in ("single", "lookup", "multi"):
        sub = [q for q in qs_ if q["type"] == typ]
        out[typ] = sum(evidence(chunks, retr(q["q"]), q["gold"]) for q in sub) / len(sub)
    return out

cmd = sys.argv[1] if len(sys.argv) > 1 else ""
if cmd == "chunking":
    cnt = Counter(q["type"] for q in qs)
    print(f"{len(docs)} documents, {sum(len(d['text'].split()) for d in docs)} words; {cnt['single']} single-hop, {cnt['lookup']} exact-lookup and {cnt['multi']} multi-hop questions")
    print("chunking               chunks  dense recall (single)  dense recall (multi)")
    for size, ov, ctx, label in ((1, 0, False, "1 sentence"), (2, 1, False, "2 sentences"), (4, 1, False, "whole doc (4)"), (2, 1, True, "2 sentences + context")):
        ch, dn, bm = setup(size, ov, ctx); r = evaluate(lambda q: dn.search(q, 3), qs, ch)
        print(f"{label:<22}{len(ch):>6}  {pct(r['single']):>20}  {pct(r['multi']):>20}")
    ch, dn, bm = setup(2, 1)
    d = next(x for x in docs if x["companies"][0] == "Northbridge Capital" and x["kind"] == "filing")
    print("\nwhy: in the plain 2-sentence chunks the regulator sentence starts with 'Its principal regulator is...':")
    print("  ", [c["text"][:70] for c in ch if c["doc"] == d["id"]][1])
elif cmd == "hybrid":
    ch, dn, bm = setup(2, 1, True)
    systems = {
        "dense only (top 3)": lambda q: dn.search(q, 3),
        "BM25 only (top 3)": lambda q: bm.search(q, 3),
        "hybrid RRF k=60 (top 3)": lambda q: rt.rrf([dn.search(q, 20), bm.search(q, 20)], 60, 3),
        "hybrid RRF k=1 (top 3)": lambda q: rt.rrf([dn.search(q, 20), bm.search(q, 20)], 1, 3),
        "hybrid RRF + rerank (top 3)": lambda q: rt.rerank(q, ch, rt.rrf([dn.search(q, 20), bm.search(q, 20)], 60, 20), 3),
    }
    single = [q for q in qs if q["type"] == "lookup"]
    print("system                          lookup recall@3   lookup precision@1   multi-hop recall@3")
    for name, f in systems.items():
        r = evaluate(f, qs, ch); p1 = sum(DOCBY[docs_of(ch, f(q["q"]))[0]]["id"] in q["gold"] for q in single) / len(single)
        print(f"{name:<30}  {pct(r['lookup']):>15}   {pct(p1):>18}   {pct(r['multi']):>18}")
    q = next(x for x in qs if x["type"] == "single")
    print("\nexample:", q["q"])
    for label, hits in (("dense", dn.search(q["q"], 3)), ("bm25", bm.search(q["q"], 3))):
        print(f"  {label}: " + ", ".join(ch[i]["id"] + f" ({s:.2f})" for s, i in hits))
    print("  raw scores are not comparable (cosine 0-1 vs BM25 unbounded), which is why RRF fuses ranks, not scores")
elif cmd == "hnsw":
    from rag import hnsw_demo; hnsw_demo.run()
elif cmd == "hnswfilter":
    from rag import hnsw_demo; hnsw_demo.filtered()
elif cmd == "mismatch":
    ch, dn, bm = setup(2, 1, True)
    class Other:                                                  # a second embedding model: same idea, different hash space
        def __init__(self): self.vecs = None
    def embed_b(text):
        v = [0.0] * rt.DIM; t = rt.toks(text)
        for w in t + [a + "_" + b for a, b in zip(t, t[1:])]:
            h = rt.hash_str("v2:" + w); v[h % rt.DIM] += 1.0 if (h >> 8) % 2 else -1.0
        n = sum(x * x for x in v) ** 0.5 or 1.0; return [x / n for x in v]
    single = [q for q in qs if q["type"] == "single"]
    def recall(qemb):
        ok = 0
        for q in single:
            qv = qemb(q["q"]); top = sorted(range(len(dn.vecs)), key=lambda i: -rt.dot(qv, dn.vecs[i]))[:3]
            ok += all(g in {ch[i]["doc"] for i in top} for g in q["gold"])
        return ok / len(single)
    print(f"documents embedded with model A; queries embedded with model A: recall@3 {recall(rt.embed):.0%}")
    print(f"documents embedded with model A; queries embedded with model B: recall@3 {recall(embed_b):.0%}")
    print("both models return unit vectors of the same dimension, so nothing raises an error")
elif cmd == "fusion":
    ch, dn, bm = setup(2, 1, True); qq = [q["q"] for q in qs if q["type"] == "lookup"][:5]
    d = [s for q in qq for s, _ in dn.search(q, 20)]; b = [s for q in qq for s, _ in bm.search(q, 20)]
    print(f"dense cosine scores:  {min(d):.2f} .. {max(d):.2f}     BM25 scores: {min(b):.2f} .. {max(b):.2f}")
    print(f"sum of raw scores lets BM25 move the total about {(max(b) - min(b)) / (max(d) - min(d)):.0f} times more than dense does; RRF uses only the ranks (1/(60+rank)), so both lists count the same")
    q = qq[0]; a = dn.search(q, 5); c = bm.search(q, 5)
    print("example:", q)
    print("  rank  dense id (score)         bm25 id (score)")
    for i in range(3): print(f"  {i + 1:>4}  {ch[a[i][1]]['id']:<10} ({a[i][0]:.2f})        {ch[c[i][1]]['id']:<10} ({c[i][0]:.2f})")
elif cmd == "graph":
    rels = graphrag.extract(docs)
    mentions = {x for s, r, o, d in rels for x in (s, o) if r in ("subsidiary_of", "relies_on")} | {s for s, r, o, d in rels}
    raw_nodes = {x for s, r, o, d in rels for x in ((s, o) if r in ("subsidiary_of", "relies_on", "fined_by") else (s,))}
    res = graphrag.resolve(rels, corpus.COMPANIES)
    comp_nodes = {x for s, r, o, d in res for x in (s, o) if r in ("subsidiary_of", "relies_on")} | {s for s, r, o, d in res}
    print(f"relations extracted: {len(rels)}  ({Counter(r for _, r, _, _ in rels)})")
    print(f"distinct company mentions before resolution: {len({s for s,_,_,_ in rels} | {o for s,r,o,_ in rels if r in ('subsidiary_of','relies_on')})}")
    print(f"distinct company nodes after resolution:    {len({s for s,_,_,_ in res} | {o for s,r,o,_ in res if r in ('subsidiary_of','relies_on')})}  (true companies: {len(corpus.COMPANIES)})")
    sample = [(s, d) for s, r, o, d in rels if r == "subsidiary_of"][:3]
    print("example mentions of one entity:", sorted({s for s, _, _, _ in rels if s.lower().startswith('northbridge')} | {o for _, r, o, _ in rels if o.lower().startswith('northbridge')}))
    # graph density with and without resolution
    raw = len({s for s,_,_,_ in rels} | {o for s,r,o,_ in rels if r in ('subsidiary_of','relies_on')})
    print(f"without resolution the graph would hold {raw} company nodes for 20 real companies: each firm appears under about {raw / 20:.1f} names, so its edges are split across duplicates")
    # multi-hop by graph traversal
    parent = {s: o for s, r, o, _ in res if r == "subsidiary_of"}; fined = {s: o for s, r, o, _ in res if r == "fined_by"}
    ok = tot = 0
    for q in [x for x in qs if x["type"] == "multi" and x["q"].startswith("Which regulator fined")]:
        c = re.search(r"parent company of (.+?)\?", q["q"]).group(1); tot += 1; ok += fined.get(parent.get(c)) == q["key"]
    print(f"graph traversal (child -> parent -> fined_by) answers {ok} of {tot} parent-fine questions correctly")
elif cmd == "global":
    rels = graphrag.resolve(graphrag.extract(docs), corpus.COMPANIES)
    edges = [(s, o) for s, r, o, _ in rels if r in ("subsidiary_of", "relies_on")]
    comps = graphrag.label_propagation(set(corpus.COMPANIES), edges)
    risks = defaultdict(list)
    for s, r, o, _ in rels:
        if r == "has_risk": risks[s].append(o)
    print(f"communities: {len(comps)}  sizes {[len(c) for c in comps]}")
    true = Counter(x for v in facts["risks"].values() for x in v)
    print("question: Which risk themes dominate across the firms?   truth:", true.most_common(3))
    # naive RAG: the top 5 chunks for the question
    ch, dn, bm = setup(2, 1); q = "Which risk themes dominate across all the firms in the filings?"
    hits = rt.rrf([dn.search(q, 20), bm.search(q, 20)], 60, 5)
    naive = Counter(r for _, i in hits for r in rt.RISK_RE.findall(ch[i]["text"])) if hasattr(rt, "RISK_RE") else None
    cnt = Counter()
    for _, i in hits:
        for r in corpus.RISKS:
            if r in ch[i]["text"]: cnt[r] += 1
    print("naive RAG (top 5 chunks) sees only:", cnt.most_common(3), f"from {len(set(ch[i]['doc'] for _, i in hits))} documents")
    # global search: map over communities (a summary per community), then reduce
    summaries = []
    for c in comps:
        cr = Counter(x for n in c for x in risks.get(n, [])); summaries.append((c, cr))
    reduce = Counter()
    for c, cr in summaries: reduce.update(cr)
    print("GraphRAG global search: map step wrote", len(summaries), "community summaries; reduce step ->", reduce.most_common(3))
    print("local question (one entity) uses entity neighbourhoods instead; global questions use community summaries")
elif cmd in ("agent", "ragas"):
    ch, dn, bm = setup(2, 1, True)
    def hybrid(q, k=3): return rt.rerank(q, ch, rt.rrf([dn.search(q, 20), bm.search(q, 20)], 60, 20), k)
    def texts(hits): return " ".join(ch[i]["text"] for _, i in hits)
    def reader(q, context):
        """Answers from the context only: finds the regulator the context names for the entity in the question, else says unknown."""
        m = re.search(r"(?:regulator of|fined the parent company of|supplier of) (.+?)\?", q)
        ent = m.group(1) if m else None
        if "principal regulator" in q or "regulator of" in q:
            r = re.search(r"\[" + re.escape(ent or "") + r"\].*?principal regulator is the ([A-Za-z ]+?)\.", context, re.S)
            return (r.group(1) if r.group(1) in corpus.REGULATORS else {v: k for k, v in corpus.REGULATORS.items()}.get(r.group(1))) if r else None
        if "fined the parent" in q:
            par = re.search(r"\[" + re.escape(ent or "") + r"\][^\[]*?wholly owned subsidiary of ([A-Za-z ]+?)\.", context)
            if not par: return None
            f = re.search(r"\[" + re.escape(par.group(1)) + r"\] In 2025 the (\w+) fined", context)
            return f.group(1) if f else None
        return None
    def naive_answer(q): ctx = texts(hybrid(q)); return reader(q, ctx), ctx, 1
    def route(q): return "multi" if re.search(r"parent company of|supplier of", q) else "single"
    def grade(q, ctx): return reader(q, ctx) is not None          # does the context contain what is needed to answer?
    def agentic_answer(q, max_loops=3):
        ctx, calls, kind = texts(hybrid(q)), 1, route(q)
        steps = [f"route={kind}"]
        if kind == "multi" and "parent company of" in q:
            ent = re.search(r"parent company of (.+?)\?", q).group(1)
            par = re.search(r"wholly owned subsidiary of ([A-Za-z ]+?)\.", texts(hybrid(f"{ent} subsidiary of which parent company")))
            calls += 1; steps.append(f"hop 1: parent of {ent} = {par.group(1) if par else '?'}")
            if par: ctx += " " + texts(hybrid(f"{par.group(1)} was fined by which regulator in 2025", 3)); calls += 1; steps.append(f"hop 2: fine of {par.group(1)}")
        loops = 0
        while not grade(q, ctx) and loops < max_loops - 1:                  # corrective step: widen retrieval, then stop
            loops += 1; calls += 1; steps.append(f"grader: unsupported -> corrective retrieval (top {3 + 3 * loops})")
            ctx += " " + texts(hybrid(q, 3 + 3 * loops))
        ans = reader(q, ctx)
        return ans if grade(q, ctx) else None, ctx, calls, steps
    typed = [q for q in qs if q["type"] in ("single", "multi") and (q["q"].startswith("Who is") or q["q"].startswith("Which regulator fined"))]
    if cmd == "agent":
        for typ in ("single", "multi"):
            sub = [q for q in typed if q["type"] == typ]
            n_ok = sum(naive_answer(q["q"])[0] == q["key"] for q in sub); a_ok = sum(agentic_answer(q["q"])[0] == q["key"] for q in sub)
            calls = sum(agentic_answer(q["q"])[2] for q in sub) / len(sub)
            print(f"{typ:<7} questions ({len(sub)}): naive single-pass {n_ok}/{len(sub)} correct, agentic {a_ok}/{len(sub)} correct, avg retrieval calls {calls:.1f}")
        q = next(x for x in typed if x["type"] == "multi")
        ans, ctx, calls, steps = agentic_answer(q["q"])
        print("\ntrace for:", q["q"]); [print("  ", s) for s in steps]; print(f"   answer: {ans} (expected {q['key']}), {calls} retrieval calls")
        # a question with no answer in the corpus: the loop must stop, not spin
        ans, ctx, calls, steps = agentic_answer("Who is the principal regulator of Zenith Mutual?")
        print("\nunanswerable question: " + ("; ".join(steps)) + f" -> answer {ans}, stopped after {calls} calls (cap 3)")
    else:
        def score(name, answer_fn):
            cp = cr = fa = ar = 0
            for q in typed:
                out = answer_fn(q["q"]); ans, ctx = out[0], out[1]
                got_docs = {c["doc"] for c in ch if c["text"] in ctx}
                rel = [c for c in ch if c["text"] in ctx]
                cp += sum(c["doc"] in q["gold"] for c in rel) / max(1, len(rel))                       # context precision: retrieved chunks that are relevant
                cr += sum(g in got_docs for g in q["gold"]) / len(q["gold"])                           # context recall: gold evidence that was retrieved
                fa += (ans is None) or (re.search(rf"\b{ans}\b|{corpus.REGULATORS[ans]}", ctx) is not None)  # faithfulness: the answer is supported by the context
                ar += ans == q["key"]                                                                  # answer correctness
            n = len(typed); print(f"{name:<22} {cp / n:>10.2f} {cr / n:>10.2f} {fa / n:>12.2f} {ar / n:>10.2f}")
        print(f"{len(typed)} questions: {sum(q['type']=='single' for q in typed)} single-hop, {sum(q['type']=='multi' for q in typed)} multi-hop")
        print("pipeline               ctx prec.  ctx recall  faithfulness  answer ok")
        score("naive hybrid, 1 pass", naive_answer); score("agentic loop", lambda q: agentic_answer(q)[:2])
        # a hallucinating reader: guesses FCA when the context does not support an answer
        def guessing(q): a, c, _ = naive_answer(q); return (a or "FCA"), c
        score("naive + guessing reader", guessing)
        print("faithfulness counts an answer as supported only if the regulator appears in the retrieved context; a reader that guesses when evidence is missing is caught by it")
elif cmd == "cache":
    base = ["Halden Group", "Orion Data Services", "Marlowe Insurance", "Cobalt Bank", "Harlow Custody"]
    pairs = []
    for c in base:
        q = f"Who is the principal regulator of {c}?"
        pairs.append((q, f"Which regulator is the principal regulator for {c}?", "hit"))          # a true paraphrase
        pairs.append((q, f"Which firms is the principal regulator of {c} not responsible for?", "miss"))    # negation: different meaning
        other = [x for x in base if x != c][0]
        pairs.append((q, f"Who is the principal regulator of {other}?", "miss"))                   # different entity
        pairs.append((q, f"Who was the principal regulator of {c} in 2019?", "miss"))              # different time
    sims = [(rt.dot(rt.embed(a), rt.embed(b)), kind, b) for a, b, kind in pairs]
    print("pair type                         similarity (min .. max)")
    for kind, name in (("hit", "true paraphrase (should hit)"), ("miss", "different meaning (must miss)")):
        v = [x[0] for x in sims if x[1] == kind]; print(f"{name:<33} {min(v):.2f} .. {max(v):.2f}   n={len(v)}")
    print("\nthreshold  hits on paraphrases  false hits on different meanings")
    for th in (0.5, 0.6, 0.7, 0.8, 0.9, 0.95):
        h = sum(1 for x in sims if x[1] == "hit" and x[0] >= th); f = sum(1 for x in sims if x[1] == "miss" and x[0] >= th)
        print(f"{th:>9.2f}  {h:>8} of {sum(1 for x in sims if x[1]=='hit')}  {f:>16} of {sum(1 for x in sims if x[1]=='miss')}")
    worst = max((x for x in sims if x[1] == "miss"), key=lambda x: x[0]); print(f"closest wrong match ({worst[0]:.2f}): {worst[2]}")
    # permission-aware cache
    print("\npermission scope: two users ask the same question; one may read restricted documents")
    users = {"analyst-A": "restricted", "analyst-B": "public"}
    answers = {"restricted": "Fine of 35 million pounds (restricted enforcement file)", "public": "No public information on a fine"}
    cache_global, cache_scoped, leaks_g, leaks_s = {}, {}, 0, 0
    q = "Has Halden Group been fined?"
    for u, scope in users.items():
        a = answers[scope]
        if q in cache_global and cache_global[q] != a: leaks_g += 1
        cache_global.setdefault(q, a)
        key = (q, scope)
        if key in cache_scoped and cache_scoped[key] != a: leaks_s += 1
        cache_scoped.setdefault(key, a)
    print(f"cache keyed by question only: user B received analyst A's restricted answer: {'yes' if leaks_g else 'no'}; cache keyed by (question, permission scope): {'yes' if leaks_s else 'no'}")
    # prefix caching
    print("\nprefix cache (provider caches the longest identical prefix, in blocks of 128 tokens):")
    SYS, TOOLS, CTX, QN, BLOCK = 1800, 900, 1200, 30, 128
    def cached(prefix_len): return (prefix_len // BLOCK) * BLOCK
    total = SYS + TOOLS + CTX + QN; price_in, price_cached = 1.0, 0.1
    def saved(pl): c = cached(pl); return 1 - ((total - c) * price_in + c * price_cached) / (total * price_in)
    cases = [("system + tools first, context last", SYS + TOOLS), ("timestamp at the top of the system prompt", 0),
             ("version string edited at token 1,790", 1790), ("tools reordered between requests", SYS), ("same prompt, new retrieved context only", SYS + TOOLS)]
    print(f"prompt = {SYS} system + {TOOLS} tools + {CTX} context + {QN} question = {total} tokens")
    for name, pl in cases: print(f"  {name:<44} shared prefix {pl:>5} -> cached {cached(pl):>5} tokens, input cost saved {saved(pl) * 100:>3.0f}%")
elif cmd == "bench":
    import random as _r
    R = _r.Random(5)
    noise = [{"id": f"N{i:05d}", "kind": "commentary", "companies": [R.choice(corpus.COMPANIES)],
              "text": f"Analysts note that {R.choice(corpus.RISKS)} remains a sector wide concern for {R.choice(corpus.COMPANIES)} and peers. {R.choice(list(corpus.REGULATORS))} guidance on {R.choice(['capital buffers','reporting','outsourcing','stress testing'])} is expected this year. Filing {i} mentions {R.choice(corpus.RISKS)} and {R.choice(corpus.PEOPLE)}."} for i in range(4000)]
    big = docs + noise; ch = corpus.chunks(big, 2, 1, True); dn, bm = rt.Dense(ch), rt.BM25(ch)
    print(f"index: {len(big):,} documents, {len(ch):,} chunks, {rt.DIM}-dimension vectors (plain Python on one core, so absolute times are far slower than a production engine)")
    queries = [q["q"] for q in qs for _ in range(1)] * 10; R.shuffle(queries); queries = queries[:300]
    def p(v, x): v = sorted(v); return v[min(len(v) - 1, int(len(v) * x))]
    def timeit(fn, qs_):
        t = []
        for q in qs_:
            t0 = time.perf_counter(); fn(q); t.append((time.perf_counter() - t0) * 1000)
        return t
    hy = lambda q: rt.rrf([dn.search(q, 20), bm.search(q, 20)], 60, 20)
    rows = [("dense only", lambda q: dn.search(q, 3)), ("BM25 only", lambda q: bm.search(q, 3)), ("hybrid RRF (top 20)", hy), ("hybrid + rerank (top 3)", lambda q: rt.rerank(q, ch, hy(q), 3))]
    print("pipeline                         p50 ms    p99 ms")
    base = None
    for name, fn in rows:
        t = timeit(fn, queries); print(f"{name:<30} {p(t, .5):>8.1f}  {p(t, .99):>8.1f}")
        if name.startswith("hybrid + rerank"): base = t
    # semantic cache in front: exact-normalised lookup first, then embedding similarity over cached entries
    cache, cvec = {}, []
    def cached(q):
        key = re.sub(r"\W+", " ", q.lower()).strip()
        if key in cache: return cache[key]
        qv = rt.embed(q)
        for v, k in cvec:
            if rt.dot(qv, v) >= 0.97: return cache[k]
        r = rt.rerank(q, ch, hy(q), 3); cache[key] = r; cvec.append((qv, key)); return r
    stream = [R.choice(queries[:60]) for _ in range(300)]                         # a skewed stream: many repeats
    t = timeit(cached, stream); hit_rate = 1 - len(cache) / len(stream)
    print(f"{'+ cache (threshold 0.97)':<30} {p(t, .5):>8.1f}  {p(t, .99):>8.1f}   hit rate {hit_rate * 100:.0f}% on a stream with 60 distinct questions out of 300")
    print("p99 stays high with a cache because a miss still pays the full path; the cache lowers the median and the cost, not the tail")
else:
    print("usage: python lab.py chunking|hybrid|hnsw|hnswfilter|mismatch|fusion|graph|global|agent|ragas|cache|bench")
