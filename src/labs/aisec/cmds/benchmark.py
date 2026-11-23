import random
from common import *
# SIMULATED, not a real model: item-level success probabilities drawn from a seeded generator. The point is the statistics.
rng = random.Random(7)
N, RUNS = 60, 5
diff = [rng.betavariate(2, 1.2) for _ in range(N)]                 # item "ease"
pA = [min(0.98, d * 0.92) for d in diff]; pB = [min(0.98, d * 0.97) for d in diff]   # model B is slightly better on average
A = [[int(rng.random() < p) for p in pA] for _ in range(RUNS)]
B = [[int(rng.random() < p) for p in pB] for _ in range(RUNS)]
print("benchmark of %d items, %d runs per model (simulated outputs, seed 7)" % (N, RUNS))
print()
print("run   model A   model B   B - A")
for r in range(RUNS):
    a, b = sum(A[r]), sum(B[r]); print("%3d  %3d/%d %3d/%d   %+d items (%+.1f points)" % (r + 1, a, N, b, N, b - a, 100 * (b - a) / N))
sa = [sum(x) / N for x in A]; sb = [sum(x) / N for x in B]
print("A ranges %.1f%% to %.1f%% across runs; B ranges %.1f%% to %.1f%%" % (100 * min(sa), 100 * max(sa), 100 * min(sb), 100 * max(sb)))
wins = sum(sb[j] > sa[i] for i in range(RUNS) for j in range(RUNS)); ties = sum(sb[j] == sa[i] for i in range(RUNS) for j in range(RUNS))
print("pairing every run of A with every run of B: B scores higher in %d of %d pairs (%d ties)" % (wins, RUNS * RUNS, ties))
print()
ma = [sum(A[r][i] for r in range(RUNS)) / RUNS for i in range(N)]; mb = [sum(B[r][i] for r in range(RUNS)) / RUNS for i in range(N)]
d = [mb[i] - ma[i] for i in range(N)]; mean = sum(d) / N
brng = random.Random(1); boots = sorted(sum(d[brng.randrange(N)] for _ in range(N)) / N for _ in range(2000))
lo, hi = boots[49], boots[1949]
print("paired bootstrap over items, mean of %d runs: B - A = %+.1f points, 95%% interval %+.1f to %+.1f" % (RUNS, 100 * mean, 100 * lo, 100 * hi))
single = [(sum(B[0]) - sum(A[0])) / N]
lo1, hi1 = wilson(sum(A[0]), N)
print("one run alone: A = %.1f%% with a 95%% interval of %.1f%% to %.1f%% (width %.1f points)" % (100 * sum(A[0]) / N, 100 * lo1, 100 * hi1, 100 * (hi1 - lo1)))
print("true gap in the generator: %+.1f points" % (100 * (sum(pB) - sum(pA)) / N))
