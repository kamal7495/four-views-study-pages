import math, random, time
from .retrieve import HNSW, dot

def run(n=6000, dim=32, queries=100, seed=3):
    r = random.Random(seed)
    def unit(v):
        s = math.sqrt(sum(x * x for x in v)); return [x / s for x in v]
    centers = [unit([r.gauss(0, 1) for _ in range(dim)]) for _ in range(40)]
    data = [unit([c + r.gauss(0, 0.25) for c in r.choice(centers)]) for _ in range(n)]
    qs = [unit([c + r.gauss(0, 0.25) for c in r.choice(centers)]) for _ in range(queries)]
    t0 = time.perf_counter(); h = HNSW(dim, M=12, ef_construction=64)
    for v in data: h.add(v)
    build = time.perf_counter() - t0
    truth = [set(sorted(range(n), key=lambda i: -dot(q, data[i]))[:10]) for q in qs]
    print(f"{n:,} vectors, {dim} dimensions, M=12, efConstruction=64: built in {build:.1f} s, {h.maxl + 1} layers")
    print("efSearch  recall@10   ms/query")
    for ef in (10, 20, 40, 80, 160):
        t0 = time.perf_counter(); hit = 0
        for q, tr in zip(qs, truth): hit += len(tr & set(h.search(q, 10, ef)))
        ms = (time.perf_counter() - t0) / queries * 1000
        print(f"{ef:>8}  {hit / (10 * queries):>9.0%}  {ms:>9.2f}")
    t0 = time.perf_counter()
    for q in qs: sorted(range(n), key=lambda i: -dot(q, data[i]))[:10]
    print(f"brute force exact: 100% recall, {(time.perf_counter() - t0) / queries * 1000:.2f} ms/query")
    return h, data, qs

if __name__ == "__main__":
    run()


def filtered(n=6000, dim=32, queries=100, seed=3):
    """Post-filtering and tombstone deletes on an HNSW graph: what the 10 results look like when a filter matches few vectors."""
    r = random.Random(seed)
    import math as m
    def unit(v):
        s = m.sqrt(sum(x * x for x in v)); return [x / s for x in v]
    centers = [unit([r.gauss(0, 1) for _ in range(dim)]) for _ in range(40)]
    data = [unit([c + r.gauss(0, 0.25) for c in r.choice(centers)]) for _ in range(n)]
    qs = [unit([c + r.gauss(0, 0.25) for c in r.choice(centers)]) for _ in range(queries)]
    h = HNSW(dim, M=12, ef_construction=64)
    for v in data: h.add(v)
    tags = [r.random() for _ in range(n)]
    print("filter selectivity  results returned (of 10)  recall of the true filtered top 10   [top 10 from the graph, then filter]")
    for sel in (0.5, 0.1, 0.02):
        ok = [i for i in range(n) if tags[i] < sel]; got_total = hit = 0
        for q in qs:
            truth = set(sorted(ok, key=lambda i: -dot(q, data[i]))[:10])
            res = [i for i in h.search(q, 10, 40) if tags[i] < sel][:10]
            got_total += len(res); hit += len(truth & set(res))
        print(f"{sel:>17.0%}  {got_total / queries:>22.1f}  {hit / (10 * queries):>34.0%}")
    ok = [i for i in range(n) if tags[i] < 0.02]; hit = tot = 0
    for q in qs:
        truth = set(sorted(ok, key=lambda i: -dot(q, data[i]))[:10]); res = [i for i in h.search(q, 1200, 1200) if tags[i] < 0.02][:10]
        hit += len(truth & set(res))
    print(f"asking the graph for 1,200 candidates (efSearch 1200) before filtering to the 2% subset: recall {hit / (10 * queries):.0%} (filtered search has to widen the candidate list or filter during traversal)")
    dead = set(r.sample(range(n), n // 2)); hit = got = 0
    for q in qs:
        alive = [i for i in range(n) if i not in dead]; truth = set(sorted(alive, key=lambda i: -dot(q, data[i]))[:10])
        res = [i for i in h.search(q, 10, 40) if i not in dead][:10]; hit += len(truth & set(res)); got += len(res)
    print(f"after tombstoning 50% of the vectors (marked deleted, graph unchanged): {got / queries:.1f} results per query, recall {hit / (10 * queries):.0%}; rebuild or repair the graph")
