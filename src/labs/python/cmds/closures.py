import functools, time
print("== a closure remembers variables, not values ==")
def counter():
    n = 0
    def inc():
        nonlocal n; n += 1; return n
    return inc
c1, c2 = counter(), counter(); print("two counters: c1() c1() c2() ->", c1(), c1(), c2())
print("inc.__closure__ holds the cell: %s, value %d" % (type(c1.__closure__[0]).__name__, c1.__closure__[0].cell_contents))
print()
print("== a decorator is a function that returns a function ==")
def timed(fn):
    @functools.wraps(fn)
    def wrapper(*a, **k):
        t = time.perf_counter(); r = fn(*a, **k); wrapper.last = time.perf_counter() - t; return r
    return wrapper
@timed
def slow_add(a, b):
    "Add two numbers slowly."
    time.sleep(0.05); return a + b
print("slow_add(2, 3) = %d, took %.2f s; name %r and doc %r preserved by functools.wraps" % (slow_add(2, 3), slow_add.last, slow_add.__name__, slow_add.__doc__))
def bad(fn):
    def wrapper(*a, **k): return fn(*a, **k)
    return wrapper
@bad
def hello(): "greets"
print("without wraps the function looks like %r with doc %r" % (hello.__name__, hello.__doc__))
print()
print("== caching with functools.lru_cache ==")
calls = []
@functools.lru_cache(maxsize=None)
def fib(n):
    calls.append(n); return n if n < 2 else fib(n - 1) + fib(n - 2)
print("fib(30) = %d with %d calls to the body; cache info: %s" % (fib(30), len(calls), fib.cache_info()))
def fib_plain(n): return n if n < 2 else fib_plain(n - 1) + fib_plain(n - 2)
t = time.perf_counter(); fib_plain(30); print("the same recurrence without a cache, n = 30: %.2f s" % (time.perf_counter() - t))
print("lru_cache needs hashable arguments and keeps results in memory; do not cache functions with side effects or methods that hold large objects without thinking")
print()
print("== a decorator with arguments, and a context manager made from a generator ==")
def retry(times):
    def deco(fn):
        @functools.wraps(fn)
        def w(*a, **k):
            for i in range(times):
                try: return fn(*a, **k)
                except ValueError as e: last = e
            raise last
        return w
    return deco
state = {"n": 0}
@retry(3)
def flaky():
    state["n"] += 1
    if state["n"] < 3: raise ValueError("attempt %d failed" % state["n"])
    return "ok after %d attempts" % state["n"]
print(flaky())
import contextlib
@contextlib.contextmanager
def opened(name):
    print("  enter", name); 
    try: yield name
    finally: print("  exit", name)
with opened("resource") as r: print("  using", r)
