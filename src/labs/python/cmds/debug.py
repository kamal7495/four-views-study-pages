import copy, time, functools, threading, collections, tracemalloc, itertools
print("## d01  the list that changed under the caller's feet")
def normalise(items): items.sort(); return items
orig = [3, 1, 2]; normalise(orig); print("normalise(orig) sorted the caller's list in place: orig = %s" % orig)
print("\n## d02  tags that pile up between requests")
def add_tag(tag, tags=[]): tags.append(tag); return tags
add_tag("a"); print("second request sees: %s" % add_tag("b"))
print("\n## d03  a grid whose rows change together")
g = [[0] * 2] * 2; g[0][0] = 5; print("[[0] * 2] * 2 after g[0][0] = 5: %s" % g)
print("\n## d04  every button prints the same number")
fs = [lambda: i for i in range(3)]; print([f() for f in fs])
print("\n## d05  memory climbs with a million rows")
tracemalloc.start(); s = sum([i for i in range(1_000_000)]); a = tracemalloc.get_traced_memory()[1]; tracemalloc.stop(); tracemalloc.start(); s = sum(i for i in range(1_000_000)); b = tracemalloc.get_traced_memory()[1]; tracemalloc.stop(); print("list: peak %.1f MB; generator: peak %.3f MB" % (a / 1e6, b / 1e6))
print("\n## d06  the queue that gets slower as it grows")
def pop_all(n): l = list(range(n)); t = time.perf_counter(); [l.pop(0) for _ in range(n)]; return time.perf_counter() - t
def popleft_all(n): d = collections.deque(range(n)); t = time.perf_counter(); [d.popleft() for _ in range(n)]; return time.perf_counter() - t
print("100,000 items: list.pop(0) %.0f ms, deque.popleft %.1f ms" % (pop_all(100_000) * 1e3, popleft_all(100_000) * 1e3))
print("\n## d07  the lookup that scans")
lst = list(range(100_000)); st = set(lst); t = time.perf_counter(); [99_999 in lst for _ in range(200)]; x = time.perf_counter() - t; t = time.perf_counter(); [99_999 in st for _ in range(200)]; y = time.perf_counter() - t; print("200 lookups in a 100,000-item list: %.1f ms; in a set: %.3f ms" % (x * 1e3, y * 1e3))
print("\n## d08  bare except turned a bug into a zero")
def parse(s):
    try: return int(s)
    except: return 0
print("parse('12') -> %d; parse(None) -> %d; parse(['x']) -> %d" % (parse("12"), parse(None), parse(["x"])))
print("\n## d09  four threads, no speed-up")
def cpu(): x = 0; [x := x + i * i for i in range(1_500_000)]
t = time.perf_counter(); [cpu() for _ in range(4)]; seq = time.perf_counter() - t
ts = [threading.Thread(target=cpu) for _ in range(4)]; t = time.perf_counter(); [x.start() for x in ts]; [x.join() for x in ts]; thr = time.perf_counter() - t
print("4 CPU-bound jobs: sequential %.2f s, in 4 threads %.2f s" % (seq, thr))
print("\n## d10  the typed function that accepted a string")
def double(x: int) -> int: return x * 2
print("double('ab') ->", double("ab"), "(annotations are not checked at run time)")
