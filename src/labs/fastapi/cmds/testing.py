import time
import warnings; warnings.filterwarnings("ignore")
from fastapi.testclient import TestClient
import tasks_app
tc = TestClient(tasks_app.app)
results = []; T0 = time.perf_counter()
def test(fn):
    try: fn(); results.append((fn.__name__, "pass", ""))
    except AssertionError as e: results.append((fn.__name__, "FAIL", str(e)[:70]))
@test
def health_ok(): assert tc.get("/health").json()["status"] == "ok"
@test
def item_validation(): assert tc.get("/items/abc").status_code == 422
@test
def user_response_has_no_password():
    r = tc.post("/users", json={"name": "Test User", "email": "t@example.com", "password": "longenough"}); assert r.status_code == 201 and "password" not in r.json(), r.text
@test
def duplicate_email_conflicts():
    body = {"name": "Dup User", "email": "dup@example.com", "password": "longenough"}; tc.post("/users", json=body); assert tc.post("/users", json=body).status_code == 409
@test
def auth_required(): assert tc.get("/me").status_code == 401
@test
def me_uses_overridden_db():
    tasks_app.app.dependency_overrides[tasks_app.get_db] = lambda: {"users": {1: 1, 2: 2}}
    try: assert tc.get("/me", headers={"X-User": "ada"}).json()["db_users"] == 2
    finally: tasks_app.app.dependency_overrides.clear()
@test
def unfiltered_endpoint_hides_password():
    r = tc.post("/users/unfiltered", json={"name": "Leak Test", "email": "l@example.com", "password": "longenough"}); assert "password" not in r.json(), "password present in %s" % list(r.json())
print("== tests with TestClient: no server process, no network ==")
dt = time.perf_counter() - T0
for name, res, why in results: print("%-36s %s %s" % (name, res, why))
print("%d tests, %d passed, %d failed; the 7 tests above ran in %.2f s in one process" % (len(results), sum(r[1] == "pass" for r in results), sum(r[1] == "FAIL" for r in results), dt))
print("the failing test is the point: it found the endpoint that returns the password")
print()
print("== the same assertion against a running server ==")
t0 = time.perf_counter(); start_server(); boot = time.perf_counter() - t0; c = httpx.Client(base_url=BASE, timeout=5); t = time.perf_counter(); c.get("/health"); print("starting a real server took %.2f s; one request to it then took %.1f ms; a TestClient call needs no startup at all" % (boot, (time.perf_counter() - t) * 1000))
