// Builds data-2-steps.js from the lab code and its recorded output (src/labs/docker).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'docker');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'run|images|sizes|limits|network|volumes|signals|health|compose|startup|security|debug';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const df = n => f('app/' + n, rd('app/' + n), 'text');
const steps = [
 { title: 'See what a container is from the inside and the outside',
   what: 'Start containers from small images on the lab\'s Colima VM and compare what the container reports with what the Mac reports: the kernel, the process list, PID 1 and the hostname, then look at an nginx container from the VM side with docker top and docker exec. Predict whether the kernel reported inside the container is Darwin or Linux.',
   files: [cmdf('run')],
   hood: 'The Mac reported Darwin 25.6.0 and a container on it reported Linux 6.8.0-117-generic: containers share the kernel of the Linux VM that Colima runs, they are not Macs or virtual machines of their own. Inside the container the shell was PID 1 with only its own processes visible and the hostname was the container id; from the VM side, docker top showed the nginx master and workers under other pids. The images on disk were python:3.12-slim 205 MB, nginx:alpine 103 MB and alpine:3.20 13.7 MB as shown by docker image ls.',
   run: { cmd: run('run') } },
 { title: 'Build the same app with two Dockerfiles and change one line of code',
   what: 'Build the lab\'s FastAPI app (tasks_app.py) once with a naive Dockerfile (copy everything, then install) and once with a cache-friendly one (requirements first, code last), then edit one line and rebuild each, counting cached steps and time. Run the cached image and read its layers. Predict which rebuild is fast.',
   files: [df('Dockerfile.naive'), df('Dockerfile.cached'), cmdf('images')],
   hood: 'Cold builds took 5.1 s and 4.3 s. After a one-line edit the naive image rebuilt in 4.7 s with only the base cached, because the edit invalidated COPY . /app and the install ran again; the cache-friendly image rebuilt in 0.3 s with 3 steps cached, only the final COPY running. docker history showed the pip layer at 28.1 MB and the base\'s package layer at 44.7 MB. The container answered GET /health through the published port with {"status":"ok","pid":1} and logged a normal uvicorn start.',
   run: { cmd: run('images') } },
 { title: 'Measure the build context, .dockerignore and image sizes',
   what: 'Put a 30 MB file next to the code, build with and without a .dockerignore, then compare the size of the naive, cache-friendly and multi-stage images against the base image. Predict the context size with and without the ignore file.',
   files: [f('app/.dockerignore', rd('app/.dockerignore'), 'text'), df('Dockerfile.multistage'), cmdf('sizes')],
   hood: 'Without the ignore file the context sent to the builder was 31.47 MB and the image was 90 MB; with it the context was 246 bytes and the image 58 MB, because COPY . /app had copied the 30 MB file. Against the 44 MB base (docker image inspect sizes; docker image ls shows larger disk-usage figures), the naive image was 58 MB, the cache-friendly 52 MB and the multi-stage 53 MB: the 7 MB gap was pip\'s download cache, and multi-stage gave no size win because this build leaves nothing behind.',
   run: { cmd: run('sizes') } },
 { title: 'Limit memory and CPU and watch what the kernel does',
   what: 'Run a process that allocates 300 MB under a 64 MB memory limit, inspect the container, then run the same fixed CPU job with no limit and with CPU limits of 0.5 and 0.25, and read the limits from the cgroup files inside a container. Predict the exit code of the memory test.',
   files: [cmdf('limits')],
   hood: 'The process was killed with exit code 137 (128 + SIGKILL) and docker inspect showed OOMKilled=true, with no message from the program. The same CPU job took 0.5 s with no limit, 1.1 s with --cpus 0.5 and 3.4 s with --cpus 0.25: CPU limits throttle, they do not shrink the work. Inside a container started with --memory 128m --cpus 1 the cgroup files read 134217728 and "100000 100000".',
   run: { cmd: run('limits') } },
 { title: 'Publish a port, then connect containers by name',
   what: 'Publish the app\'s port to the Mac and call it, then call it from another container by name on the default bridge and on a user-defined network, inspect the network, and try localhost from the second container. Predict which of the name lookups works.',
   files: [cmdf('network')],
   hood: 'With -p 18000:8000 a request from the Mac returned {"status":"ok","pid":1} and docker port listed the mapping. On the default bridge the name api failed with "Name or service not known"; on the user-defined network labnet the same request worked and docker network inspect showed subnet 172.18.0.0/16 with api at 172.18.0.2. A call to localhost:8000 from another container failed with Connection refused, because localhost there is that container itself.',
   run: { cmd: run('network') } },
 { title: 'Keep data with a volume and share a folder with a bind mount',
   what: 'Write a file in a container\'s own filesystem and look for it in a new container, then repeat with a named volume, then bind-mount a folder from the Mac and write a file from inside. Predict where each file ends up and who owns the bind-mounted one.',
   files: [cmdf('volumes')],
   hood: 'The file written to the container\'s own filesystem was gone in the next container ("No such file or directory"). The named volume still held "precious" in a third and fourth container and is managed by Docker in the VM. In the bind mount the container read the Mac\'s file, and a file written by a process running as uid 0 appeared on the Mac owned by the Mac user (uid 501).',
   run: { cmd: run('volumes') } },
 { title: 'Stop containers: PID 1, SIGTERM, the exec form and --init',
   what: 'Stop four containers with docker stop -t 3 (sleep as PID 1, sleep with --init, uvicorn started with an exec-form CMD and uvicorn started through a shell-form CMD), compare the times and exit codes, read the graceful shutdown log and look at the shell-form process tree. Predict which ones ignore SIGTERM.',
   files: [cmdf('signals')],
   hood: 'sleep as PID 1 ignored SIGTERM: docker stop took 3.1 s and the exit code was 137. With --init it took 0.1 s and the exit code was 143. uvicorn with the exec form took 0.3 s with exit code 0 and logged "Shutting down", "Application shutdown complete". uvicorn behind a shell-form CMD took 3.2 s with exit code 137: docker top showed /bin/sh -c uvicorn ... as the parent and uvicorn as its child.',
   run: { cmd: run('signals') } },
 { title: 'Add a healthcheck and a restart policy',
   what: 'Read the HEALTHCHECK baked into the multi-stage image and watch it become healthy, make a test container become unhealthy while it keeps running, and run a failing container with --restart on-failure:3. Predict what docker ps shows for the unhealthy container and how many times the failing one restarts.',
   files: [cmdf('health')],
   hood: 'The FastAPI image went from starting to healthy after about 3 s. The test container became healthy after 1 s and unhealthy at about 5 s while its status stayed "running". The container that exited with code 3 under --restart on-failure:3 had RestartCount=3 and ended exited, and its log showed "starting" four times.',
   run: { cmd: run('health') } },
 { title: 'Run an API and a proxy with Compose and scale the API',
   what: 'Describe an api service (built from the multi-stage Dockerfile) and an nginx proxy in one compose.yaml, start two api replicas, send 20 requests through the proxy and count which backend answered, read the logs and tear everything down. Predict how the requests are split.',
   files: [f('compose/compose.yaml', rd('compose/compose.yaml'), 'yaml'), f('compose/nginx.conf', rd('compose/nginx.conf'), 'text'), cmdf('compose')],
   hood: 'docker compose up --build --scale api=2 started two api containers, both reported healthy, and the proxy published port 18080. Of 20 requests through the proxy all 20 were answered, 11 by 172.18.0.2 and 9 by 172.18.0.3, because the name api resolves to one address per replica (the exact split varies). docker compose down -v removed the containers and the network, leaving none behind.',
   run: { cmd: run('compose') } },
 { title: 'Order startup with healthchecks and completion conditions',
   what: 'Start a client that calls a slow-starting backend twice: once with plain depends_on, and once with depends_on conditions (service_healthy for the backend and service_completed_successfully for a one-off init job). Predict whether the first request succeeds and how long up -d takes.',
   files: [f('compose/startup-healthy.yaml', rd('compose/startup-healthy.yaml'), 'yaml'), f('compose/backend.py', rd('compose/backend.py')), f('compose/client.py', rd('compose/client.py'))],
   hood: 'With depends_on: [backend] the client started 0.05 s after the backend (the backend was still "starting") and its first request failed with Connection refused. With service_healthy and service_completed_successfully, up -d took 6.8 s, the init job finished first, the backend reported healthy, and the client started 6.6 s after the backend and its first request succeeded. Compose waits for a container to be running, not ready, unless a healthcheck condition says otherwise. Timings vary a little between runs.',
   run: { cmd: run('startup') } },
 { title: 'Find a baked-in secret and harden the container',
   what: 'Build an image that sets a secret with ENV and read it back with docker history and docker image inspect, compare the user of the base image with the lab image, then try a read-only filesystem, dropped capabilities and no-new-privileges, ending with the service running under all of them. Predict which commands fail.',
   files: [cmdf('security')],
   hood: 'The ENV value API_TOKEN=s3cr3t-token-123 was visible in docker history --no-trunc and in docker image inspect. python:3.12-slim ran as uid=0(root) and the lab image as uid=10001(app). With --read-only, writing /file.txt failed with "Read-only file system" (a tmpfs made /tmp writable); with --cap-drop ALL, chown failed with "Operation not permitted" where default capabilities allowed it; the service still started with a non-root user, a read-only root filesystem, all capabilities dropped and no-new-privileges.',
   run: { cmd: run('security') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
