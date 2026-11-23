"""Shared helpers for the prompting lab.  No network and no API key: the "model" is a ScriptedModel that replays recorded replies,
so every number printed here comes from the harness code (prompt assembly, parsing, validation, tool loop, evals, cost arithmetic)."""
import json, re, math, hashlib
from jsonschema import Draft202012Validator

TICKET_SCHEMA = {
    "type": "object",
    "properties": {
        "category": {"enum": ["billing", "bug", "feature", "account", "other"]},
        "priority": {"enum": ["low", "normal", "urgent"]},
        "summary": {"type": "string", "maxLength": 80},
        "needs_human": {"type": "boolean"},
    },
    "required": ["category", "priority", "summary", "needs_human"],
    "additionalProperties": False,
}
VALIDATOR = Draft202012Validator(TICKET_SCHEMA)

def est_tokens(text):
    """Rough estimate: 1 token per 4 characters of English. A real tokenizer gives different numbers; use it before budgeting."""
    return max(1, round(len(text) / 4))

class ScriptedModel:
    """Replays recorded replies in order and remembers what it was sent. Stands in for a real model call."""
    def __init__(self, replies):
        self.replies = list(replies); self.sent = []
    def __call__(self, messages):
        self.sent.append(messages)
        return self.replies.pop(0)

def extract_json(text):
    """Strip a markdown fence, then take the first balanced {...} object. Returns (obj, note)."""
    t = text.strip()
    m = re.search(r"```(?:json)?\s*(.*?)```", t, re.S)
    note = "fence removed" if m else "no fence"
    if m: t = m.group(1).strip()
    start = t.find("{")
    if start < 0: return None, "no object found"
    depth = 0; in_str = False; esc = False
    for i in range(start, len(t)):
        c = t[i]
        if in_str:
            if esc: esc = False
            elif c == "\\": esc = True
            elif c == '"': in_str = False
        elif c == '"': in_str = True
        elif c == "{": depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                try: return json.loads(t[start:i + 1]), note
                except json.JSONDecodeError as e: return None, "invalid JSON: " + e.msg
    return None, "unterminated object (truncated?)"

def schema_errors(obj, validator=VALIDATOR):
    return sorted(("/".join(map(str, e.absolute_path)) or "(root)") + ": " + e.message for e in validator.iter_errors(obj))

def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - h, c + h

def binom_two_sided(k, n):
    """Exact two-sided sign test with p=0.5: used to compare two prompts on paired examples."""
    pm = [math.comb(n, i) * 0.5 ** n for i in range(n + 1)]
    return min(1.0, sum(p for p in pm if p <= pm[k] + 1e-12))

def sha(text): return hashlib.sha256(text.encode()).hexdigest()[:8]
