import sys, copy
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
print("None is None: %s; [] == []: %s; [] is []: %s" % (None is None, [] == [], [] is []))
