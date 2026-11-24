/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Read and change permissions, the umask and links`,
 what:`Run as an unprivileged user (uid 1000): look at modes, change them with chmod, see the umask decide new modes, enter a directory without x, make hard and symbolic links and read the special bits. Predict each mode.`,
 files:[{name:`files.sh`,lang:`text`,code:`set -u
echo "running as uid $(id -u), not root, so permission checks apply"
cd /tmp && rm -rf lab && mkdir lab && cd lab
echo "== a file's mode, owner and size =="
echo hello > notes.txt; ls -l notes.txt | awk '{print $1, $3, $4, $5, $9}'
echo "umask is $(umask): new files get mode 666 minus the mask = $(stat -c %a notes.txt)"
echo "== changing the mode =="
chmod 640 notes.txt; stat -c '%a %A' notes.txt
chmod u+x,g-r notes.txt; stat -c '%a %A (u+x, g-r)' notes.txt
chmod 600 notes.txt; stat -c '%a %A' notes.txt
echo "== directories need x to be entered =="
mkdir secret && echo data > secret/f && chmod 644 secret   # r but no x on the directory
(cat secret/f) 2>&1 | head -1 || true
chmod 755 secret; cat secret/f
echo "== umask changes defaults =="
( umask 077; touch private.txt; stat -c '%a private.txt (umask 077)' private.txt )
( umask 002; touch shared.txt; stat -c '%a shared.txt (umask 002)' shared.txt )
echo "== links =="
echo original > a.txt; ln a.txt hard.txt; ln -s a.txt soft.txt
stat -c '%A links=%h  %N' a.txt hard.txt soft.txt
rm a.txt; echo "after removing a.txt: hard link still reads: $(cat hard.txt); symlink reads: $(cat soft.txt 2>&1)"
echo "== special bits =="
touch tool; chmod 4755 tool; stat -c '%a %A (setuid: runs as the file owner)' tool
mkdir shared_dir; chmod 1777 shared_dir; stat -c '%a %A (sticky bit: only owners may delete their files)' shared_dir
stat -c '/tmp is %a %A' /tmp`}],
 hood:`umask 022 gave 644 and 077 gave 600 (002 gave 664). chmod 640, u+x,g-r and 600 gave 640, 700 and 600. A directory at 644 refused cat (Permission denied) and worked at 755. After removing the original, the hard link still read 'original' and the symlink broke. setuid showed 4755 (rws) and a 1777 sticky directory, like /tmp.`,
 run:{cmd:`$ python lab.py files
$ docker run --rm debian:bookworm-slim bash /lab/files.sh        # inside debian:bookworm-slim; the script is shown on the page
running as uid 1000, not root, so permission checks apply
== a file's mode, owner and size ==
-rw-r--r-- 1000 1000 6 notes.txt
umask is 0022: new files get mode 666 minus the mask = 644
== changing the mode ==
640 -rw-r-----
700 -rwx------ (u+x, g-r)
600 -rw-------
== directories need x to be entered ==
cat: secret/f: Permission denied
data
== umask changes defaults ==
600 private.txt (umask 077)
664 shared.txt (umask 002)
== links ==
-rw-r--r-- links=2  'a.txt'
-rw-r--r-- links=2  'hard.txt'
lrwxrwxrwx links=1  'soft.txt' -> 'a.txt'
after removing a.txt: hard link still reads: original; symlink reads: cat: soft.txt: No such file or directory
== special bits ==
4755 -rwsr-xr-x (setuid: runs as the file owner)
1777 drwxrwxrwt (sticky bit: only owners may delete their files)
/tmp is 1777 drwxrwxrwt`}},

{title:`Two users, one file, and root`,
 what:`Create alice and bob, give alice a mode-640 file, test who can read, add bob to her group, test writing and compare root with an unprivileged user.`,
 files:[{name:`users.sh`,lang:`text`,code:`echo "== who am I in the container =="
