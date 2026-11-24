import cProfile, pstats, io, time, tracemalloc, collections
print("== find the slow part before optimising ==")
def load(n): return [{"id": i, "tags": ["t%d" % (i % 50), "t%d" % (i % 7)]} for i in range(n)]
def slow_unique_tags(rows):
    seen = []
    for r in rows:
        for t in r["tags"]:
            if t not in seen: seen.append(t)
    return seen
def build_index(rows):
    index = {}
    for r in rows:
        for t in r["tags"]: index.setdefault(t, []).append(r["id"])
    return index
def handler(n):
    rows = load(n); tags = slow_unique_tags(rows); idx = build_index(rows); return len(tags), len(idx)
pr = cProfile.Profile(); pr.enable(); handler(20000); pr.disable()
s = io.StringIO(); pstats.Stats(pr, stream=s).sort_stats("cumulative").print_stats(6); lines = [l for l in s.getvalue().splitlines() if l.strip() and ("ncalls" in l or "function calls" in l or "py:" in l)]
for l in lines[:7]: print(l[:110])
print()
print("== the same function after replacing the list with a set ==")
def fast_unique_tags(rows):
    seen = set()
    for r in rows: seen.update(r["tags"])
    return seen
rows = load(200000)
t = time.perf_counter(); slow_unique_tags(rows[:20000]); a = time.perf_counter() - t
t = time.perf_counter(); fast_unique_tags(rows[:20000]); b = time.perf_counter() - t
print("20,000 rows: list-based %.1f ms, set-based %.1f ms" % (a * 1e3, b * 1e3)); t = time.perf_counter(); fast_unique_tags(rows); c = time.perf_counter() - t; print("200,000 rows with the set: %.1f ms (grows in proportion to the data)" % (c * 1e3))
print()
print("== memory: where do the bytes go? ==")
tracemalloc.start(); data = load(100000); snap = tracemalloc.take_snapshot(); tracemalloc.stop()
tops = snap.statistics("lineno")[:2]; print("100,000 small dicts take %.1f MB; top allocation sites:" % (sum(s.size for s in snap.statistics("filename")) / 1e6))
for st in tops: print("  %.1f MB at %s:%d" % (st.size / 1e6, str(st.traceback[0].filename).split("/")[-1], st.traceback[0].lineno))
print()
print("== measuring correctly: timeit repeats, the minimum is the least noisy ==")
import timeit
r = timeit.repeat("sorted(range(1000))", number=2000, repeat=5); print("5 repeats of 2,000 sorts: %s ms each; min %.4f ms, max %.4f ms (noise from other processes)" % (["%.4f" % (x * 1e3 / 2000) for x in r], min(r) * 1e3 / 2000, max(r) * 1e3 / 2000))
