import sys, sysconfig, time
def bench():
    t = time.perf_counter()
    s = 0
    for i in range(6_000_000): s += i * i % 7
    d = {}
    for i in range(300_000): d[i] = [i]
    def f(n): return n if n < 2 else f(n - 1) + f(n - 2)
    f(26)
    return time.perf_counter() - t
runs = sorted(bench() for _ in range(7))
print("python", sys.version.split()[0], "| free-threaded:", bool(sysconfig.get_config_var("Py_GIL_DISABLED")), "| median of 7 single-thread runs: %.3f s" % runs[3])