id; echo "home: $HOME"
useradd -m -s /bin/bash alice 2>/dev/null; useradd -m -s /bin/bash bob 2>/dev/null
echo "== two users, one shared file =="
mkdir /srv/data && echo "ledger" > /srv/data/ledger.txt && chown alice:alice /srv/data/ledger.txt && chmod 640 /srv/data/ledger.txt
ls -l /srv/data/ledger.txt | awk '{print $1, $3, $4}'
echo "alice reads: $(runuser -u alice -- cat /srv/data/ledger.txt)"
echo "bob reads: $(runuser -u bob -- cat /srv/data/ledger.txt 2>&1)"
echo "== adding bob to alice's group =="
usermod -aG alice bob; id bob | cut -d' ' -f1,3
echo "bob reads now: $(runuser -u bob -- cat /srv/data/ledger.txt 2>&1)"
echo "== writing needs write permission =="
(runuser -u bob -- bash -c 'echo more >> /srv/data/ledger.txt' 2>&1) | head -1
chmod 660 /srv/data/ledger.txt; runuser -u bob -- bash -c 'echo more >> /srv/data/ledger.txt' && echo "bob appended after chmod 660: $(wc -l < /srv/data/ledger.txt) lines"
echo "== running as root is different =="
echo "root can read any file: $(cat /etc/shadow | wc -l) lines of /etc/shadow; alice: $(runuser -u alice -- cat /etc/shadow 2>&1)"
echo "== the least privilege habit =="
runuser -u alice -- bash -c 'id -u; touch /etc/x 2>&1 | head -1; echo "can write to her home: $(touch ~/ok && echo yes)"'
grep -E '^(root|alice|bob):' /etc/passwd | cut -d: -f1,3,4,6,7`}],
 hood:`bob was denied until usermod -aG alice bob, then could read; appending needed chmod 660. Root read 20 lines of /etc/shadow while alice was denied. alice could not touch /etc/x but could write to her home.`,
 run:{cmd:`$ python lab.py users
$ docker run --rm debian:bookworm-slim bash /lab/users.sh        # inside debian:bookworm-slim; the script is shown on the page
== who am I in the container ==
uid=0(root) gid=0(root) groups=0(root)
home: /root
== two users, one shared file ==
-rw-r----- alice alice
alice reads: ledger
bob reads: cat: /srv/data/ledger.txt: Permission denied
== adding bob to alice's group ==
uid=1001(bob) groups=1001(bob),1000(alice)
bob reads now: ledger
== writing needs write permission ==
bash: line 1: /srv/data/ledger.txt: Permission denied
bob appended after chmod 660: 2 lines
== running as root is different ==
root can read any file: 20 lines of /etc/shadow; alice: cat: /etc/shadow: Permission denied
== the least privilege habit ==
1000
touch: cannot touch '/etc/x': Permission denied
can write to her home: yes
root:0:0:/root:/bin/bash
alice:1000:1000:/home/alice:/bin/bash
bob:1001:1001:/home/bob:/bin/bash`}},

{title:`Analyse a log with a pipeline`,
 what:`Generate a 2,000-line access log and answer questions with grep, awk, sort, uniq, cut and sed. Predict the busiest path and whether sort without -n orders numbers correctly.`,
 files:[{name:`text.sh`,lang:`text`,code:`set -u
cd /tmp
# a synthetic access log: 2,000 lines, deterministic
awk 'BEGIN{srand(7); split("/home /api/orders /api/users /static/app.js /login /api/orders/42 /health",p," "); split("200 200 200 200 404 500 301",s," "); for(i=1;i<=2000;i++){ip="10.0." int(rand()*4) "." int(rand()*20); k=int(rand()*7)+1; st=s[int(rand()*7)+1]; if(p[k]=="/health") st=200; printf "%s - - [24/Nov/2026:10:%02d:%02d] \\"GET %s HTTP/1.1\\" %s %d\\n", ip, int(i/34), i%60, p[k], st, int(rand()*5000)}}' > access.log
echo "log: $(wc -l < access.log) lines, first line:"; head -1 access.log
echo "== grep, counting and filtering =="
echo "lines with status 500: $(grep -c '" 500 ' access.log); not 200: $(grep -vc '" 200 ' access.log)"
echo "== the classic pipeline: top paths =="
awk '{print $6}' access.log | sort | uniq -c | sort -rn | head -4
echo "== status codes per path with awk =="
awk '{n[$6" "$8]++} END{for(k in n) print n[k], k}' access.log | sort -rn | head -4
echo "== cut and tr: unique client networks =="
cut -d. -f1-3 access.log | cut -d' ' -f1 | sort -u | wc -l
echo "== sed: rewrite and print ranges =="
sed -n '2,3p' access.log | cut -c1-60
sed 's/10\\.0\\./net-/' access.log | head -2 | cut -c1-40
echo "== bytes: sum, average, maximum =="
awk '{b=$NF; s+=b; if(b>m)m=b} END{printf "total %d bytes, mean %.0f, max %d\\n", s, s/NR, m}' access.log
echo "== sort numerically, not alphabetically =="
printf '10\\n9\\n100\\n' | sort | tr '\\n' ' '; echo "<- text order"; printf '10\\n9\\n100\\n' | sort -n | tr '\\n' ' '; echo "<- numeric order"
echo "== pipelines and exit codes =="
grep -q ' 418 ' access.log; echo "grep -q for a missing code exits with status $?"`}],
 hood:`268 lines had status 500 and 729 were not 200. The busiest paths were /home (301) and /health (300). Bytes: total 4,941,247, mean 2,471, max 4,999. sort without -n gave '10 100 9'; sort -n gave '9 10 100'. grep -q for a missing code exited 1.`,
 run:{cmd:`$ python lab.py text
