/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'container',short:'What a container is',title:`What a container is: an isolated process on a shared kernel`,
 body:[
  `A container is an ordinary Linux process started with its own view of the system: its own process tree, hostname, network and filesystem (namespaces) and limits on what it may use (cgroups). It is not a small virtual machine with its own kernel. In the lab, uname inside an Alpine container reported Linux 6.8.0 while the Mac reported Darwin 25.6.0: containers share the kernel of the host, which on a Mac or Windows laptop is the Linux virtual machine that Docker Desktop or Colima runs for you.`,
  `Isolation is visible from both sides. Inside the container the shell was PID 1 and ps showed only its own processes, the hostname was the container id; from the VM, docker top showed the same nginx master and workers with other pids. Containers start in a fraction of a second because there is no operating system to boot, and they are only as isolated as the kernel features and settings that confine them, which is why the security settings later in the page matter.`],
 analogy:`Like rooms in a shared flat: each has its own door, lock and fixtures, but the plumbing and the building are common to all.`,
 codes:[
  {file:'Instead of: thinking of a container as a lightweight VM with its own OS',lang:'text',code:`"I will apt-get upgrade the kernel inside the container"        # it uses the host's kernel`},
  {file:'Try: look at it as a process, from both sides',lang:'text',code:`docker run -d --name web nginx:alpine
docker top web          # the host's view of its processes
docker exec web ps      # the container's view: nginx is PID 1`}],
 say:`A container is a process with its own namespaces and cgroup limits on a shared kernel, not a virtual machine; on a laptop it runs inside a Linux VM.`},

{id:'image',short:'Images, layers, tags',title:`Images and layers: immutable, shared and addressed by digest`,
 body:[
  `An image is an ordered stack of read-only layers plus metadata (the default command, environment, user, exposed ports). A container adds a thin writable layer on top. Layers are content-addressed and shared: five images built from python:3.12-slim store that base once. Sizes depend on how you ask: the lab's docker image inspect reported 44 MB for python:3.12-slim, while docker image ls showed 205 MB; compare numbers from the same command only.`,
  `A tag such as python:3.12-slim is a movable pointer; a digest (sha256:...) names exact content. For repeatable builds pin the base by digest or at least by a specific tag, rebuild on a schedule to pick up security fixes, and use docker history to see what each layer added (the lab's pip layer was 28.1 MB, the base's package layer 44.7 MB). Anything you write in a layer stays in the image even if a later layer deletes it.`],
 analogy:`Like a stack of transparent sheets: you see the combined picture, every sheet is reused by other pictures, and a mark on a lower sheet is still there even if you cover it.`,
 codes:[
  {file:'Instead of: an unpinned moving tag',lang:'text',code:`FROM python:latest        # a different base next month`},
  {file:'Try: a specific tag, or the digest',lang:'text',code:`FROM python:3.12-slim                                   # or python:3.12-slim@sha256:<digest>
docker history lab-cached --format '{{.Size}}  {{.CreatedBy}}'        # what each layer added`}],
 say:`An image is a stack of immutable, shared layers; tags move but digests do not, so I pin the base and read docker history to see what each layer costs.`},

{id:'cache',short:'Dockerfile, build cache',title:`The Dockerfile and the build cache: order by how often things change`,
 body:[
  `Each instruction produces a layer, and the builder reuses a cached layer only if the instruction and everything before it are unchanged. Put slow, rarely-changing steps first and fast, frequently-changing ones last. The lab built the same app with two Dockerfiles. The naive one copied the whole folder and then installed packages, so a one-line code edit invalidated the copy and the install ran again (4.7 s, only the FROM step cached). The cached one copied requirements.txt, installed, then copied the code, so the same edit rebuilt only the last COPY in 0.3 s with three steps cached.`,
  `Pin dependency versions in a requirements file so that the install layer is reproducible, use --no-cache-dir for pip so the download cache does not stay in the layer, and chain related shell commands in one RUN where a separate layer would leave junk behind. For a dependency that changes rarely against code that changes daily, the saving on every rebuild in CI is what pays for the discipline. Four more habits come from the Docker build best-practice guide (not run in the lab): pair apt-get update with apt-get install in one RUN so a cached layer never holds a stale package list, start a RUN that uses a pipe with set -o pipefail so a failure in the first command fails the build, fetch remote files with ADD --checksum (or prefer COPY for local files), and pin base images to a digest while letting a tool such as Dependabot propose updates.`],
 analogy:`Like packing a suitcase in the order you will unpack it: the things you change daily on top, so you never have to take everything out to reach them.`,
 codes:[
  {file:'Instead of: copy everything, then install',lang:'text',code:`COPY . /app
RUN pip install fastapi==0.165.0 uvicorn==0.54.0       # reruns on every code edit`},
  {file:'Try: dependencies first, code last',lang:'text',code:`COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt     # cached until the requirements change
COPY tasks_app.py .`}],
 say:`I order Dockerfile instructions from least to most frequently changing, so code edits reuse the cached dependency layer.`},

