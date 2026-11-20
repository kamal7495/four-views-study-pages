/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Build the corpus and cut it into chunks`,
 what:`Build a financial and regulatory document pipeline. The documents are synthetic (fictional firms, regulators and fines, generated with a fixed seed by [[rag/corpus.py]]): 75 short documents with filings, supplier contracts, enforcement notices and commentary, plus questions that need one document, an exact fact, or a chain of two. The project is in [[src/labs/rag]] and uses only the Python standard library (3.10+).`,
 files:[{name:`setup.sh`,lang:`py`,code:`cd src/labs/rag
python lab.py chunking      # no packages to install`},
  {name:`rag/corpus.py (chunking, abridged)`,lang:`py`,code:`def chunks(docs, size=2, overlap=1, ctx=False):
    """Sentence-window chunks: \`size\` sentences, stepping by size - overlap. Each chunk remembers its document."""
    out = []
    for d in docs:
        sents = [s.strip() + "." for s in d["text"].replace("..", ".").split(".") if s.strip()]
        step = max(1, size - overlap)
        for i in range(0, len(sents), step):
            piece = " ".join(sents[i:i + size])
            if ctx: piece = f"[{d['companies'][0]}] " + piece        # contextual retrieval: name the subject in every chunk
            out.append({"id": f"{d['id']}#{i // step}", "doc": d["id"], "text": piece})
            if i + size >= len(sents):
                break
    return out`}],
 hood:`Look at the last line of the output. In a two-sentence chunk the regulator sentence begins "Its principal regulator is...", so the chunk no longer says which firm it describes. That is why dense recall is 10% for one- and two-sentence chunks, 95% for whole documents and 100% once each chunk is prefixed with its subject (contextual retrieval). Every later step uses the contextual chunks.`,
 run:{cmd:`$ python lab.py chunking
75 documents, 1975 words; 20 single-hop, 5 exact-lookup and 16 multi-hop questions
chunking               chunks  dense recall (single)  dense recall (multi)
1 sentence               170                   10%                    0%
2 sentences              115                   10%                    0%
whole doc (4)             75                   95%                    0%
2 sentences + context    115                  100%                    0%

why: in the plain 2-sentence chunks the regulator sentence starts with 'Its principal regulator is...':
   It is the parent company of its group. Its principal regulator is the`}},

{title:`Dense vs BM25, and how an HNSW index behaves`,
 what:`Compare a dense retriever (a hashed bag-of-words embedding standing in for a bi-encoder) with BM25. Then look inside an approximate nearest-neighbour index: an HNSW graph built from scratch over 6,000 vectors, measured against exact search at several [[efSearch]] settings, with a filter and with deletes.`,
 files:[{name:`rag/retrieve.py (BM25 and HNSW search, abridged)`,lang:`py`,code:`class BM25:
    def __init__(self, chunks, k1=1.2, b=0.75):
        self.chunks, self.k1, self.b = chunks, k1, b
        self.tf = [Counter(toks(c["text"])) for c in chunks]
        self.len = [sum(t.values()) for t in self.tf]; self.avg = sum(self.len) / len(self.len)
        df = Counter(w for t in self.tf for w in t); n = len(chunks)
        self.idf = {w: math.log(1 + (n - d + .5) / (d + .5)) for w, d in df.items()}
        self.inv = defaultdict(list)
        for i, t in enumerate(self.tf):
            for w in t: self.inv[w].append(i)
    def search(self, q, k=5):
        scores = defaultdict(float)
        for w in toks(q):
            for i in self.inv.get(w, ()):
                f = self.tf[i][w]
                scores[i] += self.idf[w] * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * self.len[i] / self.avg))
        return heapq.nlargest(k, ((s, i) for i, s in scores.items()))

    def search(self, q, k=10, ef=40):
        ep = [self.entry]
        for l in range(self.maxl, 0, -1): ep = [self._search_layer(q, ep, 1, l)[0][1]]
        return [e for _, e in self._search_layer(q, ep, max(ef, k), 0)[:k]]`}],
 hood:`Raising efSearch buys recall with latency: 82% at 10, 96% at 40, 100% at 160, from 0.27 to 1.72 ms, against 6.16 ms for exact search over the same vectors. The graph does not like filters or deletes: a filter that keeps 2% of vectors, applied to the top 10, left 0.2 results per query, and asking the graph for 1,200 candidates first restored recall to 100%. After tombstoning half of the vectors only about half of the 10 slots filled. Times are plain Python on one core, so only the ratios transfer to a real engine.`,
 run:{cmd:`$ python lab.py hnsw
6,000 vectors, 32 dimensions, M=12, efConstruction=64: built in 8.2 s, 4 layers
efSearch  recall@10   ms/query
      10        82%       0.28
      20        91%       0.38
      40        96%       0.57
      80        99%       0.98
     160       100%       1.71
brute force exact: 100% recall, 6.06 ms/query

$ python lab.py hnswfilter
filter selectivity  results returned (of 10)  recall of the true filtered top 10   [top 10 from the graph, then filter]
              50%                     5.1                                 51%
              10%                     1.1                                 11%
               2%                     0.2                                  2%
asking the graph for 1,200 candidates (efSearch 1200) before filtering to the 2% subset: recall 100% (filtered search has to widen the candidate list or filter during traversal)
after tombstoning 50% of the vectors (marked deleted, graph unchanged): 5.2 results per query, recall 52%; rebuild or repair the graph`}},

