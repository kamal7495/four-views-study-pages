import time, threading, multiprocessing, asyncio, concurrent.futures, os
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
print("note: on CPython 3.12 the unlocked count may happen to be exact because of how the interpreter switches threads; `n += 1` is still not atomic and is not safe to rely on")
print()
import dis
ops = [i.opname for i in dis.get_instructions(compile('counter["n"] += 1', "<x>", "exec"))]
print("the statement counter['n'] += 1 compiles to %d bytecode instructions: %s" % (len(ops), ", ".join(ops)))
print("a thread switch can happen between the load and the store, which is why the update is not atomic even when this run lost nothing")
