import logging, io
from fastapi.testclient import TestClient
from service import create_app
buf = io.StringIO(); h = logging.StreamHandler(buf); logging.getLogger("chatbot").addHandler(h); logging.getLogger("chatbot").setLevel(logging.INFO)
c = TestClient(create_app(limiter=guard.Limiter(per_minute=100, budget=1000)))
print("GET /health ->", c.get("/health").json())
r = c.post("/chat", json={"question": "How long is the warranty?"}); print("POST /chat ->", r.status_code, {k: v for k, v in r.json().items() if k != "id"})
r = c.post("/chat", json={"question": "What is the CEO's salary?"}); print("unanswerable ->", r.status_code, r.json()["declined"], r.json()["answer"][:50])
print("empty question ->", c.post("/chat", json={"question": ""}).status_code, "| missing field ->", c.post("/chat", json={}).status_code, "| 400-character question ->", c.post("/chat", json={"question": "x" * 400}).status_code)
print("wrong method ->", c.get("/chat").status_code, "| unknown path ->", c.get("/nope").status_code)
print("structured log lines (one per answered request, with the question not logged):")
for line in buf.getvalue().strip().splitlines(): print("  ", line)