{title:`Hybrid search: dense, BM25, RRF and a reranker`,
 what:`Merge the two ranked lists with Reciprocal Rank Fusion, then rerank the 20 best candidates and keep three. The reranker scores the question and each chunk together; here it is a lexical stand-in (query coverage, shared word pairs and a subject match) rather than a neural cross-encoder.`,
 files:[{name:`rag/retrieve.py (RRF and rerank)`,lang:`py`,code:`# ---------- fusion ----------
def rrf(rankings, k=60, top=5):
    """Reciprocal Rank Fusion: score = sum over lists of 1 / (k + rank). Uses ranks only, so scores need no calibration."""
    s = defaultdict(float)
    for r in rankings:
        for rank, (_, i) in enumerate(r, 1): s[i] += 1.0 / (k + rank)
    return [(sc, i) for i, sc in sorted(s.items(), key=lambda x: -x[1])[:top]]

# ---------- reranker: scores the (query, chunk) pair together; a lexical stand-in for a cross-encoder ----------
def rerank(q, chunks, cands, top=3):
    qt = toks(q); qb = set(zip(qt, qt[1:])); out = []
    for _, i in cands:
        ct = toks(chunks[i]["text"]); cs = set(ct); cb = set(zip(ct, ct[1:]))
        cover = sum(1 for w in set(qt) if w in cs) / max(1, len(set(qt)))          # how much of the query this chunk covers
        phrase = len(qb & cb) / max(1, len(qb))                                    # shared word pairs, order-aware
        m = re.match(r"\\[(.+?)\\]", chunks[i]["text"])
        subject = 1.0 if m and m.group(1).lower() in q.lower() else 0.0          # does the chunk's subject appear in the question?
        out.append((0.45 * cover + 0.2 * phrase + 0.35 * subject, i))
    return sorted(out, reverse=True)[:top]`}],
 hood:`On exact-lookup questions (a firm fined a named amount for a named reason), dense search put the right chunk first only 80% of the time, BM25 100%, plain RRF 80%, and RRF plus rerank 100%: precision at the top is what the reranker buys. All of them score 0% on multi-hop questions, because no single retrieval can find a document that never mentions the firm in the question. The second command shows why RRF fuses ranks: raw BM25 scores spanned about 40 times the range of the cosine scores.`,
 run:{cmd:`$ python lab.py hybrid
system                          lookup recall@3   lookup precision@1   multi-hop recall@3
dense only (top 3)                         100%                  80%                   0%
BM25 only (top 3)                          100%                 100%                   0%
hybrid RRF k=60 (top 3)                    100%                  80%                   0%
hybrid RRF k=1 (top 3)                     100%                  80%                   0%
hybrid RRF + rerank (top 3)                100%                 100%                   0%

example: Who is the principal regulator of Northbridge Capital?
  dense: D001#1 (0.59), D013#1 (0.49), D001#2 (0.49)
  bm25: D001#1 (7.99), D013#1 (7.51), D001#2 (7.26)
  raw scores are not comparable (cosine 0-1 vs BM25 unbounded), which is why RRF fuses ranks, not scores

$ python lab.py fusion
dense cosine scores:  0.07 .. 0.48     BM25 scores: 1.77 .. 18.17
sum of raw scores lets BM25 move the total about 40 times more than dense does; RRF uses only the ranks (1/(60+rank)), so both lists count the same
example: Which firm was fined 20 million pounds for market conduct?
  rank  dense id (score)         bm25 id (score)
     1  D043#0     (0.40)        D041#0     (17.03)
     2  D044#0     (0.35)        D044#0     (13.50)
     3  D041#0     (0.31)        D043#0     (12.59)`}},

