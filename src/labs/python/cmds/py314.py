import sys, sysconfig, time, threading, annotationlib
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
except Exception as e: print("interpreters:", type(e).__name__, e)
