import os, subprocess, time
HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".tools", "docker"))
ENV = dict(os.environ); ENV["PATH"] = D + "/bin:" + D + "/lima/bin:" + ENV["PATH"]; ENV["DOCKER_CONFIG"] = D + "/config"
ENV["DOCKER_HOST"] = "unix://" + os.path.expanduser("~/.colima/default/docker.sock")
IMAGE = "debian:bookworm-slim"
def docker(args, timeout=120):
    p = subprocess.run("docker " + args, shell=True, env=ENV, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=timeout); return p.returncode, p.stdout.rstrip("\n")
def run_script(name, extra="", show=True, user=None):
    """Run scripts/<name>.sh with bash inside a fresh debian container; the script is mounted read-only. Prints the output."""
    u = ("--user %s " % user) if user else ""
    code, out = docker("run --rm %s%s -v %s/scripts:/lab:ro %s bash /lab/%s.sh" % (u, extra + " " if extra else "", HERE, IMAGE, name))
    if show:
        print("$ docker run --rm %s bash /lab/%s.sh        # inside debian:bookworm-slim; the script is shown on the page" % (IMAGE, name))
        for l in out.splitlines(): print(l)
        if code: print("[exit status %d]" % code)
    return code, out