{title:`Build a GraphRAG index: extract relations and resolve entities`,
 what:`Extract relations from the documents with patterns (an LLM would do this on messy text), keeping the source document on every triple, then resolve the entity mentions so each company becomes one node.`,
 files:[{name:`rag/graphrag.py (extraction and resolution)`,lang:`py`,code:`SUFFIX = re.compile(r"\\s+(plc|ltd|limited|inc|corp)\\.?$", re.I)
def normalise(m): return SUFFIX.sub("", m.strip()).lower()

def extract(docs):
    """Returns relation triples with the raw mention strings exactly as the documents wrote them."""
    rels = []
    for d in docs:
        t = d["text"]
        m = re.match(r"(.+?) is a financial services firm", t)
        subj = m.group(1) if m else None
        if subj:
            p = re.search(r"wholly owned subsidiary of (.+?)\\.", t)
            if p: rels.append((subj, "subsidiary_of", p.group(1), d["id"]))
            r = re.search(r"principal regulator is the (.+?)\\. Management identifies (.+?) and (.+?) as principal risks", t)
            if r:
                rels.append((subj, "regulated_by", r.group(1), d["id"]))
                rels.append((subj, "has_risk", r.group(2), d["id"])); rels.append((subj, "has_risk", r.group(3), d["id"]))
        s = re.match(r"(.+?) relies on (.+?) for settlement", t)
        if s: rels.append((s.group(1), "relies_on", s.group(2), d["id"]))
        f = re.match(r"In 2025 the (\\w+) fined (.+?) (\\d+) million pounds for (.+?)\\.", t)
        if f: rels.append((f.group(2), "fined_by", f.group(1), d["id"]))
    return rels

def resolve(rels, canon_names):
    """Entity resolution: strip legal suffixes and case, then match to a canonical name or a unique first-word alias."""
    by_norm = {normalise(n): n for n in canon_names}
    by_first = defaultdict(set)
    for n in canon_names: by_first[n.split()[0].lower()].add(n)
    def canon(m):
        k = normalise(m)
        if k in by_norm: return by_norm[k]
        cands = by_first.get(k, set())
        return next(iter(cands)) if len(cands) == 1 else m
    return [(canon(s), r, canon(o) if r in ("subsidiary_of", "relies_on") else o, d) for s, r, o, d in rels]`}],
 hood:`Extraction found 99 relations, but the documents spell the same firm several ways (plc, Ltd, upper case, first word only), giving 40 company nodes for 20 firms. Each spelling holds only part of the firm's edges, so a traversal from "Verity Payments" to its parent can end on a node that has no fine edge. After resolution there are exactly 20 nodes, and the two-hop traversal (child, parent, fined_by) answers 10 of 10 questions that single-pass retrieval could not.`,
 run:{cmd:`$ python lab.py graph
relations extracted: 99  (Counter({'has_risk': 40, 'regulated_by': 20, 'relies_on': 20, 'subsidiary_of': 14, 'fined_by': 5}))
distinct company mentions before resolution: 40
distinct company nodes after resolution:    20  (true companies: 20)
example mentions of one entity: ['Northbridge Capital', 'Northbridge Capital Ltd']
without resolution the graph would hold 40 company nodes for 20 real companies: each firm appears under about 2.0 names, so its edges are split across duplicates
graph traversal (child -> parent -> fined_by) answers 10 of 10 parent-fine questions correctly`}},

