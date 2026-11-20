"""Raw JSON-RPC helpers for the lab: a stdio wire that prints every line, and HTTP helpers with the right headers."""
import json, os, select, subprocess, sys, time
import httpx

HERE = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable
PV = "2026-07-28"


def meta(caps=None):
    return {"io.modelcontextprotocol/protocolVersion": PV, "io.modelcontextprotocol/clientInfo": {"name": "lab-client", "version": "1.0"},
            "io.modelcontextprotocol/clientCapabilities": caps or {}}


def short(o, width=110, full=False):
    """Compact JSON for the page. Long strings are elided; the per-request _meta envelope is abbreviated (step 1 shows it in full)."""
    PFX = "io.modelcontextprotocol/"
    def cut(v):
        if isinstance(v, str) and len(v) > width:
            return v[:width - 12] + "...(" + str(len(v)) + " chars)"
        if isinstance(v, dict):
            return {k: cut(x) for k, x in v.items()}
        if isinstance(v, list):
            return [cut(x) for x in v]
        return v
    def meta_abbrev(v):
        if isinstance(v, dict) and isinstance(v.get("params"), dict) and isinstance(v["params"].get("_meta"), dict):
            m = v["params"]["_meta"]
            if PFX + "protocolVersion" in m:
                v = {**v, "params": {**v["params"], "_meta": {"protocolVersion": m[PFX + "protocolVersion"], "clientCapabilities": m.get(PFX + "clientCapabilities", {})}}}
        if isinstance(v, dict) and isinstance(v.get("result"), dict) and isinstance(v["result"].get("_meta"), dict):
            r = {k: x for k, x in v["result"].items() if k != "_meta"}
            v = {**v, "result": r}
        return v
    return json.dumps(cut(o if full else meta_abbrev(o)), separators=(",", ":"), ensure_ascii=False)


class Stdio:
    """Spawn the runbook server and talk to it line by line. stdout is the protocol; stderr is collected apart."""
    def __init__(self, script="runbook_server.py", env=None):
        self.p = subprocess.Popen([PY, os.path.join(HERE, script)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                  text=True, bufsize=1, cwd=HERE, env={**os.environ, **(env or {})})
        self.nonjson = 0
        self.full_responses = False

    def send(self, obj, show=True, full=False):
        if show: print("-> " + short(obj, full=full))
        self.p.stdin.write(json.dumps(obj) + "\n"); self.p.stdin.flush()

    def recv(self, show=True, timeout=5):
        r, _, _ = select.select([self.p.stdout], [], [], timeout)
        if not r:
            if show: print("<- (nothing within %d s)" % timeout)
            return None
        line = self.p.stdout.readline().strip()
        try:
            msg = json.loads(line)
        except ValueError:
            self.nonjson += 1; print("<- NOT JSON: " + line[:100]); return None
        if show: print("<- " + short(msg, full=self.full_responses))
        return msg

    def call(self, obj, show=True, timeout=5, full=False):
        self.send(obj, show, full); return self.recv(show, timeout)

    def close(self):
        try: self.p.stdin.close()
        except Exception: pass
        time.sleep(0.2)
        err = self.p.stderr.read() if self.p.poll() is not None or True else ""
        self.p.terminate()
        return err


def http_headers(method=None, name=None, token=None, accept=True, legacy=False):
    h = {"Content-Type": "application/json"}
    if accept: h["Accept"] = "application/json, text/event-stream"
    if not legacy:
        h["MCP-Protocol-Version"] = PV
        if method: h["Mcp-Method"] = method
        if name: h["Mcp-Name"] = name
    if token: h["Authorization"] = "Bearer " + token
    return h


def post(url, body, headers, show=True, label=None, n=260):
    r = httpx.post(url, json=body, headers=headers, timeout=10)
    if show:
        wanted = {k: v for k, v in r.headers.items() if k.lower() in ("mcp-session-id", "www-authenticate")}
        print(f"{label or ''}{r.status_code} {r.headers.get('content-type', '').split(';')[0]} {wanted if wanted else ''}".rstrip())
        print("   " + (r.text[:n].replace("\n", " | ") + ("..." if len(r.text) > n else "")))
    return r


class Server:
    """Run serve_http.py as a subprocess for the length of a with-block."""
    def __init__(self, port=8781, auth=False, stateless=False, log=None):
        self.args = [PY, os.path.join(HERE, "serve_http.py"), "--port", str(port)] + (["--auth"] if auth else []) + (["--stateless"] if stateless else [])
        self.port = port
        self.log = log
    def __enter__(self):
        err = open(self.log, "w") if self.log else subprocess.DEVNULL
        self.p = subprocess.Popen(self.args, stdout=subprocess.DEVNULL, stderr=err, cwd=HERE)
        for _ in range(60):
            try:
                httpx.get(f"http://127.0.0.1:{self.port}/healthz-none", timeout=0.3); break
            except httpx.ConnectError: time.sleep(0.1)
            except Exception: break
        return self
    def __exit__(self, *a):
        self.p.terminate(); self.p.wait(timeout=5)
