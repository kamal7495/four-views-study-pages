/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'names',short:'Names and objects',title:`Names, objects and mutability: what an assignment really does`,
 body:[
  `In Python a name is a label attached to an object; assignment never copies. After b = a both names refer to the same list, so b.append(4) changed a too (a is b was True), while c = list(a) made a separate list (a == c was True and a is c False). Equality compares values, identity compares objects: use == for values and is only for None, True and False. A function that appends to its argument changes the caller's list; one that rebinds the parameter does not.`,
  `Some objects cannot change (numbers, strings, tuples) and some can (lists, dicts, sets). A tuple holds references, so a tuple containing a list still changed when the list did. Copies are shallow unless you ask: a shallow copy of [[1, 2], [3, 4]] shared its inner lists with the original and a deepcopy did not, and [[0] * 3] * 3 made one row repeated three times (setting one cell changed all three rows). Know which of your values are shared before you mutate them.`],
 analogy:`Names are sticky labels on jars: moving a label never copies the jar, and two labels on one jar mean that tipping it out affects both.`,
 codes:[
  {file:'Instead of: one list repeated by multiplication',lang:'py',code:`grid = [[0] * 3] * 3
grid[0][0] = 1          # [[1, 0, 0], [1, 0, 0], [1, 0, 0]]`},
  {file:'Try: a fresh list per row',lang:'py',code:`grid = [[0] * 3 for _ in range(3)]
grid[0][0] = 1          # [[1, 0, 0], [0, 0, 0], [0, 0, 0]]`}],
 say:`Assignment binds a name to an object without copying, so I know which values are shared, use == for values and is only for None, and copy deliberately.`},

{id:'defaults',short:'Defaults, closures',title:`Default arguments and late binding: two traps from evaluation time`,
 body:[
  `A default argument is evaluated once, when the function is defined. add_tag(tag, tags=[]) therefore shared one list across calls: the first call returned ['a'] and the second ['a', 'b'], and add_tag.__defaults__ held the grown list. A default of time.time() stamped at definition returned the same value for two calls 0.2 s apart. The idiom is a default of None and the real default created in the body.`,
  `Closures capture variables, not values. [lambda: i for i in range(3)] produced three functions that all returned 2, because they read i when called; binding it with lambda i=i: i gave [0, 1, 2]. Python also has keyword-only and positional-only parameters (the lab's f(a, b=2, *args, c, **kw) required c by name and g(a, /, b, *, c) refused a=1): use them to make call sites readable and APIs hard to misuse.`],
 analogy:`A default is a form pre-filled when the form is printed, not each time it is handed out: if it holds a shared pen, everyone who uses the form writes with the same pen.`,
 codes:[
  {file:'Instead of: a mutable default',lang:'py',code:`def add_tag(tag, tags=[]):
    tags.append(tag); return tags        # one list for every call`},
  {file:'Try: None as the sentinel',lang:'py',code:`def add_tag(tag, tags=None):
    if tags is None: tags = []
    tags.append(tag); return tags`}],
 say:`Defaults are evaluated once at definition and closures capture variables, so I use None sentinels and bind loop variables with a default argument.`},

{id:'iterators',short:'Iterators, generators',title:`Iterators and generators: lazy sequences and constant memory`,
 body:[
  `An iterator produces values one at a time; a generator is the easy way to write one (a function with yield, or a generator expression). Summing the squares of a million numbers with a list comprehension peaked at 40.4 MB of memory (the list alone is 8.4 MB, plus the integers) while the generator expression peaked near zero and returned the same result, and the generator object itself was 200 bytes. Iterating a 1.4 MB file line by line to count matches used 0.02 MB.`,
  `Generators are lazy: finding the first value above 4 in a generator of 1,000 items called the function 6 times, not 1,000. They are also single-use (a second pass over the same generator returned []), so keep the recipe, not the generator, if you need two passes. Use generators for streaming files, pagination and pipelines; use a list when you need random access, length or several passes.`],
 analogy:`A list is a printed book on the shelf; a generator is a storyteller who tells it one page at a time and cannot go back.`,
 codes:[
  {file:'Instead of: building the whole list first',lang:'py',code:`total = sum([line_cost(l) for l in open(path)])        # every cost held in memory`},
  {file:'Try: stream with a generator expression',lang:'py',code:`with open(path) as fh:
    total = sum(line_cost(l) for l in fh)              # one line at a time`}],
 say:`Generators stream values lazily in constant memory but are consumed once, so I use them for pipelines and files and lists when I need random access or reuse.`},

