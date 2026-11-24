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
