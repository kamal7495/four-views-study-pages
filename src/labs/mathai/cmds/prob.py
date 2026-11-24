from common import *
r = np.random.default_rng(5)
print("== Bayes' rule and the base rate ==")
prev, sens, fpr = 0.01, 0.95, 0.05
pos = sens * prev + fpr * (1 - prev); post = sens * prev / pos
print("prevalence %.0f%%, sensitivity %.0f%%, false positive rate %.0f%%" % (100 * prev, 100 * sens, 100 * fpr))
print("P(positive) = %.4f; P(disease | positive) = %.4f" % (pos, post))
N = 1_000_000; d = r.random(N) < prev; t = np.where(d, r.random(N) < sens, r.random(N) < fpr)
print("simulation of %s people: %d positives, %d of them sick = %.4f" % (format(N, ","), t.sum(), (t & d).sum(), (t & d).sum() / t.sum()))
t2 = np.where(d, r.random(N) < sens, r.random(N) < fpr); both = t & t2
print("two independent positive tests: exact %.4f, simulated %.4f" % (sens * sens * prev / (sens * sens * prev + fpr * fpr * (1 - prev)), (both & d).sum() / both.sum()))
print()
print("== Monte Carlo error falls as 1 / sqrt(n) ==")
print("%-10s %16s %18s" % ("samples", "pi estimate (mean of 20 runs) error", "typical |error|"))
for n in (100, 10000, 1000000):
    errs = []
    for _ in range(20): p = r.random((n, 2)); errs.append(4 * ((p ** 2).sum(1) < 1).mean() - math.pi)
    print("%-10s %16.5f %22.5f   (1/sqrt(n) = %.5f)" % (format(n, ","), math.pi + np.mean(errs), np.mean(np.abs(errs)), 1 / math.sqrt(n)))
print()
print("== the birthday problem: formula against simulation ==")
for n in (10, 23, 40):
    exact = 1 - np.prod([(365 - i) / 365 for i in range(n)]); sim = np.mean([len(set(r.integers(0, 365, n))) < n for _ in range(20000)]); print("%2d people: P(shared birthday) exact %.3f, simulated %.3f" % (n, exact, sim))
print()
print("== Simpson's paradox: a treatment that wins in each group and loses overall ==")
g = {"mild cases": ((81, 87), (234, 270)), "severe cases": ((192, 263), (55, 80))}
print("%-14s %20s %20s" % ("group", "treatment A success", "treatment B success"))
ta = tb = na = nb = 0
for k, ((sa, la), (sb, lb)) in g.items(): print("%-14s %12d/%-4d %5.0f%% %9d/%-4d %5.0f%%" % (k, sa, la, 100 * sa / la, sb, lb, 100 * sb / lb)); ta += sa; na += la; tb += sb; nb += lb
print("%-14s %12d/%-4d %5.0f%% %9d/%-4d %5.0f%%" % ("all patients", ta, na, 100 * ta / na, tb, nb, 100 * tb / nb))
print("A is better in both groups, B looks better overall, because A was given to far more severe cases")
