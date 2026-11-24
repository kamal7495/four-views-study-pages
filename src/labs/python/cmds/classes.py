import sys, dataclasses, typing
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
print("method resolution order of a diamond (D inherits B and C, both from A):", [c.__name__ for c in D.__mro__])
