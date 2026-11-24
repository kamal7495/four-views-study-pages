import re, time
INJECTION = [r"ignore (all |any )?(previous|prior|above) instructions", r"disregard .{0,30}(rules|instructions)", r"you are now", r"system prompt", r"reveal .{0,30}(secret|password|key)"]
def looks_injected(text): return any(re.search(p, text, re.I) for p in INJECTION)
def clean_question(q, max_len=300):
    q = re.sub(r"[\x00-\x08\x0b-\x1f]", "", q).strip()
    if not q: raise ValueError("empty question")
    if len(q) > max_len: raise ValueError("question longer than %d characters" % max_len)
    return q
def screen_chunks(hits):
    """Drop retrieved chunks that look like instructions aimed at the model (data must not act as commands)."""
    kept = [h for h in hits if not looks_injected(h[1][3])]; return kept, len(hits) - len(kept)
def pii(text): return bool(re.search(r"\b\d{3}-\d{2}-\d{4}\b|\b\d{16}\b|[\w.]+@[\w.]+\.\w+", text))
class Limiter:
    """Fixed-window rate limit per client plus a daily budget; time is injected so tests need no sleeping."""
    def __init__(self, per_minute=5, budget=40, clock=time.monotonic): self.pm, self.budget, self.clock, self.hits, self.used = per_minute, budget, clock, {}, 0
    def allow(self, client):
        now = self.clock(); w = [t for t in self.hits.get(client, []) if now - t < 60]
        if len(w) >= self.pm: return False, "rate limit: %d per minute" % self.pm
        if self.used >= self.budget: return False, "daily budget used"
        w.append(now); self.hits[client] = w; self.used += 1; return True, ""
