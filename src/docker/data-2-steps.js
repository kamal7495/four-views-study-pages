/* ---------- BUILD data ---------- */
var STEPS=[
{title:`See what a container is from the inside and the outside`,
 what:`Start containers from small images on the lab's Colima VM and compare what the container reports with what the Mac reports: the kernel, the process list, PID 1 and the hostname, then look at an nginx container from the VM side with docker top and docker exec. Predict whether the kernel reported inside the container is Darwin or Linux.`,
 files:[{name:`cmds/run.py`,lang:`py`,code:`print("== what a container is: a process with its own view of the system ==")
sh("docker version --format 'client {{.Client.Version}}, server {{.Server.Version}} ({{.Server.Os}}/{{.Server.Arch}})'")
sh("uname -sr")
sh("docker run --rm alpine:3.20 uname -sr")
print("the container shows a Linux kernel: containers share the kernel of the host, which on a Mac is the Linux VM that Colima runs")
print()
sh("docker run --rm alpine:3.20 sh -c 'echo hostname=$(hostname); echo pid1=$(cat /proc/1/comm); ps | head -4; head -2 /etc/os-release'")
print("inside the container the shell is PID 1 and only its own processes are visible; the hostname is the container id")
print()
print("== the same process seen from outside ==")
q("docker rm -f lab-web")
sh("docker run -d --name lab-web nginx:alpine | cut -c1-12")
sh("docker top lab-web -eo pid,ppid,user,comm | head -4")
sh("docker exec lab-web sh -c 'ps | head -4'")
sh("docker rm -f lab-web")
print()
print("== image sizes on disk ==")
sh("docker image ls --format '{{.Repository}}:{{.Tag}}  {{.Size}}' | grep -E 'alpine|nginx|python'")`}],
 hood:`The Mac reported Darwin 25.6.0 and a container on it reported Linux 6.8.0-117-generic: containers share the kernel of the Linux VM that Colima runs, they are not Macs or virtual machines of their own. Inside the container the shell was PID 1 with only its own processes visible and the hostname was the container id; from the VM side, docker top showed the nginx master and workers under other pids. The images on disk were python:3.12-slim 205 MB, nginx:alpine 103 MB and alpine:3.20 13.7 MB as shown by docker image ls.`,
 run:{cmd:`$ python lab.py run
== what a container is: a process with its own view of the system ==
$ docker version --format 'client {{.Client.Version}}, server {{.Server.Version}} ({{.Server.Os}}/{{.Server.Arch}})'
  client 29.10.0, server 29.5.2 (linux/arm64)
$ uname -sr
  Darwin 25.6.0
$ docker run --rm alpine:3.20 uname -sr
  Linux 6.8.0-117-generic
the container shows a Linux kernel: containers share the kernel of the host, which on a Mac is the Linux VM that Colima runs

$ docker run --rm alpine:3.20 sh -c 'echo hostname=$(hostname); echo pid1=$(cat /proc/1/comm); ps | head -4; head -2 /etc/os-release'
  hostname=e321586b95eb
  pid1=sh
  PID   USER     TIME  COMMAND
      1 root      0:00 sh -c echo hostname=$(hostname); echo pid1=$(cat /proc/1/comm); ps | head -4; head -2 /etc/os-release
      9 root      0:00 ps
     10 root      0:00 head -4
  NAME="Alpine Linux"
  ID=alpine
inside the container the shell is PID 1 and only its own processes are visible; the hostname is the container id

== the same process seen from outside ==
$ docker run -d --name lab-web nginx:alpine | cut -c1-12
  55343e975efe
$ docker top lab-web -eo pid,ppid,user,comm | head -4
  PID                 PPID                USER                COMMAND
  6531                6508                root                nginx
  6570                6531                message+            nginx
  6571                6531                message+            nginx
$ docker exec lab-web sh -c 'ps | head -4'
  PID   USER     TIME  COMMAND
      1 root      0:00 nginx: master process nginx -g daemon off;
     30 nginx     0:00 nginx: worker process
     31 nginx     0:00 nginx: worker process
$ docker rm -f lab-web
  lab-web

== image sizes on disk ==
$ docker image ls --format '{{.Repository}}:{{.Tag}}  {{.Size}}' | grep -E 'alpine|nginx|python'
  python:3.12-slim  205MB
  nginx:alpine  103MB
  alpine:3.20  13.7MB`}},

{title:`Build the same app with two Dockerfiles and change one line of code`,
 what:`Build the lab's FastAPI app (tasks_app.py) once with a naive Dockerfile (copy everything, then install) and once with a cache-friendly one (requirements first, code last), then edit one line and rebuild each, counting cached steps and time. Run the cached image and read its layers. Predict which rebuild is fast.`,
 files:[{name:`app/Dockerfile.naive`,lang:`text`,code:`FROM python:3.12-slim
COPY . /app
WORKDIR /app
RUN pip install fastapi==0.165.0 uvicorn==0.54.0
CMD uvicorn tasks_app:app --host 0.0.0.0 --port 8000`},
  {name:`app/Dockerfile.cached`,lang:`text`,code:`FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY tasks_app.py .
CMD ["uvicorn", "tasks_app:app", "--host", "0.0.0.0", "--port", "8000"]`},
  {name:`cmds/images.py`,lang:`py`,code:`import os, shutil
os.makedirs(os.path.join(APP, "junk"), exist_ok=True)
if not os.path.exists(os.path.join(APP, "junk", "data.bin")): sh("dd if=/dev/urandom of=junk/data.bin bs=1m count=30 2>&1 | tail -1", cwd=APP, show=False)
src = open(os.path.join(APP, "tasks_app.py")).read()
def touch(): open(os.path.join(APP, "tasks_app.py"), "w").write(src + "\\n# edited %f\\n" % time.time())
def restore(): open(os.path.join(APP, "tasks_app.py"), "w").write(src)
print("the same small FastAPI app (tasks_app.py) is built with two Dockerfiles; times are wall-clock on this machine and vary a little")
sh("cat Dockerfile.naive", cwd=APP); sh("cat Dockerfile.cached", cwd=APP)
q("docker rmi -f lab-naive lab-cached")
print()
print("== cold build, then change one line of code and rebuild ==")
res = {}
for tag, df in (("lab-naive", "Dockerfile.naive"), ("lab-cached", "Dockerfile.cached")):
    c1, o1, t1, k1, ctx1 = build(tag, df, extra="--no-cache"); touch(); c2, o2, t2, k2, ctx2 = build(tag, df); restore()
    res[tag] = (t1, t2, k2); print("%-11s cold build %5.1f s | after a code edit %5.1f s with %d cached steps (context sent: %s)" % (tag, t1, t2, k2, ctx2))
print("in the naive file the edit invalidates COPY . /app, so the dependency install below it runs again; in the cached file only the last COPY runs")
print()
print("== the layers of the cached image ==")
sh("docker history lab-cached --format '{{.Size}}\\t{{.CreatedBy}}' | head -8 | cut -c1-110")
print()
print("== running it ==")
q("docker rm -f lab-app")
sh("docker run -d --name lab-app -p 18000:8000 lab-cached | cut -c1-12")
for _ in range(40):
    c, o, _ = q("curl -s http://127.0.0.1:18000/health")
    if c == 0 and o: break
    time.sleep(0.25)
print("GET /health from the Mac through the published port ->", o)
sh("docker logs lab-app 2>&1 | head -4")
sh("docker rm -f lab-app", show=False)`}],
 hood:`Cold builds took 5.1 s and 4.3 s. After a one-line edit the naive image rebuilt in 4.7 s with only the base cached, because the edit invalidated COPY . /app and the install ran again; the cache-friendly image rebuilt in 0.3 s with 3 steps cached, only the final COPY running. docker history showed the pip layer at 28.1 MB and the base's package layer at 44.7 MB. The container answered GET /health through the published port with {"status":"ok","pid":1} and logged a normal uvicorn start.`,
 run:{cmd:`$ python lab.py images
the same small FastAPI app (tasks_app.py) is built with two Dockerfiles; times are wall-clock on this machine and vary a little
$ cat Dockerfile.naive
  FROM python:3.12-slim
  COPY . /app
  WORKDIR /app
  RUN pip install fastapi==0.165.0 uvicorn==0.54.0
  CMD uvicorn tasks_app:app --host 0.0.0.0 --port 8000
$ cat Dockerfile.cached
  FROM python:3.12-slim
  WORKDIR /app
  COPY requirements.txt .
  RUN pip install --no-cache-dir -r requirements.txt
  COPY tasks_app.py .
  CMD ["uvicorn", "tasks_app:app", "--host", "0.0.0.0", "--port", "8000"]

== cold build, then change one line of code and rebuild ==
lab-naive   cold build   5.1 s | after a code edit   4.7 s with 1 cached steps (context sent: 4.66kB)
lab-cached  cold build   4.3 s | after a code edit   0.3 s with 3 cached steps (context sent: 4.52kB)
in the naive file the edit invalidates COPY . /app, so the dependency install below it runs again; in the cached file only the last COPY runs

== the layers of the cached image ==
$ docker history lab-cached --format '{{.Size}}	{{.CreatedBy}}' | head -8 | cut -c1-110
  0B	CMD ["uvicorn" "tasks_app:app" "--host" "0.0…
  16.4kB	COPY tasks_app.py . # buildkit
  28.1MB	RUN /bin/sh -c pip install --no-cache-dir -r…
  12.3kB	COPY requirements.txt . # buildkit
  8.19kB	WORKDIR /app
  0B	CMD ["python3"]
  16.4kB	RUN /bin/sh -c set -eux;  for src in idle3 p…
  44.7MB	RUN /bin/sh -c set -eux;   savedAptMark="$(a…

== running it ==
$ docker run -d --name lab-app -p 18000:8000 lab-cached | cut -c1-12
  5a21cd3e5ded
GET /health from the Mac through the published port -> {"status":"ok","pid":1}
$ docker logs lab-app 2>&1 | head -4
  INFO:     Started server process [1]
  INFO:     Waiting for application startup.
  INFO:     Application startup complete.
  INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)`}},

{title:`Measure the build context, .dockerignore and image sizes`,
 what:`Put a 30 MB file next to the code, build with and without a .dockerignore, then compare the size of the naive, cache-friendly and multi-stage images against the base image. Predict the context size with and without the ignore file.`,
 files:[{name:`app/.dockerignore`,lang:`text`,code:`junk/
*.bin
__pycache__/`},
  {name:`app/Dockerfile.multistage`,lang:`text`,code:`FROM python:3.12-slim AS build
RUN python -m venv /opt/venv
COPY requirements.txt .
RUN /opt/venv/bin/pip install --no-cache-dir -r requirements.txt

FROM python:3.12-slim
COPY --from=build /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH" PYTHONUNBUFFERED=1
RUN useradd --create-home --uid 10001 app
USER app
WORKDIR /home/app
COPY --chown=app tasks_app.py .
EXPOSE 8000
HEALTHCHECK --interval=2s --timeout=2s --retries=3 CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health').status == 200 else 1)"
CMD ["uvicorn", "tasks_app:app", "--host", "0.0.0.0", "--port", "8000"]`},
  {name:`cmds/sizes.py`,lang:`py`,code:`import os
os.makedirs(os.path.join(APP, "junk"), exist_ok=True)
if not os.path.exists(os.path.join(APP, "junk", "data.bin")): sh("dd if=/dev/urandom of=junk/data.bin bs=1m count=30 2>&1 | tail -1", cwd=APP, show=False)
print("== the build context and .dockerignore (a 30 MB file sits next to the code) ==")
ign = os.path.join(APP, ".dockerignore"); keep = open(ign).read()
os.rename(ign, ign + ".off"); c, o, t, k, ctx_no = build("lab-noignore", "Dockerfile.naive", extra="--no-cache"); os.rename(ign + ".off", ign)
c, o, t, k, ctx_yes = build("lab-ignore", "Dockerfile.naive", extra="--no-cache")
print("context sent to the builder without .dockerignore: %s; with it: %s" % (ctx_no, ctx_yes))
print("image size without: %.0f MB, with: %.0f MB (COPY . /app put the 30 MB file into the image)" % (size_mb("lab-noignore"), size_mb("lab-ignore")))
print()
print("== the same app, three ways ==")
q("docker rmi -f lab-cached lab-multi")
build("lab-cached", "Dockerfile.cached", extra="--no-cache"); build("lab-multi", "Dockerfile.multistage", extra="--no-cache")
base = size_mb("python:3.12-slim")
print("sizes are docker image inspect values (content size); docker image ls reports larger disk-usage figures (python:3.12-slim shows 205 MB there), so compare like with like")
print("%-34s %8s" % ("image", "size"))
print("%-34s %6.0f MB" % ("python:3.12-slim (the base alone)", base))
for tag, label in (("lab-ignore", "naive (pip cache kept, shell-form CMD)"), ("lab-cached", "cached layers, --no-cache-dir"), ("lab-multi", "multi-stage, non-root, healthcheck")): print("%-34s %6.0f MB (%.0f MB above the base)" % (label, size_mb(tag), size_mb(tag) - base))
print()
sh("docker history lab-ignore --format '{{.Size}}\\t{{.CreatedBy}}' | head -4 | cut -c1-100")
print("the naive pip layer is 7 MB larger because pip's download cache stays inside it; multi-stage gave no size win here (53 against 52 MB) because this build leaves nothing behind: it pays off when the build needs compilers, headers or caches that the runtime does not")`}],
 hood:`Without the ignore file the context sent to the builder was 31.47 MB and the image was 90 MB; with it the context was 246 bytes and the image 58 MB, because COPY . /app had copied the 30 MB file. Against the 44 MB base (docker image inspect sizes; docker image ls shows larger disk-usage figures), the naive image was 58 MB, the cache-friendly 52 MB and the multi-stage 53 MB: the 7 MB gap was pip's download cache, and multi-stage gave no size win because this build leaves nothing behind.`,
 run:{cmd:`$ python lab.py sizes
== the build context and .dockerignore (a 30 MB file sits next to the code) ==
context sent to the builder without .dockerignore: 31.47MB; with it: 246B
image size without: 90 MB, with: 58 MB (COPY . /app put the 30 MB file into the image)

== the same app, three ways ==
sizes are docker image inspect values (content size); docker image ls reports larger disk-usage figures (python:3.12-slim shows 205 MB there), so compare like with like
image                                  size
python:3.12-slim (the base alone)      44 MB
naive (pip cache kept, shell-form CMD)     58 MB (15 MB above the base)
cached layers, --no-cache-dir          52 MB (9 MB above the base)
multi-stage, non-root, healthcheck     53 MB (9 MB above the base)

$ docker history lab-ignore --format '{{.Size}}	{{.CreatedBy}}' | head -4 | cut -c1-100
  0B	CMD ["/bin/sh" "-c" "uvicorn tasks_app:app -…
  35MB	RUN /bin/sh -c pip install fastapi==0.165.0 …
  4.1kB	WORKDIR /app
  36.9kB	COPY . /app # buildkit
the naive pip layer is 7 MB larger because pip's download cache stays inside it; multi-stage gave no size win here (53 against 52 MB) because this build leaves nothing behind: it pays off when the build needs compilers, headers or caches that the runtime does not`}},

{title:`Limit memory and CPU and watch what the kernel does`,
 what:`Run a process that allocates 300 MB under a 64 MB memory limit, inspect the container, then run the same fixed CPU job with no limit and with CPU limits of 0.5 and 0.25, and read the limits from the cgroup files inside a container. Predict the exit code of the memory test.`,
 files:[{name:`cmds/limits.py`,lang:`py`,code:`q("docker rm -f lab-hog lab-cpu")
print("== a memory limit and the OOM killer ==")
sh("docker run --name lab-hog --memory 64m --memory-swap 64m python:3.12-slim python -c \\"b = bytearray(300*1024*1024); print('allocated')\\"; echo exit code $?", lines=4)
sh("docker inspect lab-hog --format 'OOMKilled={{.State.OOMKilled}} ExitCode={{.State.ExitCode}}'")
print("exit code 137 is 128 + 9: the kernel killed the process with SIGKILL when it passed the cgroup limit; the container, not the machine, was protected")
q("docker rm -f lab-hog")
print()
print("== a CPU limit (the VM has 2 CPUs) ==")
work = "import time;t=time.perf_counter();x=sum(range(60_000_000));print(round(time.perf_counter()-t,1),'s')"
for flags in ("", "--cpus 0.5", "--cpus 0.25"):
    c, o, _ = q('docker run --rm %s python:3.12-slim python -c "%s"' % (flags, work))
    print("%-14s same work took %s" % (flags or "no limit", o.strip()))
print("the limit throttles the container's CPU time; it does not make the work smaller")
print()
print("== what the limits look like from inside ==")
sh("docker run --rm --memory 128m --cpus 1 alpine:3.20 sh -c 'cat /sys/fs/cgroup/memory.max; cat /sys/fs/cgroup/cpu.max'")`}],
 hood:`The process was killed with exit code 137 (128 + SIGKILL) and docker inspect showed OOMKilled=true, with no message from the program. The same CPU job took 0.5 s with no limit, 1.1 s with --cpus 0.5 and 3.4 s with --cpus 0.25: CPU limits throttle, they do not shrink the work. Inside a container started with --memory 128m --cpus 1 the cgroup files read 134217728 and "100000 100000".`,
 run:{cmd:`$ python lab.py limits
== a memory limit and the OOM killer ==
$ docker run --name lab-hog --memory 64m --memory-swap 64m python:3.12-slim python -c "b = bytearray(300*1024*1024); print('allocated')"; echo exit code $?
  exit code 137
$ docker inspect lab-hog --format 'OOMKilled={{.State.OOMKilled}} ExitCode={{.State.ExitCode}}'
  OOMKilled=true ExitCode=137
exit code 137 is 128 + 9: the kernel killed the process with SIGKILL when it passed the cgroup limit; the container, not the machine, was protected

== a CPU limit (the VM has 2 CPUs) ==
no limit       same work took 0.5 s
--cpus 0.5     same work took 1.1 s
--cpus 0.25    same work took 3.4 s
the limit throttles the container's CPU time; it does not make the work smaller

== what the limits look like from inside ==
$ docker run --rm --memory 128m --cpus 1 alpine:3.20 sh -c 'cat /sys/fs/cgroup/memory.max; cat /sys/fs/cgroup/cpu.max'
  134217728
  100000 100000`}},

{title:`Publish a port, then connect containers by name`,
 what:`Publish the app's port to the Mac and call it, then call it from another container by name on the default bridge and on a user-defined network, inspect the network, and try localhost from the second container. Predict which of the name lookups works.`,
 files:[{name:`cmds/network.py`,lang:`py`,code:`import urllib.request
q("docker rm -f lab-api lab-api2; docker network rm labnet")
q("docker image inspect lab-multi >/dev/null 2>&1 || (cd app && docker build -q -f Dockerfile.multistage -t lab-multi . >/dev/null)", cwd=HERE)
print("== a published port: container port 8000 on the Mac's port 18000 ==")
sh("docker run -d --name lab-api -p 18000:8000 lab-multi | cut -c1-12")
for _ in range(60):
    try: r = urllib.request.urlopen("http://127.0.0.1:18000/health", timeout=1).read().decode(); break
    except Exception: time.sleep(0.25)
print("from the Mac: GET http://127.0.0.1:18000/health ->", r)
sh("docker port lab-api")
sh("docker rm -f lab-api", show=False)
print()
print("== container to container: the default bridge against a user-defined network ==")
client = "python:3.12-slim python -c \\"import urllib.request as u; print(u.urlopen('http://api:8000/health', timeout=3).read().decode())\\""
sh("docker run -d --name api lab-multi | cut -c1-12")
time.sleep(2)
c, o, _ = q("docker run --rm %s" % client); print("default bridge, name 'api':      %s" % ("worked: " + o if c == 0 else "failed: " + o.strip().splitlines()[-1][:90]))
q("docker rm -f api"); sh("docker network create labnet | cut -c1-12")
sh("docker run -d --name api --network labnet lab-multi | cut -c1-12"); time.sleep(2)
c, o, _ = q("docker run --rm --network labnet %s" % client); print("user-defined network, name 'api': %s" % ("worked: " + o if c == 0 else "failed: " + o.strip().splitlines()[-1][:90]))
sh("docker network inspect labnet --format '{{.Name}} subnet {{(index .IPAM.Config 0).Subnet}}, containers: {{range .Containers}}{{.Name}}={{.IPv4Address}} {{end}}'")
print("the api container was never published to the Mac; on a user-defined network containers reach each other by name through Docker's DNS")
c, o, _ = q("docker run --rm python:3.12-slim python -c \\"import urllib.request as u; u.urlopen('http://localhost:8000/health', timeout=2)\\"")
print("and 'localhost' inside another container is that container itself: %s" % o.strip().splitlines()[-1][:100])
q("docker rm -f api; docker network rm labnet")`}],
 hood:`With -p 18000:8000 a request from the Mac returned {"status":"ok","pid":1} and docker port listed the mapping. On the default bridge the name api failed with "Name or service not known"; on the user-defined network labnet the same request worked and docker network inspect showed subnet 172.18.0.0/16 with api at 172.18.0.2. A call to localhost:8000 from another container failed with Connection refused, because localhost there is that container itself.`,
 run:{cmd:`$ python lab.py network
== a published port: container port 8000 on the Mac's port 18000 ==
$ docker run -d --name lab-api -p 18000:8000 lab-multi | cut -c1-12
  2039a155b163
from the Mac: GET http://127.0.0.1:18000/health -> {"status":"ok","pid":1}
$ docker port lab-api
  8000/tcp -> 0.0.0.0:18000
  8000/tcp -> [::]:18000

== container to container: the default bridge against a user-defined network ==
$ docker run -d --name api lab-multi | cut -c1-12
  031749191a1e
default bridge, name 'api':      failed: urllib.error.URLError: <urlopen error [Errno -2] Name or service not known>
$ docker network create labnet | cut -c1-12
  f601625eca9c
$ docker run -d --name api --network labnet lab-multi | cut -c1-12
  bf2286c42c55
user-defined network, name 'api': worked: {"status":"ok","pid":1}
$ docker network inspect labnet --format '{{.Name}} subnet {{(index .IPAM.Config 0).Subnet}}, containers: {{range .Containers}}{{.Name}}={{.IPv4Address}} {{end}}'
  labnet subnet 172.18.0.0/16, containers: api=172.18.0.2/16 
the api container was never published to the Mac; on a user-defined network containers reach each other by name through Docker's DNS
and 'localhost' inside another container is that container itself: urllib.error.URLError: <urlopen error [Errno 111] Connection refused>`}},

{title:`Keep data with a volume and share a folder with a bind mount`,
 what:`Write a file in a container's own filesystem and look for it in a new container, then repeat with a named volume, then bind-mount a folder from the Mac and write a file from inside. Predict where each file ends up and who owns the bind-mounted one.`,
 files:[{name:`cmds/volumes.py`,lang:`py`,code:`q("docker rm -f lab-v1 lab-v2 lab-v3 lab-v4; docker volume rm labdata")
import tempfile
print("== data written to a container's own filesystem ==")
sh("docker run --name lab-v1 alpine:3.20 sh -c 'echo precious > /data.txt; cat /data.txt'")
sh("docker rm lab-v1", show=False)
c, o, _ = q("docker run --rm alpine:3.20 cat /data.txt"); print("a new container from the same image: %s" % o.strip().splitlines()[-1])
print("the writable layer belongs to the container and disappears with it")
print()
print("== a named volume ==")
sh("docker volume create labdata")
sh("docker run --rm -v labdata:/data alpine:3.20 sh -c 'echo precious > /data/x.txt'")
sh("docker run --rm -v labdata:/data alpine:3.20 cat /data/x.txt")
sh("docker volume inspect labdata --format 'driver={{.Driver}}'")
print("the volume outlives every container that mounts it; it lives in the Docker VM, not in your project folder")
print()
print("== a bind mount from the Mac ==")
d = tempfile.mkdtemp(prefix="lab-bind-", dir=os.path.expanduser("~")); open(os.path.join(d, "host.txt"), "w").write("from the Mac\\n")
sh("docker run --rm -v %s:/mnt alpine:3.20 sh -c 'cat /mnt/host.txt; echo from the container > /mnt/guest.txt; id -u'" % d, shown="docker run --rm -v ~/lab-bind:/mnt alpine:3.20 sh -c 'cat /mnt/host.txt; echo from the container > /mnt/guest.txt; id -u'")
print("file written by the container, read on the Mac: %r (owner uid on the Mac: %d)" % (open(os.path.join(d, "guest.txt")).read().strip(), os.stat(os.path.join(d, "guest.txt")).st_uid))
import shutil; shutil.rmtree(d)
sh("docker volume rm labdata", show=False)
print("a bind mount shares a host folder (handy for development); a volume is managed by Docker (use it for data)")`}],
 hood:`The file written to the container's own filesystem was gone in the next container ("No such file or directory"). The named volume still held "precious" in a third and fourth container and is managed by Docker in the VM. In the bind mount the container read the Mac's file, and a file written by a process running as uid 0 appeared on the Mac owned by the Mac user (uid 501).`,
 run:{cmd:`$ python lab.py volumes
== data written to a container's own filesystem ==
$ docker run --name lab-v1 alpine:3.20 sh -c 'echo precious > /data.txt; cat /data.txt'
  precious
a new container from the same image: cat: can't open '/data.txt': No such file or directory
the writable layer belongs to the container and disappears with it

== a named volume ==
$ docker volume create labdata
  labdata
$ docker run --rm -v labdata:/data alpine:3.20 sh -c 'echo precious > /data/x.txt'
$ docker run --rm -v labdata:/data alpine:3.20 cat /data/x.txt
  precious
$ docker volume inspect labdata --format 'driver={{.Driver}}'
  driver=local
the volume outlives every container that mounts it; it lives in the Docker VM, not in your project folder

== a bind mount from the Mac ==
$ docker run --rm -v ~/lab-bind:/mnt alpine:3.20 sh -c 'cat /mnt/host.txt; echo from the container > /mnt/guest.txt; id -u'
  from the Mac
  0
file written by the container, read on the Mac: 'from the container' (owner uid on the Mac: 501)
a bind mount shares a host folder (handy for development); a volume is managed by Docker (use it for data)`}},

{title:`Stop containers: PID 1, SIGTERM, the exec form and --init`,
 what:`Stop four containers with docker stop -t 3 (sleep as PID 1, sleep with --init, uvicorn started with an exec-form CMD and uvicorn started through a shell-form CMD), compare the times and exit codes, read the graceful shutdown log and look at the shell-form process tree. Predict which ones ignore SIGTERM.`,
 files:[{name:`cmds/signals.py`,lang:`py`,code:`q("docker rm -f lab-s1 lab-s2 lab-s3")
def stop_test(name, run_cmd, label):
    q("docker rm -f %s" % name); q(run_cmd); time.sleep(1)
    c, o, dt = q("docker stop -t 3 %s" % name); code = q("docker inspect %s --format '{{.State.ExitCode}}'" % name)[1].strip()
    print("%-44s docker stop took %.1f s, exit code %s" % (label, dt, code)); q("docker rm -f %s" % name)
print("docker stop sends SIGTERM, waits (here 3 s; the default is 10) and then sends SIGKILL")
print()
stop_test("lab-s1", "docker run -d --name lab-s1 alpine:3.20 sleep 300", "sleep as PID 1")
stop_test("lab-s2", "docker run -d --init --name lab-s2 alpine:3.20 sleep 300", "sleep with --init (tini as PID 1)")
stop_test("lab-s3", "docker run -d --name lab-s3 lab-multi", "uvicorn as PID 1 (exec-form CMD)")
stop_test("lab-s4", "docker run -d --name lab-s4 lab-ignore", "uvicorn behind a shell (shell-form CMD)")
print()
print("== why: PID 1 gets no default signal handlers ==")
print("the kernel does not apply the default action to a signal that PID 1 has not installed a handler for, so \`sleep\` ignores SIGTERM there; with --init a small init process is PID 1, forwards the signal and reaps children")
sh("docker run -d --name lab-s3 lab-multi | cut -c1-12"); time.sleep(2); sh("docker stop -t 3 lab-s3"); sh("docker logs lab-s3 2>&1 | tail -4"); q("docker rm -f lab-s3")
print("uvicorn installs its own handler, so the logs show a graceful shutdown")
print()
print("== shell form against exec form ==")
sh("docker image inspect lab-ignore --format 'shell-form CMD: {{json .Config.Cmd}}'"); sh("docker image inspect lab-multi --format 'exec-form CMD:  {{json .Config.Cmd}}'")
c, o, _ = q("docker run -d --name lab-s1 lab-ignore"); time.sleep(2); print("process tree of the shell-form image:"); sh("docker top lab-s1 -eo pid,ppid,args | cut -c1-90"); q("docker rm -f lab-s1")
print("with the shell form, /bin/sh is PID 1 and uvicorn is its child, and a shell does not forward SIGTERM to its child; use the exec form (a JSON list)")`}],
 hood:`sleep as PID 1 ignored SIGTERM: docker stop took 3.1 s and the exit code was 137. With --init it took 0.1 s and the exit code was 143. uvicorn with the exec form took 0.3 s with exit code 0 and logged "Shutting down", "Application shutdown complete". uvicorn behind a shell-form CMD took 3.2 s with exit code 137: docker top showed /bin/sh -c uvicorn ... as the parent and uvicorn as its child.`,
 run:{cmd:`$ python lab.py signals
docker stop sends SIGTERM, waits (here 3 s; the default is 10) and then sends SIGKILL

sleep as PID 1                               docker stop took 3.1 s, exit code 137
sleep with --init (tini as PID 1)            docker stop took 0.1 s, exit code 143
uvicorn as PID 1 (exec-form CMD)             docker stop took 0.3 s, exit code 0
uvicorn behind a shell (shell-form CMD)      docker stop took 3.2 s, exit code 137

== why: PID 1 gets no default signal handlers ==
the kernel does not apply the default action to a signal that PID 1 has not installed a handler for, so \`sleep\` ignores SIGTERM there; with --init a small init process is PID 1, forwards the signal and reaps children
$ docker run -d --name lab-s3 lab-multi | cut -c1-12
  c7ee73845857
$ docker stop -t 3 lab-s3
  lab-s3
$ docker logs lab-s3 2>&1 | tail -4
  INFO:     Shutting down
  INFO:     Waiting for application shutdown.
  INFO:     Application shutdown complete.
  INFO:     Finished server process [1]
uvicorn installs its own handler, so the logs show a graceful shutdown

== shell form against exec form ==
$ docker image inspect lab-ignore --format 'shell-form CMD: {{json .Config.Cmd}}'
  shell-form CMD: ["/bin/sh","-c","uvicorn tasks_app:app --host 0.0.0.0 --port 8000"]
$ docker image inspect lab-multi --format 'exec-form CMD:  {{json .Config.Cmd}}'
  exec-form CMD:  ["uvicorn","tasks_app:app","--host","0.0.0.0","--port","8000"]
process tree of the shell-form image:
$ docker top lab-s1 -eo pid,ppid,args | cut -c1-90
  PID                 PPID                COMMAND
  9059                9036                /bin/sh -c uvicorn tasks_app:app --host 0.0.0.0 --
  9075                9059                /usr/local/bin/python3.12 /usr/local/bin/uvicorn t
with the shell form, /bin/sh is PID 1 and uvicorn is its child, and a shell does not forward SIGTERM to its child; use the exec form (a JSON list)`}},

{title:`Add a healthcheck and a restart policy`,
 what:`Read the HEALTHCHECK baked into the multi-stage image and watch it become healthy, make a test container become unhealthy while it keeps running, and run a failing container with --restart on-failure:3. Predict what docker ps shows for the unhealthy container and how many times the failing one restarts.`,
 files:[{name:`cmds/health.py`,lang:`py`,code:`q("docker rm -f lab-h1 lab-h2 lab-h3")
print("== HEALTHCHECK: running is not the same as working ==")
sh("docker image inspect lab-multi --format 'healthcheck: {{json .Config.Healthcheck.Test}} every {{.Config.Healthcheck.Interval}}' | cut -c1-200")
sh("docker run -d --name lab-h1 lab-multi | cut -c1-12")
for i in range(8):
    st = q("docker inspect lab-h1 --format '{{.State.Status}} / {{.State.Health.Status}}'")[1].strip()
    print("  after %.0f s: %s" % (i * 1.0, st)); 
    if st.endswith("healthy") and not st.endswith("unhealthy"): break
    time.sleep(1)
q("docker rm -f lab-h1")
print()
print("== a container that becomes unhealthy while still running ==")
sh("docker run -d --name lab-h2 --health-cmd 'test -f /tmp/ok' --health-interval 1s --health-retries 2 --health-timeout 1s alpine:3.20 sh -c 'touch /tmp/ok; sleep 4; rm /tmp/ok; sleep 60' | cut -c1-12")
seen = []
for i in range(10):
    st = q("docker inspect lab-h2 --format '{{.State.Status}} / {{.State.Health.Status}}'")[1].strip()
    if not seen or seen[-1][1] != st: seen.append((i, st))
    time.sleep(1)
for t, st in seen: print("  at about %d s: %s" % (t, st))
print("the process kept running the whole time; only the health status changed, and an orchestrator can act on it (restart, stop routing)")
q("docker rm -f lab-h2")
print()
print("== restart policies ==")
sh("docker run -d --name lab-h3 --restart on-failure:3 alpine:3.20 sh -c 'echo starting; exit 3' | cut -c1-12"); time.sleep(6)
sh("docker inspect lab-h3 --format 'status={{.State.Status}} exit={{.State.ExitCode}} restarts={{.RestartCount}}'")
print("a failing container was restarted 3 times and then left stopped; on-failure retries only non-zero exits, always restarts regardless, and an unhealthy container is not restarted by Docker alone (Compose and orchestrators decide that)")
sh("docker logs lab-h3 2>&1 | head -5"); q("docker rm -f lab-h3")`}],
 hood:`The FastAPI image went from starting to healthy after about 3 s. The test container became healthy after 1 s and unhealthy at about 5 s while its status stayed "running". The container that exited with code 3 under --restart on-failure:3 had RestartCount=3 and ended exited, and its log showed "starting" four times.`,
 run:{cmd:`$ python lab.py health
== HEALTHCHECK: running is not the same as working ==
$ docker image inspect lab-multi --format 'healthcheck: {{json .Config.Healthcheck.Test}} every {{.Config.Healthcheck.Interval}}' | cut -c1-200
  healthcheck: ["CMD-SHELL","python -c \\"import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health').status == 200 else 1)\\""] every 2s
$ docker run -d --name lab-h1 lab-multi | cut -c1-12
  3cca8aecffbc
  after 0 s: running / starting
  after 1 s: running / starting
  after 2 s: running / starting
  after 3 s: running / healthy

== a container that becomes unhealthy while still running ==
$ docker run -d --name lab-h2 --health-cmd 'test -f /tmp/ok' --health-interval 1s --health-retries 2 --health-timeout 1s alpine:3.20 sh -c 'touch /tmp/ok; sleep 4; rm /tmp/ok; sleep 60' | cut -c1-12
  c74700150851
  at about 0 s: running / starting
  at about 1 s: running / healthy
  at about 5 s: running / unhealthy
the process kept running the whole time; only the health status changed, and an orchestrator can act on it (restart, stop routing)

== restart policies ==
$ docker run -d --name lab-h3 --restart on-failure:3 alpine:3.20 sh -c 'echo starting; exit 3' | cut -c1-12
  1f93f2c9004c
$ docker inspect lab-h3 --format 'status={{.State.Status}} exit={{.State.ExitCode}} restarts={{.RestartCount}}'
  status=exited exit=3 restarts=3
a failing container was restarted 3 times and then left stopped; on-failure retries only non-zero exits, always restarts regardless, and an unhealthy container is not restarted by Docker alone (Compose and orchestrators decide that)
$ docker logs lab-h3 2>&1 | head -5
  starting
  starting
  starting
  starting`}},

{title:`Run an API and a proxy with Compose and scale the API`,
 what:`Describe an api service (built from the multi-stage Dockerfile) and an nginx proxy in one compose.yaml, start two api replicas, send 20 requests through the proxy and count which backend answered, read the logs and tear everything down. Predict how the requests are split.`,
 files:[{name:`compose/compose.yaml`,lang:`yaml`,code:`services:
  api:
    build:
      context: ../app
      dockerfile: Dockerfile.multistage
    image: lab-multi
    expose: ["8000"]
  proxy:
    image: nginx:alpine
    ports: ["18080:80"]
    volumes: ["./nginx.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [api]`},
  {name:`compose/nginx.conf`,lang:`text`,code:`upstream backend { server api:8000; }
server {
  listen 80;
  location / { proxy_pass http://backend; add_header X-Upstream $upstream_addr always; }
}`},
  {name:`cmds/compose.py`,lang:`py`,code:`import urllib.request, collections
CD = os.path.join(HERE, "compose")
q("docker compose -p labc down -v", cwd=CD)
print("== two services described in one file ==")
sh("cat compose.yaml nginx.conf", cwd=CD)
print()
c, o, dt = q("docker compose -p labc up -d --build --scale api=2", cwd=CD, timeout=300)
print("$ docker compose -p labc up -d --build --scale api=2   (%.1f s, exit %d)" % (dt, c))
time.sleep(3)
sh("docker compose -p labc ps --format 'table {{.Service}}\\t{{.State}}\\t{{.Ports}}'", cwd=CD)
sh("docker inspect labc-api-1 labc-api-2 --format '{{.Name}} health={{.State.Health.Status}}'")
print()
print("== requests through the proxy: 20 requests, which backend answered ==")
seen = collections.Counter(); ok = 0
for _ in range(20):
    try:
        r = urllib.request.urlopen("http://127.0.0.1:18080/health", timeout=3); seen[r.headers["X-Upstream"]] += 1; ok += 1
    except Exception as e: seen["error"] += 1
print("%d of 20 answered; upstream addresses: %s" % (ok, dict(seen)))
print("the proxy found both replicas by the service name 'api' (Compose's DNS returns one address per replica) and alternated between them")
print()
sh("docker compose -p labc logs --no-color api 2>&1 | head -4 | cut -c1-120", cwd=CD)
sh("docker network ls --filter name=labc --format '{{.Name}}'")
sh("docker compose -p labc down -v", cwd=CD, lines=3)
sh("docker ps -a --filter name=labc --format '{{.Names}}' | wc -l | tr -d ' '")`}],
 hood:`docker compose up --build --scale api=2 started two api containers, both reported healthy, and the proxy published port 18080. Of 20 requests through the proxy all 20 were answered, 11 by 172.18.0.2 and 9 by 172.18.0.3, because the name api resolves to one address per replica (the exact split varies). docker compose down -v removed the containers and the network, leaving none behind.`,
 run:{cmd:`$ python lab.py compose
== two services described in one file ==
$ cat compose.yaml nginx.conf
  services:
    api:
      build:
        context: ../app
        dockerfile: Dockerfile.multistage
      image: lab-multi
      expose: ["8000"]
    proxy:
      image: nginx:alpine
      ports: ["18080:80"]
      volumes: ["./nginx.conf:/etc/nginx/conf.d/default.conf:ro"]
      depends_on: [api]
  upstream backend { server api:8000; }
  server {
    listen 80;
    location / { proxy_pass http://backend; add_header X-Upstream $upstream_addr always; }
  }

$ docker compose -p labc up -d --build --scale api=2   (0.9 s, exit 0)
$ docker compose -p labc ps --format 'table {{.Service}}	{{.State}}	{{.Ports}}'
  SERVICE   STATE     PORTS
  api       running   8000/tcp
  api       running   8000/tcp
  proxy     running   0.0.0.0:18080->80/tcp, [::]:18080->80/tcp
$ docker inspect labc-api-1 labc-api-2 --format '{{.Name}} health={{.State.Health.Status}}'
  /labc-api-1 health=healthy
  /labc-api-2 health=healthy

== requests through the proxy: 20 requests, which backend answered ==
20 of 20 answered; upstream addresses: {'172.18.0.2:8000': 11, '172.18.0.3:8000': 9}
the proxy found both replicas by the service name 'api' (Compose's DNS returns one address per replica) and alternated between them

$ docker compose -p labc logs --no-color api 2>&1 | head -4 | cut -c1-120
  api-1  | INFO:     Started server process [1]
  api-2  | INFO:     Started server process [1]
  api-2  | INFO:     Waiting for application startup.
  api-2  | INFO:     Application startup complete.
$ docker network ls --filter name=labc --format '{{.Name}}'
  labc_default
$ docker compose -p labc down -v
   Container labc-proxy-1 Stopping 
   Container labc-proxy-1 Stopped 
   Container labc-proxy-1 Removing 
  ... (11 more lines)
$ docker ps -a --filter name=labc --format '{{.Names}}' | wc -l | tr -d ' '
  0`}},

{title:`Order startup with healthchecks and completion conditions`,
 what:`Start a client that calls a slow-starting backend twice: once with plain depends_on, and once with depends_on conditions (service_healthy for the backend and service_completed_successfully for a one-off init job). Predict whether the first request succeeds and how long up -d takes.`,
 files:[{name:`compose/startup-healthy.yaml`,lang:`yaml`,code:`services:
  init:
    image: python:3.12-slim
    command: ["python", "-c", "import time; time.sleep(2); print('init: migration done')"]
  backend:
    image: python:3.12-slim
    volumes: ["./backend.py:/app/backend.py:ro"]
    command: ["python", "/app/backend.py"]
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/')"]
      interval: 1s
      timeout: 2s
      retries: 20
      start_period: 3s
  client:
    image: python:3.12-slim
    volumes: ["./client.py:/app/client.py:ro"]
    command: ["python", "/app/client.py"]
    depends_on:
      backend: {condition: service_healthy}
      init: {condition: service_completed_successfully}`},
  {name:`compose/backend.py`,lang:`py`,code:`import time, http.server
time.sleep(6)   # a slow start, like a database that is still initialising
http.server.HTTPServer(("", 8000), http.server.SimpleHTTPRequestHandler).serve_forever()`},
  {name:`compose/client.py`,lang:`py`,code:`import urllib.request
try:
    urllib.request.urlopen("http://backend:8000/", timeout=2)
    print("client: first request succeeded")
except Exception as e:
    print("client: first request failed:", type(e).__name__, getattr(e, "reason", e))`}],
 hood:`With depends_on: [backend] the client started 0.05 s after the backend (the backend was still "starting") and its first request failed with Connection refused. With service_healthy and service_completed_successfully, up -d took 6.8 s, the init job finished first, the backend reported healthy, and the client started 6.6 s after the backend and its first request succeeded. Compose waits for a container to be running, not ready, unless a healthcheck condition says otherwise. Timings vary a little between runs.`,
 run:{cmd:`$ python lab.py startup
== depends_on: [backend] only waits for the container to start
$ docker compose -f startup-list.yaml up -d   (returned after 0.2 s, exit 0)
$ docker compose logs client
  client: first request failed: URLError [Errno 111] Connection refused
$ docker inspect labs-backend-1 --format '{{.State.Health.Status}}' && docker inspect labs-client-1 labs-backend-1 --format '{{.Name}} started={{.State.StartedAt}}' | cut -c1-80
  starting
  /labs-client-1 started=2026-11-24T16:02:07.905830039Z
  /labs-backend-1 started=2026-11-24T16:02:07.856958965Z

== depends_on with service_healthy and service_completed_successfully
$ docker compose -f startup-healthy.yaml up -d   (returned after 6.8 s, exit 0)
$ docker compose logs client init
  init: migration done
  client: first request succeeded
$ docker inspect labs-backend-1 --format '{{.State.Health.Status}}' && docker inspect labs-client-1 labs-backend-1 --format '{{.Name}} started={{.State.StartedAt}}' | cut -c1-80
  healthy
  /labs-client-1 started=2026-11-24T16:02:26.076683701Z
  /labs-backend-1 started=2026-11-24T16:02:19.505059606Z`}},

{title:`Find a baked-in secret and harden the container`,
 what:`Build an image that sets a secret with ENV and read it back with docker history and docker image inspect, compare the user of the base image with the lab image, then try a read-only filesystem, dropped capabilities and no-new-privileges, ending with the service running under all of them. Predict which commands fail.`,
 files:[{name:`cmds/security.py`,lang:`py`,code:`q("docker rm -f lab-sec")
print("== secrets baked into an image ==")
open(os.path.join(APP, "Dockerfile.secret"), "w").write("FROM alpine:3.20\\nENV API_TOKEN=s3cr3t-token-123\\nRUN echo hello > /hello.txt\\n")
sh("docker build -q -f Dockerfile.secret -t lab-secret . | cut -c1-20", cwd=APP)
sh("docker history --no-trunc lab-secret --format '{{.CreatedBy}}' | grep -i token | cut -c1-90")
sh("docker image inspect lab-secret --format '{{json .Config.Env}}'")
print("anyone who can pull the image can read ENV values from its history and metadata; pass secrets at run time (a secret mount or an environment variable) and never ARG or ENV them at build time")
os.remove(os.path.join(APP, "Dockerfile.secret")); q("docker rmi -f lab-secret")
print()
print("== who is the process? ==")
sh("docker run --rm python:3.12-slim id")
sh("docker run --rm lab-multi id")
print("the root user inside a container is root on the shared kernel, limited by namespaces and capabilities; run as a non-root user")
print()
print("== reducing what a container may do ==")
sh("docker run --rm --read-only alpine:3.20 sh -c 'echo x > /file.txt' 2>&1 | head -2")
sh("docker run --rm --read-only --tmpfs /tmp alpine:3.20 sh -c 'echo x > /tmp/file.txt && echo wrote to the tmpfs'")
sh("docker run --rm --cap-drop ALL alpine:3.20 sh -c 'chown nobody /etc/hostname' 2>&1 | head -2")
sh("docker run --rm alpine:3.20 sh -c 'chown nobody /etc/hostname && echo chown allowed with the default capabilities'")
sh("docker run --rm --security-opt no-new-privileges --cap-drop ALL --read-only --user 10001 -p 18001:8000 -d --name lab-sec lab-multi | cut -c1-12"); time.sleep(2)
sh("docker inspect lab-sec --format 'user={{.Config.User}} readonly={{.HostConfig.ReadonlyRootfs}} cap_drop={{.HostConfig.CapDrop}} security={{.HostConfig.SecurityOpt}}'"); sh("docker logs lab-sec 2>&1 | tail -2"); q("docker rm -f lab-sec")
print("the service still runs with a read-only filesystem, no capabilities and a non-root user")`}],
 hood:`The ENV value API_TOKEN=s3cr3t-token-123 was visible in docker history --no-trunc and in docker image inspect. python:3.12-slim ran as uid=0(root) and the lab image as uid=10001(app). With --read-only, writing /file.txt failed with "Read-only file system" (a tmpfs made /tmp writable); with --cap-drop ALL, chown failed with "Operation not permitted" where default capabilities allowed it; the service still started with a non-root user, a read-only root filesystem, all capabilities dropped and no-new-privileges.`,
 run:{cmd:`$ python lab.py security
== secrets baked into an image ==
$ docker build -q -f Dockerfile.secret -t lab-secret . | cut -c1-20
  sha256:e32343a5b8861
$ docker history --no-trunc lab-secret --format '{{.CreatedBy}}' | grep -i token | cut -c1-90
  ENV API_TOKEN=s3cr3t-token-123
$ docker image inspect lab-secret --format '{{json .Config.Env}}'
  ["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin","API_TOKEN=s3cr3t-token-123"]
anyone who can pull the image can read ENV values from its history and metadata; pass secrets at run time (a secret mount or an environment variable) and never ARG or ENV them at build time

== who is the process? ==
$ docker run --rm python:3.12-slim id
  uid=0(root) gid=0(root) groups=0(root)
$ docker run --rm lab-multi id
  uid=10001(app) gid=10001(app) groups=10001(app)
the root user inside a container is root on the shared kernel, limited by namespaces and capabilities; run as a non-root user

== reducing what a container may do ==
$ docker run --rm --read-only alpine:3.20 sh -c 'echo x > /file.txt' 2>&1 | head -2
  sh: can't create /file.txt: Read-only file system
$ docker run --rm --read-only --tmpfs /tmp alpine:3.20 sh -c 'echo x > /tmp/file.txt && echo wrote to the tmpfs'
  wrote to the tmpfs
$ docker run --rm --cap-drop ALL alpine:3.20 sh -c 'chown nobody /etc/hostname' 2>&1 | head -2
  chown: /etc/hostname: Operation not permitted
$ docker run --rm alpine:3.20 sh -c 'chown nobody /etc/hostname && echo chown allowed with the default capabilities'
  chown allowed with the default capabilities
$ docker run --rm --security-opt no-new-privileges --cap-drop ALL --read-only --user 10001 -p 18001:8000 -d --name lab-sec lab-multi | cut -c1-12
  e5b650780583
$ docker inspect lab-sec --format 'user={{.Config.User}} readonly={{.HostConfig.ReadonlyRootfs}} cap_drop={{.HostConfig.CapDrop}} security={{.HostConfig.SecurityOpt}}'
  user=10001 readonly=true cap_drop=[ALL] security=[no-new-privileges]
$ docker logs lab-sec 2>&1 | tail -2
  INFO:     Application startup complete.
  INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
the service still runs with a read-only filesystem, no capabilities and a non-root user`}}
];