{id:'speed',short:'Data structures, speed',title:`Choosing data structures: the cost of a lookup`,
 body:[
  `Most Python performance is choosing the right container. Membership in a list scans it: 2.6 us for 1,000 items, 26.5 us for 10,000 and 265.4 us for 100,000, while membership in a set stayed at about 0.01 us at every size. Popping from the front of a list shifts every element: emptying 100,000 items with list.pop(0) took 583 ms against 1.7 ms for deque.popleft. Both lists and loops have their place, but a lookup inside a loop over a list is the classic accidental O(n squared).`,
  `Run work in C where you can: a list comprehension (1.7 ms for 100,000 doubled numbers) beat the for loop with append (1.8 ms) slightly and map with a lambda (3.1 ms) clearly, and the built-in sum over a range took 0.64 ms. Sorting with a key function took 12 ms against 54 ms with cmp_to_key. Measure with timeit before and after you change anything, and do not trade clarity for micro-gains that do not matter.`],
 analogy:`Finding a name in an unsorted phone list means reading every line; a set is an index tab that jumps to the right page.`,
 codes:[
  {file:'Instead of: membership tests against a list',lang:'py',code:`seen = []
for x in items:
    if x not in seen: seen.append(x)        # O(n) per check`},
  {file:'Try: a set for membership, a deque for queues',lang:'py',code:`seen = set()
for x in items: seen.add(x)                  # O(1) on average
queue = collections.deque(); queue.append(job); queue.popleft()`}],
 say:`I pick containers by their lookup and insert costs (sets and dicts for membership, deque for queues) and I measure before I optimise.`},

{id:'functions',short:'Closures, decorators',title:`Functions, closures and decorators`,
 body:[
  `Functions are objects: they can be passed around, returned and wrapped. A closure keeps the variables it uses alive (two counters made by the same factory kept separate counts, 1 2 and 1, and the cell holds the value). A decorator is a function that takes a function and returns a function; always apply functools.wraps, or the wrapped function reports the name "wrapper" and loses its docstring (the lab showed both).`,
  `functools.lru_cache memoises pure functions: fib(30) made 31 calls to the body instead of over a million (cache info: hits 28, misses 31) and the uncached version at n = 30 took 0.05 s. Caching needs hashable arguments, keeps results alive and is wrong for functions with side effects or time-dependent results. Decorators with arguments are one more level of nesting (the lab's @retry(3) succeeded on the third attempt); keep them small and well named.`],
 analogy:`A decorator is gift wrap: the present inside is unchanged, you can stack wraps, and it should still carry the original label.`,
 codes:[
  {file:'Instead of: a wrapper that hides the function',lang:'py',code:`def timed(fn):
    def wrapper(*a, **k): ...        # __name__ is 'wrapper', docstring lost
    return wrapper`},
  {file:'Try: functools.wraps and a cache for pure functions',lang:'py',code:`def timed(fn):
    @functools.wraps(fn)
    def wrapper(*a, **k): ...
    return wrapper
@functools.lru_cache(maxsize=None)
def fib(n): return n if n < 2 else fib(n - 1) + fib(n - 2)`}],
 say:`Closures keep their variables and decorators wrap functions, so I use functools.wraps and cache only pure, hashable-argument functions.`},

{id:'errors',short:'Exceptions, with',title:`Exceptions and context managers`,
 body:[
  `Exceptions carry errors out of the normal flow. Code in finally always runs, and else runs only when no exception occurred (the lab printed try, else, finally for a success and try, except, finally for a failure). A bare except hides everything: parse('x') and parse(None) both returned 0, so a type bug looked like bad input, while catching (ValueError, TypeError) showed the real problem. Catch the narrowest exception that you can handle, let the rest propagate and add context with raise ... from (the lab's ConfigError kept its ValueError as __cause__).`,
  `A context manager guarantees cleanup: with Res("a") as a, Res("b") as b closed b and then a even though a RuntimeError was raised inside, and the exception still propagated. Write your own with a class (__enter__ and __exit__) or @contextlib.contextmanager, use contextlib.suppress for an expected exception, and use except* with ExceptionGroup when several errors arrive together. Prefer asking forgiveness (try) over checking first only when the check would race or duplicate the work.`],
 analogy:`A context manager is a hotel that always cleans the room on checkout, however the stay went.`,
 codes:[
  {file:'Instead of: a bare except that returns a default',lang:'py',code:`def parse(s):
    try: return int(s)
    except: return 0           # parse(None) -> 0, a bug turned into a value`},
  {file:'Try: narrow handling and with',lang:'py',code:`def parse(s):
    try: return int(s)
    except ValueError: raise InvalidInput(s) from None
with open(path) as fh: data = fh.read()        # closed even if read() raises`}],
 say:`I catch specific exceptions, chain causes with raise from, and rely on with for cleanup that must happen on every path.`},

