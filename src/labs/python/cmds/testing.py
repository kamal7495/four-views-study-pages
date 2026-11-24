import unittest, io, sys, contextlib, doctest
print("== a small module, its tests and a failing test ==")
def slugify(text): return "-".join(text.lower().split())
def average(xs): return sum(xs) / len(xs)
class T(unittest.TestCase):
    def test_slug(self): self.assertEqual(slugify("Hello World"), "hello-world")
    def test_slug_extra_spaces(self): self.assertEqual(slugify("  Hello   World "), "hello-world")
    def test_average(self): self.assertAlmostEqual(average([1, 2, 4]), 7 / 3)
    def test_average_empty(self):
        with self.assertRaises(ZeroDivisionError): average([])
    def test_slug_punctuation(self): self.assertEqual(slugify("Hello, World!"), "hello-world")      # fails: punctuation is kept
    def test_subtests(self):
        for s, want in (("A b", "a-b"), ("A  B", "a-b"), ("A-B", "a-b")):
            with self.subTest(s=s): self.assertEqual(slugify(s), want)
buf = io.StringIO(); res = unittest.TextTestRunner(stream=buf, verbosity=0).run(unittest.defaultTestLoader.loadTestsFromTestCase(T))
print("ran %d tests: %d failures, %d errors" % (res.testsRun, len(res.failures), len(res.errors)))
for case, tb in res.failures: print("FAIL:", case.id().split(".")[-1], "->", tb.strip().splitlines()[-1][:100])
print("subTest reports each failing case of a loop separately instead of stopping at the first; all three cases in test_subtests passed")
print()
print("== mocking a dependency ==")
from unittest import mock
import time
def fetch_rate(): time.sleep(5); return 1.1
def convert(x): return x * fetch_rate()
with mock.patch(__name__ + ".fetch_rate", return_value=2.0):
    t = time.perf_counter(); print("convert(10) with fetch_rate replaced: %.1f in %.3f s" % (convert(10), time.perf_counter() - t))
print()
print("== doctest: examples in docstrings are tests ==")
def double(x):
    """Double a number.
    >>> double(2)
    4
    >>> double('ab')
    'abab'
    """
    return x * 2
r = doctest.testmod(sys.modules[__name__], verbose=False); print("doctest: %d examples run, %d failed" % (r.attempted, r.failed))
print()
print("== assertions and test design ==")
print("assert statements are removed when Python runs with -O, so use them for internal invariants, not for input validation")
print("a good unit test is small, deterministic, independent and named for the behaviour it checks; slow or random tests belong in a separate suite")
