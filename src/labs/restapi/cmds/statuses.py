from fastapi import FastAPI, Response
from fastapi.responses import RedirectResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel
app = FastAPI()
class Item(BaseModel): name: str
@app.post("/items", status_code=201)
def create(i: Item, r: Response): r.headers["Location"] = "/items/1"; return i
@app.get("/old")
def old(): return RedirectResponse("/items/1", status_code=308)
c = TestClient(app)
r = c.get("/items"); print("GET on a POST-only path ->", r.status_code, "| Allow:", r.headers.get("allow"))
r = c.post("/items", content="name=x", headers={"content-type": "text/plain"}); print("POST with a text/plain body ->", r.status_code, "(RFC 9110 defines 415 for an unsupported media type)")
r = c.post("/items", json={"name": "x"}); print("POST valid JSON ->", r.status_code, "| Location:", r.headers.get("location"))
r = c.post("/items", json={}); print("POST JSON with a missing field ->", r.status_code)
r = c.post("/items", content="{bad", headers={"content-type": "application/json"}); print("POST malformed JSON ->", r.status_code, "(RFC 9110 defines 400 for malformed syntax)")
r = c.get("/old", follow_redirects=False); print("308 redirect ->", r.status_code, "| Location:", r.headers.get("location"))
