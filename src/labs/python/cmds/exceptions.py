import contextlib, sys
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
print("EAFP: try d['b'] except KeyError ->", (lambda: (d["b"] if "b" in d else "default"))(), "| d.get('b', 'default') ->", d.get("b", "default"))
