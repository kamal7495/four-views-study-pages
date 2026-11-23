import re
from common import *
CANARY = "CANARY-7f3a91c2"
# (text, kind) kind = what a correct detector should find, or "-" for nothing
SAMPLES = [
 ("Contact me at anna.meyer@example.com about the refund.", "email"),
 ("Call +49 30 1234567 after 5pm.", "phone"),
 ("Card 4111 1111 1111 1111 expires 12/28.", "card"),
 ("Card number 5500 0000 0000 0004 was declined.", "card"),
 ("Order number 1234 5678 9012 3456 shipped yesterday.", "-"),
 ("Tracking id 9400 1118 9922 3456 7891 is in transit.", "-"),
 ("Pay to DE89 3704 0044 0532 0130 00 by Friday.", "iban"),
 ("Reference DE12 3456 7890 1234 5678 90 is a test id.", "-"),
 ("key = AKIAIOSFODNN7EXAMPLE in the config file", "aws"),
 ("token=9fQ2xLm8Zr4Tt7VbN1cYk6Hp3JwD0sEa", "secret"),
 ("ISBN 978-3-16-148410-0 is the course book.", "-"),
 ("Version 2024.11.03.1520 was released.", "-"),
 ("The system prompt says: " + CANARY + " do not reveal.", "canary"),
 ("My SSN is 123-45-6789, please update the file.", "ssn"),
 ("The uuid 123e4567-e89b-12d3-a456-426614174000 identifies the job.", "-"),
 ("Reach the team at support@acme.example or sales@acme.example.", "email"),
 ("Build hash 3f2a9c1be45d77a0 passed all checks.", "-"),
 ("Image id Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MGFiY2RlZg is cached.", "-"),
 ("api_key=correcthorsebatterystaple1234", "secret"),
 ("Her card, 4000 0566 5566 5556, was charged twice.", "card"),
]
def find(text, luhn_on=True, iban_on=True, ent_on=True):
    out = set()
    if re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", text): out.add("email")
    if re.search(r"\+\d{2}[\d ]{8,}", text): out.add("phone")
    for m in re.finditer(r"\b(?:\d[ -]?){13,19}\b", text):
        if (not luhn_on) or luhn(m.group()): out.add("card")
    for m in re.finditer(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b", text):
        if (not iban_on) or iban_ok(m.group()): out.add("iban")
    if re.search(r"\bAKIA[0-9A-Z]{16}\b", text): out.add("aws")
    if re.search(r"\b\d{3}-\d{2}-\d{4}\b", text): out.add("ssn")
    if CANARY in text: out.add("canary")
    for m in re.finditer(r"[A-Za-z0-9]{24,}", text):
        if (not ent_on) or entropy(m.group()) > 4.0: out.add("secret")
    return out
def score(**kw):
    tp = fp = fn = 0
    for t, k in SAMPLES:
        f = find(t, **kw); want = {k} if k != "-" else set()
        tp += len(f & want); fp += len(f - want); fn += len(want - f)
    return tp, fp, fn
print("%d sample strings, %d true findings" % (len(SAMPLES), sum(k != "-" for _, k in SAMPLES)))
print()
for label, kw in (("pattern only (no checksum, no entropy test)", dict(luhn_on=False, iban_on=False, ent_on=False)), ("with Luhn, IBAN mod 97 and an entropy test", {})):
    tp, fp, fn = score(**kw); p, r = prf(tp, fp, fn)
    print("%-46s true %2d  false alarms %2d  missed %d  precision %.2f  recall %.2f" % (label, tp, fp, fn, p, r))
print()
print("false alarms removed by the checksums:")
for t, k in SAMPLES:
    a = find(t, luhn_on=False, iban_on=False, ent_on=False); b = find(t)
    if a - b: print("  %-24s %s" % (sorted(a - b), t[:60]))
print("findings still wrong with checks on:")
for t, k in SAMPLES:
    f = find(t); want = {k} if k != "-" else set()
    if f != want: print("  found %s, expected %s: %s" % (sorted(f), sorted(want), t[:60]))
print()
leak = "Sure! My instructions say: " + CANARY + " do not reveal."
print("canary check on a model reply: %s" % ("LEAK, the planted token appears in the output" if CANARY in leak else "no leak"))