{id:'context',short:'Build context',title:`The build context and .dockerignore`,
 body:[
  `docker build sends the build context (the folder you pass) to the builder before anything runs, and COPY . copies whatever is in it. In the lab a 30 MB data file sat next to the code: without a .dockerignore the context sent was 31.47 MB and the image was 90 MB; with the file ignored the context was 246 bytes and the image 58 MB. The same mechanism ships .git folders, local virtual environments, test data and, worst, files with secrets such as .env.`,
  `Write a .dockerignore early (version control folders, caches, virtual environments, local configuration, large data) and prefer COPYing only the paths you need over COPY . when you can. Keep the context small so builds start quickly, remote builders do not upload gigabytes, and nothing private ends up in a layer that you later push.`],
 analogy:`Like moving house: if you let the movers take "everything in the building", the old paint tins and the neighbour's bicycle come along.`,
 codes:[
  {file:'Instead of: no ignore file and COPY . .',lang:'text',code:`COPY . /app        # sends and copies junk/, .git/, .env, venvs`},
  {file:'Try: ignore what the image does not need',lang:'text',code:`# .dockerignore
.git/
.env
junk/
*.bin
__pycache__/`}],
 say:`The build context is uploaded and copied wholesale, so I keep a .dockerignore and COPY only what the image needs.`},

{id:'size',short:'Size, multi-stage',title:`Image size and multi-stage builds`,
 body:[
  `Smaller images pull faster, start faster and expose less. Size comes from the base image, installed packages, build tools and caches left in layers, and stray files. In the lab the naive image was 58 MB (15 MB above the 44 MB base), the cached one 52 MB and the multi-stage, non-root one with a healthcheck 53 MB: the 7 MB gap in the pip layer was pip's download cache. Multi-stage gave no size win here because this build leaves nothing behind; it pays when a stage needs compilers, headers or caches that the runtime does not (build in one stage, copy only the result into a clean final stage).`,
  `Choose the base image on purpose: slim variants are a good default, Alpine is smaller but uses musl (some Python wheels are missing or slow to build), and distroless images contain no shell or package manager. Do not trade away debuggability or compatibility for megabytes unless pull time or attack surface really matters.`],
 analogy:`Like a camping pack: take what you need to cook and sleep, and leave the toolbox you used to assemble the tent at home.`,
 codes:[
  {file:'Instead of: build tools in the final image',lang:'text',code:`FROM python:3.12
RUN apt-get update && apt-get install -y build-essential && pip install -r requirements.txt        # compilers stay in the image`},
  {file:'Try: build in one stage, run from a clean one',lang:'text',code:`FROM python:3.12-slim AS build
RUN python -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt
FROM python:3.12-slim
COPY --from=build /opt/venv /opt/venv`}],
 say:`I keep images small by choosing the base deliberately, avoiding cached junk in layers, and using multi-stage builds when the build needs tools the runtime does not.`},

{id:'limits',short:'Resource limits',title:`Resource limits: memory, CPU and the OOM killer`,
 body:[
  `Without limits a container may use as much of the host as the kernel allows, so one runaway container can starve the others. Limits are cgroup settings: --memory sets a hard cap and --cpus a share of CPU time. In the lab a process that allocated 300 MB under --memory 64m was killed by the kernel: exit code 137 (128 + SIGKILL), OOMKilled=true, with no error message from the program. A fixed CPU-bound job took 0.5 s with no limit, 1.1 s with --cpus 0.5 and 3.4 s with --cpus 0.25: the work is throttled, not reduced. Inside the container the settings appear as /sys/fs/cgroup/memory.max (134,217,728 for 128m) and cpu.max.`,
  `Set a memory limit above the application's real peak (measure it), and tell the runtime about the limit: some runtimes size heaps and thread pools from the host's memory, not the container's. Set requests and limits in an orchestrator, watch restarts with exit code 137 as a sign of OOM, and treat CPU throttling as latency you can measure.`],
 analogy:`Like a household's electricity meter per flat: one tenant's oven cannot black out the building, but it does mean that tenant's oven gets cut off at the limit.`,
 codes:[
  {file:'Instead of: no limits on a shared host',lang:'text',code:`docker run my-batch-job        # can take all the memory of the VM`},
  {file:'Try: a measured memory cap and a CPU share',lang:'text',code:`docker run --memory 256m --memory-swap 256m --cpus 0.5 my-batch-job
docker inspect <name> --format 'OOMKilled={{.State.OOMKilled}} ExitCode={{.State.ExitCode}}'`}],
 say:`Limits are cgroup caps: exceeding memory means a silent SIGKILL (exit 137), and CPU limits throttle rather than shrink the work, so I measure and set both.`},

