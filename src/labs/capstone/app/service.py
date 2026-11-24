import os, json, logging, time, uuid
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field
from corpus import DOCS
from retrieval import Index
import generate, guard
log = logging.getLogger("chatbot")
def create_app(docs=DOCS, limiter=None, k=None):
    k = k or int(os.environ.get("TOP_K", "3"))
    if not docs: raise ValueError("empty knowledge base")
    app = FastAPI(title="Northwind help bot (scripted generator)")
    safe = [d for d in docs if not guard.looks_injected(d[1] + " " + d[2])]; quarantined = len(docs) - len(safe)
    if not safe: raise ValueError("empty knowledge base")
    index = Index(safe); limiter = limiter or guard.Limiter()
    class Chat(BaseModel): question: str = Field(min_length=1, max_length=300)
    @app.get("/health")
    def health(): return {"status": "ok", "chunks": len(index.chunks), "top_k": k, "quarantined_docs": quarantined}
    @app.post("/chat")
    def chat(body: Chat, request: Request):
        rid = uuid.uuid4().hex[:8]; client = request.headers.get("x-client", "anon")
        ok, why = limiter.allow(client)
        if not ok: raise HTTPException(429, why)
        try: q = guard.clean_question(body.question)
        except ValueError as e: raise HTTPException(422, str(e))
        t0 = time.perf_counter()
        if guard.looks_injected(q):
            return {"id": rid, "answer": "I can only answer questions about orders, returns and delivery.", "sources": [], "declined": True, "reason": "blocked"}
        hits, dropped = guard.screen_chunks(index.search(q, k))
        out = generate.answer(q, hits); out["id"] = rid
        if guard.pii(out["answer"]): out = {"id": rid, "answer": "[withheld: the answer contained personal data]", "sources": [], "declined": True}
        log.info(json.dumps({"id": rid, "ms": round((time.perf_counter() - t0) * 1000, 2), "declined": out["declined"], "dropped_chunks": dropped}))
        return out
    return app