{id:'classes',short:'Classes, dataclasses',title:`Classes, dataclasses and type hints`,
 body:[
  `A dataclass generates __init__, __repr__ and __eq__ from annotated fields: Point(1, 2) == Point(1, 2) was True and the repr was Point(x=1, y=2), where a plain class printed an object address and compared by identity. frozen=True makes instances immutable and hashable (usable as a dict key), a mutable default such as items: list = [] is refused (ValueError) and field(default_factory=list) gives each object its own list. A class that defines __eq__ without __hash__ becomes unhashable, so equality and hashing must be designed together.`,
  `__slots__ drops the per-instance dict: 96 bytes per object became 64 for a three-field class over 100,000 instances. Type hints are documentation and input for tools: double('ab') returned 'abab' with no error, so run a type checker (mypy or pyright) in CI and validate untrusted data at the boundary (Pydantic, as on the FastAPI page). Protocols give structural typing: any object with close() satisfies a Closeable protocol without inheriting from it. In multiple inheritance, the method resolution order of a diamond D(B, C) was D, B, C, A, object.`],
 analogy:`A dataclass is a pre-printed form with the boxes already named; a type hint is a label on the box that an inspector reads, not a lock on it.`,
 codes:[
  {file:'Instead of: a plain class that needs hand-written boilerplate',lang:'py',code:`class Point:
    def __init__(self, x, y): self.x, self.y = x, y          # no __eq__, no useful repr`},
  {file:'Try: a frozen dataclass',lang:'py',code:`@dataclass(frozen=True)
class Point:
    x: float
    y: float                    # equality, repr and hash for free`}],
 say:`I use dataclasses for data, design __eq__ and __hash__ together, and treat type hints as tool input that needs a checker and boundary validation.`},

{id:'concurrency',short:'GIL, concurrency',title:`The GIL, threads, processes and asyncio`,
 body:[
  `CPython runs Python bytecode in one thread at a time (the global interpreter lock), so threads do not speed up CPU-bound pure Python: four CPU jobs took 0.29 s sequentially and 0.29 s in four threads, and 0.13 s in four processes on this 10-core machine (including process start-up). Waiting for I/O releases the lock, so 20 waits of 0.1 s took 2.08 s sequentially and 0.11 s in 20 threads or 0.10 s with asyncio.`,
  `Choose by the bottleneck: processes (or native extensions that release the GIL, such as NumPy) for CPU work, threads or asyncio for I/O, and a queue between them. Shared mutable state needs a lock; counter["n"] += 1 compiles to 12 bytecode instructions (load, add, store and more), so a thread switch can fall between them. The lab's unlocked run happened to count 800,000 correctly, which proves nothing: races depend on timing, and the fix is a lock, an atomic structure or no shared state. Newer Python adds structure and a possible way past the GIL. asyncio.TaskGroup runs tasks together and cancels the siblings when one fails: in the lab, with one failing task the group raised an ExceptionGroup holding the ValueError, the sibling was cancelled and except* caught it, and asyncio.timeout(0.05) raised TimeoutError on a slow await (Python 3.12.16). Python 3.14.10 was run on both of its builds in a separate step. On the standard build the GIL was enabled and four CPU-bound threads took 0.20 s against 0.22 s sequentially (1.1x); on the free-threaded build the GIL was disabled and the same threads took 0.06 s against 0.21 s (3.3x). The free-threaded build is supported but is a separate install, and the Python 3.14 documentation puts its single-thread overhead at roughly 5 to 10%; a small single-thread benchmark here (loops, dictionary inserts and a recursive function) took a median of 0.184 s on the standard build and 0.179 s on the free-threaded one, so on this machine and this test the cost was not visible, and you should measure your own workload. Subinterpreters (concurrent.interpreters) ran code in an isolated state: the variable it set did not appear in the main interpreter; the docs list limits on sharing objects and on extension support. Check which build you are on before assuming threads run in parallel.`],
 analogy:`The GIL is a single key to the one workshop: many workers can wait outside and do paperwork at the same time, but only one can use the machines.`,
 codes:[
  {file:'Instead of: threads for CPU-bound work',lang:'py',code:`with ThreadPoolExecutor(4) as ex: list(ex.map(cpu_heavy, jobs))        # no faster than a loop`},
  {file:'Try: processes for CPU, threads or asyncio for I/O',lang:'py',code:`with ProcessPoolExecutor(4) as ex: list(ex.map(cpu_heavy, jobs))        # functions must be importable by the children
await asyncio.gather(*[fetch(u) for u in urls])                          # I/O overlaps`}],
 say:`The GIL serialises Python bytecode, so I use processes for CPU-bound work, threads or asyncio for I/O, and locks or no sharing for mutable state.`},

