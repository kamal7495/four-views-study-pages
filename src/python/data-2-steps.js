/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Find out what names, copies and mutation really do`,
 what:`Bind several names to one list, copy it three ways, pass lists into functions that mutate and that rebind, and compare == with is. Predict which names change when one is modified.`,
 files:[{name:`cmds/names.py`,lang:`py`,code:`import sys, copy
print("python", sys.version.split()[0])
print("== names refer to objects ==")
a = [1, 2, 3]; b = a; c = list(a)
print("a = [1, 2, 3]; b = a; c = list(a)")
print("a is b: %s, a is c: %s, a == c: %s, id(a) == id(b): %s" % (a is b, a is c, a == c, id(a) == id(b)))
b.append(4); print("after b.append(4): a = %s, c = %s   (a and b are the same list)" % (a, c))
def add_item(items): items.append("x"); return items
orig = [1]; add_item(orig); print("a function that appends to its argument changed the caller's list: %s" % orig)
def rebind(items): items = items + ["y"]; return items
orig2 = [1]; rebind(orig2); print("a function that rebinds the name left the caller's list alone: %s" % orig2)
print()
print("== mutable and immutable ==")
s = "abc"; t = s; s += "d"; print("strings are immutable: s = %r after s += 'd', t = %r" % (s, t))
tup = (1, [2, 3]); tup[1].append(4); print("a tuple holds references: (1, [2, 3]) became %s after appending to the inner list" % (tup,))
try: tup[0] = 9
except TypeError as e: print("assigning to a tuple item: TypeError: %s" % e)
print()
print("== shallow and deep copies ==")
nested = [[1, 2], [3, 4]]; sh = copy.copy(nested); dp = copy.deepcopy(nested)
nested[0].append(99); print("original %s | shallow copy %s | deep copy %s" % (nested, sh, dp))
grid = [[0] * 3] * 3; grid[0][0] = 1; print("[[0] * 3] * 3 then grid[0][0] = 1 gives %s: one row repeated three times" % grid)
grid2 = [[0] * 3 for _ in range(3)]; grid2[0][0] = 1; print("with a comprehension: %s" % grid2)
print()
print("== is against == ==")
x = 256; y = 256; big1 = 10 ** 6; big2 = 10 ** 6
print("x == y: %s; 1000000 == 1000000: %s; use == for values and 'is' only for None, True and False (identity of small ints and strings is an implementation detail)" % (x == y, big1 == big2))
print("None is None: %s; [] == []: %s; [] is []: %s" % (None is None, [] == [], [] is []))`}],
 hood:`b = a made one list with two names (a is b was True) and b.append(4) changed a; list(a) made a separate list. A function that appends changed the caller's list ([1, 'x']) while one that rebinds did not ([1]). A tuple holding a list changed when the list did. A shallow copy of [[1, 2], [3, 4]] shared its inner lists and a deepcopy did not, and [[0] * 3] * 3 repeated one row three times.`,
 run:{cmd:`$ python lab.py names
python 3.12.16
== names refer to objects ==
a = [1, 2, 3]; b = a; c = list(a)
a is b: True, a is c: False, a == c: True, id(a) == id(b): True
after b.append(4): a = [1, 2, 3, 4], c = [1, 2, 3]   (a and b are the same list)
a function that appends to its argument changed the caller's list: [1, 'x']
a function that rebinds the name left the caller's list alone: [1]

== mutable and immutable ==
strings are immutable: s = 'abcd' after s += 'd', t = 'abc'
a tuple holds references: (1, [2, 3]) became (1, [2, 3, 4]) after appending to the inner list
assigning to a tuple item: TypeError: 'tuple' object does not support item assignment

== shallow and deep copies ==
original [[1, 2, 99], [3, 4]] | shallow copy [[1, 2, 99], [3, 4]] | deep copy [[1, 2], [3, 4]]
[[0] * 3] * 3 then grid[0][0] = 1 gives [[1, 0, 0], [1, 0, 0], [1, 0, 0]]: one row repeated three times
with a comprehension: [[1, 0, 0], [0, 0, 0], [0, 0, 0]]

== is against == ==
x == y: True; 1000000 == 1000000: True; use == for values and 'is' only for None, True and False (identity of small ints and strings is an implementation detail)
None is None: True; [] == []: True; [] is []: False`}},

