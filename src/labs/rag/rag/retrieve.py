"""Retrieval building blocks in plain Python: hashed dense embeddings, BM25, HNSW, RRF, and a lexical reranker."""
import heapq, math, random, re
from collections import Counter, defaultdict

STOP = set("the a an of and or to in is are was for on at by with this that its it as be from which who what whose does do".split())
def toks(s): return [w for w in re.findall(r"[a-z0-9]+", s.lower()) if w not in STOP]

# ---------- dense: a hashed bag of words and bigrams, standing in for a bi-encoder ----------
DIM = 256
def embed(text):
    v = [0.0] * DIM
    t = toks(text)
    for w in t + [a + "_" + b for a, b in zip(t, t[1:])]:
        h = hash_str(w)
        v[h % DIM] += 1.0 if (h >> 8) % 2 else -1.0       # signed hashing keeps unrelated words roughly orthogonal
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / n for x in v]
def hash_str(w):
    h = 1469598103934665603
    for ch in w: h = ((h ^ ord(ch)) * 1099511628211) & 0xFFFFFFFFFFFFFFFF
    return h
def dot(a, b): return sum(x * y for x, y in zip(a, b))

class Dense:
    def __init__(self, chunks):
        self.chunks = chunks; self.vecs = [embed(c["text"]) for c in chunks]
    def search(self, q, k=5):
        qv = embed(q)
        return heapq.nlargest(k, ((dot(qv, v), i) for i, v in enumerate(self.vecs)))

# ---------- sparse: BM25 ----------
class BM25:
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

# ---------- fusion ----------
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
        m = re.match(r"\[(.+?)\]", chunks[i]["text"])
        subject = 1.0 if m and m.group(1).lower() in q.lower() else 0.0          # does the chunk's subject appear in the question?
        out.append((0.45 * cover + 0.2 * phrase + 0.35 * subject, i))
    return sorted(out, reverse=True)[:top]

# ---------- HNSW (hierarchical navigable small world), in plain Python ----------
class HNSW:
    def __init__(self, dim, M=12, ef_construction=64, seed=1):
        self.M, self.efc, self.rng = M, ef_construction, random.Random(seed)
        self.vecs, self.layers, self.entry, self.maxl = [], [], None, -1
        self.ml = 1 / math.log(M)
    def dist(self, a, b): return 1.0 - dot(a, b)
    def _search_layer(self, q, eps, ef, layer):
        seen = set(eps); cand = [(self.dist(q, self.vecs[e]), e) for e in eps]; heapq.heapify(cand)
        best = [(-d, e) for d, e in cand]; heapq.heapify(best)
        while cand:
            d, c = heapq.heappop(cand)
            if d > -best[0][0] and len(best) >= ef: break
            for n in self.layers[c][layer] if layer < len(self.layers[c]) else ():
                if n in seen: continue
                seen.add(n); dn = self.dist(q, self.vecs[n])
                if len(best) < ef or dn < -best[0][0]:
                    heapq.heappush(cand, (dn, n)); heapq.heappush(best, (-dn, n))
                    if len(best) > ef: heapq.heappop(best)
        return sorted((-d, e) for d, e in best)
    def add(self, v):
        i = len(self.vecs); self.vecs.append(v)
        lvl = int(-math.log(self.rng.random() or 1e-9) * self.ml); self.layers.append([[] for _ in range(lvl + 1)])
        if self.entry is None: self.entry, self.maxl = i, lvl; return
        ep = [self.entry]
        for l in range(self.maxl, lvl, -1): ep = [self._search_layer(v, ep, 1, l)[0][1]]
        for l in range(min(lvl, self.maxl), -1, -1):
            found = self._search_layer(v, ep, self.efc, l); ep = [e for _, e in found]
            m = self.M * 2 if l == 0 else self.M
            for _, n in found[:m]:
                self.layers[i][l].append(n); self.layers[n][l].append(i)
                if len(self.layers[n][l]) > m:      # prune the neighbour's list to its m closest
                    self.layers[n][l] = [e for _, e in sorted((self.dist(self.vecs[n], self.vecs[x]), x) for x in self.layers[n][l])[:m]]
        if lvl > self.maxl: self.entry, self.maxl = i, lvl
    def search(self, q, k=10, ef=40):
        ep = [self.entry]
        for l in range(self.maxl, 0, -1): ep = [self._search_layer(q, ep, 1, l)[0][1]]
        return [e for _, e in self._search_layer(q, ep, max(ef, k), 0)[:k]]