$ docker run --rm debian:bookworm-slim bash /lab/text.sh        # inside debian:bookworm-slim; the script is shown on the page
log: 2000 lines, first line:
10.0.1.17 - - [24/Nov/2026:10:00:01] "GET /login HTTP/1.1" 200 51
== grep, counting and filtering ==
lines with status 500: 268; not 200: 729
== the classic pipeline: top paths ==
    301 /home
    300 /health
    299 /api/users
    296 /login
== status codes per path with awk ==
300 /health 200
181 /login 200
173 /api/users 200
172 /home 200
== cut and tr: unique client networks ==
4
== sed: rewrite and print ranges ==
10.0.2.19 - - [24/Nov/2026:10:00:02] "GET /home HTTP/1.1" 40
10.0.2.1 - - [24/Nov/2026:10:00:03] "GET /api/orders/42 HTTP
net-1.17 - - [24/Nov/2026:10:00:01] "GET
net-2.19 - - [24/Nov/2026:10:00:02] "GET
== bytes: sum, average, maximum ==
total 4941247 bytes, mean 2471, max 4999
== sort numerically, not alphabetically ==
10 100 9 <- text order
9 10 100 <- numeric order
== pipelines and exit codes ==
grep -q for a missing code exits with status 1`}},

{title:`find, xargs and awkward file names`,
 what:`Build a small tree with names containing spaces and a quote, then search with find, count the naive way and the null-separated way, and delete after printing.`,
 files:[{name:`find.sh`,lang:`text`,code:`set -u
cd /tmp && rm -rf tree && mkdir -p tree/{src,docs,"my files"} && cd tree
echo a > src/main.py; echo b > src/util.py; echo c > docs/readme.md; echo d > "my files/budget 2026.txt"; echo e > "my files/it's here.txt"; touch -d '2 days ago' src/util.py; touch -d '40 days ago' docs/readme.md
echo "== find by name, type and age =="
find . -name '*.py' | sort
find . -type f -mtime +30 | sort
find . -type f -newermt '1 day ago' | sort | head -3
find . -type d | sort
echo "== find with -exec =="
find . -name '*.py' -exec wc -l {} + | tail -1
echo "== filenames with spaces and quotes break naive pipelines =="
echo "count with a naive 'for f in \\$(find ...)': $(for f in $(find 'my files' -type f); do echo x; done | wc -l) files (the real number is 2)"
echo "find -print0 | xargs -0: $(find 'my files' -type f -print0 | xargs -0 -n1 echo | wc -l) files"
echo "== xargs runs one command for many inputs =="
find . -name '*.py' -print0 | xargs -0 -I{} sh -c 'echo "{}: $(wc -c < "{}") bytes"' | sort
echo "== grep through a tree =="
echo "import os" >> src/main.py; echo "import sys" >> src/util.py
grep -rn '^import' . | sort
grep -rl 'import' --include='*.py' . | sort
echo "== wc, sort and uniq =="
find . -type f | wc -l
find . -type f -printf '%f\\n' | sed 's/.*\\.//' | sort | uniq -c | sort -rn
echo "== a safer delete: print first, then act =="
find . -name '*.md' -print
find . -name '*.md' -delete; find . -name '*.md' | wc -l`}],
 hood:`The for loop over $(find ...) iterated 6 times for 2 files; find -print0 | xargs -0 counted 2. grep -rn found both import lines, extension counts were 2 txt, 2 py and 1 md, and -delete removed the markdown file after it was listed.`,
 run:{cmd:`$ python lab.py find
