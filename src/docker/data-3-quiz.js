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