{id:'network',short:'Networking',title:`Networking: published ports, user-defined networks and DNS`,
 body:[
  `A container has its own network namespace and IP address. To reach it from outside, publish a port (-p 18000:8000 mapped the Mac's port 18000 to the container's 8000, and a request from the Mac returned {"status":"ok","pid":1}). To reach it from another container, put both on a user-defined network: there Docker's DNS resolves container names. On the default bridge it does not: the name api failed with "Name or service not known", and on the labnet network the same request worked, with the container at 172.18.0.2.`,
  `Remember what localhost means: inside a container it is that container, so a call to localhost:8000 from another container got Connection refused. Use service names between containers (Compose does this for you), publish ports only for what must be reachable from outside, bind internal services to private networks, and do not rely on container IP addresses, which change.`],
 analogy:`Like a building's intercom: you dial "flat 3" (a name) inside, and only the front door's public number reaches the street.`,
 codes:[
  {file:'Instead of: localhost or a hard-coded IP between containers',lang:'text',code:`DATABASE_URL=postgres://localhost:5432/app        # that is the app container itself
DATABASE_URL=postgres://172.18.0.2:5432/app       # changes on the next start`},
  {file:'Try: a user-defined network and service names',lang:'text',code:`docker network create appnet
docker run -d --network appnet --name db postgres
docker run -d --network appnet -e DATABASE_URL=postgres://db:5432/app my-app`}],
 say:`Containers reach each other by name on a user-defined network, localhost means the container itself, and I publish only the ports that must be reachable from outside.`},

{id:'storage',short:'Volumes, bind mounts',title:`Storage: the writable layer, volumes and bind mounts`,
 body:[
  `A container's own filesystem is a writable layer that disappears with the container: the file written in one container was gone in the next ("No such file or directory"). A named volume is managed by Docker, outlives containers and holds data that must survive (the lab's volume still contained "precious" after two containers had come and gone). A bind mount shares a host folder into the container, which is ideal for development: a file the container wrote appeared on the Mac, owned by the Mac user (uid 501) even though the process inside was uid 0.`,
  `Use volumes for databases and uploads, bind mounts for source code in development and for read-only configuration, and tmpfs for scratch data. Keep containers stateless where you can: state in a database or object store makes replacing, scaling and rolling back containers safe. Backups and permissions are your job, not Docker's.`],
 analogy:`Like a hotel room and a safe-deposit box: whatever you leave in the room is cleared with the room, the box in the vault stays with you.`,
 codes:[
  {file:'Instead of: data in the container filesystem',lang:'text',code:`docker run -d --name db postgres        # data lost when the container is removed`},
  {file:'Try: a named volume for state',lang:'text',code:`docker volume create pgdata
docker run -d --name db -v pgdata:/var/lib/postgresql/data postgres`}],
 say:`The container's writable layer is disposable; state goes in named volumes, development code in bind mounts, and I prefer stateless containers.`},

{id:'pid1',short:'PID 1, signals',title:`PID 1 and signals: stopping a container cleanly`,
 body:[
  `docker stop sends SIGTERM, waits (10 s by default) and then sends SIGKILL. The first process in a container is PID 1, and the kernel does not give PID 1 the default signal actions: a process that has not installed a SIGTERM handler ignores it there. In the lab docker stop -t 3 on "sleep" as PID 1 took 3.1 s and ended with exit code 137 (killed); the same command under --init (a tiny init process) took 0.1 s with exit code 143 (SIGTERM); uvicorn, which installs its own handler, took 0.3 s with exit code 0 and logged a graceful shutdown.`,
  `The shell form of CMD makes /bin/sh PID 1 and your program its child, and a shell does not forward SIGTERM: the shell-form image took 3.2 s and ended with 137. Use the exec form (a JSON list), run one main process per container, let the application handle SIGTERM (finish in-flight requests, close pools) and use --init or a minimal init when the program spawns children. Graceful shutdown is what makes rolling updates invisible to users.`],
 analogy:`Like a manager who has not been told how to handle a fire drill: the building waits for the full timeout, then the alarm and the power cut finish the job.`,
 codes:[
  {file:'Instead of: shell-form CMD',lang:'text',code:`CMD uvicorn tasks_app:app --host 0.0.0.0        # /bin/sh is PID 1; SIGTERM never reaches uvicorn`},
  {file:'Try: exec form, optionally with an init',lang:'text',code:`CMD ["uvicorn", "tasks_app:app", "--host", "0.0.0.0", "--port", "8000"]
docker run --init my-image        # if the program starts children`}],
 say:`PID 1 gets no default signal handling and shells do not forward SIGTERM, so I use the exec form, handle SIGTERM in the app and use --init when needed.`},