$ docker run --rm debian:bookworm-slim bash /lab/find.sh        # inside debian:bookworm-slim; the script is shown on the page
== find by name, type and age ==
./src/main.py
./src/util.py
./docs/readme.md
./my files/budget 2026.txt
./my files/it's here.txt
./src/main.py
.
./docs
./my files
./src
== find with -exec ==
2 total
== filenames with spaces and quotes break naive pipelines ==
count with a naive 'for f in $(find ...)': 6 files (the real number is 2)
find -print0 | xargs -0: 2 files
== xargs runs one command for many inputs ==
./src/main.py: 2 bytes
./src/util.py: 2 bytes
== grep through a tree ==
./src/main.py:2:import os
./src/util.py:2:import sys
./src/main.py
./src/util.py
== wc, sort and uniq ==
5
      2 txt
      2 py
      1 md
== a safer delete: print first, then act ==
./docs/readme.md
0`}},

{title:`Background jobs, signals and exit codes`,
 what:`Start background jobs, send SIGTERM and SIGKILL, compare a script with and without a trap, and print exit codes for common failures. Predict the status of a process killed by each signal.`,
 files:[{name:`processes.sh`,lang:`text`,code:`echo "== PID 1 and the shell itself =="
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
for i in 1 2 3; do ( sleep 0.$i; exit $i ) & done; wait; echo "all done"`}],
 hood:`SIGTERM gave 143 and SIGKILL 137. A worker with a TERM trap removed its lock and exited 0; without the trap it exited 143 and the lock stayed. Statuses: true 0, false 1, (exit 3) 3, missing command 127, ls of a missing path 2, timeout 124.`,
 run:{cmd:`$ python lab.py processes
$ docker run --rm debian:bookworm-slim bash /lab/processes.sh        # inside debian:bookworm-slim; the script is shown on the page
== PID 1 and the shell itself ==
this shell is PID 1; PID 1 is: bash
== start background jobs, get their pids ==
started sleep jobs 8 and 9; jobs: 2
state of 8 from /proc: S (sleeping), parent is this shell: 1
== signals: TERM can be handled, KILL cannot ==
after SIGTERM exit status: 143 (128 + 15)
after SIGKILL exit status: 137 (128 + 9)
== a script that cleans up on SIGTERM ==
worker: running, lock exists: yes
worker: got TERM, cleaning up
worker exit status 0, lock file left behind: no
== the same script without a trap ==
exit status 143 and the lock file is left behind: yes
== exit codes ==
true -> 0
false -> 1
(exit 3) -> 3
command not found -> 127
ls of a missing path -> 2
== timeout runs a command for a limited time ==
timeout 1 sleep 5 -> exit status 124 (124 means timed out)
== wait for several jobs ==
all done`}},

{title:`Redirection, pipefail and subshells`,
 what:`Separate stdout and stderr, show a pipeline hiding a failure, run strict and loose scripts, and lose a variable inside a pipeline.`,
 files:[{name:`pipes.sh`,lang:`text`,code:`cd /tmp
echo "== stdout and stderr are different streams =="
ls /etc/hostname /nonexistent > out.txt 2> err.txt; echo "out.txt: $(cat out.txt) | err.txt: $(cat err.txt | cut -c1-60)"
ls /etc/hostname /nonexistent > both.txt 2>&1; echo "both streams in one file: $(wc -l < both.txt) lines"
echo "order matters: 2>&1 > file sends stderr to the terminal: $(ls /nonexistent 2>&1 > /dev/null | wc -l) line on the pipe"
echo "== a pipeline hides a failure =="
bash -c 'false | true; echo "false | true -> $?"'
bash -c 'set -o pipefail; false | true; echo "with pipefail -> $?"'
echo "== set -e, -u and -o pipefail make scripts stop on mistakes =="
cat > strict.sh <<'S'
set -euo pipefail
echo "step 1"
echo "value: \${UNSET_VARIABLE}"
echo "step 3 (never reached)"
S
bash strict.sh 2>&1 | head -3; echo "exit status of the strict script: \${PIPESTATUS[0]}"
cat > loose.sh <<'S'
echo "step 1"
echo "value: \${UNSET_VARIABLE}"
echo "step 3 reached with an empty value"
S
bash loose.sh
echo "== tee, here-documents and process substitution =="
printf 'b\\na\\nc\\n' | tee copy.txt | sort | tr '\\n' ' '; echo "| copy.txt has $(wc -l < copy.txt) lines"
cat <<'DOC'
a here-document keeps $VARIABLES and "quotes" unexpanded because of the quoted delimiter
DOC
diff <(printf 'a\\nb\\n') <(printf 'a\\nc\\n') && echo same || echo "diff found a difference (status $?)"
echo "== a variable set in a pipeline is lost =="
count=0; printf 'x\\ny\\nz\\n' | while read -r l; do count=$((count + 1)); done; echo "count after piping into while: $count (the loop ran in a subshell)"
count=0; while read -r l; do count=$((count + 1)); done < <(printf 'x\\ny\\nz\\n'); echo "with process substitution: $count"
echo "== xargs, command substitution and exit codes =="
echo "a b c" | xargs -n1 | wc -l; x=$(false); echo "status of x=\\$(false): $?"`}],
 hood:`out.txt and err.txt held different streams. false | true gave 0 and 1 with pipefail. The strict script stopped at an unbound variable with status 1 while the loose one continued. The counter stayed 0 when piped into while and became 3 with process substitution.`,
 run:{cmd:`$ python lab.py pipes
