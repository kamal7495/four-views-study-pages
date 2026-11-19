# Step 7: cross-thread long-term memory with a Store (semantic search over past incidents)
import hashlib
import math

from langchain_core.messages import HumanMessage
from langgraph.store.memory import InMemoryStore

DIMS = 64


def embed(texts: list[str]) -> list[list[float]]:
    """A tiny deterministic bag-of-words embedding so the lab needs no API key."""
    out = []
    for t in texts:
        v = [0.0] * DIMS
        for w in t.lower().replace(",", " ").replace(".", " ").split():
            v[int(hashlib.md5(w.encode()).hexdigest(), 16) % DIMS] += 1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        out.append([x / n for x in v])
    return out


store = InMemoryStore(index={"embed": embed, "dims": DIMS})
NS = ("incidents", "resolutions")

if __name__ == "__main__":
    store.put(NS, "INC-3310", {"summary": "checkout 5xx after deploy, NullPointerException in OrderMapper", "fix": "rollback checkout to previous version"})
    store.put(NS, "INC-3188", {"summary": "search latency spike from cache eviction storm", "fix": "restart cache nodes one at a time"})
    store.put(NS, "INC-2954", {"summary": "payments timeouts caused by exhausted DB connection pool", "fix": "raise pool size, add statement timeout"})
    for hit in store.search(NS, query="checkout errors started right after a deployment", limit=2):
        print(f"{hit.key}  score={hit.score:.2f}  fix: {hit.value['fix']}")
    # a node would do exactly this: def recall(state, *, store): store.search(NS, query=...)
    # and, after a resolved incident: store.put(NS, key, {...})
    print("namespace is shared across thread_ids:", [k for k in (i.key for i in store.search(NS, limit=10))])