{title:`Trigger the mutable default and the late-binding closure`,
 what:`Call a function with a mutable default twice, a default computed at definition time, a list of lambdas that read a loop variable, and keyword-only and positional-only parameters. Predict the second call's result and the three lambdas' values.`,
 files:[{name:`cmds/defaults.py`,lang:`py`,code:`print("== a mutable default argument is created once ==")
def add_tag(tag, tags=[]): tags.append(tag); return tags
print("add_tag('a') ->", add_tag("a")); print("add_tag('b') ->", add_tag("b"), "   <- the same list as the first call")
print("defaults are evaluated when the function is defined: add_tag.__defaults__ =", add_tag.__defaults__)
def add_tag_ok(tag, tags=None):
    if tags is None: tags = []
    tags.append(tag); return tags
print("with None as the default: ", add_tag_ok("a"), add_tag_ok("b"))
print()
print("== the default that is evaluated too early ==")
import time
def stamp(t=time.time()): return t
a = stamp(); time.sleep(0.2); b = stamp(); print("two calls 0.2 s apart returned the same value: %s" % (a == b))
print()
print("== late binding in closures and loops ==")
fs = [lambda: i for i in range(3)]; print("[lambda: i for i in range(3)] called: %s" % [f() for f in fs])
fs2 = [lambda i=i: i for i in range(3)]; print("with i=i bound at definition: %s" % [f() for f in fs2])
print()
print("== arguments: positional, keyword, *args and **kwargs ==")
def f(a, b=2, *args, c, **kw): return (a, b, args, c, kw)
print(f(1, c=3)); print(f(1, 5, 6, 7, c=3, d=4))
try: f(1)
except TypeError as e: print("missing keyword-only argument: TypeError: %s" % e)
def g(a, /, b, *, c): return (a, b, c)
print("positional-only and keyword-only:", g(1, 2, c=3))
try: g(a=1, b=2, c=3)
except TypeError as e: print("g(a=1, ...): TypeError: %s" % str(e)[:80])`}],
 hood:`The second call returned ['a', 'b']: the default list is created once and add_tag.__defaults__ held it. time.time() as a default returned the same value for two calls 0.2 s apart. [lambda: i for i in range(3)] called to [2, 2, 2] and lambda i=i: i gave [0, 1, 2]. A missing keyword-only argument and a positional-only violation both raised TypeError.`,
 run:{cmd:`$ python lab.py defaults
== a mutable default argument is created once ==
add_tag('a') -> ['a']
add_tag('b') -> ['a', 'b']    <- the same list as the first call
defaults are evaluated when the function is defined: add_tag.__defaults__ = (['a', 'b'],)
with None as the default:  ['a'] ['b']

== the default that is evaluated too early ==
two calls 0.2 s apart returned the same value: True

== late binding in closures and loops ==
[lambda: i for i in range(3)] called: [2, 2, 2]
with i=i bound at definition: [0, 1, 2]

== arguments: positional, keyword, *args and **kwargs ==
(1, 2, (), 3, {})
(1, 5, (6, 7), 3, {'d': 4})
missing keyword-only argument: TypeError: f() missing 1 required keyword-only argument: 'c'
positional-only and keyword-only: (1, 2, 3)
g(a=1, ...): TypeError: g() got some positional-only arguments passed as keyword arguments: 'a'`}},

{title:`Compare a list with a generator for memory`,
 what:`Sum the squares of a million numbers with a list comprehension and a generator expression while tracking peak memory with tracemalloc, check that a generator is consumed once and evaluated lazily, write a chunking generator and count matching lines in a file. Predict the memory ratio.`,
 files:[{name:`cmds/generators.py`,lang:`py`,code:`import tracemalloc, sys, itertools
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
with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False) as fh: fh.write("\\n".join("line %d error" % i if i % 7 == 0 else "line %d ok" % i for i in range(100000)))
res, mem = measure(lambda: count_lines_with(fh.name, "error")); print("counting 'error' in a 100,000-line file by iterating it: %d lines, peak memory %.2f MB (the file is %.1f MB)" % (res, mem, os.path.getsize(fh.name) / 1e6)); os.remove(fh.name)
print()
print("== iterator protocol ==")
class Countdown:
    def __init__(self, n): self.n = n
    def __iter__(self): return self
    def __next__(self):
        if self.n <= 0: raise StopIteration
        self.n -= 1; return self.n + 1
print("list(Countdown(3)) ->", list(Countdown(3)))`}],
 hood:`The list version peaked at 40.4 MB (the list alone is 8.4 MB) and the generator version near 0 with the same result; the generator object is 200 bytes. A second pass over a generator returned []. Finding the first value above 4 called the function 6 times, not 1,000. Counting matches in a 1.4 MB file by iterating it peaked at 0.02 MB.`,
 run:{cmd:`$ python lab.py generators
== a list against a generator: sum of squares of 1,000,000 numbers ==
list comprehension: result 333332833333500000, peak memory 40.4 MB
generator expression: result 333332833333500000, peak memory 0.000 MB
sys.getsizeof of the list: 8.4 MB; of the generator object: 200 bytes

== a generator is consumed once ==
first pass: [0, 1, 2] second pass: []

== lazy evaluation and early exit ==
first value above 4 is 5, and noisy() was called 6 times, not 1000

== writing a generator ==
chunks(range(10), 4) -> [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]]
counting 'error' in a 100,000-line file by iterating it: 14286 lines, peak memory 0.02 MB (the file is 1.4 MB)

== iterator protocol ==
list(Countdown(3)) -> [3, 2, 1]`}},

