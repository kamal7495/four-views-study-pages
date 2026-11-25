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
