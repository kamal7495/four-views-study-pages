start_server(); c = httpx.Client(base_url=BASE, timeout=5)
print("== dependencies: Depends builds the arguments of a handler ==")
c.post("/events/clear")
print(show(c.get("/me"), keys=())); print("events after a failed auth:", c.get("/events").json()["events"])
c.post("/events/clear")
print(show(c.get("/me", headers={"X-User": "ada"}), keys=())); print("events after a successful call:", c.get("/events").json()["events"])
print("the dependency with yield opens a resource before the handler and closes it afterwards, even when authentication fails")
print()
print("== replacing a dependency in a test (no server, no database) ==")
from fastapi.testclient import TestClient
import tasks_app
tc = TestClient(tasks_app.app)
print("before override:", tc.get("/me", headers={"X-User": "ada"}).json())
tasks_app.app.dependency_overrides[tasks_app.get_db] = lambda: {"users": {1: "x", 2: "y", 3: "z"}}
print("with get_db overridden:", tc.get("/me", headers={"X-User": "ada"}).json())
tasks_app.app.dependency_overrides.clear()
print("overrides cleared:", tc.get("/me", headers={"X-User": "ada"}).json())