{title:`Time loops, lookups, queues and sorting`,
 what:`Time a for loop, a comprehension, map and sum; membership in a list and a set at three sizes; list.pop(0) against deque.popleft; string building; and sorted with a key against cmp_to_key. Predict which grows with the size and which stays flat.`,
 files:[{name:`cmds/speed.py`,lang:`py`,code:`import timeit, collections, bisect
def t(stmt, setup="pass", n=1, number=None, globals_=None):
    return min(timeit.repeat(stmt, setup=setup, number=number or n, repeat=3, globals=globals_)) / (number or n)
print("== loop, comprehension and built-in ==")
N = 100_000
loop = t("r = []\\nfor i in range(N): r.append(i * 2)", n=20, globals_={"N": N}); comp = t("[i * 2 for i in range(N)]", n=20, globals_={"N": N}); mp = t("list(map(lambda i: i * 2, range(N)))", n=20, globals_={"N": N}); sm = t("sum(range(N))", n=20, globals_={"N": N})
print("build a list of %s doubled numbers: for loop with append %.1f ms, list comprehension %.1f ms, map with a lambda %.1f ms" % (format(N, ","), loop * 1e3, comp * 1e3, mp * 1e3))
print("summing the same range: built-in sum %.2f ms: use built-ins that run in C" % (sm * 1e3))
print()
print("== membership: list, set and dict ==")
print("%-10s %12s %12s" % ("size", "x in list", "x in set"))
for n in (1_000, 10_000, 100_000):
    lst = list(range(n)); st = set(lst); g = {"lst": lst, "st": st, "x": n - 1}
    print("%-10d %9.1f us %9.2f us" % (n, t("x in lst", number=200, globals_=g) * 1e6, t("x in st", number=20000, globals_=g) * 1e6))
print("the list lookup grows with the size (O(n)); the set lookup stays flat (O(1) on average)")
print()
print("== queues: list.pop(0) against deque.popleft() ==")
print("%-10s %14s %14s" % ("size", "list.pop(0)", "deque.popleft"))
for n in (10_000, 100_000):
    a = t("lst = list(range(n))\\nwhile lst: lst.pop(0)", number=1, globals_={"n": n}); b = t("d = collections.deque(range(n))\\nwhile d: d.popleft()", number=1, globals_={"n": n, "collections": collections})
    print("%-10d %11.1f ms %11.1f ms" % (n, a * 1e3, b * 1e3))
print()
print("== string building ==")
s1 = t("s = ''\\nfor i in range(20000): s += str(i)", number=3); s2 = t("''.join(str(i) for i in range(20000))", number=3); print("20,000 pieces: += in a loop %.1f ms, ''.join %.1f ms" % (s1 * 1e3, s2 * 1e3))
print()
print("== sorted with a key against a custom comparison ==")
import functools, random
random.seed(1); data = [random.random() for _ in range(100_000)]
k = t("sorted(data, key=lambda x: -x)", number=3, globals_={"data": data}); c = t("sorted(data, key=functools.cmp_to_key(lambda a, b: (b > a) - (b < a)))", number=1, globals_={"data": data, "functools": functools}); print("100,000 numbers: key function %.0f ms, cmp_to_key %.0f ms" % (k * 1e3, c * 1e3))`}],
 hood:`For 100,000 items the loop took 1.8 ms, the comprehension 1.7 ms and map with a lambda 3.1 ms; built-in sum took 0.64 ms. List membership took 2.6, 26.5 and 265.4 us at 1,000, 10,000 and 100,000 items while set membership stayed at 0.01 us. Emptying 100,000 items took 583 ms with list.pop(0) and 1.7 ms with deque.popleft. sorted with key took 12 ms and with cmp_to_key 54 ms.`,
 run:{cmd:`$ python lab.py speed
== loop, comprehension and built-in ==
build a list of 100,000 doubled numbers: for loop with append 1.8 ms, list comprehension 1.6 ms, map with a lambda 3.1 ms
summing the same range: built-in sum 0.64 ms: use built-ins that run in C

== membership: list, set and dict ==
size          x in list     x in set
1000             2.6 us      0.01 us
10000           26.5 us      0.01 us
100000         265.5 us      0.01 us
the list lookup grows with the size (O(n)); the set lookup stays flat (O(1) on average)

== queues: list.pop(0) against deque.popleft() ==
size          list.pop(0)  deque.popleft
10000              3.8 ms         0.2 ms
100000           592.7 ms         1.7 ms

== string building ==
20,000 pieces: += in a loop 1.1 ms, ''.join 0.8 ms

== sorted with a key against a custom comparison ==
100,000 numbers: key function 12 ms, cmp_to_key 53 ms`}},

{title:`Use closures, decorators and a cache`,
 what:`Build counters with a closure, a timing decorator with and without functools.wraps, a memoised Fibonacci with lru_cache and a retry decorator, and a context manager from a generator. Predict how many times the cached function body runs for fib(30).`,
 files:[{name:`cmds/closures.py`,lang:`py`,code:`import functools, time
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
with opened("resource") as r: print("  using", r)`}],
 hood:`Two counters kept separate state (1, 2 and 1). Without functools.wraps the decorated function reported the name 'wrapper' and no docstring. fib(30) ran the body 31 times (cache hits 28, misses 31) and the uncached recurrence at n = 30 took 0.05 s. The retry decorator succeeded on the third attempt and the context manager printed enter, using, exit.`,
 run:{cmd:`$ python lab.py closures
== a closure remembers variables, not values ==
two counters: c1() c1() c2() -> 1 2 1
inc.__closure__ holds the cell: cell, value 2

== a decorator is a function that returns a function ==
slow_add(2, 3) = 5, took 0.05 s; name 'slow_add' and doc 'Add two numbers slowly.' preserved by functools.wraps
without wraps the function looks like 'wrapper' with doc None

== caching with functools.lru_cache ==
fib(30) = 832040 with 31 calls to the body; cache info: CacheInfo(hits=28, misses=31, maxsize=None, currsize=31)
the same recurrence without a cache, n = 30: 0.05 s
lru_cache needs hashable arguments and keeps results in memory; do not cache functions with side effects or methods that hold large objects without thinking

== a decorator with arguments, and a context manager made from a generator ==
ok after 3 attempts
  enter resource
  using resource
  exit resource`}},

