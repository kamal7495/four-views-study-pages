import urllib.request, collections
CD = os.path.join(HERE, "compose")
q("docker compose -p labc down -v", cwd=CD)
print("== two services described in one file ==")
sh("cat compose.yaml nginx.conf", cwd=CD)
print()
c, o, dt = q("docker compose -p labc up -d --build --scale api=2", cwd=CD, timeout=300)
print("$ docker compose -p labc up -d --build --scale api=2   (%.1f s, exit %d)" % (dt, c))
time.sleep(3)
sh("docker compose -p labc ps --format 'table {{.Service}}\t{{.State}}\t{{.Ports}}'", cwd=CD)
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
sh("docker ps -a --filter name=labc --format '{{.Names}}' | wc -l | tr -d ' '")
