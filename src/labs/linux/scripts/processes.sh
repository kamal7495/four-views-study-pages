echo "== PID 1 and the shell itself =="
echo "this shell is PID $$; PID 1 is: $(cat /proc/1/comm)"
echo "== start background jobs, get their pids =="
sleep 30 & P1=$!; sleep 30 & P2=$!
echo "started sleep jobs $P1 and $P2; jobs: $(jobs | wc -l)"
echo "state of $P1 from /proc: $(awk '/^State/{print $2, $3}' /proc/$P1/status), parent is this shell: $(awk '/^PPid/{print ($2==ENVIRON_PID)}' ENVIRON_PID=$$ /proc/$P1/status 2>/dev/null)"
echo "== signals: TERM can be handled, KILL cannot =="
kill -TERM $P1; wait $P1 2>/dev/null; echo "after SIGTERM exit status: $? (128 + 15)"
kill -KILL $P2; wait $P2 2>/dev/null; echo "after SIGKILL exit status: $? (128 + 9)"
echo "== a script that cleans up on SIGTERM =="
cat > /tmp/worker.sh <<'W'
#!/bin/bash
trap 'echo "worker: got TERM, cleaning up"; rm -f /tmp/worker.lock; exit 0' TERM
touch /tmp/worker.lock; echo "worker: running, lock exists: $(test -f /tmp/worker.lock && echo yes)"
while true; do sleep 1; done
W
chmod +x /tmp/worker.sh; /tmp/worker.sh & W=$!; sleep 1; kill -TERM $W; wait $W; echo "worker exit status $?, lock file left behind: $(test -f /tmp/worker.lock && echo yes || echo no)"
echo "== the same script without a trap =="
cat > /tmp/worker2.sh <<'W'
#!/bin/bash
touch /tmp/worker2.lock; while true; do sleep 1; done
W
chmod +x /tmp/worker2.sh; /tmp/worker2.sh & W=$!; sleep 1; kill -TERM $W; wait $W 2>/dev/null; echo "exit status $? and the lock file is left behind: $(test -f /tmp/worker2.lock && echo yes || echo no)"
echo "== exit codes =="
true; echo "true -> $?"; false; echo "false -> $?"; (exit 3); echo "(exit 3) -> $?"; nonexistent_command 2>/dev/null; echo "command not found -> $?"; ls /nonexistent 2>/dev/null; echo "ls of a missing path -> $?"
echo "== timeout runs a command for a limited time =="
timeout 1 sleep 5; echo "timeout 1 sleep 5 -> exit status $? (124 means timed out)"
echo "== wait for several jobs =="
for i in 1 2 3; do ( sleep 0.$i; exit $i ) & done; wait; echo "all done"
