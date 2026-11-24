import time
LOG = "/tmp/fastapi-lab-lifespan.log"
if os.path.exists(LOG): os.remove(LOG)
p = start_server(env={"LIFESPAN_LOG": LOG}); c = httpx.Client(base_url=BASE, timeout=5)
print("== background tasks run after the response is sent ==")
c.post("/events/clear"); t = time.perf_counter(); r = c.post("/orders-bg"); dt = time.perf_counter() - t
print("%s in %.2f s; events right after the response: %s" % (show(r, keys=()), dt, c.get("/events").json()["events"]))
time.sleep(0.5); print("events 0.5 s later: %s" % c.get("/events").json()["events"])
print("the handler returned immediately although the task needs 0.3 s; if the process dies first the task is lost and its failures are invisible to the caller, so use a queue for work that must not be lost")
c.post("/events/clear"); r = c.post("/orders-bg-fail"); time.sleep(0.3); print("a task that raises: %s, events afterwards: %s (the client saw a success; the error is only in the server log)" % (show(r, keys=()), c.get("/events").json()["events"]))
print()
print("== lifespan: startup and shutdown ==")
print("lifespan log while running: %s" % open(LOG).read().split())
p.terminate(); p.wait(5); print("lifespan log after SIGTERM: %s" % open(LOG).read().split())
