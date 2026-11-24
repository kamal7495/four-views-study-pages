import os, sys, time, subprocess, atexit, json
import httpx
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
PORT = 8792; BASE = "http://127.0.0.1:%d" % PORT
_procs = []
def start_server(workers=1, env=None, port=PORT):
    e = dict(os.environ); e.update(env or {})
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "tasks_app:app", "--port", str(port), "--log-level", "error"] + (["--workers", str(workers)] if workers > 1 else []), cwd=HERE, env=e, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    _procs.append(p)
    for _ in range(150):
        try: httpx.get("http://127.0.0.1:%d/health" % port, timeout=0.5); break
        except Exception: time.sleep(0.1)
    return p
def stop_all():
    for p in _procs:
        p.terminate()
        try: p.wait(5)
        except Exception: p.kill()
atexit.register(stop_all)
def show(r, keys=("x-request-id", "x-process-time-ms", "content-type")):
    h = {k: v for k, v in r.headers.items() if k in keys}
    body = r.text if len(r.text) < 140 else r.text[:137] + "..."
    return "%s %s -> %d %s %s" % (r.request.method, r.request.url.path + (("?" + r.request.url.query.decode()) if r.request.url.query else ""), r.status_code, h if h else "", body.replace("\n", " ") if r.content else "(no body)")