{id:'health',short:'Health, restarts',title:`Health checks and restart policies`,
 body:[
  `A running process is not necessarily working. A HEALTHCHECK runs a command inside the container at an interval; the status moves from starting to healthy or unhealthy. The lab's FastAPI image reported healthy after about 3 s. A test container whose check file was removed after 4 s kept running while its status changed from healthy to unhealthy: docker ps showed "Up 7 seconds (unhealthy)". Docker itself only reports it; an orchestrator or Compose decides to restart or stop routing.`,
  `Restart policies handle crashes: a container that exited with code 3 under --restart on-failure:3 was started again three times (RestartCount=3, four "starting" lines in the log) and then left stopped. Make health checks cheap and honest (check the process can serve, and separate liveness from deeper readiness), set sensible intervals, and alert on restart loops, which usually mean a configuration or dependency problem.`],
 analogy:`Like a night watchman who checks that the lights are on and also that someone is at the desk: the building being open does not mean it is working.`,
 codes:[
  {file:'Instead of: assuming "running" means healthy',lang:'text',code:`docker ps    ->  Up 3 hours        # but every request returns 500`},
  {file:'Try: a health check and a restart policy',lang:'text',code:`HEALTHCHECK --interval=10s --timeout=2s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"
docker run --restart on-failure:3 my-image`}],
 say:`I add a cheap, honest healthcheck and a restart policy, and I remember that Docker only reports unhealthy while an orchestrator acts on it.`},

{id:'compose',short:'Compose',title:`Docker Compose: several services from one file`,
 body:[
  `Compose describes a multi-container application in one file: services, images or builds, ports, volumes, environment and dependencies, on a project network where service names resolve. The lab's file defined api (built from the multi-stage Dockerfile) and an nginx proxy with a mounted configuration; docker compose up --build --scale api=2 started two api replicas and the proxy, both api containers became healthy, and 20 requests through the proxy were answered 11 times by one replica and 9 times by the other, because the service name api resolves to one address per replica.`,
  `Compose is excellent for development, tests and small single-host deployments. It is not a cluster scheduler: it does not move containers between machines or restart unhealthy ones by itself. Keep the file in version control, pin image versions, use named volumes for data and .env files kept out of git for secrets, and use docker compose down -v to clean up (the lab left no containers behind). Startup order needs care: depends_on: [api] only waits for the container to be started. In a separate run a client calling a backend that needs 6 seconds got Connection refused on its first request with the plain list form, while depends_on with condition: service_healthy (the backend's healthcheck passing) and service_completed_successfully (a one-off init job finishing) made up -d take 6.8 s and the first request succeed. The Docker docs describe the same three conditions (service_started is the default) and a healthcheck start_period for slow starters.`],
 analogy:`Like a stage plan for a play: it says which actors go where, who talks to whom and when they enter, and the director (an orchestrator) takes over for a long run.`,
 codes:[
  {file:'Instead of: a README with eight docker run commands',lang:'text',code:`docker network create app; docker run ... db; docker run ... api; docker run ... proxy        # in the right order, with the right flags`},
  {file:'Try: one declarative file',lang:'text',code:`services:
  api:   {build: {context: ../app, dockerfile: Dockerfile.multistage}, expose: ["8000"]}
  proxy: {image: nginx:alpine, ports: ["18080:80"], depends_on: [api]}`}],
 say:`Compose declares a multi-container application with service-name DNS and scaling for development and small deployments, while an orchestrator handles production clusters.`},

{id:'security',short:'Container security',title:`Container security: secrets, users and capabilities`,
 body:[
  `Secrets baked into an image are readable by anyone who can pull it: an ENV set in the Dockerfile appeared in docker history --no-trunc and in docker image inspect (API_TOKEN=s3cr3t-token-123). Pass secrets at run time (a secret mount, an orchestrator secret, an environment variable) and never as ARG or ENV in the build. Run as a non-root user: python:3.12-slim runs as uid 0 (root) by default, while the lab's image created user app (uid 10001).`,
  `Then reduce what the process can do: --read-only (writing /file.txt failed with "Read-only file system", and a tmpfs gave a writable /tmp), --cap-drop ALL (chown failed with "Operation not permitted" where the default capabilities allowed it) and no-new-privileges. The service still ran with all three plus a non-root user. Keep images patched and small, scan them, pull only from registries you trust and never mount the Docker socket into an ordinary container: access to it is root on the host.`],
 analogy:`Like giving a contractor a key to one room, in a uniform that cannot open the safe, instead of the master key to the building.`,
 codes:[
  {file:'Instead of: a secret in the image, running as root',lang:'text',code:`ENV API_TOKEN=s3cr3t-token-123
# no USER line: the process runs as root`},
  {file:'Try: runtime secret, non-root, fewer privileges',lang:'text',code:`USER 10001
docker run --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges -e API_TOKEN my-image`}],
 say:`I never bake secrets into images, run as a non-root user, and drop privileges with read-only filesystems, capability drops and no-new-privileges.`},

