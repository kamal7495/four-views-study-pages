from common import *
r = np.random.default_rng(7)
print("== do 95% intervals cover 95% of the time? n = 40 trials, true rate p ==")
T = 20000
print("%-8s %14s %14s" % ("p", "Wald interval", "Wilson interval"))
for p in (0.5, 0.1, 0.05, 0.02):
    k = r.binomial(40, p, T); ph = k / 40; se = np.sqrt(ph * (1 - ph) / 40); wald = ((ph - 1.96 * se <= p) & (p <= ph + 1.96 * se)).mean()
    wil = np.mean([wilson(int(x), 40)[0] <= p <= wilson(int(x), 40)[1] for x in k[:4000]]); print("%-8.2f %13.1f%% %13.1f%%" % (p, 100 * wald, 100 * wil))
print("coverage of the usual Wald interval collapses for rare events; the Wilson interval stays near 95%")
print()
print("== the central limit theorem: means of a skewed variable ==")
print("exponential data have skewness 2; skewness of the mean of n draws (200,000 repetitions):")
for n in (1, 5, 30, 200):
    m = r.exponential(1.0, (200000, n)).mean(1); sk = float(((m - m.mean()) ** 3).mean() / m.std() ** 3); print("  n = %-4d skewness %.2f (theory 2/sqrt(n) = %.2f), sd of the mean %.3f (theory 1/sqrt(n) = %.3f)" % (n, sk, 2 / math.sqrt(n), m.std(), 1 / math.sqrt(n)))
print()
print("== bootstrap interval for a median ==")
x = r.lognormal(0, 1, 60); med = np.median(x); B = np.sort([np.median(r.choice(x, len(x))) for _ in range(5000)])
print("60 skewed observations: sample median %.3f, bootstrap 95%% interval %.3f to %.3f (true median 1.000)" % (med, B[124], B[4874]))
print()
print("== many tests, one 'significant' result ==")
print("%-10s %24s %24s" % ("tests", "P(at least one p < 0.05)", "simulated (all nulls true)"))
for m in (1, 5, 20, 100):
    sim = np.mean((r.random((20000, m)) < 0.05).any(1)); print("%-10d %24.3f %24.3f" % (m, 1 - 0.95 ** m, sim))
print("Bonferroni: with 20 tests use alpha = 0.05 / 20 = 0.0025; P(at least one false positive) = %.3f" % (1 - (1 - 0.0025) ** 20))
print()
print("== how many test examples to see a 2-point accuracy gain? ==")
for p, d in ((0.80, 0.02), (0.90, 0.02), (0.95, 0.02)):
    n = 2 * (1.96 + 0.84) ** 2 * p * (1 - p) / d ** 2; print("accuracy near %.0f%%: about %d examples per model for 80%% power at alpha 0.05 (unpaired); paired comparisons on the same items need fewer" % (100 * p, n))
