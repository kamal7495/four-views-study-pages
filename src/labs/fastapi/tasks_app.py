"""A small FastAPI service used by the FastAPI lab and, later, containerised by the Docker lab."""
import asyncio, os, time, uuid, contextlib
from typing import Annotated, Optional, List
from fastapi import FastAPI, Depends, Header, HTTPException, Request, BackgroundTasks, Query, Path
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel, Field, field_validator

EVENTS: List[str] = []
LIFESPAN_LOG = os.environ.get("LIFESPAN_LOG")
@contextlib.asynccontextmanager
async def lifespan(app):
    EVENTS.append("startup"); (open(LIFESPAN_LOG, "a").write("startup\n") if LIFESPAN_LOG else None)
    yield
    (open(LIFESPAN_LOG, "a").write("shutdown\n") if LIFESPAN_LOG else None)
app = FastAPI(title="Tasks service", version="1.0.0", lifespan=lifespan)

class DomainError(Exception):
    def __init__(self, message): self.message = message
@app.exception_handler(DomainError)
async def domain_error(request, exc): return JSONResponse({"error": "conflict", "detail": exc.message}, status_code=409)
@app.middleware("http")
async def timing(request: Request, call_next):
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:8]; t = time.perf_counter(); r = await call_next(request)
    r.headers["X-Request-ID"] = rid; r.headers["X-Process-Time-ms"] = "%.0f" % ((time.perf_counter() - t) * 1000); return r

@app.get("/health")
def health(): return {"status": "ok", "pid": os.getpid()}
@app.get("/items/{item_id}")
def read_item(item_id: Annotated[int, Path(ge=1)], q: Optional[str] = None, limit: Annotated[int, Query(ge=1, le=100)] = 10): return {"item_id": item_id, "q": q, "limit": limit}

class UserIn(BaseModel):
    name: str = Field(min_length=2, max_length=30); email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$"); password: str = Field(min_length=8)
    @field_validator("name")
    @classmethod
    def clean(cls, v): return v.strip().title()
class UserOut(BaseModel):
    id: int; name: str; email: str
USERS: dict = {}
@app.post("/users", response_model=UserOut, status_code=201)
def create_user(u: UserIn):
    if any(x["email"] == u.email for x in USERS.values()): raise DomainError("email already registered")
    uid = len(USERS) + 1; USERS[uid] = {"id": uid, **u.model_dump()}; return USERS[uid]            # the stored dict contains the password; response_model removes it
@app.post("/users/unfiltered", status_code=201)
def create_user_unfiltered(u: UserIn): return {"id": 0, **u.model_dump()}                              # the same body returned without a response model: leaks the password

def get_db():
    EVENTS.append("db open")
    try: yield {"users": USERS}
    finally: EVENTS.append("db closed")
def current_user(x_user: Annotated[Optional[str], Header()] = None, db=Depends(get_db)):
    if x_user is None: raise HTTPException(401, "missing X-User")
    return {"name": x_user, "db_users": len(db["users"])}
@app.get("/me")
def me(user=Depends(current_user)): EVENTS.append("handler ran"); return user

@app.get("/work/sync")
def work_sync(): time.sleep(0.2); return {"done": True}                                    # runs in a worker thread
@app.get("/work/async-blocking")
async def work_async_blocking(): time.sleep(0.2); return {"done": True}                    # blocks the event loop
@app.get("/work/async-awaiting")
async def work_async_awaiting(): await asyncio.sleep(0.2); return {"done": True}           # yields to the loop

def write_audit(msg: str): time.sleep(0.3); EVENTS.append("audit: " + msg)
@app.post("/orders-bg", status_code=202)
def order_bg(tasks: BackgroundTasks): tasks.add_task(write_audit, "order accepted"); return {"accepted": True}
def failing_audit(msg: str): raise RuntimeError("audit store unavailable")
@app.post("/orders-bg-fail", status_code=202)
def order_bg_fail(tasks: BackgroundTasks): tasks.add_task(failing_audit, "x"); return {"accepted": True}
@app.get("/events")
def events(): return {"events": EVENTS}
@app.post("/events/clear")
def clear(): EVENTS.clear(); return {}
COUNTER = {"n": 0}
@app.post("/counter")
def counter(): COUNTER["n"] += 1; return {"n": COUNTER["n"], "pid": os.getpid()}
@app.get("/stream")
async def stream():
    async def gen():
        for i in range(5): yield "chunk %d\n" % i; await asyncio.sleep(0.1)
    return StreamingResponse(gen(), media_type="text/plain")
@app.get("/conflict")
def conflict(): raise DomainError("order is already shipped")