{title:`Control failures with try, finally and with`,
 what:`Run try, except, else and finally paths, show a bare except hiding a type bug, chain exceptions with raise from, nest two context managers while an exception propagates, and catch an ExceptionGroup with except*. Predict the order in which the managers close.`,
 files:[{name:`cmds/exceptions.py`,lang:`py`,code:`import contextlib, sys
print("== finally always runs; the else branch runs only without an exception ==")
def f(n):
    try:
        print("  try", n); r = 10 // n
    except ZeroDivisionError as e: print("  except:", e); return "error"
    else: print("  else"); return r
    finally: print("  finally")
print("f(2) ->", f(2)); print("f(0) ->", f(0))
print()
print("== catching too much ==")
def parse(s):
    try: return int(s)
    except: return 0
print("bare except hides everything, even a typo: parse('x') ->", parse("x"), "and parse(None) ->", parse(None), "(a bug turned into a zero)")
try: int(None)
except (ValueError, TypeError) as e: print("catching the specific exceptions shows the real problem: %s: %s" % (type(e).__name__, e))
print()
print("== exception chaining ==")
class ConfigError(Exception): pass
def load():
    try: int("abc")
    except ValueError as e: raise ConfigError("port must be a number") from e
try: load()
except ConfigError as e: print("raised %r from %r" % (e, e.__cause__))
print()
print("== context managers release resources ==")
class Res:
    def __init__(self, name): self.name = name
    def __enter__(self): print("  open", self.name); return self
    def __exit__(self, et, ev, tb): print("  close", self.name, "| exception:", et.__name__ if et else None); return False
try:
    with Res("a") as a, Res("b") as b: raise RuntimeError("boom")
except RuntimeError: print("  the RuntimeError propagated after both resources were closed (b first)")
with contextlib.suppress(FileNotFoundError): open("/nonexistent/file")
print("contextlib.suppress swallowed the FileNotFoundError")
print()
print("== exception groups and the traceback ==")
try: raise ExceptionGroup("several", [ValueError("a"), TypeError("b")])
except* ValueError as eg: print("except* caught", [repr(e) for e in eg.exceptions])
except* TypeError as eg: print("except* caught", [repr(e) for e in eg.exceptions])
import traceback
try: {}["missing"]
except KeyError: print("traceback last line:", traceback.format_exc().strip().splitlines()[-1])
print()
print("== errors should be loud: assert, EAFP and LBYL ==")
d = {"a": 1}
print("EAFP: try d['b'] except KeyError ->", (lambda: (d["b"] if "b" in d else "default"))(), "| d.get('b', 'default') ->", d.get("b", "default"))`}],
 hood:`finally ran on both paths and else only on success. parse('x') and parse(None) both returned 0 under a bare except, while catching ValueError and TypeError exposed the TypeError. ConfigError kept the original ValueError as __cause__. With two context managers the inner one (b) closed first and the RuntimeError then propagated; contextlib.suppress swallowed an expected FileNotFoundError, and except* caught the ValueError and TypeError separately.`,
 run:{cmd:`$ python lab.py exceptions
== finally always runs; the else branch runs only without an exception ==
  try 2
  else
  finally
f(2) -> 5
  try 0
  except: integer division or modulo by zero
  finally
f(0) -> error

== catching too much ==
bare except hides everything, even a typo: parse('x') -> 0 and parse(None) -> 0 (a bug turned into a zero)
catching the specific exceptions shows the real problem: TypeError: int() argument must be a string, a bytes-like object or a real number, not 'NoneType'

== exception chaining ==
raised ConfigError('port must be a number') from ValueError("invalid literal for int() with base 10: 'abc'")

== context managers release resources ==
  open a
  open b
  close b | exception: RuntimeError
  close a | exception: RuntimeError
  the RuntimeError propagated after both resources were closed (b first)
contextlib.suppress swallowed the FileNotFoundError

== exception groups and the traceback ==
except* caught ["ValueError('a')"]
except* caught ["TypeError('b')"]
traceback last line: KeyError: 'missing'

== errors should be loud: assert, EAFP and LBYL ==
EAFP: try d['b'] except KeyError -> default | d.get('b', 'default') -> default`}},

