echo "== the kernel exposes itself as files under /proc =="
echo "kernel: $(uname -sr) | architecture $(uname -m) | CPUs: $(grep -c ^processor /proc/cpuinfo)"
echo "memory: $(awk '/MemTotal/{printf "%.1f GB total", $2/1048576}' /proc/meminfo), $(awk '/MemAvailable/{printf "%.1f GB available", $2/1048576}' /proc/meminfo)"
echo "load average (1, 5, 15 min): $(cut -d' ' -f1-3 /proc/loadavg)"
echo "== a process, from its own files =="
echo "this shell: PID $$, command $(cat /proc/$$/comm), state $(awk '/^State/{print $2,$3}' /proc/$$/status)"
echo "open files of this shell: $(ls /proc/$$/fd | wc -l) (0 stdin, 1 stdout, 2 stderr, and bash's own)"
echo "limits: open files soft $(ulimit -Sn), hard $(ulimit -Hn); max user processes $(ulimit -u)"
echo "environment of the shell has $(env | wc -l) variables; PATH starts with $(echo $PATH | cut -d: -f1-2)"
echo "== memory use of a process: resident and virtual =="
bash -c 'x=$(head -c 30000000 /dev/zero | tr "\0" "a"); grep -E "VmRSS|VmSize" /proc/$$/status | tr -s " \t" " "' 
echo "(a 30 MB string held in a shell variable raised the resident size accordingly)"
echo "== cgroup limits of this container =="
echo "memory.max: $(cat /sys/fs/cgroup/memory.max)   cpu.max: $(cat /sys/fs/cgroup/cpu.max)"
echo "== finding which process holds a port or a file, without ps or lsof =="
sleep 20 & P=$!; exec 9</etc/hostname
echo "sleep is PID $P; my fd 9 points to: $(readlink /proc/$$/fd/9)"; kill $P
echo "== a quick view of all processes, by hand =="
for d in /proc/[0-9]*; do printf '%s %s\n' "${d#/proc/}" "$(cat $d/comm)"; done | sort -n | head -5
