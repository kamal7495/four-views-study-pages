q("docker rm -f lab-h1 lab-h2 lab-h3")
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
sh("docker logs lab-h3 2>&1 | head -5"); q("docker rm -f lab-h3")