{title:`Compare plain classes, dataclasses, slots and type hints`,
 what:`Compare a plain class with a frozen dataclass, define __eq__ without __hash__, try a mutable dataclass default, measure per-object memory with and without __slots__, call a typed function with the wrong type and resolve a diamond inheritance. Predict which of these fail at run time.`,
 files:[{name:`cmds/classes.py`,lang:`py`,code:`import sys, dataclasses, typing
from dataclasses import dataclass, field
print("== a plain class against a dataclass ==")
class PlainPoint:
    def __init__(self, x, y): self.x, self.y = x, y
@dataclass(frozen=True)
class Point: x: float; y: float
print("PlainPoint(1, 2) == PlainPoint(1, 2): %s;  Point(1, 2) == Point(1, 2): %s" % (PlainPoint(1, 2) == PlainPoint(1, 2), Point(1, 2) == Point(1, 2)))
print("repr of the plain object starts: %s;  of the dataclass: %r" % (repr(PlainPoint(1, 2)).split(" at ")[0] + " at 0x...>", Point(1, 2)))
try: Point(1, 2).x = 5
except dataclasses.FrozenInstanceError as e: print("frozen dataclass: FrozenInstanceError:", e)
print("a frozen dataclass is hashable, so it can be a dict key or set member: %s" % {Point(1, 2): "a"})
print()
print("== equality and hashing must agree ==")
class Bad:
    def __init__(self, v): self.v = v
    def __eq__(self, o): return self.v == o.v
try: hash(Bad(1))
except TypeError as e: print("a class that defines __eq__ without __hash__ is unhashable: TypeError:", e)
print()
print("== a mutable default in a dataclass ==")
try:
    @dataclass
    class Cart: items: list = []
except ValueError as e: print("ValueError:", e)
@dataclass
class Cart: items: list = field(default_factory=list)
a, b = Cart(), Cart(); a.items.append("x"); print("with default_factory each cart has its own list: a.items = %s, b.items = %s" % (a.items, b.items))
print()
print("== __slots__ and memory ==")
class Regular:
    def __init__(self): self.a = 1; self.b = 2; self.c = 3
class Slotted:
    __slots__ = ("a", "b", "c")
    def __init__(self): self.a = 1; self.b = 2; self.c = 3
import tracemalloc
def mem(cls, n=100_000):
    tracemalloc.start(); objs = [cls() for _ in range(n)]; cur, peak = tracemalloc.get_traced_memory(); tracemalloc.stop(); return cur / n
print("per object: regular class %.0f bytes, with __slots__ %.0f bytes (100,000 objects)" % (mem(Regular), mem(Slotted)))
print()
print("== type hints are not enforced at run time ==")
def double(x: int) -> int: return x * 2
print("double('ab') ->", double("ab"), "(no error: annotations are metadata; use a type checker such as mypy or pyright, and validation such as Pydantic at the edges)")
print("annotations:", double.__annotations__)
def first(xs: typing.Sequence[str]) -> typing.Optional[str]: return xs[0] if xs else None
print("first([]) ->", first([]), "| first(['a']) ->", first(["a"]))
print()
print("== a protocol: duck typing with a name ==")
class Closeable(typing.Protocol):
    def close(self) -> None: ...
class File:
    def close(self): return "closed"
def shut(x: Closeable): return x.close()
print("any object with close() fits the protocol, no inheritance needed:", shut(File()))
class A: pass
class B(A): pass
class C(A): pass
class D(B, C): pass
print("method resolution order of a diamond (D inherits B and C, both from A):", [c.__name__ for c in D.__mro__])`}],
 hood:`Point(1, 2) == Point(1, 2) was True for the dataclass and False for the plain class; assigning to a frozen dataclass raised FrozenInstanceError and the instance was hashable. A class with __eq__ and no __hash__ raised TypeError on hashing, and a mutable dataclass default raised ValueError. __slots__ cut 96 bytes per object to 64. double('ab') returned 'abab' (annotations are not enforced) and the diamond's method resolution order was D, B, C, A, object.`,
 run:{cmd:`$ python lab.py classes
== a plain class against a dataclass ==
PlainPoint(1, 2) == PlainPoint(1, 2): False;  Point(1, 2) == Point(1, 2): True
repr of the plain object starts: <__main__.PlainPoint object at 0x...>;  of the dataclass: Point(x=1, y=2)
frozen dataclass: FrozenInstanceError: cannot assign to field 'x'
a frozen dataclass is hashable, so it can be a dict key or set member: {Point(x=1, y=2): 'a'}

== equality and hashing must agree ==
a class that defines __eq__ without __hash__ is unhashable: TypeError: unhashable type: 'Bad'

== a mutable default in a dataclass ==
ValueError: mutable default <class 'list'> for field items is not allowed: use default_factory
with default_factory each cart has its own list: a.items = ['x'], b.items = []

== __slots__ and memory ==
per object: regular class 96 bytes, with __slots__ 64 bytes (100,000 objects)

== type hints are not enforced at run time ==
double('ab') -> abab (no error: annotations are metadata; use a type checker such as mypy or pyright, and validation such as Pydantic at the edges)
annotations: {'x': <class 'int'>, 'return': <class 'int'>}
first([]) -> None | first(['a']) -> a

== a protocol: duck typing with a name ==
any object with close() fits the protocol, no inheritance needed: closed
method resolution order of a diamond (D inherits B and C, both from A): ['D', 'B', 'C', 'A', 'object']`}},

