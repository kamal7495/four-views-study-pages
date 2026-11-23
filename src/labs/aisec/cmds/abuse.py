# Simulated request stream, deterministic clock. Price is an ASSUMPTION (USD per million tokens), not a quote.
P_IN, P_OUT = 3.0, 15.0
class Bucket:
    def __init__(self, rate, burst): self.rate, self.burst, self.tokens, self.t = rate, burst, burst, 0.0
    def allow(self, now, cost=1.0):
        self.tokens = min(self.burst, self.tokens + (now - self.t) * self.rate); self.t = now
        if self.tokens >= cost: self.tokens -= cost; return True
        return False
def cost(tin, tout): return (tin * P_IN + tout * P_OUT) / 1e6
# one abusive user: 5 requests per second for 10 minutes, 8,000 input tokens each, max_tokens 4,000 (answer fills it); 50 normal users: 1 request per 30 s, 800 in / 300 out
abuser = [(i * 0.2, 8000, 4000) for i in range(3000)]
normal = [(u * 0.6 + k * 30, 800, 300, "n%d" % u) for u in range(50) for k in range(20)]
print("10 minutes of traffic: 1 abusive user (3,000 requests, 8,000 tokens in, up to 4,000 out) and 50 normal users (1,000 requests)")
def run(limit_rate=None, burst=10, budget_usd=None, cap_out=None):
    spent = {"abuser": 0.0, "normal": 0.0}; served = {"abuser": 0, "normal": 0}; refused = {"abuser": 0, "normal": 0}
    buckets = {}; per_user = {}
    events = sorted([(t, "abuser", tin, tout, "abuser") for t, tin, tout in abuser] + [(t, "normal", tin, tout, uid) for t, tin, tout, uid in normal])
    for t, who, tin, tout, uid in events:
        if limit_rate is not None:
            b = buckets.setdefault(uid, Bucket(limit_rate, burst))
            if not b.allow(t): refused[who] += 1; continue
        if cap_out: tout = min(tout, cap_out)
        c = cost(tin, tout)
        if budget_usd is not None and per_user.get(uid, 0) + c > budget_usd: refused[who] += 1; continue
        per_user[uid] = per_user.get(uid, 0) + c; spent[who] += c; served[who] += 1
    return spent, served, refused
print()
print("%-42s %10s %10s %10s %10s" % ("setup", "abuser $", "normal $", "abuser ok", "normal ok"))
for label, kw in (("no limits", {}), ("max output 1,000 tokens", dict(cap_out=1000)), ("rate limit 1 request / 10 s (burst 10)", dict(limit_rate=0.1)), ("rate limit + max output 1,000", dict(limit_rate=0.1, cap_out=1000)), ("rate limit + output cap + $2 per user budget", dict(limit_rate=0.1, cap_out=1000, budget_usd=2.0))):
    s, sv, rf = run(**kw); print("%-42s %10.2f %10.2f %6d/3000 %6d/1000" % (label, s["abuser"], s["normal"], sv["abuser"], sv["normal"]))
print()
print("an agent loop that calls a tool every turn with no turn cap, starting from a 2,000-token transcript that grows by 400 tokens a turn:")
tot = 0; t = 2000
for turn in range(1, 41):
    tot += cost(t, 300); t += 400
    if turn in (10, 20, 40): print("  after %2d turns: %6d tokens re-sent that turn, $%.2f spent on one task" % (turn, t, tot))
print("with a cap of 8 turns the same task costs $%.2f" % sum(cost(2000 + 400 * k, 300) for k in range(8)))