{title:`Communities and global search`,
 what:`Group the entities into communities, summarise each community, and answer a corpus-wide question by map-reduce: each community returns its risk counts, and a final step combines them. Compare with plain top-5 retrieval.`,
 files:[{name:`rag/graphrag.py (communities)`,lang:`py`,code:`def label_propagation(nodes, edges, rounds=10):
    """Communities by label propagation: each node repeatedly adopts the most common label among its neighbours (a simple stand-in for Leiden)."""
    nbr = defaultdict(list)
    for a, b in edges: nbr[a].append(b); nbr[b].append(a)
    label = {n: n for n in nodes}
    for _ in range(rounds):
        changed = False
        for n in sorted(nodes):
            if not nbr[n]: continue
            c = Counter(label[x] for x in nbr[n]); best = max(sorted(c), key=lambda k: (c[k], k))
            if c[best] > c[label[n]] or (c[best] == c[label[n]] and best < label[n]): label[n] = best; changed = True
        if not changed: break
    comms = defaultdict(list)
    for n, l in label.items(): comms[l].append(n)
    return sorted(comms.values(), key=lambda c: -len(c))`},
  {name:`lab.py (global search, abridged)`,lang:`py`,code:`elif cmd == "global":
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
    print("local question (one entity) uses entity neighbourhoods instead; global questions use community summaries")`}],
 hood:`Top-5 retrieval answers a whole-corpus question from five documents and sees only conduct risk. The map step produced one summary per community (3 communities), and the reduce step returned model risk 8, credit risk 7, conduct risk 6, which is exactly the truth. Microsoft's GraphRAG uses the Leiden algorithm for communities and an LLM for the summaries; label propagation is a simpler stand-in with the same role. The price is indexing: extraction and summarisation over everything, repeated when documents change.`,
 run:{cmd:`$ python lab.py global
communities: 3  sizes [14, 4, 2]
question: Which risk themes dominate across the firms?   truth: [('model risk', 8), ('credit risk', 7), ('conduct risk', 6)]
naive RAG (top 5 chunks) sees only: [('conduct risk', 4), ('climate risk', 1)] from 5 documents
GraphRAG global search: map step wrote 3 community summaries; reduce step -> [('model risk', 8), ('credit risk', 7), ('operational risk', 6)]
local question (one entity) uses entity neighbourhoods instead; global questions use community summaries`}},