{title:`Try threads, processes and asyncio on CPU and I/O work`,
 what:`Run four CPU-bound jobs sequentially, in four threads and in four processes, then 20 waits of 0.1 s sequentially, in threads and with asyncio, then update a shared counter from four threads and look at the bytecode of the update. Predict which approach speeds up which kind of work.`,
 files:[{name:`cmds/concurrency.py`,lang:`py`,code:`import time, threading, multiprocessing, asyncio, concurrent.futures, os
print("cores available:", os.cpu_count(), "| the GIL lets one thread run Python bytecode at a time")
from jobs import cpu
def timed(fn):
    t = time.perf_counter(); fn(); return time.perf_counter() - t
print()
print("== CPU-bound work: sequential, threads, processes (4 jobs) ==")
seq = timed(lambda: [cpu() for _ in range(4)])
def with_threads():
    with concurrent.futures.ThreadPoolExecutor(4) as ex: list(ex.map(lambda _: cpu(), range(4)))
def with_procs():
    with concurrent.futures.ProcessPoolExecutor(4) as ex: list(ex.map(cpu, [3_000_000] * 4))
th = timed(with_threads); pr = timed(with_procs)
print("sequential %.2f s | 4 threads %.2f s (no speed-up: the GIL) | 4 processes %.2f s" % (seq, th, pr))
print()
print("== I/O-bound work: 20 waits of 0.1 s ==")
def io(): time.sleep(0.1)
seq = timed(lambda: [io() for _ in range(20)])
def io_threads():
    with concurrent.futures.ThreadPoolExecutor(20) as ex: list(ex.map(lambda _: io(), range(20)))
async def aio_main(): await asyncio.gather(*[asyncio.sleep(0.1) for _ in range(20)])
th = timed(io_threads); aio = timed(lambda: asyncio.run(aio_main()))
print("sequential %.2f s | 20 threads %.2f s | asyncio %.2f s (waiting releases the GIL, so overlapping works)" % (seq, th, aio))
print()
print("== a race condition on shared state ==")
counter = {"n": 0}
def bump(times=200_000):
    for _ in range(times): counter["n"] += 1
ts = [threading.Thread(target=bump) for _ in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
print("4 threads x 200,000 increments without a lock: n = %d (expected 800,000)" % counter["n"])
counter["n"] = 0; lock = threading.Lock()
def bump_locked(times=200_000):
    for _ in range(times):
        with lock: counter["n"] += 1
ts = [threading.Thread(target=bump_locked) for _ in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
print("with a lock: n = %d" % counter["n"])
print("note: on CPython 3.12 the unlocked count may happen to be exact because of how the interpreter switches threads; \`n += 1\` is still not atomic and is not safe to rely on")
print()
import dis
ops = [i.opname for i in dis.get_instructions(compile('counter["n"] += 1', "<x>", "exec"))]
print("the statement counter['n'] += 1 compiles to %d bytecode instructions: %s" % (len(ops), ", ".join(ops)))
print("a thread switch can happen between the load and the store, which is why the update is not atomic even when this run lost nothing")`}],
 hood:`The four CPU jobs took 0.29 s sequentially and 0.29 s in threads, and 0.13 s in four processes (10 cores). The 20 waits took 2.08 s sequentially, 0.11 s in threads and 0.10 s with asyncio. The unlocked counter happened to reach 800,000 (races depend on timing) and counter['n'] += 1 compiled to 12 bytecode instructions, so a thread switch can fall between the read and the write.`,
 run:{cmd:`$ python lab.py concurrency
cores available: 10 | the GIL lets one thread run Python bytecode at a time

== CPU-bound work: sequential, threads, processes (4 jobs) ==
sequential 0.28 s | 4 threads 0.26 s (no speed-up: the GIL) | 4 processes 0.12 s

== I/O-bound work: 20 waits of 0.1 s ==
sequential 2.08 s | 20 threads 0.11 s | asyncio 0.10 s (waiting releases the GIL, so overlapping works)

== a race condition on shared state ==
4 threads x 200,000 increments without a lock: n = 800000 (expected 800,000)
with a lock: n = 800000
note: on CPython 3.12 the unlocked count may happen to be exact because of how the interpreter switches threads; \`n += 1\` is still not atomic and is not safe to rely on

the statement counter['n'] += 1 compiles to 12 bytecode instructions: RESUME, LOAD_NAME, LOAD_CONST, COPY, COPY, BINARY_SUBSCR, LOAD_CONST, BINARY_OP, SWAP, SWAP, STORE_SUBSCR, RETURN_CONST
a thread switch can happen between the load and the store, which is why the update is not atomic even when this run lost nothing`}},

{title:`Profile before you optimise`,
 what:`Profile a handler with cProfile, replace a list-based membership scan with a set, take a tracemalloc snapshot of 100,000 dictionaries and use timeit repeats. Predict where the time goes and how much the set helps.`,
 files:[{name:`cmds/profiling.py`,lang:`py`,code:`import cProfile, pstats, io, time, tracemalloc, collections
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
r = timeit.repeat("sorted(range(1000))", number=2000, repeat=5); print("5 repeats of 2,000 sorts: %s ms each; min %.4f ms, max %.4f ms (noise from other processes)" % (["%.4f" % (x * 1e3 / 2000) for x in r], min(r) * 1e3 / 2000, max(r) * 1e3 / 2000))`}],
 hood:`The profile showed time split between building the data, building an index and the list scan. On 20,000 rows the list version took 3.6 ms and the set version 1.1 ms, and the set handled 200,000 rows in 12.0 ms. 100,000 small dicts held 38.3 MB, nearly all at the line that built them, and five timeit repeats of a sort ranged only from 0.0067 to 0.0068 ms.`,
 run:{cmd:`$ python lab.py profiling
== find the slow part before optimising ==
         80057 function calls in 0.016 seconds
   ncalls  tottime  percall  cumtime  percall filename:lineno(function)
        1    0.000    0.000    0.016    0.016 profiling.py:15(handler)
        1    0.004    0.004    0.008    0.008 profiling.py:10(build_index)
        1    0.004    0.004    0.004    0.004 profiling.py:3(load)
        1    0.004    0.004    0.004    0.004 profiling.py:4(slow_unique_tags)

== the same function after replacing the list with a set ==
20,000 rows: list-based 3.7 ms, set-based 1.2 ms
200,000 rows with the set: 11.4 ms (grows in proportion to the data)

== memory: where do the bytes go? ==
100,000 small dicts take 38.3 MB; top allocation sites:
  38.3 MB at profiling.py:3
  0.0 MB at tracemalloc.py:551

== measuring correctly: timeit repeats, the minimum is the least noisy ==
5 repeats of 2,000 sorts: ['0.0067', '0.0067', '0.0068', '0.0068', '0.0067'] ms each; min 0.0067 ms, max 0.0068 ms (noise from other processes)`}},

