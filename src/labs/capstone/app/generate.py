"""A SCRIPTED generator: it stands in for an LLM. It builds an answer only from retrieved text and cites the source, or declines.
No model is called; the point is the system around the model (grounding, thresholds, citations), not language quality."""
import re
from retrieval import tokens
MIN_SCORE = 0.28
def best_sentence(question, text):
    q = set(tokens(question)); sents = re.split(r"(?<=[.!?])\s+", text)
    return max(sents, key=lambda s: len(q & set(tokens(s))))
def answer(question, hits):
    if not hits or hits[0][0] < MIN_SCORE:
        return {"answer": "I could not find that in the handbook, so I will not guess. Please contact support.", "sources": [], "declined": True}
    score, (doc_id, n, title, text) = hits[0]
    return {"answer": best_sentence(question, text), "sources": [doc_id], "declined": False, "score": score}