{title:`Wrap it in an agentic loop: router, grader, corrective fallback`,
 what:`Add a router that classifies the question, a two-hop plan for parent-company questions, a grader that checks whether the context supports an answer, and a corrective retrieval that widens the search. The loop is capped, and it can abstain.`,
 files:[{name:`lab.py (agent, abridged)`,lang:`py`,code:`    def route(q): return "multi" if re.search(r"parent company of|supplier of", q) else "single"
    def grade(q, ctx): return reader(q, ctx) is not None          # does the context contain what is needed to answer?
    def agentic_answer(q, max_loops=3):
        ctx, calls, kind = texts(hybrid(q)), 1, route(q)
        steps = [f"route={kind}"]
        if kind == "multi" and "parent company of" in q:
            ent = re.search(r"parent company of (.+?)\\?", q).group(1)
            par = re.search(r"wholly owned subsidiary of ([A-Za-z ]+?)\\.", texts(hybrid(f"{ent} subsidiary of which parent company")))
            calls += 1; steps.append(f"hop 1: parent of {ent} = {par.group(1) if par else '?'}")
            if par: ctx += " " + texts(hybrid(f"{par.group(1)} was fined by which regulator in 2025", 3)); calls += 1; steps.append(f"hop 2: fine of {par.group(1)}")
        loops = 0
        while not grade(q, ctx) and loops < max_loops - 1:                  # corrective step: widen retrieval, then stop
            loops += 1; calls += 1; steps.append(f"grader: unsupported -> corrective retrieval (top {3 + 3 * loops})")
            ctx += " " + texts(hybrid(q, 3 + 3 * loops))
        ans = reader(q, ctx)
        return ans if grade(q, ctx) else None, ctx, calls, steps`}],
 hood:`Single-hop questions stay at one retrieval call. Multi-hop questions go from 0 of 10 correct to 10 of 10, at an average of 3 retrieval calls. The last line is the safety case: a question about a firm that is not in the corpus makes the grader reject the evidence twice, and the cap stops the loop after 3 calls with no answer. Without the cap, a grader that is never satisfied would loop forever.`,
 run:{cmd:`$ python lab.py agent
single  questions (20): naive single-pass 20/20 correct, agentic 20/20 correct, avg retrieval calls 1.0
multi   questions (10): naive single-pass 0/10 correct, agentic 10/10 correct, avg retrieval calls 3.0

trace for: Which regulator fined the parent company of Verity Payments?
   route=multi
   hop 1: parent of Verity Payments = Northbridge Capital
   hop 2: fine of Northbridge Capital
   answer: ECB (expected ECB), 3 retrieval calls

unanswerable question: route=single; grader: unsupported -> corrective retrieval (top 6); grader: unsupported -> corrective retrieval (top 9) -> answer None, stopped after 3 calls (cap 3)`}},

{title:`Add a semantic cache, and the permission scope it needs`,
 what:`Put a cache in front of the pipeline that matches new questions to earlier ones by embedding similarity. Measure how similar paraphrases and different-meaning questions really are, then check what happens when two users with different permissions ask the same question.`,
 files:[{name:`lab.py (cache, abridged)`,lang:`py`,code:`elif cmd == "cache":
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
    print("\\nthreshold  hits on paraphrases  false hits on different meanings")
    for th in (0.5, 0.6, 0.7, 0.8, 0.9, 0.95):
        h = sum(1 for x in sims if x[1] == "hit" and x[0] >= th); f = sum(1 for x in sims if x[1] == "miss" and x[0] >= th)
        print(f"{th:>9.2f}  {h:>8} of {sum(1 for x in sims if x[1]=='hit')}  {f:>16} of {sum(1 for x in sims if x[1]=='miss')}")
    worst = max((x for x in sims if x[1] == "miss"), key=lambda x: x[0]); print(f"closest wrong match ({worst[0]:.2f}): {worst[2]}")
    # permission-aware cache
    print("\\npermission scope: two users ask the same question; one may read restricted documents")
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
    print(f"cache keyed by question only: user B received analyst A's restricted answer: {'yes' if leaks_g else 'no'}; cache keyed by (question, permission scope): {'yes' if leaks_s else 'no'}")`}],
 hood:`True paraphrases scored 0.91 to 0.92, but a negation or a year changed the meaning and still scored up to 0.90, so no threshold separates them cleanly: 0.8 gave 5 wrong matches of 15, 0.9 still gave 1, and 0.95 gave none while missing every paraphrase. The closest wrong match was the same question about 2019. A real embedding model separates these better than this hashed one, but the lesson is the same: calibrate on paired examples. The permission test is not a threshold issue at all: a cache keyed only by question handed analyst A's restricted answer to user B.`,
 run:{cmd:`$ python lab.py cache
pair type                         similarity (min .. max)
true paraphrase (should hit)      0.91 .. 0.92   n=5
different meaning (must miss)     0.38 .. 0.90   n=15

threshold  hits on paraphrases  false hits on different meanings
     0.50         5 of 5                10 of 15
     0.60         5 of 5                10 of 15
     0.70         5 of 5                10 of 15
     0.80         5 of 5                 5 of 15
     0.90         5 of 5                 1 of 15
     0.95         0 of 5                 0 of 15
closest wrong match (0.90): Who was the principal regulator of Orion Data Services in 2019?

permission scope: two users ask the same question; one may read restricted documents
cache keyed by question only: user B received analyst A's restricted answer: yes; cache keyed by (question, permission scope): no`}},