{title:`Write tests, mock a slow dependency and run doctests`,
 what:`Run six unittest tests (one of which exposes a real defect), patch a function that would sleep for five seconds, and run doctests from a docstring. Predict which test fails.`,
 files:[{name:`cmds/testing.py`,lang:`py`,code:`import unittest, io, sys, contextlib, doctest
print("== a small module, its tests and a failing test ==")
def slugify(text): return "-".join(text.lower().split())
def average(xs): return sum(xs) / len(xs)
class T(unittest.TestCase):
    def test_slug(self): self.assertEqual(slugify("Hello World"), "hello-world")
    def test_slug_extra_spaces(self): self.assertEqual(slugify("  Hello   World "), "hello-world")
    def test_average(self): self.assertAlmostEqual(average([1, 2, 4]), 7 / 3)
    def test_average_empty(self):
        with self.assertRaises(ZeroDivisionError): average([])
    def test_slug_punctuation(self): self.assertEqual(slugify("Hello, World!"), "hello-world")      # fails: punctuation is kept
    def test_subtests(self):
        for s, want in (("A b", "a-b"), ("A  B", "a-b"), ("A-B", "a-b")):
            with self.subTest(s=s): self.assertEqual(slugify(s), want)
buf = io.StringIO(); res = unittest.TextTestRunner(stream=buf, verbosity=0).run(unittest.defaultTestLoader.loadTestsFromTestCase(T))
print("ran %d tests: %d failures, %d errors" % (res.testsRun, len(res.failures), len(res.errors)))
for case, tb in res.failures: print("FAIL:", case.id().split(".")[-1], "->", tb.strip().splitlines()[-1][:100])
print("subTest reports each failing case of a loop separately instead of stopping at the first; all three cases in test_subtests passed")
print()
print("== mocking a dependency ==")
from unittest import mock
import time
def fetch_rate(): time.sleep(5); return 1.1
def convert(x): return x * fetch_rate()
with mock.patch(__name__ + ".fetch_rate", return_value=2.0):
    t = time.perf_counter(); print("convert(10) with fetch_rate replaced: %.1f in %.3f s" % (convert(10), time.perf_counter() - t))
print()
print("== doctest: examples in docstrings are tests ==")
def double(x):
    """Double a number.
    >>> double(2)
    4
    >>> double('ab')
    'abab'
    """
    return x * 2
r = doctest.testmod(sys.modules[__name__], verbose=False); print("doctest: %d examples run, %d failed" % (r.attempted, r.failed))
print()
print("== assertions and test design ==")
print("assert statements are removed when Python runs with -O, so use them for internal invariants, not for input validation")
print("a good unit test is small, deterministic, independent and named for the behaviour it checks; slow or random tests belong in a separate suite")`}],
 hood:`Six tests ran with one failure: test_slug_punctuation, because slugify kept the comma and exclamation mark. All three subTest cases passed. With mock.patch the conversion returned 20.0 in 0.000 s instead of waiting five seconds, and the doctest ran 2 examples with 0 failures.`,
 run:{cmd:`$ python lab.py testing
== a small module, its tests and a failing test ==
ran 6 tests: 1 failures, 0 errors
FAIL: test_slug_punctuation -> + hello-world
subTest reports each failing case of a loop separately instead of stopping at the first; all three cases in test_subtests passed

== mocking a dependency ==
convert(10) with fetch_rate replaced: 20.0 in 0.000 s

== doctest: examples in docstrings are tests ==
doctest: 2 examples run, 0 failed

== assertions and test design ==
assert statements are removed when Python runs with -O, so use them for internal invariants, not for input validation
a good unit test is small, deterministic, independent and named for the behaviour it checks; slow or random tests belong in a separate suite`}},