{id:'profiling',short:'Profiling',title:`Profiling: measure, then change one thing`,
 body:[
  `Guessing where a program is slow is usually wrong. cProfile lists calls by cumulative time, tracemalloc shows where memory goes (100,000 small dicts held 38.3 MB, almost all at the line that built them), and timeit repeats a small statement and reports the minimum, the least noisy figure (five repeats of a sort ranged from 0.0067 to 0.0068 ms). In the lab's profile the handler's time was split between building the data, building an index and a membership scan against a list.`,
  `Fix the algorithm before the constants: replacing the list scan by a set took the 20,000-row step from 3.6 ms to 1.1 ms, and the set version handled 200,000 rows in 12.0 ms, growing with the data instead of with its square. Re-measure after every change, profile realistic data sizes, and stop when the remaining cost no longer matters to a user or a bill.`],
 analogy:`Like a doctor reading the scan before the operation: the pain is not always where you think it is.`,
 codes:[
  {file:'Instead of: optimising by intuition',lang:'text',code:`"The JSON parsing must be slow"  -> rewrites the parser, saves 2%`},
  {file:'Try: profile, find the hot spot, change it, measure again',lang:'py',code:`python -m cProfile -s cumulative app.py
tracemalloc.start(); ...; tracemalloc.take_snapshot().statistics("lineno")[:5]
timeit.repeat("f()", number=1000, repeat=5)        # take the minimum`}],
 say:`I profile before optimising, fix algorithms before constants, and re-measure on realistic data after each change.`},

{id:'testing',short:'Testing',title:`Testing with unittest, mocks and doctest`,
 body:[
  `A good unit test is small, deterministic and independent, and its name states the behaviour. The lab's six unittest tests found one real defect: slugify("Hello, World!") kept the punctuation and returned a different string from the one the test expected. subTest reports each case of a loop separately, assertRaises checks failures, and doctest turns examples in docstrings into tests (2 examples, 0 failed). pytest, widely used, builds on the same ideas with less ceremony.`,
  `Replace slow or non-deterministic dependencies with test doubles: mock.patch replaced a function that slept for 5 s and the call returned in 0.000 s. Mocks encode your assumptions about the dependency, so keep a few integration tests with the real thing. Do not use assert for validating input (it is removed with -O), test behaviour rather than implementation, and keep a fast suite you run on every change.`],
 analogy:`Tests are the pre-flight checklist: boring, quick and the reason the plane does not leave with a door open.`,
 codes:[
  {file:'Instead of: asserting an implementation detail or a slow dependency',lang:'py',code:`def test_convert(): assert convert(10) == 11.0        # calls a rate service that takes 5 s`},
  {file:'Try: patch the dependency, test the behaviour',lang:'py',code:`def test_convert():
    with mock.patch("rates.fetch_rate", return_value=2.0): assert convert(10) == 20.0`}],
 say:`I write small deterministic tests named for behaviour, mock slow dependencies, and keep a few integration tests for what mocks cannot cover.`},

{id:'packaging',short:'Modules, environments',title:`Modules, packages and virtual environments`,
 body:[
  `A module is a file; a package is a folder of modules. import runs the module once and caches it in sys.modules; sys.path decides where Python looks, starting with the script's own directory (the lab runs its commands from their directory for that reason). A file named like a standard-library module (json.py, random.py) shadows it, circular imports fail at start-up, and code that runs on import (like the lab's command scripts) must sit behind if __name__ == "__main__": when child processes re-import the main module.`,
  `Use one virtual environment per project (the labs here keep theirs in git-ignored .venv folders), pin versions in a requirements file or a lock file, install with a tool such as uv or pip, and never install into the system Python. A project should install and test from a clean checkout with one or two commands; if it needs a README of manual steps, automate them.`],
 analogy:`A virtual environment is a separate toolbox per job: the right version of each tool, and no borrowing from the bench next door.`,
 codes:[
  {file:'Instead of: pip install into the system Python',lang:'text',code:`sudo pip install fastapi        # affects every project on the machine`},
  {file:'Try: an environment per project and pinned requirements',lang:'text',code:`uv venv .venv && uv pip install -r requirements.txt
.venv/bin/python -m pytest`}],
 say:`I keep one virtual environment per project with pinned dependencies, avoid names that shadow the standard library, and guard import-time side effects with __main__.`},

