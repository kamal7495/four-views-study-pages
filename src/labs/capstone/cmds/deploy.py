import os, json
from fastapi.testclient import TestClient
from service import create_app
print("== configuration from the environment, with safe defaults")
os.environ["TOP_K"] = "2"; c = TestClient(create_app(limiter=guard.Limiter(100, 1000)))
print("TOP_K=2 ->", c.get("/health").json())
os.environ.pop("TOP_K"); print("unset  ->", TestClient(create_app(limiter=guard.Limiter(100, 1000))).get("/health").json())
print("== a start-up check: the app refuses to start with an empty knowledge base")
try:
    create_app(docs=[])
    print("started with 0 documents")
except Exception as e: print("create_app(docs=[]) ->", type(e).__name__)
print("== the container file used with the Docker page's pattern (dependencies layer first, non-root user):")
print(open(os.path.join(HERE, "Dockerfile")).read().rstrip())
print("== readiness checks: /health answers 200 with the chunk count; a deploy should wait for it, then run the evaluation gate before shifting traffic")
r = evaluate(Index(DOCS)); print("evaluation gate (answer accuracy at least 0.85 and refusal accuracy 1.00):", "pass" if r["answer_acc"] >= 0.85 and r["refusal_acc"] == 1.0 else "block", "| answer", round(r["answer_acc"], 2), "refusal", r["refusal_acc"])