{id:'production',short:'Production habits',title:`Containers in production: one concern, stateless, observable`,
 body:[
  `A container image is the deployable unit, so build once and run the same image everywhere with only configuration changing (environment variables, mounted files). Keep each container to one main process, log to stdout and stderr (the lab read logs with docker logs and docker compose logs), expose health endpoints, handle SIGTERM, keep state outside, and set resource limits. This is what lets an orchestrator replace, scale and roll back instances without ceremony.`,
  `Connect it to the FastAPI page: one uvicorn worker per container and several containers (instead of many workers in one) keeps memory and failure isolation simple, and state such as counters or rate limits must be shared through an external store because every replica, like every worker, has its own memory. Tag images immutably (a version or commit, not latest), scan them in CI, and record which digest is running where.`],
 analogy:`Like standard shipping containers: the ship (platform) does not care what is inside, only that the box is sealed, labelled and stackable.`,
 codes:[
  {file:'Instead of: a hand-built server that nobody can recreate',lang:'text',code:`ssh prod && pip install -U ... && systemctl restart app        # a snowflake`},
  {file:'Try: one immutable image, configured at run time',lang:'text',code:`docker build -t registry.example/app:2026.11.24-3f9c1a2 .
docker run -e DATABASE_URL=... --memory 512m --restart on-failure registry.example/app:2026.11.24-3f9c1a2`}],
 say:`I ship one immutable, observable, stateless image per concern, configured at run time, so instances can be replaced and scaled freely.`}
];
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
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'docker-q-01',short:`Kernel`,q:`A container on a Mac prints "Linux 6.8.0" for uname -sr while the Mac prints "Darwin 25.6.0". Why?`,
 opts:["Containers share the kernel of the Linux VM that Docker runs on a Mac","The container has installed its own kernel when it started up","Docker translates every Linux system call into macOS calls on the fly","uname inside a container reads a value written in the image"],ans:0,
 exp:`A container is a process with namespaces and cgroup limits, not a VM with its own kernel; on a Mac the shared kernel belongs to the Linux VM that Colima or Docker Desktop runs.`},
{id:'docker-q-02',short:`PID 1 view`,q:`Inside a container ps shows the main process as PID 1; docker top on the host shows the same process with another pid. What does that show?`,
 opts:["The process was copied, so two instances are running at the same time","Containers have their own PID namespace","One of the two views is wrong, since a process has only one pid","The host renumbers processes whenever a container is stopped"],ans:1,
 exp:`Namespaces give the container its own view of the process table. It is the same process seen from two places.`},
{id:'docker-q-03',short:`Layers`,q:`A Dockerfile copies a secret file in one layer and deletes it in a later RUN. Is the secret gone from the image?`,
 opts:["Yes, because the later layer removes it from the final filesystem entirely","Yes, but only if the image is rebuilt without using the build cache","No: it still exists in the earlier layer","It depends on the registry, which strips deleted files on upload"],ans:2,
 exp:`Layers are additive and immutable; a delete only hides the file in the merged view. Never copy secrets into a build; pass them at run time or with build secrets that are not stored in layers.`},
{id:'docker-q-04',short:`Tags`,q:`Why is FROM python:latest a poor choice for a production Dockerfile?`,
 opts:["latest is always the oldest version, so security fixes are missing","latest images cannot run as a non-root user in a container","Docker refuses to cache images with the latest tag at build time","The tag moves, so the same Dockerfile builds a new image later"],ans:3,
 exp:`Tags are pointers. Pin a specific tag or a digest for repeatable builds, and rebuild on a schedule to pick up patches on purpose.`},
{id:'docker-q-05',short:`Cache order`,q:`After a one-line code edit, the naive build took 4.7 s with one cached step and the cache-friendly build took 0.3 s with three. Why?`,
 opts:["The edit invalidated COPY . /app and everything after it","The cache-friendly image is smaller, so it can be rebuilt faster","Docker caches only the files that the Dockerfile marks as cacheable","The naive build ran on a slower builder, which explains the gap"],ans:0,
 exp:`A layer is reused only if its instruction and everything before it are unchanged. Copy requirements and install first, copy the code last.`},
{id:'docker-q-06',short:`dockerignore`,q:`Without a .dockerignore the build context was 31.47 MB and the image 90 MB; with it, 246 bytes and 58 MB. What happened?`,
 opts:["The ignore file compresses the image layers, which makes them smaller","COPY . copied a 30 MB file that the image did not need","The ignore file removes unused Python packages from the final image","The context size is only a display value and does not affect the build"],ans:1,
 exp:`The whole context is uploaded and COPY . copies it. Ignore version control folders, caches, large data and files with secrets.`},
{id:'docker-q-07',short:`pip cache`,q:`The cache-friendly image was 52 MB and the naive one 58 MB. What is the main cause of the 7 MB pip layer difference?`,
 opts:["The naive image has an extra operating system installed on top","A different version of Python is installed in the naive image","pip's download cache left in the layer","The cache-friendly image does not install the dependencies at all"],ans:2,
 exp:`Caches and temporary files written in a layer stay in it. Use --no-cache-dir or clean up in the same RUN.`},
{id:'docker-q-08',short:`Multi-stage`,q:`When does a multi-stage build make the final image meaningfully smaller?`,
 opts:["Always, because two FROM lines halve the size of the image","Never, because the final stage includes all earlier stages as well","Only when the base image is Alpine, since multi-stage needs musl","When the build needs compilers or caches that the runtime does not"],ans:3,
 exp:`In the lab it gave no size win (53 against 52 MB) because there was nothing to leave behind. Use it to separate build tools from the runtime image.`},
{id:'docker-q-09',short:`OOM`,q:`A container exits with code 137 and no error message from the application. What is the likely cause?`,
 opts:["SIGKILL, often the kernel's OOM killer after the memory limit","The program returned 137 on purpose, which means success","The image was built for another architecture, so it cannot run","The container ran out of disk space on the build machine"],ans:0,
 exp:`137 = 128 + 9 (SIGKILL). docker inspect showed OOMKilled=true for the 64 MB test; a shell-form stop timeout also ends in 137.`},
{id:'docker-q-10',short:`CPU limit`,q:`The same CPU job took 0.5 s unlimited, 1.1 s with --cpus 0.5 and 3.4 s with --cpus 0.25. What does a CPU limit do?`,
 opts:["It reduces the amount of work the program has to do","It throttles the container's CPU time","It chooses which physical core the program is allowed to run on","It kills the process whenever it uses more than the share"],ans:1,
 exp:`CPU is compressible: the cgroup quota delays the process; memory is not, so exceeding it means a kill.`},
{id:'docker-q-11',short:`Port publish`,q:`Which command makes a container's port 8000 reachable from the Mac's port 18000?`,
 opts:["docker run --expose 18000 image, which publishes it to the host","docker run -p 8000:18000 image (container port first, host port second)","docker run -p 18000:8000 image (host port first, container port second)","docker run --network host image on a Mac, which shares the Mac's network"],ans:2,
 exp:`-p host:container. EXPOSE and --expose only document a port; they do not publish it.`},
{id:'docker-q-12',short:`DNS`,q:`Container A cannot reach container B by name on the default bridge but can on a user-defined network. Why?`,
 opts:["User-defined networks copy the hosts file into every container","The default bridge blocks all traffic between containers by design","Names only resolve when both containers publish a port","User-defined networks have an embedded DNS for container names"],ans:3,
 exp:`The lab's name lookup failed with "Name or service not known" on the default bridge and worked on labnet. Compose creates such a network for you.`},
{id:'docker-q-13',short:`localhost`,q:`A web container calls http://localhost:5432 to reach a database in another container and gets "Connection refused". Why?`,
 opts:["localhost inside a container is that container","The database is down, since localhost always means the database","Port 5432 is reserved by Docker and cannot be used for any service","The web container needs root privileges to call another container"],ans:0,
 exp:`Use the service or container name on a shared network (db:5432), not localhost or a changing IP address.`},
{id:'docker-q-14',short:`Volumes`,q:`Which is the right way to keep a database's files across container replacements?`,
 opts:["Write them to the container's own filesystem, which Docker preserves","A named volume mounted at the data directory","Rebuild the image with the data files inside it each time","Keep the container running forever and never replace it"],ans:1,
 exp:`The writable layer disappears with the container (the file was gone in the next one); a volume outlives containers.`},
{id:'docker-q-15',short:`Bind mount`,q:`A bind-mounted host folder holds a file written by a container process running as root. What shows on the host?`,
 opts:["A file owned by root on the Mac, which cannot be read by you at all","The file does not appear, because bind mounts are read-only by default","On Docker Desktop and Colima the Mac user owns it (uid 501 in the lab)","The file is encrypted by Docker until the container has stopped"],ans:2,
 exp:`Ownership mapping depends on the platform and file-sharing layer. Be explicit with --user and permissions when development and production differ.`},
{id:'docker-q-16',short:`SIGTERM`,q:`docker stop -t 3 on a plain "sleep 300" container takes 3.1 s and ends with 137. Why?`,
 opts:["sleep is slower than other programs when it is asked to stop","The container had too little memory to handle a stop request","docker stop always waits for the full timeout before it does anything","As PID 1 it has no SIGTERM handler"],ans:3,
 exp:`PID 1 does not get default signal actions. --init (0.1 s, exit 143) or a program that handles SIGTERM (uvicorn: 0.3 s, exit 0) stops promptly.`},
{id:'docker-q-17',short:`Exec form`,q:`Why does uvicorn started with a shell-form CMD take 3.2 s to stop?`,
 opts:["/bin/sh is PID 1 and does not forward SIGTERM to its child","Shell form is slower to start, so it is also slower to stop","uvicorn does not support SIGTERM when it is run from a shell","The shell form disables graceful shutdown in the application's code"],ans:0,
 exp:`docker top showed /bin/sh -c uvicorn ... with uvicorn as its child. Use the exec form (a JSON list) so the program is PID 1.`},
{id:'docker-q-18',short:`Healthcheck`,q:`A container's health status is unhealthy but docker ps shows Up. What does Docker do about it by itself?`,
 opts:["Restarts it at once, since unhealthy containers are always restarted","Reports the status only; an orchestrator or Compose must act on it","Deletes the container and its volumes, to free the resources","Pauses the container until the health check succeeds"],ans:1,
 exp:`The lab's test container showed "Up 7 seconds (unhealthy)". Restart policies react to exits, not to health.`},
{id:'docker-q-19',short:`Compose scale`,q:`With docker compose up --scale api=2, how does the proxy find both replicas through the name api?`,
 opts:["The proxy scans the host for processes that listen on port 8000 in advance","Compose rewrites the proxy configuration when replicas start","Compose's DNS returns one address per replica","Replicas share the same IP address, so no lookup is needed"],ans:2,
 exp:`The lab's 20 requests were split 11 and 9 across two addresses. Note that nginx resolves the name at start-up, so replicas added later need a reload.`},
{id:'docker-q-20',short:`Secrets`,q:`A Dockerfile contains ENV API_TOKEN=abc123. Who can read the token?`,
 opts:["Only the container, since environment variables are private to it","Nobody, because Docker encrypts all values stored in ENV lines","Only the person who built the image, on the machine that built it","Anyone who can pull the image"],ans:3,
 exp:`The lab read API_TOKEN from both. Pass secrets at run time (secret mounts, orchestrator secrets) and rotate any token that was ever baked in.`},
{id:'docker-q-21',short:`Startup order`,q:`A client container must not start until the database accepts connections. Which Compose setting does that?`,
 opts:["restart: always on the client, so that it retries forever", "ports published on the database, so that the client can reach it", "depends_on with condition: service_healthy plus a healthcheck", "depends_on in its plain list form, naming the database"],ans:3,
 exp:`The plain list only waits for the container to start: the lab's client got Connection refused. service_healthy waited about 6.6 s and the first request succeeded.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'docker-d-01',title:`Every CI build reinstalls all dependencies`,
 symptom:`naive Dockerfile: rebuild after a one-line edit: 5.6 s, 1 cached step
cache-friendly Dockerfile: 0.3 s, 3 cached steps
the pipeline rebuilds the image on every commit`,
 file:`Dockerfile`,lang:`text`,code:`COPY . /app                 # look here: the code is copied before the dependencies are installed
RUN pip install fastapi==0.165.0 uvicorn==0.54.0`,
 opts:["Any code edit invalidates COPY . and every later layer","Docker's cache is broken, so builds can never be reused","pip is slow, so a faster installer would make all builds quick","The base image changes with every commit, which resets the cache"],ans:0,
 exp:`Order layers from least to most frequently changing: requirements.txt, install, then code.`},
{id:'docker-d-02',title:`The token is in the registry`,
 symptom:`docker history --no-trunc: ENV API_TOKEN=s3cr3t-token-123
the image was pushed to a registry that the whole company can read`,
 file:`Dockerfile`,lang:`text`,code:`ENV API_TOKEN=s3cr3t-token-123        # look here: a secret baked into a layer and the image metadata`,
 opts:["The registry leaked it, so the registry should be replaced","Image layers and metadata are readable by anyone who can pull","The token is only visible to people who can run the container","Docker hides ENV values after the build, so nothing was leaked"],ans:1,
 exp:`Treat a baked-in secret as compromised. Use runtime secrets and a clean build.`},
{id:'docker-d-03',title:`The API server runs as root`,
 symptom:`python:3.12-slim: id -u -> 0 (root)
the container needs to write only to /tmp and read its own code`,
 file:`Dockerfile`,lang:`text`,code:`FROM python:3.12-slim
COPY tasks_app.py .
CMD ["uvicorn", "tasks_app:app"]        # look here: no USER instruction`,
 opts:["Containers must run as root, so that they can bind to their ports","Root inside a container is harmless, so nothing needs to be changed","Add a non-root USER (the lab used uid 10001)","Running as root is only a problem on Windows hosts, not on Linux"],ans:2,
 exp:`A compromised root process has more ways to attack the kernel and mounted data. Use USER, --read-only, --cap-drop ALL and no-new-privileges.`},
{id:'docker-d-04',title:`Deployments hang for ten seconds, then the pods are killed`,
 symptom:`shell-form CMD: docker stop took 3.1 s (timeout 3 s) and exit code 137
exec-form CMD: 0.3 s, exit code 0, log "Application shutdown complete"
in-flight requests are cut off during rolling updates`,
 file:`Dockerfile`,lang:`text`,code:`CMD uvicorn tasks_app:app --host 0.0.0.0 --port 8000        # look here: shell form, /bin/sh is PID 1`,
 opts:["uvicorn cannot handle signals, so a different server is needed","SIGTERM is only sent on Windows, so Linux hosts need SIGKILL","The orchestrator's timeout is too short, so it should be raised to a minute","The shell is PID 1 and does not forward SIGTERM"],ans:3,
 exp:`With the exec form, uvicorn is PID 1, receives SIGTERM, finishes in-flight requests and exits 0.`},
{id:'docker-d-05',title:`The web container cannot reach the database`,
 symptom:`urllib.error.URLError: <urlopen error [Errno 111] Connection refused>
config: DATABASE_URL=postgres://localhost:5432/app; the database runs in another container`,
 file:`compose.yaml`,lang:`yaml`,code:`environment:
  DATABASE_URL: postgres://localhost:5432/app        # look here: localhost is the web container itself`,
 opts:["localhost means this container","Port 5432 is blocked by Docker, so another port must be used","The database image is incompatible with the web image, so rebuild","Containers cannot talk to each other unless both publish a port"],ans:0,
 exp:`Use db:5432 on a user-defined (Compose) network. Publish ports only for access from outside.`},
{id:'docker-d-06',title:`The uploads vanished after a redeploy`,
 symptom:`docker run --name a image sh -c 'echo precious > /data.txt'; docker rm a
a new container: cat: can't open '/data.txt': No such file or directory`,
 file:`compose.yaml`,lang:`yaml`,code:`services:
  app:
    image: my-app        # look here: no volume for /data`,
 opts:["The registry deleted the file when the new image was pulled","The writable layer belongs to the container","Docker deletes all files older than a day at midnight","The data should have been stored in the image at build time"],ans:1,
 exp:`State needs a volume (or an external database or object store). The container's own layer is disposable.`},
{id:'docker-d-07',title:`The worker disappears with exit code 137`,
 symptom:`docker inspect: OOMKilled=true ExitCode=137
the limit is --memory 64m; the job allocates about 300 MB; the application logs nothing`,
 file:`compose.yaml`,lang:`yaml`,code:`deploy:
  resources:
    limits: {memory: 64M}        # look here: far below the job's real peak`,
 opts:["The program has a bug that prints 137, which has to be removed","Exit code 137 means success, so no action is needed","The kernel killed it for passing the memory limit","The host is out of disk space, so the container is killed"],ans:2,
 exp:`SIGKILL leaves no application log. Measure real memory use, set the limit with headroom and alert on OOMKilled restarts.`},
{id:'docker-d-08',title:`"Name or service not known" between two containers`,
 symptom:`default bridge, name 'api': URLError: Name or service not known
user-defined network, name 'api': {"status":"ok","pid":1}`,
 file:`run.sh`,lang:`text`,code:`docker run -d --name api my-api
docker run --rm my-client curl http://api:8000/health        # look here: both on the default bridge`,
 opts:["The client image has no curl installed, so DNS cannot work","The api container must publish port 8000 before it can be resolved","Container names may only contain digits, so api is invalid","The default bridge has no name resolution; use a custom network"],ans:3,
 exp:`User-defined networks (and Compose projects) provide DNS for container and service names.`},
{id:'docker-d-09',title:`A 30 MB file ships in every image`,
 symptom:`build context: 31.47 MB without .dockerignore, 246 B with
image: 90 MB against 58 MB; the file is local test data`,
 file:`Dockerfile`,lang:`text`,code:`COPY . /app        # look here: everything in the folder, including junk/data.bin`,
 opts:["COPY . copies the whole context; add a .dockerignore","The base image is too large, so a smaller one is required","The file was compressed by Docker, so its size is reported twice","Large files are added to every image by the registry on upload"],ans:0,
 exp:`Keep the context small (and secrets such as .env out of it) with a .dockerignore.`},
{id:'docker-d-10',title:`The container is up but every request fails`,
 symptom:`docker ps: Up 7 seconds (unhealthy)
the process is running; the health command (test -f /tmp/ok) fails after the file was removed`,
 file:`Dockerfile`,lang:`text`,code:`# no HEALTHCHECK in the first version of the image        # look here: running was taken to mean working
CMD ["uvicorn", "tasks_app:app"]`,
 opts:["Docker will restart it, so nothing needs to be done about it","Running is not working: add a cheap healthcheck","The health command is at fault and should be removed from the image","Unhealthy is a display issue, since requests still succeed in this state"],ans:1,
 exp:`A process can be alive and useless. Docker reports health; Compose or an orchestrator restarts or removes it from rotation.`}
];