{id:'style',short:'Pythonic habits',title:`Pythonic habits that prevent bugs`,
 body:[
  `Prefer clear built-ins and idioms: enumerate over index loops, zip for parallel sequences, dict.get and setdefault for defaults, comprehensions for simple transforms, with for resources, f-strings for formatting, pathlib for paths, and the standard library (collections, itertools, functools, dataclasses) before a dependency. Avoid mutating arguments unless the function's name says it does (the lab's normalise sorted the caller's list in place, which surprised its caller).`,
  `Write for the reader: small functions, specific names, early returns, docstrings that state the contract, and type hints on public functions. Use a formatter and a linter (ruff or flake8, black) so style is never a review topic. Python's strength is that the simple version is usually fast enough and obviously correct; reach for cleverness only when a measurement says you must. The language keeps moving, so note the release you target. Structural pattern matching (match, case) works on dicts and lists as the lab showed on 3.12. On Python 3.14.10 (run in the lab): annotations are no longer evaluated eagerly, so defining a function annotated with a name that does not exist did not raise, annotationlib.get_annotations returned {'x': 'Undefined', 'return': 'Later'} in STRING format and raised NameError in VALUE format, and a template string t'Hello {name}!' produced a Template whose strings ('Hello ', '!') and interpolated values stay separate, which lets a library escape HTML or SQL safely.`],
 analogy:`Like a well-organised kitchen: everything has a place, so anyone can cook and nobody grabs the wrong knife.`,
 codes:[
  {file:'Instead of: index loops and in-place surprises',lang:'py',code:`for i in range(len(items)): print(i, items[i])
def normalise(items): items.sort(); return items        # sorts the caller's list`},
  {file:'Try: idioms and no hidden mutation',lang:'py',code:`for i, item in enumerate(items): print(i, item)
def normalised(items): return sorted(items)             # returns a new list`}],
 say:`I use the standard idioms and library, avoid hidden mutation, and let a formatter and linter settle style so reviews are about behaviour.`}
];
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
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'python-q-01',short:`Aliasing`,q:`After a = [1, 2, 3] and b = a, the call b.append(4) is made. What is a?`,
 opts:["[1, 2, 3, 4], because both names refer to the same list","[1, 2, 3], because b is a separate copy of the list","An error, since a name cannot be bound to a mutable list","[4], because append replaces the contents of the list"],ans:0,
 exp:`Assignment binds a second name to the same object; a is b was True in the lab. Use list(a) or a.copy() for a separate list.`},
{id:'python-q-02',short:`Identity`,q:`When is it right to use "is" instead of "==" in Python?`,
 opts:["To compare two strings, since it is faster than comparing the text","To test against None, True or False, where identity is the intent","To compare numbers, since small integers are always identical","Whenever two lists must contain the same items in the same order"],ans:1,
 exp:`== compares values and is compares identity; identity of small ints and strings is an implementation detail. Use is for None (and the booleans).`},
{id:'python-q-03',short:`Shallow copy`,q:`copy.copy([[1, 2], [3, 4]]) is made, then the original's first inner list gets an item appended. What happens to the copy?`,
 opts:["The copy is unchanged, because copy.copy duplicates every object","The copy raises an error, since the original was changed","The copy shows it too: the inner lists are shared","The copy loses its first inner list, since it was moved"],ans:2,
 exp:`A shallow copy copies the outer list only. Use copy.deepcopy for independent nested data.`},
{id:'python-q-04',short:`Default list`,q:`def add_tag(tag, tags=[]) is called twice with different tags and no list. What does the second call return?`,
 opts:["A TypeError, since a mutable default argument is not allowed","A list with only the second tag, since defaults reset on each call","An empty list, because tags are discarded at the end of a call","A list with both tags, since the default list is created once"],ans:3,
 exp:`The default is evaluated when the function is defined; the lab returned ['a', 'b']. Use None and create the list inside the function.`},
{id:'python-q-05',short:`Late binding`,q:`[lambda: i for i in range(3)] produces three functions. What do they return when called?`,
 opts:["2, 2 and 2, because they read i when called","0, 1 and 2, because each lambda captured its own value of i","An error, because lambdas cannot refer to a loop variable","0, 0 and 0, because i is reset after the loop has ended"],ans:0,
 exp:`Closures capture variables, not values. Bind at definition with lambda i=i: i to get [0, 1, 2].`},
{id:'python-q-06',short:`Generator memory`,q:`Why did sum(i*i for i in range(N)) use almost no memory while sum([i*i for i in range(N)]) peaked at 40 MB for N = 1,000,000?`,
 opts:["The generator stores the squares in a compressed form in memory","The generator produces one value at a time","The list is copied once for every number that is summed up","The generator version skips the squares that are not needed"],ans:1,
 exp:`A generator is lazy and holds only its current state (200 bytes in the lab). The list holds all the values at once.`},
{id:'python-q-07',short:`One pass`,q:`g = (x for x in range(3)); list(g) gives [0, 1, 2]. What does a second list(g) give?`,
 opts:["[0, 1, 2] again, since a generator can be restarted at any time","An error, because the generator was closed by the first call","[], because a generator is exhausted after one pass","[2], because the generator keeps only the last value"],ans:2,
 exp:`Generators and other iterators are single-use. Keep the recipe (a function or a list) if you need several passes.`},
{id:'python-q-08',short:`Membership`,q:`A loop checks "x not in seen" where seen is a list of 100,000 items. What is the main cost?`,
 opts:["The list is sorted on every check, which is the slow part","Each check is instant, since lists are indexed like dictionaries","The loop is slow only because Python is interpreted","Each check scans the list"],ans:3,
 exp:`List membership took 265 us at 100,000 items against 0.01 us for a set. Use a set (or dict) for membership.`},
{id:'python-q-09',short:`Queues`,q:`Emptying 100,000 items took 583 ms with list.pop(0) and 1.7 ms with deque.popleft(). Why?`,
 opts:["pop(0) shifts all the remaining items each time","Lists are always slower than deques for every operation","deque stores its items in sorted order, which is faster to remove","pop(0) is not implemented in C, so it runs as slow Python code"],ans:0,
 exp:`Removing from the front of a list is O(n) per call. Use collections.deque for queues.`},
{id:'python-q-10',short:`functools.wraps`,q:`What goes wrong in a decorator that does not use functools.wraps?`,
 opts:["The decorated function can no longer be called at all after that","It loses its name and docstring ('wrapper'), which breaks tools","The decorator runs twice for each call that is made","The function is copied, so it uses twice the memory it needs here"],ans:1,
 exp:`The lab showed the name 'wrapper' and a doc of None. wraps copies the metadata.`},
{id:'python-q-11',short:`lru_cache`,q:`fib(30) with lru_cache ran the function body 31 times. When is caching a function wrong?`,
 opts:["When the function is recursive, since recursion cannot be cached","When the result is an integer, because integers are not hashable","When it has side effects or depends on time","When it is called more than once with the same arguments"],ans:2,
 exp:`Caching suits pure functions with hashable arguments; the cache also keeps results (and arguments) alive.`},
{id:'python-q-12',short:`Bare except`,q:`parse('x') and parse(None) both returned 0 under a bare except. Why is that a problem?`,
 opts:["It is not a problem: both inputs are invalid, so zero is right","It prevents the program from ever raising an exception","Bare except is slower than catching specific exceptions","A TypeError (a programming error) is treated like bad input"],ans:3,
 exp:`Catch the narrowest exceptions you can handle; here (ValueError, TypeError) exposed the real problem.`},
{id:'python-q-13',short:`with order`,q:`with Res("a") as a, Res("b") as b: raises RuntimeError inside. In what order are the resources closed?`,
 opts:["b, then a, and the exception still propagates","a, then b, in the order they were opened","Neither is closed, because the exception stops the whole with block","Only b, since the first is opened outside the try"],ans:0,
 exp:`Context managers unwind like a stack. Both closed in the lab and the RuntimeError propagated afterwards.`},
{id:'python-q-14',short:`Hashing`,q:`A class defines __eq__ but not __hash__. What happens when you put an instance in a set?`,
 opts:["It works, using the object's address as the hash value","TypeError: the class becomes unhashable","It works, but the set may contain duplicates of the object","The set silently ignores the instance and does not store it"],ans:1,
 exp:`Python sets __hash__ to None when you define __eq__ alone. A frozen dataclass provides both.`},
{id:'python-q-15',short:`Type hints`,q:`def double(x: int) -> int is called as double('ab'). What happens at run time?`,
 opts:["TypeError, because the argument is not an int","The string is converted to an integer automatically by the call","It returns 'abab': hints are not enforced","It returns None, since the type does not match the hint"],ans:2,
 exp:`Hints are metadata for tools. Run mypy or pyright, and validate untrusted input with a library such as Pydantic.`},
{id:'python-q-16',short:`GIL`,q:`Four CPU-bound jobs took 0.29 s sequentially and 0.29 s in four threads. What explains it?`,
 opts:["Threads always take the same time as a loop, even for I/O work","The machine had a single core, so threads could not run in parallel","The threads were started too late to overlap with each other","The GIL lets one thread run Python bytecode at a time"],ans:3,
 exp:`The same jobs took 0.13 s in four processes. Use processes (or C extensions that release the GIL) for CPU-bound Python.`},
{id:'python-q-17',short:`I/O threads`,q:`Why did 20 threads finish 20 waits of 0.1 s in 0.11 s although the GIL exists?`,
 opts:["Waiting for I/O releases the GIL, so the waits overlap","The GIL is disabled whenever more than ten threads are running","Each thread runs in its own process, so the lock is not shared","The sleeps were shortened by the thread pool to save time"],ans:0,
 exp:`Blocking I/O and sleep release the lock. asyncio overlapped the same waits in 0.10 s.`},
{id:'python-q-18',short:`Races`,q:`An unlocked counter updated by four threads happened to reach exactly 800,000. What should you conclude?`,
 opts:["The update is atomic, so no lock is needed in any case","Nothing: counter['n'] += 1 is several bytecodes, so a race is possible","The GIL makes every statement atomic, which is why the count was right","The test must have been wrong, because races cannot occur in Python"],ans:1,
 exp:`The statement compiled to 12 bytecode instructions. A passing run does not prove absence of a race; use locks, queues or no shared state.`},
{id:'python-q-19',short:`Profile first`,q:`A handler is slow. What is the best first step?`,
 opts:["Rewrite the parts that look slowest, based on experience","Add caching to every function that the handler calls","Profile it with realistic data, find the hot spot","Move the handler to threads, which usually makes code faster"],ans:2,
 exp:`In the lab the cost was a list scan; replacing it with a set cut 3.6 ms to 1.1 ms on 20,000 rows and scaled linearly after that.`},
{id:'python-q-20',short:`Mocks`,q:`Why patch a slow dependency (a 5 s network call) in a unit test?`,
 opts:["Because unit tests are not allowed to use the standard library","Because mocks always make tests more accurate than real calls","To avoid writing assertions about the behaviour of the code","To keep the test fast and deterministic"],ans:3,
 exp:`The patched call returned in 0.000 s. Mocks encode assumptions, so keep some tests against the real dependency.`},
{id:'python-q-21',short:`TaskGroup`,q:`One task in an asyncio.TaskGroup raises ValueError while its siblings are still running. What happens?`,
 opts:["The siblings keep running and the error is ignored", "They are cancelled and an ExceptionGroup is raised", "Only the failing task stops and the others finish", "The group waits for every task and returns the results"],ans:1,
 exp:`The lab's group raised an ExceptionGroup holding the ValueError, the sibling task was cancelled, and except* caught it.`},
{id:'python-q-22',short:`Free-threaded build`,q:`On the standard Python 3.14 build, do four CPU-bound threads run faster than one thread doing all the work?`,
 opts:["Yes, about 3 times, because Python 3.14 removed the GIL", "Yes, about 2 times, because threads share one core", "No, they are slower by a factor of four from locking", "No: the GIL is on in the standard build"],ans:3,
 exp:`On 3.14.10 the standard build took 0.20 s with threads against 0.22 s sequentially (1.1x); the free-threaded build took 0.06 s against 0.21 s (3.3x).`},
{id:'python-q-23',short:`Deferred annotations`,q:`In Python 3.14, what happens when you define def f(x: Missing): ... and Missing does not exist yet?`,
 opts:["Nothing: annotations are lazy, so the def works", "A NameError is raised as soon as the def runs", "A SyntaxError is raised when the module is compiled", "The annotation is silently replaced by None at definition"],ans:0,
 exp:`Annotations are deferred: annotationlib returned the string in STRING format and raised NameError only in VALUE format.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'python-d-01',title:`The caller's list was sorted behind its back`,
 symptom:`orig = [3, 1, 2]
normalise(orig)
orig -> [1, 2, 3]        # the report page now shows sorted data it never asked to sort`,
 file:`util.py`,lang:`py`,code:`def normalise(items):
    items.sort()        # look here: mutates the argument
    return items`,
 opts:["The function mutated its argument; return sorted(items)","list.sort is broken, so the sorted() built-in must be used","Python passes a copy of the list, so this cannot happen","The report page should copy the list before calling any function"],ans:0,
 exp:`Arguments are references to the caller's objects. Mutate only when the name says so (sort_in_place) and otherwise return a new value.`},
{id:'python-d-02',title:`Tags from one request show up in the next`,
 symptom:`add_tag("a") -> ['a']
add_tag("b") -> ['a', 'b']        # a different user's request`,
 file:`tags.py`,lang:`py`,code:`def add_tag(tag, tags=[]):        # look here: one list created at definition time
    tags.append(tag); return tags`,
 opts:["Python caches function results, so the list was reused","The default list is created once and shared by all calls","Threads share the tags variable, so a lock is needed","The tag argument is global, so every call overwrites the previous"],ans:1,
 exp:`Default values are evaluated once, at definition. add_tag.__defaults__ held the grown list.`},
{id:'python-d-03',title:`Setting one cell changes a whole column`,
 symptom:`g = [[0] * 2] * 2; g[0][0] = 5
g -> [[5, 0], [5, 0]]`,
 file:`grid.py`,lang:`py`,code:`grid = [[0] * 3] * 3        # look here: the same row object, three times`,
 opts:["Python grids are stored by column, so one cell updates its column","The integers are shared between rows, so assigning one changes all","The outer list holds three references to one inner list","Lists of lists cannot be modified after they are created"],ans:2,
 exp:`Multiplying a list repeats references, not copies. Use [[0] * 3 for _ in range(3)].`},
{id:'python-d-04',title:`Every button handler uses the last index`,
 symptom:`handlers = [lambda: i for i in range(3)]
[h() for h in handlers] -> [2, 2, 2]`,
 file:`ui.py`,lang:`py`,code:`handlers = [lambda: i for i in range(3)]        # look here: i is read when the lambda is called`,
 opts:["range(3) yields the same value three times in this case","The loop ran three times too many, so i ended at 2","Lambdas cannot be stored in a list, so Python reuses the last one","Closures capture the variable, not its value"],ans:3,
 exp:`By the time the lambdas run, the comprehension has finished and i is 2. Binding at definition gives [0, 1, 2].`},
{id:'python-d-05',title:`The report job runs out of memory on big files`,
 symptom:`list comprehension over 1,000,000 numbers: peak 40.4 MB
generator expression: peak 0.000 MB (same result)
the job loads every row of a 5 GB file`,
 file:`report.py`,lang:`py`,code:`rows = [parse(line) for line in open(path)]        # look here: everything held in a list
total = sum(r.cost for r in rows)`,
 opts:["Stream with a generator and a with block","The machine needs more RAM, since 5 GB cannot be processed by Python","Use a tuple instead of a list, since tuples take no memory","Call gc.collect() after reading, which frees the whole list"],ans:0,
 exp:`Iterating a 1.4 MB file used 0.02 MB in the lab. Hold only what you need.`},
{id:'python-d-06',title:`The work queue slows down as it fills up`,
 symptom:`100,000 items: list.pop(0) 595 ms, deque.popleft 1.6 ms
the queue length is 100,000 at peak and getting longer`,
 file:`queue.py`,lang:`py`,code:`while jobs:
    job = jobs.pop(0)        # look here: O(n) per call on a list`,
 opts:["The queue is too long, so jobs should be dropped when it fills","list.pop(0) shifts every remaining item; use collections.deque","pop(0) is slow because it runs a garbage collection every time","The jobs are too big, so they should be compressed first"],ans:1,
 exp:`A deque removes from either end in constant time.`},
{id:'python-d-07',title:`The de-duplication loop takes minutes`,
 symptom:`200 lookups in a 100,000-item list: 53.3 ms; in a set: 0.005 ms
the loop does a lookup for every row`,
 file:`dedupe.py`,lang:`py`,code:`seen = []
for row in rows:
    if row.id not in seen: seen.append(row.id)        # look here: scans the list every time`,
 opts:["The CPU is too slow for 100,000 rows, so use a faster machine","The loop should be rewritten in a lower-level language at once","List membership is a scan; keep a set of seen ids","Rows should be sorted by id first, which makes the scan faster"],ans:2,
 exp:`A set lookup stays flat while the list scan grows with the data.`},
{id:'python-d-08',title:`A typo became a "valid" zero`,
 symptom:`parse('12') -> 12; parse(None) -> 0; parse(['x']) -> 0
a reconciliation total is wrong and nothing was logged`,
 file:`parse.py`,lang:`py`,code:`try: return int(s)
except: return 0        # look here: catches every exception, including programming errors`,
 opts:["int() returns zero for bad input, so the code is right","Exceptions are slow, so the check should be done with isinstance only","The function should return None for every kind of failure","Catch only ValueError so that a TypeError surfaces"],ans:3,
 exp:`A bare except turns bugs into plausible values. Narrow the handler and log the unexpected.`},
{id:'python-d-09',title:`Four threads, no faster than one`,
 symptom:`4 CPU-bound jobs: sequential 0.19 s, in 4 threads 0.19 s
the same jobs in 4 processes: 0.13 s (including start-up)`,
 file:`pool.py`,lang:`py`,code:`with ThreadPoolExecutor(4) as ex: list(ex.map(cpu_heavy, jobs))        # look here: threads for CPU-bound work`,
 opts:["The GIL lets one thread run Python bytecode at a time","The thread pool has a bug, so it should be replaced by a newer one","Four is too few threads, and sixty-four would give a speed-up","Threads should be pinned to cores with a CPU affinity setting"],ans:0,
 exp:`Threads help I/O (20 waits: 2.08 s to 0.11 s) but not pure-Python CPU work.`},
{id:'python-d-10',title:`The typed function accepted a string`,
 symptom:`def double(x: int) -> int: return x * 2
double('ab') -> 'abab'        # CI was green, mypy is not part of it`,
 file:`calc.py`,lang:`py`,code:`def double(x: int) -> int:        # look here: hints are not checked at run time
    return x * 2`,
 opts:["Python should raise TypeError for a hint mismatch, so this is a bug in Python","Hints are metadata: run a type checker in CI","The return type should be str, so the hint is wrong","Type hints only work in Python versions older than 3.8"],ans:1,
 exp:`Use mypy or pyright for static checks and Pydantic-style validation for data from outside.`}
];