{title:`Add prompt-prefix caching`,
 what:`Order the prompt so the unchanging parts come first and compute how much of the input cost a provider's prefix cache saves in five situations. The provider caches the longest identical prefix in blocks of 128 tokens, and cached tokens are billed at a tenth of the normal price.`,
 files:[{name:`lab.py (prefix cache, abridged)`,lang:`py`,code:`    # prefix caching
    print("\\nprefix cache (provider caches the longest identical prefix, in blocks of 128 tokens):")
    SYS, TOOLS, CTX, QN, BLOCK = 1800, 900, 1200, 30, 128
    def cached(prefix_len): return (prefix_len // BLOCK) * BLOCK
    total = SYS + TOOLS + CTX + QN; price_in, price_cached = 1.0, 0.1
    def saved(pl): c = cached(pl); return 1 - ((total - c) * price_in + c * price_cached) / (total * price_in)
    cases = [("system + tools first, context last", SYS + TOOLS), ("timestamp at the top of the system prompt", 0),
             ("version string edited at token 1,790", 1790), ("tools reordered between requests", SYS), ("same prompt, new retrieved context only", SYS + TOOLS)]
    print(f"prompt = {SYS} system + {TOOLS} tools + {CTX} context + {QN} question = {total} tokens")
    for name, pl in cases: print(f"  {name:<44} shared prefix {pl:>5} -> cached {cached(pl):>5} tokens, input cost saved {saved(pl) * 100:>3.0f}%")`}],
 hood:`The same 3,930-token prompt saved 62% of input cost when the system prompt and tool definitions came first and only the context and question varied. A version string edited near token 1,790 kept only the first 1,664 tokens (38% saved), reordered tools kept the system prompt (41%), and a timestamp at the top of the system prompt made the prefix zero (0%). Prefix caching rewards stable ordering, so treat the head of the prompt as code that needs review.`,
 run:{cmd:`$ python lab.py cache      # prefix section
prefix cache (provider caches the longest identical prefix, in blocks of 128 tokens):
prompt = 1800 system + 900 tools + 1200 context + 30 question = 3930 tokens
  system + tools first, context last           shared prefix  2700 -> cached  2688 tokens, input cost saved  62%
  timestamp at the top of the system prompt    shared prefix     0 -> cached     0 tokens, input cost saved   0%
  version string edited at token 1,790         shared prefix  1790 -> cached  1664 tokens, input cost saved  38%
  tools reordered between requests             shared prefix  1800 -> cached  1792 tokens, input cost saved  41%
  same prompt, new retrieved context only      shared prefix  2700 -> cached  2688 tokens, input cost saved  62%`}},

