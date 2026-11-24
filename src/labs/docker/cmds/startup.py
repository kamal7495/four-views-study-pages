CD = os.path.join(HERE, "compose")
def trial(file, label, svcs):
    q("docker compose -p labs down -v --remove-orphans", cwd=CD)
    t = time.perf_counter()
    c, o, dt = q("docker compose -f %s -p labs up -d" % file, cwd=CD, timeout=300)
    print("== %s" % label)
    print("$ docker compose -f %s up -d   (returned after %.1f s, exit %d)" % (file, time.perf_counter() - t, c))
    for _ in range(40):
        c2, st, _ = q("docker inspect labs-client-1 --format '{{.State.Status}}'")
        if st.strip() == "exited": break
        time.sleep(1)
    sh("docker compose -f %s -p labs logs --no-color --no-log-prefix %s 2>&1 | grep -E 'client:|init:' | cut -c1-110" % (file, svcs), cwd=CD, shown="docker compose logs " + svcs)
    sh("docker inspect labs-backend-1 --format '{{.State.Health.Status}}' && docker inspect labs-client-1 labs-backend-1 --format '{{.Name}} started={{.State.StartedAt}}' | cut -c1-80")
    print()
trial("startup-list.yaml", "depends_on: [backend] only waits for the container to start", "client")
trial("startup-healthy.yaml", "depends_on with service_healthy and service_completed_successfully", "client init")
q("docker compose -p labs down -v --remove-orphans", cwd=CD)
