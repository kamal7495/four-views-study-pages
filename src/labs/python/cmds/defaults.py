print("== a mutable default argument is created once ==")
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
except TypeError as e: print("g(a=1, ...): TypeError: %s" % str(e)[:80])
