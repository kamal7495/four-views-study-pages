import timeit, collections, bisect
def t(stmt, setup="pass", n=1, number=None, globals_=None):
    return min(timeit.repeat(stmt, setup=setup, number=number or n, repeat=3, globals=globals_)) / (number or n)
print("== loop, comprehension and built-in ==")
N = 100_000
loop = t("r = []\nfor i in range(N): r.append(i * 2)", n=20, globals_={"N": N}); comp = t("[i * 2 for i in range(N)]", n=20, globals_={"N": N}); mp = t("list(map(lambda i: i * 2, range(N)))", n=20, globals_={"N": N}); sm = t("sum(range(N))", n=20, globals_={"N": N})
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
    a = t("lst = list(range(n))\nwhile lst: lst.pop(0)", number=1, globals_={"n": n}); b = t("d = collections.deque(range(n))\nwhile d: d.popleft()", number=1, globals_={"n": n, "collections": collections})
    print("%-10d %11.1f ms %11.1f ms" % (n, a * 1e3, b * 1e3))
print()
print("== string building ==")
s1 = t("s = ''\nfor i in range(20000): s += str(i)", number=3); s2 = t("''.join(str(i) for i in range(20000))", number=3); print("20,000 pieces: += in a loop %.1f ms, ''.join %.1f ms" % (s1 * 1e3, s2 * 1e3))
print()
print("== sorted with a key against a custom comparison ==")
import functools, random
random.seed(1); data = [random.random() for _ in range(100_000)]
k = t("sorted(data, key=lambda x: -x)", number=3, globals_={"data": data}); c = t("sorted(data, key=functools.cmp_to_key(lambda a, b: (b > a) - (b < a)))", number=1, globals_={"data": data, "functools": functools}); print("100,000 numbers: key function %.0f ms, cmp_to_key %.0f ms" % (k * 1e3, c * 1e3))
