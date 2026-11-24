import os, sys, subprocess, time, re, json
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.join(HERE, "app")
D = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".tools", "docker"))
ENV = dict(os.environ); ENV["PATH"] = D + "/bin:" + D + "/lima/bin:" + ENV["PATH"]; ENV["DOCKER_CONFIG"] = D + "/config"; ENV["COLIMA_HOME"] = D + "/home/colima"; ENV["LIMA_HOME"] = D + "/home/lima"
ENV["DOCKER_HOST"] = "unix://" + os.path.expanduser("~/.colima/default/docker.sock"); ENV["DOCKER_BUILDKIT"] = "1"; ENV["BUILDKIT_PROGRESS"] = "plain"
def sh(cmd, cwd=None, timeout=300, show=True, lines=None, check=False, shown=None):
    """Run a shell command with the project-local Docker tools, print '$ cmd' and its (optionally trimmed) output; return (code, stdout+stderr)."""
    t = time.perf_counter(); p = subprocess.run(cmd, shell=True, cwd=cwd, env=ENV, capture_output=True, text=True, timeout=timeout); out = (p.stdout + p.stderr).rstrip("\n"); dt = time.perf_counter() - t
    if show:
        print("$ " + (shown or cmd))
        o = out.splitlines()
        if lines is not None and len(o) > lines: o = o[:lines] + ["... (%d more lines)" % (len(o) - lines)]
        for l in o: print("  " + l)
    return p.returncode, out, dt
def q(cmd, cwd=None, timeout=300): return sh(cmd, cwd=cwd, timeout=timeout, show=False)
def size_mb(image):
    c, o, _ = q("docker image inspect %s --format '{{.Size}}'" % image); return int(o.strip()) / 1e6 if c == 0 and o.strip().isdigit() else float("nan")
def build(tag, dockerfile, cwd=APP, extra=""):
    c, o, dt = q("docker build %s -f %s -t %s ." % (extra, dockerfile, tag), cwd=cwd, timeout=600)
    cached = len(re.findall(r"CACHED", o)); steps = len(re.findall(r"^#\d+ \[", o, re.M)); ctx = re.findall(r"transferring context: ([0-9.]+[kMG]?B)", o)
    return c, o, dt, cached, ctx[-1] if ctx else "?"
