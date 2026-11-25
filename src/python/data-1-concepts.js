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
