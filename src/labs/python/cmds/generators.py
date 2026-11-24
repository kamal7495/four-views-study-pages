import tracemalloc, sys, itertools
N = 1_000_000
def measure(fn):
    tracemalloc.start(); r = fn(); cur, peak = tracemalloc.get_traced_memory(); tracemalloc.stop(); return r, peak / 1e6
print("== a list against a generator: sum of squares of %s numbers ==" % format(N, ","))
r1, m1 = measure(lambda: sum([i * i for i in range(N)])); r2, m2 = measure(lambda: sum(i * i for i in range(N)))
print("list comprehension: result %d, peak memory %.1f MB" % (r1, m1)); print("generator expression: result %d, peak memory %.3f MB" % (r2, m2))
print("sys.getsizeof of the list: %.1f MB; of the generator object: %d bytes" % (sys.getsizeof([i * i for i in range(N)]) / 1e6, sys.getsizeof((i * i for i in range(N)))))
print()
print("== a generator is consumed once ==")
g = (x for x in range(3)); print("first pass:", list(g), "second pass:", list(g))
print()
print("== lazy evaluation and early exit ==")
calls = []
def noisy(n): calls.append(n); return n
first_big = next(x for x in (noisy(i) for i in range(1000)) if x > 4); print("first value above 4 is %d, and noisy() was called %d times, not 1000" % (first_big, len(calls)))
print()
print("== writing a generator ==")
def chunks(it, size):
    it = iter(it)
    while True:
        part = list(itertools.islice(it, size))
        if not part: return
        yield part
print("chunks(range(10), 4) ->", list(chunks(range(10), 4)))
def count_lines_with(path, word):
    with open(path) as fh: return sum(1 for line in fh if word in line)
import tempfile, os
with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False) as fh: fh.write("\n".join("line %d error" % i if i % 7 == 0 else "line %d ok" % i for i in range(100000)))
res, mem = measure(lambda: count_lines_with(fh.name, "error")); print("counting 'error' in a 100,000-line file by iterating it: %d lines, peak memory %.2f MB (the file is %.1f MB)" % (res, mem, os.path.getsize(fh.name) / 1e6)); os.remove(fh.name)
print()
print("== iterator protocol ==")
class Countdown:
    def __init__(self, n): self.n = n
    def __iter__(self): return self
    def __next__(self):
        if self.n <= 0: raise StopIteration
        self.n -= 1; return self.n + 1
print("list(Countdown(3)) ->", list(Countdown(3)))
