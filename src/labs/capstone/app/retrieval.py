import math, re
from collections import Counter
STOP = set("a an the of to in is are do does i my you we can for it on and or if be by at as how what when which with from your our me this that".split())
def stem(w):
    for suf in ("ing", "ed", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 4: return w[:-len(suf)]
    return w
def tokens(text, stemming=True): return [stem(w) if stemming else w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP and len(w) > 1]
def chunk(doc_id, title, body, size=12, overlap=3):
    """Split a body into overlapping word windows; short bodies stay whole."""
    words = body.split()
    if len(words) <= size: return [(doc_id, 0, title, body)]
    out, i, n = [], 0, 0
    while i < len(words):
        out.append((doc_id, n, title, " ".join(words[i:i + size]))); n += 1
        if i + size >= len(words): break
        i += size - overlap
    return out
class Index:
    def __init__(self, docs, size=12, overlap=3):
        self.chunks = [c for d in docs for c in chunk(*d, size=size, overlap=overlap)]
        toks = [tokens(c[2] + " " + c[3]) for c in self.chunks]
        df = Counter(w for t in toks for w in set(t)); n = len(toks)
        self.idf = {w: math.log((1 + n) / (1 + d)) + 1 for w, d in df.items()}
        self.vecs = [self._vec(t) for t in toks]
    def _vec(self, toks):
        tf = Counter(toks); v = {w: (1 + math.log(c)) * self.idf.get(w, 0) for w, c in tf.items()}
        norm = math.sqrt(sum(x * x for x in v.values())) or 1.0
        return {w: x / norm for w, x in v.items()}
    def search(self, query, k=3):
        q = self._vec(tokens(query))
        scored = [(sum(x * v.get(w, 0) for w, x in q.items()), i) for i, v in enumerate(self.vecs)]
        scored.sort(reverse=True)
        return [(round(s, 3), self.chunks[i]) for s, i in scored[:k] if s > 0]