{title:`Use modern concurrency and matching features: TaskGroup, timeout and match`,
 what:`Run three tasks in an asyncio.TaskGroup where one fails, time out a slow await with asyncio.timeout, and destructure a dict and a list with match. Predict what happens to the sibling tasks and what exception type comes out.`,
 files:[{name:`modern.py`,lang:`py`,code:`import asyncio, sys
async def ok(n, d): await asyncio.sleep(d); return n
async def bad(): await asyncio.sleep(0.01); raise ValueError("boom")
async def main():
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(ok(1, 0.2)); tg.create_task(bad()); t3 = tg.create_task(ok(3, 0.2))
    except* ValueError as eg:
        print("python", sys.version.split()[0], "| TaskGroup raised an ExceptionGroup with", len(eg.exceptions), "ValueError:", eg.exceptions[0], "| sibling task cancelled:", t3.cancelled())
asyncio.run(main())
async def t():
    try:
        async with asyncio.timeout(0.05): await asyncio.sleep(1)
    except TimeoutError: print("asyncio.timeout(0.05) raised TimeoutError")
asyncio.run(t())
def f(x):
    match x:
        case {"op": "add", "args": [a, b]}: return a + b
        case [first, *rest]: return (first, len(rest))
        case _: return None
print("match on a dict, a list and another value:", f({"op": "add", "args": [2, 3]}), f([9, 8, 7]), f(5))`}],
 hood:`The TaskGroup raised an ExceptionGroup holding the one ValueError ('boom') and the sibling task was cancelled; except* handles it. asyncio.timeout(0.05) raised TimeoutError on a 1-second sleep. match took {'op': 'add', 'args': [2, 3]} to 5, [9, 8, 7] to (9, 2) and 5 to None. All of it ran on Python 3.12.16.`,
 run:{cmd:`$ python lab.py modern
python 3.12.16 | TaskGroup raised an ExceptionGroup with 1 ValueError: boom | sibling task cancelled: True
asyncio.timeout(0.05) raised TimeoutError
match on a dict, a list and another value: 5 (9, 2) None`}},

{title:`Compare Python 3.14's free-threaded build, deferred annotations, t-strings and subinterpreters`,
 what:`Run the same file on the standard and the free-threaded builds of Python 3.14: four CPU-bound threads, a function annotated with a name that does not exist, a t-string and a subinterpreter. Predict whether threads speed up CPU work on each build.`,
 files:[{name:`py314.py`,lang:`py`,code:`import sys, sysconfig, time, threading, annotationlib
print("python", sys.version.split()[0], "| free-threaded build:", bool(sysconfig.get_config_var("Py_GIL_DISABLED")), "| GIL enabled:", getattr(sys, "_is_gil_enabled", lambda: True)())
def work(n=2_500_000):
    s = 0
    for i in range(n): s += i * i
    return s
t = time.perf_counter(); [work() for _ in range(4)]; seq = time.perf_counter() - t
ths = [threading.Thread(target=work) for _ in range(4)]
t = time.perf_counter(); [x.start() for x in ths]; [x.join() for x in ths]; par = time.perf_counter() - t
print(f"4 CPU-bound jobs: sequential {seq:.2f} s | 4 threads {par:.2f} s | speed-up {seq / par:.1f}x")
def f(x: Undefined) -> Later: pass
print("deferred annotations: defining f(x: Undefined) did not raise; STRING format:", annotationlib.get_annotations(f, format=annotationlib.Format.STRING))
try: annotationlib.get_annotations(f, format=annotationlib.Format.VALUE)
except NameError as e: print("VALUE format raises NameError:", e)
try:
    name = "<b>x</b>"; tpl = eval("t'Hello {name}!'")
    print("t-string type:", type(tpl).__name__, "| strings:", tpl.strings, "| interpolation values:", [i.value for i in tpl.interpolations])
except SyntaxError as e: print("t-strings not available:", e)
try:
    from concurrent import interpreters
    it = interpreters.create(); it.exec("x = 6 * 7"); it.close(); print("subinterpreter ran code with its own state; main sees x:", "x" in globals())
except Exception as e: print("interpreters:", type(e).__name__, e)`}],
 hood:`On the standard 3.14.10 build the GIL was enabled and four CPU-bound threads took 0.20 s against 0.22 s sequentially (1.1x). On the free-threaded build (GIL disabled) the same threads took 0.06 s against 0.21 s (3.3x). On both builds an annotation naming a class that does not exist did not raise at definition, annotationlib returned the strings in STRING format and raised NameError in VALUE format, a t-string produced a Template with strings ('Hello ', '!') and the interpolated value kept apart, and a subinterpreter ran code whose variable did not appear in the main interpreter. Timings vary a little between runs.`,
 run:{cmd:`$ python lab.py py314
== standard build (python3.14)
python 3.14.10 | free-threaded build: False | GIL enabled: True
4 CPU-bound jobs: sequential 0.22 s | 4 threads 0.20 s | speed-up 1.1x
deferred annotations: defining f(x: Undefined) did not raise; STRING format: {'x': 'Undefined', 'return': 'Later'}
VALUE format raises NameError: name 'Undefined' is not defined
t-string type: Template | strings: ('Hello ', '!') | interpolation values: ['<b>x</b>']
subinterpreter ran code with its own state; main sees x: False
== free-threaded build (python3.14t)
python 3.14.10 | free-threaded build: True | GIL enabled: False
4 CPU-bound jobs: sequential 0.21 s | 4 threads 0.06 s | speed-up 3.3x
deferred annotations: defining f(x: Undefined) did not raise; STRING format: {'x': 'Undefined', 'return': 'Later'}
VALUE format raises NameError: name 'Undefined' is not defined
t-string type: Template | strings: ('Hello ', '!') | interpolation values: ['<b>x</b>']
subinterpreter ran code with its own state; main sees x: False`}}
];
