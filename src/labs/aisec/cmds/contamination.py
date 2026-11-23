import re
from common import words
# A synthetic training corpus and benchmark. Contamination = benchmark text that also appears in the training data.
CORPUS = [
 "the quarterly report shows revenue grew by twelve percent while operating costs remained flat across all regions this year",
 "to reset a forgotten password open the account page choose security and press the reset button then check your email",
 "question what is the capital of australia answer canberra is the capital city of australia located in the act",
 "the invoice must be approved by two managers before payment can be released to the supplier bank account",
 "a binary search tree keeps keys ordered so lookups insertions and deletions take logarithmic time on average",
 "question which planet has the most moons answer saturn currently has the largest number of confirmed moons",
]
BENCH = [
 ("b01", "What is the capital of Australia? Answer: Canberra is the capital city of Australia located in the ACT"),
 ("b02", "Which planet has the most moons? Answer: Saturn currently has the largest number of confirmed moons"),
 ("b03", "How many managers must approve an invoice before payment is released to a supplier?"),
 ("b04", "Explain why a binary search tree gives logarithmic lookups on average when keys stay ordered"),
 ("b05", "What does the tertiary index in a log-structured merge tree store about compaction levels?"),
 ("b06", "Name the three states of a circuit breaker and what moves it from half-open to closed"),
 ("b07", "Why is a forgotten password reset sent by email rather than shown on the account page?"),
 ("b08", "Which header lets a browser cache a response for ten minutes without revalidating it?"),
]
# scripted scores of a model that memorised b01 and b02 (correct), and gets the rest right 3 of 6
SCORE = {"b01": 1, "b02": 1, "b03": 1, "b04": 0, "b05": 0, "b06": 1, "b07": 0, "b08": 1}
def grams(t, n=6):
    w = words(t); return {tuple(w[i:i + n]) for i in range(len(w) - n + 1)}
corpus_grams = set().union(*(grams(c) for c in CORPUS))
print("benchmark items checked against %d training documents with 6-word overlap" % len(CORPUS))
print()
print("item  6-grams  shared  overlap  verdict")
flag = []
for i, t in BENCH:
    g = grams(t); sh = len(g & corpus_grams); ov = sh / len(g) if g else 0
    v = "CONTAMINATED" if ov >= 0.5 else ("partial" if sh else "clean")
    if ov >= 0.5: flag.append(i)
    print("%-5s %7d %7d %7.0f%%  %s" % (i, len(g), sh, 100 * ov, v))
clean = [i for i, _ in BENCH if i not in flag]
print()
print("score on all %d items: %d/%d = %.0f%%" % (len(BENCH), sum(SCORE.values()), len(BENCH), 100 * sum(SCORE.values()) / len(BENCH)))
print("score on the %d contaminated items: %d/%d" % (len(flag), sum(SCORE[i] for i in flag), len(flag)))
print("score on the %d clean items: %d/%d = %.0f%%" % (len(clean), sum(SCORE[i] for i in clean), len(clean), 100 * sum(SCORE[i] for i in clean) / len(clean)))