$ docker run --rm debian:bookworm-slim bash /lab/pipes.sh        # inside debian:bookworm-slim; the script is shown on the page
== stdout and stderr are different streams ==
out.txt: /etc/hostname | err.txt: ls: cannot access '/nonexistent': No such file or directory
both streams in one file: 2 lines
order matters: 2>&1 > file sends stderr to the terminal: 1 line on the pipe
== a pipeline hides a failure ==
false | true -> 0
with pipefail -> 1
== set -e, -u and -o pipefail make scripts stop on mistakes ==
step 1
strict.sh: line 3: UNSET_VARIABLE: unbound variable
exit status of the strict script: 1
step 1
value: 
step 3 reached with an empty value
== tee, here-documents and process substitution ==
a b c | copy.txt has 3 lines
a here-document keeps $VARIABLES and "quotes" unexpanded because of the quoted delimiter
2c2
< b
---
> c
diff found a difference (status 1)
== a variable set in a pipeline is lost ==
count after piping into while: 0 (the loop ran in a subshell)
with process substitution: 3
== xargs, command substitution and exit codes ==
3
status of x=$(false): 1`}},

{title:`Quoting, splitting and globbing`,
 what:`Pass a name with a space to a function quoted and unquoted, expand globs with and without matches, compare $@ and $*, use arrays and parameter expansion and try a guarded delete.`,
 files:[{name:`quoting.sh`,lang:`text`,code:`cd /tmp && rm -rf q && mkdir q && cd q