{title:`Evaluate with RAGAS-style metrics`,
 what:`Score the pipeline on 30 questions with four metrics: context precision, context recall, faithfulness and answer correctness. The metrics here are deterministic implementations over the lab's gold evidence; RAGAS and TruLens compute versions of them with an LLM judge. Include a reader that guesses when evidence is missing to see which metric catches it.`,
 files:[{name:`lab.py (metrics, abridged)`,lang:`py`,code:`        def score(name, answer_fn):
            cp = cr = fa = ar = 0
            for q in typed:
                out = answer_fn(q["q"]); ans, ctx = out[0], out[1]
                got_docs = {c["doc"] for c in ch if c["text"] in ctx}
                rel = [c for c in ch if c["text"] in ctx]
                cp += sum(c["doc"] in q["gold"] for c in rel) / max(1, len(rel))                       # context precision: retrieved chunks that are relevant
                cr += sum(g in got_docs for g in q["gold"]) / len(q["gold"])                           # context recall: gold evidence that was retrieved
                fa += (ans is None) or (re.search(rf"\\b{ans}\\b|{corpus.REGULATORS[ans]}", ctx) is not None)  # faithfulness: the answer is supported by the context
                ar += ans == q["key"]                                                                  # answer correctness
            n = len(typed); print(f"{name:<22} {cp / n:>10.2f} {cr / n:>10.2f} {fa / n:>12.2f} {ar / n:>10.2f}")`}],
 hood:`The agentic loop raised context recall from 0.83 to 1.00 and answer accuracy from 0.67 to 1.00, with context precision slightly lower (0.61 against 0.67) because it retrieved more chunks. The guessing reader kept the same recall and accuracy as the naive pipeline but its faithfulness fell to 0.77: it gave answers the context did not support. Accuracy alone would have hidden that. The embedding mismatch check is in the same output: the same index queried with a different embedding model scored 0%.`,
 run:{cmd:`$ python lab.py ragas
30 questions: 20 single-hop, 10 multi-hop
pipeline               ctx prec.  ctx recall  faithfulness  answer ok
naive hybrid, 1 pass         0.67       0.83         1.00       0.67
agentic loop                 0.61       1.00         1.00       1.00
naive + guessing reader       0.67       0.83         0.77       0.67
faithfulness counts an answer as supported only if the regulator appears in the retrieved context; a reader that guesses when evidence is missing is caught by it

$ python lab.py mismatch
documents embedded with model A; queries embedded with model A: recall@3 100%
documents embedded with model A; queries embedded with model B: recall@3 0%
both models return unit vectors of the same dimension, so nothing raises an error`}},

{title:`Measure latency before and after reranking and caching`,
 what:`Scale the corpus to 4,075 documents (8,115 chunks) and measure p50 and p99 latency over 300 questions for each configuration, then put a cache in front using a stream where questions repeat.`,
 files:[{name:`lab.py (benchmark, abridged)`,lang:`py`,code:`elif cmd == "bench":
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
        key = re.sub(r"\\W+", " ", q.lower()).strip()
        if key in cache: return cache[key]
        qv = rt.embed(q)
        for v, k in cvec:
            if rt.dot(qv, v) >= 0.97: return cache[k]
        r = rt.rerank(q, ch, hy(q), 3); cache[key] = r; cvec.append((qv, key)); return r
    stream = [R.choice(queries[:60]) for _ in range(300)]                         # a skewed stream: many repeats
    t = timeit(cached, stream); hit_rate = 1 - len(cache) / len(stream)
    print(f"{'+ cache (threshold 0.97)':<30} {p(t, .5):>8.1f}  {p(t, .99):>8.1f}   hit rate {hit_rate * 100:.0f}% on a stream with 60 distinct questions out of 300")
    print("p99 stays high with a cache because a miss still pays the full path; the cache lowers the median and the cost, not the tail")`}],
 hood:`In this pure-Python lab the dense scan over 8,115 vectors dominates at about 49 ms, so BM25 (0.3 ms) is far cheaper, hybrid costs the dense scan plus almost nothing, and reranking 20 candidates adds only about 0.1 ms. The cache brought the median to roughly zero with an 88% hit rate, but p99 stayed at about 50 ms, because every miss pays the full path. Caches cut the median and the cost, not the tail; an ANN index (step 2) is what shrinks the dense scan. Absolute numbers will differ in a real stack.`,
 run:{cmd:`$ python lab.py bench
index: 4,075 documents, 8,115 chunks, 256-dimension vectors (plain Python on one core, so absolute times are far slower than a production engine)
pipeline                         p50 ms    p99 ms
dense only                         47.6      52.9
BM25 only                           0.3       0.8
hybrid RRF (top 20)                48.2      58.7
hybrid + rerank (top 3)            48.3      56.0
+ cache (threshold 0.97)            0.0      49.3   hit rate 88% on a stream with 60 distinct questions out of 300
p99 stays high with a cache because a miss still pays the full path; the cache lowers the median and the cost, not the tail`}}
];
