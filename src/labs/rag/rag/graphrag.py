"""A small GraphRAG: extract relations with patterns, resolve entity mentions, find communities, answer local and global questions."""
import re
from collections import Counter, defaultdict

SUFFIX = re.compile(r"\s+(plc|ltd|limited|inc|corp)\.?$", re.I)
def normalise(m): return SUFFIX.sub("", m.strip()).lower()

def extract(docs):
    """Returns relation triples with the raw mention strings exactly as the documents wrote them."""
    rels = []
    for d in docs:
        t = d["text"]
        m = re.match(r"(.+?) is a financial services firm", t)
        subj = m.group(1) if m else None
        if subj:
            p = re.search(r"wholly owned subsidiary of (.+?)\.", t)
            if p: rels.append((subj, "subsidiary_of", p.group(1), d["id"]))
            r = re.search(r"principal regulator is the (.+?)\. Management identifies (.+?) and (.+?) as principal risks", t)
            if r:
                rels.append((subj, "regulated_by", r.group(1), d["id"]))
                rels.append((subj, "has_risk", r.group(2), d["id"])); rels.append((subj, "has_risk", r.group(3), d["id"]))
        s = re.match(r"(.+?) relies on (.+?) for settlement", t)
        if s: rels.append((s.group(1), "relies_on", s.group(2), d["id"]))
        f = re.match(r"In 2025 the (\w+) fined (.+?) (\d+) million pounds for (.+?)\.", t)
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
    return [(canon(s), r, canon(o) if r in ("subsidiary_of", "relies_on") else o, d) for s, r, o, d in rels]

def label_propagation(nodes, edges, rounds=10):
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
    return sorted(comms.values(), key=lambda c: -len(c))