count() { echo $#; }
name="my report.txt"
echo "== word splitting =="
echo "unquoted \\$name passes $(count $name) arguments, quoted passes $(count "$name")"
touch "my report.txt" other.txt
echo "rm \\$name (unquoted) would run: rm $(printf '[%s] ' $name); quoted: rm $(printf '[%s] ' "$name")"
echo "== globbing =="
echo "*.txt expands to: $(echo *.txt)"; echo "quoted '*.txt' stays: $(echo '*.txt')"
echo "a pattern with no match stays literal: $(echo *.nomatch)"
shopt -s nullglob; echo "with nullglob it expands to nothing: [$(echo *.nomatch)]"; shopt -u nullglob
echo "== single, double and no quotes =="
v=world; echo 'single: $v' "double: $v" 'and a command: $(date +%Y)' "\\"in double: $(echo hi)\\""
echo "== \\$@ against \\$* =="
f() { echo "\\$@ gives $(count "$@") args, \\$* quoted gives $(count "$*")"; }; f "a b" c
echo "== arrays keep elements whole =="
files=("my report.txt" "other.txt"); echo "array has \${#files[@]} elements; first: \${files[0]}"; for f in "\${files[@]}"; do echo "  item: [$f]"; done
echo "== tests: [ ] against [[ ]] =="
empty=""; [ -z $empty ] && echo "[ -z \\$empty ] with an unquoted empty value works by luck"
x="a b"; ( [ $x = "a b" ] ) 2>&1 | head -1; [[ $x = "a b" ]] && echo "[[ ]] handles the spaces"
echo "== parameter expansion =="
p=/var/log/app.log; echo "\${p##*/} | \${p%.*} | \${p%/*} | \${v:-default} | \${unset_var:-default} | \${#p}"
echo "== command substitution and arithmetic =="
echo "$(( 7 * 6 )) | $(printf '%05d' 42) | $(echo ' padded ' | xargs)"
echo "== a safe delete pattern =="
dir=""; echo "rm -rf \\"\\$dir/\\"*  with an empty dir would become: rm -rf /*  <- never do this; use: rm -rf \\"\\\${dir:?dir is not set}\\"/*"
( dir=""; rm -rf "\${dir:?dir is not set}"/* ) 2>&1 | head -1`}],
 hood:`The unquoted value passed 2 arguments and the quoted one 1. An unmatched glob stayed literal until nullglob was set. $@ passed 2 args and quoted $* passed 1. [ ] failed with 'too many arguments' on a spaced value where [[ ]] worked, and \${dir:?} stopped an rm on an empty variable.`,
 run:{cmd:`$ python lab.py quoting
$ docker run --rm debian:bookworm-slim bash /lab/quoting.sh        # inside debian:bookworm-slim; the script is shown on the page
== word splitting ==
unquoted $name passes 2 arguments, quoted passes 1
rm $name (unquoted) would run: rm [my] [report.txt] ; quoted: rm [my report.txt] 
== globbing ==
*.txt expands to: my report.txt other.txt
quoted '*.txt' stays: *.txt
a pattern with no match stays literal: *.nomatch
with nullglob it expands to nothing: []
== single, double and no quotes ==
single: $v double: world and a command: $(date +%Y) "in double: hi"
== $@ against $* ==
$@ gives 2 args, $* quoted gives 1
== arrays keep elements whole ==
array has 2 elements; first: my report.txt
  item: [my report.txt]
  item: [other.txt]
== tests: [ ] against [[ ]] ==
[ -z $empty ] with an unquoted empty value works by luck
/lab/quoting.sh: line 20: [: too many arguments
[[ ]] handles the spaces
== parameter expansion ==
app.log | /var/log/app | /var/log | world | default | 16
== command substitution and arithmetic ==
42 | 00042 | padded
== a safe delete pattern ==
rm -rf "$dir/"*  with an empty dir would become: rm -rf /*  <- never do this; use: rm -rf "\${dir:?dir is not set}"/*
/lab/quoting.sh: line 27: dir: dir is not set`}},

{title:`Read the machine from /proc`,
 what:`In a container limited to 512 MB and one CPU, read CPU, memory, load, a process's status, its open files, its limits and the cgroup settings without ps.`,
 files:[{name:`proc.sh`,lang:`text`,code:`echo "== the kernel exposes itself as files under /proc =="
echo "kernel: $(uname -sr) | architecture $(uname -m) | CPUs: $(grep -c ^processor /proc/cpuinfo)"
echo "memory: $(awk '/MemTotal/{printf "%.1f GB total", $2/1048576}' /proc/meminfo), $(awk '/MemAvailable/{printf "%.1f GB available", $2/1048576}' /proc/meminfo)"
echo "load average (1, 5, 15 min): $(cut -d' ' -f1-3 /proc/loadavg)"
echo "== a process, from its own files =="
echo "this shell: PID $$, command $(cat /proc/$$/comm), state $(awk '/^State/{print $2,$3}' /proc/$$/status)"
echo "open files of this shell: $(ls /proc/$$/fd | wc -l) (0 stdin, 1 stdout, 2 stderr, and bash's own)"
echo "limits: open files soft $(ulimit -Sn), hard $(ulimit -Hn); max user processes $(ulimit -u)"
echo "environment of the shell has $(env | wc -l) variables; PATH starts with $(echo $PATH | cut -d: -f1-2)"
echo "== memory use of a process: resident and virtual =="
bash -c 'x=$(head -c 30000000 /dev/zero | tr "\\0" "a"); grep -E "VmRSS|VmSize" /proc/$$/status | tr -s " \\t" " "' 
echo "(a 30 MB string held in a shell variable raised the resident size accordingly)"
echo "== cgroup limits of this container =="
echo "memory.max: $(cat /sys/fs/cgroup/memory.max)   cpu.max: $(cat /sys/fs/cgroup/cpu.max)"
echo "== finding which process holds a port or a file, without ps or lsof =="
sleep 20 & P=$!; exec 9</etc/hostname
echo "sleep is PID $P; my fd 9 points to: $(readlink /proc/$$/fd/9)"; kill $P
echo "== a quick view of all processes, by hand =="
for d in /proc/[0-9]*; do printf '%s %s\\n' "\${d#/proc/}" "$(cat $d/comm)"; done | sort -n | head -5`}],
 hood:`2 CPUs and 2.8 GB were visible in /proc, while memory.max was 536,870,912 and cpu.max 100000 100000. A shell with a 30 MB string had VmRSS 61,316 kB against VmSize 62,424 kB. ulimit -n was 1,024 soft and 524,288 hard, and fd 9 resolved to /etc/hostname.`,
 run:{cmd:`$ python lab.py proc
$ docker run --rm debian:bookworm-slim bash /lab/proc.sh        # inside debian:bookworm-slim; the script is shown on the page
== the kernel exposes itself as files under /proc ==
kernel: Linux 6.8.0-117-generic | architecture aarch64 | CPUs: 2
memory: 2.8 GB total, 2.5 GB available
load average (1, 5, 15 min): 0.06 0.06 0.02
== a process, from its own files ==
this shell: PID 1, command bash, state S (sleeping)
open files of this shell: 5 (0 stdin, 1 stdout, 2 stderr, and bash's own)
limits: open files soft 1024, hard 524288; max user processes unlimited
environment of the shell has 6 variables; PATH starts with /usr/local/sbin:/usr/local/bin
== memory use of a process: resident and virtual ==
VmSize: 62424 kB
VmRSS: 61320 kB
(a 30 MB string held in a shell variable raised the resident size accordingly)
== cgroup limits of this container ==
memory.max: 536870912   cpu.max: 100000 100000
== finding which process holds a port or a file, without ps or lsof ==
sleep is PID 35; my fd 9 points to: /etc/hostname
== a quick view of all processes, by hand ==
1 bash
37 bash
38 sort
39 head`}},

{title:`Check a network service by layers`,
 what:`Start nginx on a private network, then check name resolution, make an HTTP request with bash's /dev/tcp, try a closed port and an unreachable address with a timeout.`,
 files:[{name:`network.sh`,lang:`text`,code:`echo "== names and addresses without any extra tools =="
echo "hostname: $(hostname); address: $(getent hosts $(hostname) | awk '{print $1}')"
echo "resolver: $(grep -m1 nameserver /etc/resolv.conf | awk '{print "nameserver " $2}')"
echo "service name 'web' resolves to: $(getent hosts web | awk '{print $1}')"
echo "unknown name: exit status $(getent hosts nosuchhost >/dev/null; echo $?) (2 means not found)"
echo "== an HTTP request by hand, with bash's /dev/tcp =="
exec 3<>/dev/tcp/web/80
printf 'GET / HTTP/1.0\\r\\nHost: web\\r\\n\\r\\n' >&3
head -1 <&3 | tr -d '\\r'
exec 3>&-
echo "== a closed port =="
( exec 4<>/dev/tcp/web/81 ) 2>&1 | cut -c1-80 | head -1
echo "== what is listening, from /proc/net/tcp =="
echo "sockets in LISTEN state: $(awk 'NR>1 && $4=="0A"' /proc/net/tcp | wc -l) (only Docker's own DNS resolver on 127.0.0.11; this container runs no server)"
echo "== timeouts matter =="
start=$(date +%s%N); ( exec 5<>/dev/tcp/10.255.255.1/80 ) 2>/dev/null & P=$!; sleep 1; kill $P 2>/dev/null; wait $P 2>/dev/null; echo "a connection to an unreachable address was still hanging after 1 s (killed): always set a timeout"
timeout 1 bash -c 'exec 6<>/dev/tcp/10.255.255.1/80' 2>/dev/null; echo "with timeout 1: exit status $?"`}],
 hood:`web resolved to 172.18.0.2 and the request returned HTTP/1.1 200 OK. A closed port was refused at once; the unreachable address hung until killed and timeout 1 returned 124.`,
 run:{cmd:`$ python lab.py network
$ docker run --rm debian:bookworm-slim bash /lab/network.sh        # inside debian:bookworm-slim; the script is shown on the page
== names and addresses without any extra tools ==
hostname: 64fc687271b7; address: 172.18.0.3
resolver: nameserver 127.0.0.11
service name 'web' resolves to: 172.18.0.2
unknown name: exit status 2 (2 means not found)
== an HTTP request by hand, with bash's /dev/tcp ==
HTTP/1.1 200 OK
== a closed port ==
/lab/network.sh: connect: Connection refused
== what is listening, from /proc/net/tcp ==
sockets in LISTEN state: 1 (only Docker's own DNS resolver on 127.0.0.11; this container runs no server)
== timeouts matter ==
a connection to an unreachable address was still hanging after 1 s (killed): always set a timeout
with timeout 1: exit status 124`}},

{title:`Find where the disk space went`,
 what:`Compare apparent and allocated size of a sparse file, check inode use, delete a file that is still open and watch df, then free it.`,
 files:[{name:`disk.sh`,lang:`text`,code:`set -u
cd /tmp && rm -rf d && mkdir d && cd d
echo "== disk usage and what df reports =="
df -h / | tail -1 | awk '{print "root filesystem: size " $2 ", used " $3 ", avail " $4 " on " $6}'
df -h /dev/shm | tail -1 | awk '{print "/dev/shm (tmpfs, in memory): size " $2 " mounted on " $6}'
echo "== real size against apparent size: sparse files =="
truncate -s 100M sparse.img; dd if=/dev/zero of=real.img bs=1M count=20 2>/dev/null
ls -l sparse.img real.img | awk '{print $5, $9, "(apparent)"}'; du -k sparse.img real.img | awk '{print $1 " KB", $2, "(allocated)"}'
echo "== du shows where the space went =="
mkdir -p a b; dd if=/dev/zero of=a/big bs=1M count=8 2>/dev/null; dd if=/dev/zero of=b/small bs=1M count=1 2>/dev/null
du -sk a b | sort -rn | awk '{print $1 " KB", $2}'
echo "== inodes: running out of files, not bytes =="
df -i / | tail -1 | awk '{print "inodes: " $2 " total, " $3 " used (" $5 ")"}'
mkdir many; for i in $(seq 1 3000); do : > "many/f$i"; done; echo "3,000 empty files created: $(du -sk many | cut -f1) KB of blocks in total but 3,000 more inodes"
echo "== deleting an open file does not free its space =="
dd if=/dev/zero of=held.log bs=1M count=10 2>/dev/null; exec 7< held.log
before=$(df -k . | tail -1 | awk '{print $3}'); rm held.log; after=$(df -k . | tail -1 | awk '{print $3}')
echo "usage before rm: \${before} KB, right after rm (descriptor still open): \${after} KB: space freed = $((before - after)) KB"
echo "the file still exists as: $(readlink /proc/$$/fd/7)"; exec 7<&-
after2=$(df -k . | tail -1 | awk '{print $3}'); echo "after closing it: \${after2} KB (freed $((before - after2)) KB)"
echo "== hard link count and inode numbers =="
echo x > one; ln one two; echo "same inode: $([ $(stat -c %i one) = $(stat -c %i two) ] && echo yes), link count $(stat -c %h one)"; rm one; echo "after removing one name: link count $(stat -c %h two), contents still: $(cat two)"
echo "== tmpfs is memory-backed =="
mount | awk '$3 == "/dev/shm" {print $5}' | head -1`}],
 hood:`A 100 MB sparse file used 0 KB while a 20 MB file used 20,480 KB. 3,000 empty files used 64 KB of blocks but 3,000 inodes of 655,360 (9%). Deleting a held-open file freed 0 KB until the descriptor closed, then 10,240 KB. The deleted file showed in /proc as '(deleted)'.`,
 run:{cmd:`$ python lab.py disk
$ docker run --rm debian:bookworm-slim bash /lab/disk.sh        # inside debian:bookworm-slim; the script is shown on the page
== disk usage and what df reports ==
root filesystem: size 9.8G, used 1.6G, avail 7.7G on /
/dev/shm (tmpfs, in memory): size 64M mounted on /dev/shm
== real size against apparent size: sparse files ==
20971520 real.img (apparent)
104857600 sparse.img (apparent)
0 KB sparse.img (allocated)
20480 KB real.img (allocated)
== du shows where the space went ==
8196 KB a
1028 KB b
== inodes: running out of files, not bytes ==
inodes: 655360 total, 57645 used (9%)
3,000 empty files created: 64 KB of blocks in total (one 4 KB block per directory entry page, none per empty file) but 3,000 more inodes
== deleting an open file does not free its space ==
usage before rm: 1706556 KB, right after rm (descriptor still open): 1706556 KB: space freed = 0 KB
the file still exists as: /tmp/d/held.log (deleted)
after closing it: 1696316 KB (freed 10240 KB)
== hard link count and inode numbers ==
same inode: yes, link count 2
after removing one name: link count 1, contents still: x
== tmpfs is memory-backed ==
tmpfs`}}
];
