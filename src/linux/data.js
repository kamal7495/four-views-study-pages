/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'files',short:'Files, modes, links',title:`Files, permission modes, umask and links`,
 body:[
  `Every file has an owner, a group and nine permission bits (read, write, execute for user, group and others). chmod changes them: 640 is rw- for the owner, r-- for the group, nothing for others, and u+x,g-r edits single bits. The umask removes bits from new files: with umask 022 a new file got mode 644 (666 minus the mask), with umask 077 it got 600 and with umask 002 it got 664. A directory needs the execute bit to be entered: running as a normal user (uid 1000) in the lab, cat secret/f failed with "Permission denied" while the directory was mode 644 and worked after chmod 755. Root bypasses these checks, which is why the lab runs this step as an ordinary user.`,
  `A hard link is another name for the same inode: after removing a.txt the hard link still read "original" (link count 2 became 1), while the symbolic link, which only stores a path, broke ("No such file or directory"). Special bits matter for security: setuid (4755, shown as rws) runs a program as the file's owner, and the sticky bit on a shared directory (1777, as /tmp has) lets only an owner delete their own files.`],
 analogy:`Permissions are the locks on a building: the doors (execute on directories), the rooms (read and write on files) and the master key (root) that opens every lock without asking.`,
 codes:[
  {file:'Instead of: opening everything up',lang:'text',code:`chmod 777 app/ -R        # anyone may read, change and run everything`},
  {file:'Try: the least access that works',lang:'text',code:`chmod 750 app/ && chmod 640 app/config.ini        # owner and group only; no execute on data files
umask 027                                         # new files: 640, new directories: 750`}],
 say:`Modes are owner, group and others bits, directories need x to be entered, umask trims new files, hard links share an inode and symlinks hold a path.`},

{id:'users',short:'Users, groups',title:`Users, groups and the least-privilege habit`,
 body:[
  `Linux decides access from the user id, the group ids and the file's mode. In the lab a file owned by alice with mode 640 was readable by alice and refused to bob ("Permission denied"); adding bob to alice's group made it readable for him, and writing needed the group write bit as well (chmod 660). Group changes apply to new sessions, so check with id. Root (uid 0) can read /etc/shadow (20 lines in the container) while alice got "Permission denied": everything root does is unchecked.`,
  `Run services and scripts as a dedicated unprivileged user: alice could not write to /etc but could write to her own home. Use sudo or runuser for the one command that needs privilege rather than a root shell, give service accounts no login shell, and avoid setting broad permissions to "make it work": find which user the process runs as (id, ps, the service definition) and grant exactly what it needs.`],
 analogy:`Like staff badges: each person opens only the doors their role needs, and the master key stays in a safe, not in every pocket.`,
 codes:[
  {file:'Instead of: running the service as root',lang:'text',code:`./app        # started from a root shell: a bug can overwrite /etc`},
  {file:'Try: a dedicated user and a minimal grant',lang:'text',code:`useradd --system --no-create-home --shell /usr/sbin/nologin appsvc
chown -R appsvc:appsvc /srv/app/data && runuser -u appsvc -- ./app`}],
 say:`Access comes from uid, gids and the mode, so I run services as dedicated unprivileged users and grant exactly the group or permission needed.`},

{id:'text',short:'Text pipelines',title:`Text pipelines: grep, awk, sort, uniq, cut and sed`,
 body:[
  `Small tools that read standard input and write standard output compose into pipelines. On a 2,000-line access log the lab counted status 500 lines with grep -c (268) and non-200 lines with grep -vc (729), found the busiest paths with awk '{print $6}' | sort | uniq -c | sort -rn (301 for /home, 300 for /health), counted status per path with an awk associative array, summed bytes (total 4,941,247, mean 2,471, max 4,999) and rewrote text with sed. The first field numbers decide everything: an off-by-one column was the usual bug while building this log pipeline.`,
  `Know the traps: sort without -n orders text ("10 100 9" against "9 10 100" numerically), uniq only collapses adjacent lines so sort comes first, cut needs a single-character delimiter, and regular expressions differ between BRE and ERE. Check the first lines of each stage, keep an eye on the exit status (grep -q returned 1 for a missing code), and move to a real language when the pipeline needs state or error handling.`],
 analogy:`Like an assembly line: each station does one small thing to whatever arrives, and you can inspect the belt between any two stations.`,
 codes:[
  {file:'Instead of: counting by eye or in a spreadsheet',lang:'text',code:`open access.log ... scroll ... count the 500s by hand`},
  {file:'Try: a pipeline you can rerun and extend',lang:'text',code:`awk '{print $6}' access.log | sort | uniq -c | sort -rn | head -5
awk '$8 == 500 {n[$6]++} END {for (p in n) print n[p], p}' access.log | sort -rn`}],
 say:`I compose small tools through pipes, check each stage's output, sort before uniq and sort -n for numbers, and switch to a script when the logic needs state.`},

{id:'find',short:'find, xargs',title:`find, xargs and file names with spaces`,
 body:[
  `find walks a tree and tests each entry by name, type, age and size; -exec runs a command on matches and -delete removes them. File names can contain spaces, quotes and newlines, and naive loops break on them: for f in $(find ...) over two files named "budget 2026.txt" and "it's here.txt" iterated 6 times instead of 2, while find -print0 | xargs -0 handled exactly 2. Print first, then act: the lab listed the markdown files before deleting them.`,
  `grep -rn searches a tree (here it found both import lines and, with --include='*.py', only the Python files) and find -printf can summarise (extensions counted 2 txt, 2 py, 1 md). Combine find with xargs -P to run commands in parallel, quote everything, and test destructive commands with -print or echo first.`],
 analogy:`find is a search party for a building: you give it a description (name, age, type) and it brings you the list; xargs is the crew that does the same job on every item.`,
 codes:[
  {file:'Instead of: a loop over unquoted command output',lang:'text',code:`for f in $(find . -name "*.txt"); do rm $f; done        # splits "my files/budget 2026.txt"`},
  {file:'Try: null-separated names',lang:'text',code:`find . -name "*.txt" -print0 | xargs -0 -n1 echo       # look first
find . -name "*.txt" -mtime +30 -delete                # then act`}],
 say:`I use find with -print0 and xargs -0 so unusual file names cannot break the pipeline, and I list matches before deleting.`},

{id:'processes',short:'Processes',title:`Processes: jobs, pids, states and exit codes`,
 body:[
  `Every process has a pid, a parent and a state, visible under /proc even without ps: the lab's background sleep showed State S (sleeping) and PPid 1. $! holds the pid of the last background job, wait collects it and its exit status, and jobs lists them. Exit status tells what happened: 0 success, 1 a general failure, 2 misuse (ls of a missing path), 127 command not found, 124 from timeout, and 128+n when a signal killed the process (143 for SIGTERM, 137 for SIGKILL).`,
  `timeout bounds a command (timeout 1 sleep 5 returned 124); wait with several background jobs lets a script fan out and join; and subshells (parentheses) isolate changes to directories and variables. Remember that the first process in a container is PID 1, which gets no default signal handling: see the Docker page. Prefer systemd or a supervisor for long-running services, not a backgrounded shell job.`],
 analogy:`Like jobs on a work board: each has a number, an owner, a status and a result code when it finishes, and the coordinator waits for the ones it started.`,
 codes:[
  {file:'Instead of: fire and forget',lang:'text',code:`./job.sh &        # nobody checks whether it finished or failed`},
  {file:'Try: keep the pid, wait, and read the status',lang:'text',code:`./job.sh & pid=$!
wait "$pid"; status=$?; [ $status -eq 0 ] || echo "job failed with $status"`}],
 say:`Processes have pids, parents and states, exit status tells the outcome (128+n for signals), and I wait on what I start and bound it with timeout.`},

{id:'signals',short:'Signals, traps',title:`Signals and trap: stopping things cleanly`,
 body:[
  `kill sends a signal, not necessarily a kill. SIGTERM asks politely and can be handled; SIGKILL cannot be caught or ignored. The lab's sleep exited 143 after SIGTERM (128 + 15) and 137 after SIGKILL (128 + 9). A script with trap 'cleanup; exit 0' TERM removed its lock file and exited 0 when terminated; the same script without a trap died with 143 and left its lock file behind. A process killed by SIGKILL gets no chance to clean up at all, so design locks that can be recovered (a pid inside, a timestamp, flock).`,
  `SIGINT is Ctrl-C, SIGHUP means the terminal went away, and SIGSTOP and SIGCONT pause and resume. Write long-running scripts to handle TERM and INT, release resources, and use timeouts that escalate (TERM, wait, then KILL). Services should handle SIGTERM themselves, which is also what container runtimes and orchestrators send first.`],
 analogy:`SIGTERM is a manager saying "please finish up and leave"; SIGKILL is cutting the power.`,
 codes:[
  {file:'Instead of: a script that leaves its lock file',lang:'text',code:`touch /tmp/job.lock; run_job        # killed with TERM: the lock stays forever`},
  {file:'Try: trap and clean up',lang:'text',code:`trap 'rm -f /tmp/job.lock; exit 0' TERM INT
touch /tmp/job.lock; run_job`}],
 say:`SIGTERM can be handled and SIGKILL cannot, so I trap TERM and INT to clean up and design locks that survive a hard kill.`},

{id:'pipes',short:'Streams, status',title:`Streams, redirection, pipelines and strict mode`,
 body:[
  `Programs have standard input (0), output (1) and error (2). > redirects stdout and 2> stderr: ls of one real and one missing path wrote /etc/hostname to out.txt and the error to err.txt, and 2>&1 merged them (order matters: 2>&1 > file sends the error to the pipe, not the file). A pipeline's status is the last command's, so false | true returned 0; set -o pipefail made it return 1. set -euo pipefail stops a script on the first error, on an unset variable and on a failure inside a pipe: the strict script stopped at an unbound variable with status 1, while the loose version carried on with an empty value.`,
  `A subtle trap: a variable set inside a pipeline is lost, because each side runs in a subshell (count stayed 0 after piping into while read, and 3 with process substitution < <(...)). Use tee to copy a stream, here-documents for inline input, diff <(...) to compare outputs, and remember that command substitution drops the status unless you check it.`],
 analogy:`Like water pipes with a separate drain: normal flow and waste go to different places unless you deliberately join them.`,
 codes:[
  {file:'Instead of: a script that keeps going after a failure',lang:'text',code:`#!/bin/bash
cd /deploy/app
rm -rf build/*        # runs even if the cd failed`},
  {file:'Try: strict mode',lang:'text',code:`#!/bin/bash
set -euo pipefail
cd /deploy/app || exit 1
rm -rf build/*`}],
 say:`I keep stdout and stderr apart, use set -euo pipefail so failures stop a script, and remember that pipelines run in subshells.`},

{id:'quoting',short:'Quoting, expansion',title:`Quoting, word splitting and globbing`,
 body:[
  `The shell expands variables and patterns before it runs a command, and unquoted expansions are split on whitespace. The unquoted $name with value "my report.txt" passed 2 arguments and the quoted "$name" passed 1, so rm $name would try to delete files called my and report.txt. A pattern that matches nothing stays literal (*.nomatch) unless nullglob is set. Single quotes stop all expansion, double quotes allow $ and command substitution, and "$@" keeps arguments whole where "$*" joins them (2 against 1 in the lab).`,
  `Always quote variable expansions, use arrays for lists of names (the array kept "my report.txt" whole), prefer [[ ]] over [ ] for tests (an unquoted empty variable made [ ] fail with "unary operator expected"), and use parameter expansion for paths: \${p##*/} gave app.log and \${p%.*} gave /var/log/app. Guard dangerous deletes with \${dir:?message}, which stops the script when the variable is empty instead of running rm -rf /*.`],
 analogy:`Quotes are the wrapping on a parcel: without them the courier opens the box and delivers each item to a different address.`,
 codes:[
  {file:'Instead of: unquoted variables',lang:'text',code:`rm -rf $dir/*        # empty $dir becomes rm -rf /*
for f in $files; do ...`},
  {file:'Try: quote, use arrays and a guard',lang:'text',code:`rm -rf "\${dir:?dir is not set}"/*
files=("my report.txt" other.txt); for f in "\${files[@]}"; do ...; done`}],
 say:`I quote every expansion, use arrays for lists, prefer [[ ]] for tests and guard deletes with \${var:?}.`},

{id:'proc',short:'/proc, resources',title:`/proc, resource limits and looking inside a process`,
 body:[
  `The kernel exposes its state as files. /proc/meminfo, /proc/cpuinfo and /proc/loadavg gave the lab's container 2 CPUs, 2.8 GB of memory (2.5 GB available) and load averages near 0.08; /proc/<pid>/status shows a process's state, parent and memory (a shell holding a 30 MB string had VmRSS 61,316 kB against VmSize 62,424 kB), and /proc/<pid>/fd lists its open files (readlink showed fd 9 pointing at /etc/hostname). Limits come from ulimit (1,024 open files soft, 524,288 hard) and from cgroups in a container (memory.max was 536,870,912 for 512m and cpu.max 100000 100000 for one CPU).`,
  `Knowing these files lets you debug without extra tools, which matters in a minimal container with no ps or lsof. Resident memory (RSS) is what is actually in RAM; virtual size includes reserved address space. High load with idle CPU usually means waiting on disk or locks; a process near its open-file limit fails with "Too many open files". Raise limits deliberately, and fix leaks instead of only raising them.`],
 analogy:`/proc is the building's control panel: every dial the kernel keeps about itself is there to read, with no special instrument needed.`,
 codes:[
  {file:'Instead of: guessing that the machine is "slow"',lang:'text',code:`"the server feels slow, let's add RAM"`},
  {file:'Try: read the numbers',lang:'text',code:`cat /proc/loadavg; grep -E "MemTotal|MemAvailable" /proc/meminfo
grep -E "VmRSS|State" /proc/$pid/status; ls /proc/$pid/fd | wc -l; ulimit -n`}],
 say:`I read /proc and cgroup files for memory, load, open files and limits, and I tell resident from virtual memory before changing anything.`},

{id:'network',short:'Network by hand',title:`Networking basics you can check with the shell`,
 body:[
  `A name resolves through the resolver (here Docker's embedded DNS at 127.0.0.11), getent hosts shows what the system will actually use, and an unknown name returns status 2. In the lab the service alias web resolved to 172.18.0.2, and bash's built-in /dev/tcp opened a TCP connection with no curl installed: sending GET / HTTP/1.0 got "HTTP/1.1 200 OK" from nginx. A closed port gave "Connection refused" immediately, which is a different failure from a timeout.`,
  `A connection to an unreachable address hangs until a timeout: always set one (timeout 1 returned status 124). Check the layers in order: name resolution, routing and reachability, whether anything listens (/proc/net/tcp has the sockets in state 0A), then the application protocol. Firewalls, DNS caches and proxies each add their own failure modes, so isolate one layer at a time.`],
 analogy:`Like a phone call: look up the number (DNS), dial (connect), find out whether someone picks up (listening), then talk (protocol); each step fails in its own way.`,
 codes:[
  {file:'Instead of: waiting on a connection forever',lang:'text',code:`exec 3<>/dev/tcp/10.255.255.1/80        # hangs until the kernel gives up`},
  {file:'Try: a timeout, and a layered check',lang:'text',code:`getent hosts web && timeout 2 bash -c 'exec 3<>/dev/tcp/web/80' && echo reachable
printf 'GET / HTTP/1.0\\r\\n\\r\\n' >&3; head -1 <&3`}],
 say:`I debug networking by layer (name, reachability, listener, protocol), tell refused from timed out, and always set a timeout.`},

{id:'disk',short:'Disk, inodes',title:`Disks, inodes and why df and du disagree`,
 body:[
  `df reports filesystem usage and du walks directories. Files are inodes plus data blocks, so there are two ways to run out: bytes and inodes. A sparse file looks big but uses nothing: the lab's 100 MB sparse.img had 0 KB allocated while a 20 MB file written with dd used 20,480 KB. Creating 3,000 empty files used 64 KB of blocks and 3,000 more inodes (the filesystem had 655,360, 9% used). tmpfs filesystems such as /dev/shm live in memory.`,
  `The classic puzzle is a full disk with nothing big to delete: removing a file that a process still holds open frees nothing until the descriptor is closed. The lab deleted a 10 MB file held open: df usage did not change (freed 0 KB), the file still existed as "/tmp/d/held.log (deleted)" under /proc, and after closing it 10,240 KB came back. Hard links work the same way: the data lives until the last name and the last open handle are gone.`],
 analogy:`A file name is a label on a locker; deleting the label does not empty the locker while somebody still has the key in hand.`,
 codes:[
  {file:'Instead of: deleting and assuming the space returned',lang:'text',code:`rm /var/log/app.log        # app still writes to the deleted file; df shows no change`},
  {file:'Try: truncate in place, or restart the holder',lang:'text',code:`: > /var/log/app.log          # empties the file the process holds
ls -l /proc/<pid>/fd | grep deleted        # who is holding deleted files`}],
 say:`Disks run out of bytes and inodes, sparse files differ from allocated size, and deleting an open file frees nothing until its handle closes.`},

{id:'scripts',short:'Script hygiene',title:`Writing scripts that survive: PATH, locks and idempotence`,
 body:[
  `Scripts run in other people's environments. PATH decides which tool runs: with bin1 before bin2 the command tool printed "old" and with the order swapped it printed "new", and command -v tells you which one wins. Use absolute paths for critical commands in cron or services, set the variables you need, and never assume the working directory (cd with || exit). Make scripts idempotent (safe to run twice), use mktemp for temporary files, and prefer a lock (flock) that disappears with the process over a lock file that survives a crash.`,
  `Know when to stop: shell is excellent for glue and short pipelines, and a poor choice for data structures, error handling and anything long. Run shellcheck, use set -euo pipefail, give usage messages, and move to Python (see the Python page) when a script needs real logic. Test destructive scripts on a copy, log what they do and keep them in version control like any other code.`],
 analogy:`A script is a recipe in someone else's kitchen: it must say which tools it uses and leave the kitchen as it found it.`,
 codes:[
  {file:'Instead of: assuming the environment',lang:'text',code:`#!/bin/bash
cd backups; tar czf out.tgz data; mv out.tgz /srv        # which tar? which directory?`},
  {file:'Try: explicit, strict and lockable',lang:'text',code:`#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")" || exit 1
exec 9>/var/lock/backup.lock; flock -n 9 || { echo "already running"; exit 1; }
/usr/bin/tar czf "$(mktemp)" data`}],
 say:`I write scripts with strict mode, explicit paths, safe temporary files and locks, and I switch to a real language when the logic outgrows the shell.`}
];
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
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'linux-q-01',short:`Directory access`,q:`A directory has mode 644 and holds a readable file. A normal user runs cat dir/file. What happens?`,
 opts:["It prints the file, since the file itself is readable by the user","It prints nothing but succeeds, since read lets the user list names","Permission denied: entering a directory needs the x bit","It works only for the owner, because 644 means owner-only access"],ans:2,
 exp:`Reading a file inside needs x on every directory in the path. In the lab, cat secret/f failed with Permission denied at 644 and worked after chmod 755.`},
{id:'linux-q-02',short:`umask`,q:`With umask 077, what mode does a newly created ordinary file get?`,
 opts:["600, since the umask removes group and other bits from 666","777, since the mask is added to the default file permission bits","077, because the umask value is used directly as the mode","644, because the umask applies only to new directories created"],ans:0,
 exp:`The umask is subtracted from 666 for files (777 for directories): 022 gave 644 and 077 gave 600 in the lab.`},
{id:'linux-q-03',short:`Hard and soft links`,q:`A file has a hard link and a symbolic link. The original name is removed. What does each link do?`,
 opts:["Both links still read the data, since the content is not deleted","Both links break, since they depend on the original file name","The symlink still works and the hard link points at nothing now","The hard link still reads the data; the symlink is broken"],ans:3,
 exp:`A hard link is another name for the inode, so data lives on (link count 2 to 1). A symlink stores a path and breaks.`},
{id:'linux-q-04',short:`Groups`,q:`bob cannot read a file owned by alice with mode 640. What is the least-privilege fix?`,
 opts:["Make the file mode 644 so that every user on the host can read it","Add bob to the file's group (or share via a dedicated group)","Run bob's commands as root so that permissions are not checked","Change the file's owner to bob and keep the same mode as before"],ans:1,
 exp:`In the lab, usermod -aG alice bob made the file readable (new sessions only). Broadening to everyone or using root gives far more access than needed.`},
{id:'linux-q-05',short:`Exit codes`,q:`A process was killed by SIGKILL. What exit status does the shell report?`,
 opts:["9, the number of the signal that killed the process","137, which is 128 plus signal 9","1, the general status for any failed command run in a shell","0, since the kernel stopped it cleanly instead of failing"],ans:1,
 exp:`A process killed by signal n reports 128+n: 137 for SIGKILL and 143 for SIGTERM, as recorded in the lab.`},
{id:'linux-q-06',short:`Signals`,q:`Which signal can a script handle with trap to clean up before exiting?`,
 opts:["SIGKILL, because it is the signal meant for graceful cleanup","Both SIGKILL and SIGSTOP, since trap can intercept every signal","None, since shell scripts never see signals sent to them","SIGTERM, which a script can catch; SIGKILL cannot be caught"],ans:3,
 exp:`SIGTERM and SIGINT can be trapped. SIGKILL and SIGSTOP cannot, so a lock file left by a killed process must be recoverable.`},
{id:'linux-q-07',short:`Pipelines`,q:`In bash without pipefail, what is the status of false | true?`,
 opts:["0, the status of the last command in the pipeline","1, since the first command failed in the middle of the pipe","127, since the pipeline had a command that could not be found","It is undefined, since both commands run at the same time"],ans:0,
 exp:`A pipeline reports its last command's status, hiding earlier failures. set -o pipefail made it 1 in the lab.`},
{id:'linux-q-08',short:`Strict mode`,q:`What does set -u add to a script?`,
 opts:["It makes every command's output unbuffered as it is printed","It unsets all environment variables before the script starts","It stops the script when an unset variable is expanded","It makes the script ignore errors from commands that fail"],ans:2,
 exp:`With set -u, \${UNSET_VARIABLE} stopped the strict script with status 1, where the loose script continued with an empty value.`},
{id:'linux-q-09',short:`Subshell`,q:`A counter is incremented inside while read ... done fed by printf | while. After the loop the counter is 0. Why?`,
 opts:["The read command resets variables each time it is called by bash","The counter must be declared with export before the loop runs","printf removes the variable because it writes to the same stream","The pipeline ran the loop in a subshell with its own variables"],ans:3,
 exp:`Each side of a pipe is a subshell. Using done < <(printf ...) kept the loop in the current shell (3 against 0 in the lab).`},
{id:'linux-q-10',short:`Quoting`,q:`name='my report.txt'. How many arguments does rm $name pass?`,
 opts:["One, because the variable holds one file name with a space in it","Two (my and report.txt), because of word splitting","Zero, because the shell refuses to expand a variable with a space","Three, because the shell splits on the dot as well as the space"],ans:1,
 exp:`Unquoted expansions are split on whitespace: the lab showed 2 arguments unquoted and 1 quoted.`},
{id:'linux-q-11',short:`Glob with no match`,q:`What does echo *.nomatch print in bash when nothing matches, with default options?`,
 opts:["The literal *.nomatch, since no match leaves it unchanged","An empty line, since an unmatched pattern expands to nothing at all","An error message, since bash checks each pattern against the files","The names of all files in the directory, since no filter applies"],ans:0,
 exp:`Without nullglob an unmatched pattern is passed unchanged, which is a classic source of surprises.`},
{id:'linux-q-12',short:`Safe delete`,q:`Which form protects rm -rf "$dir"/* against an empty $dir?`,
 opts:["rm -rf $dir/* without quotes, since the shell then skips empty names","rm -rf \"$dir/\"* with the star outside the quotes of the variable","rm -rf \"${dir:?dir is not set}\"/*, which stops when it is empty","rm -rf ${dir}/* with braces, because braces reject empty values"],ans:2,
 exp:`\${var:?message} aborts the command when the variable is empty or unset. An empty $dir would otherwise become rm -rf /*.`},
{id:'linux-q-13',short:`find and spaces`,q:`What makes a find | xargs pipeline safe for names with spaces and quotes?`,
 opts:["Wrapping the whole command substitution in double quotes always","find -print0 piped to xargs -0, which separate names by NUL","Using for f in $(find ...) because the shell then splits properly","Piping through sort first so that the awkward names are grouped"],ans:1,
 exp:`Names can contain anything except NUL and slash. The for-loop version counted 6 files for 2 real ones; -print0 | xargs -0 counted 2.`},
{id:'linux-q-14',short:`sort and uniq`,q:`Why does a top-N pipeline sort before uniq -c?`,
 opts:["uniq needs the lines to be in numeric order to count them","sort removes duplicates itself, so uniq would find none left","uniq cannot read from a pipe unless its input is sorted first","uniq only collapses adjacent identical lines"],ans:3,
 exp:`uniq compares neighbouring lines only, so equal lines must be adjacent. sort | uniq -c | sort -rn was the lab's pipeline.`},
{id:'linux-q-15',short:`Open deleted file`,q:`After rm of a 10 MB log that a process still has open, df shows no change. Why?`,
 opts:["df reports cached values that refresh once an hour on most hosts","rm moves the file to a hidden trash directory on the same disk","The data stays allocated until the last open handle closes","The file system needs a reboot to apply deletions of large files"],ans:2,
 exp:`The directory entry was removed but the inode and blocks remain while a descriptor is open: 0 KB freed, then 10,240 KB after closing.`},
{id:'linux-q-16',short:`Inodes`,q:`A disk reports free space, but creating files fails with 'No space left'. What should you check?`,
 opts:["df -i, because the filesystem may be out of inodes","Only du, since it shows how large each directory has grown","The umask, since it limits how many files can be created","The sticky bit, since it blocks creating files in shared places"],ans:0,
 exp:`Each file needs an inode as well as blocks. df -i shows the inode count (655,360 in the lab filesystem, 9% used).`},
{id:'linux-q-17',short:`Resident memory`,q:`What does VmRSS in /proc/<pid>/status tell you?`,
 opts:["The total address space the process has reserved, used or not","The memory the process has written to swap since it started","The memory limit that the kernel has set for the container","The memory the process currently has resident in RAM"],ans:3,
 exp:`RSS is resident set size. VmSize is the virtual size, including reserved space (61,316 kB against 62,424 kB in the lab).`},
{id:'linux-q-18',short:`Connection failures`,q:`A connection to a closed port fails instantly while one to an unreachable address hangs. Which is which?`,
 opts:["Both are timeouts and differ only by how long they take to occur","Refused is quick (a host answered no); a hang means no answer","Refused means a firewall dropped the packet; a hang means no server","A hang means the port is closed and refused means the server is down"],ans:1,
 exp:`A closed port gets a reset: 'Connection refused' at once. Silence (a drop or no route) hangs until a timeout, so always set one (status 124).`},
{id:'linux-q-19',short:`PATH`,q:`Two tools named tool exist in bin1 and bin2. PATH=bin1:bin2. Which runs, and how do you check?`,
 opts:["The one in bin2, since later entries override earlier entries","Both run, in order, since PATH is a list of every match","The one in bin1; command -v tool shows which wins","The newest file, since the shell compares modification times"],ans:2,
 exp:`PATH is searched left to right and the first match wins; command -v tool shows it. The lab printed old, then new after swapping.`},
{id:'linux-q-20',short:`Script hygiene`,q:`Which habit makes a script safer to run twice and from cron?`,
 opts:["Absolute paths, explicit cd with failure handling, and a lock","Relying on the interactive shell's settings from your profile file","Writing to fixed names in /tmp so that the results are easy to find","Running the script as root so that no step can fail on permissions"],ans:0,
 exp:`Cron has a minimal environment. Set paths and the working directory, use mktemp and flock, and make steps idempotent.`},
];

var CASES=[
{id:'linux-d-01',title:`rm removed the wrong files`,
 symptom:`f='my report.txt'
rm $f
ls  ->  my report.txt   (but 'my' and 'report.txt' are gone)`,
 file:`deploy.sh`,lang:`sh`,code:`rm $f        # look here: unquoted expansion`,
 opts:["Deleting more than one file means the variable was split; the one wanted survived","Unquoted $f was split into two names; quote it as \"$f\"","Use rm -i to confirm each file before it is removed from the disk","The file system lost track of the name and must be repaired offline"],ans:1,
 exp:`Word splitting passed 'my' and 'report.txt' to rm, which deleted two different files; quoting keeps one argument.`},
{id:'linux-d-02',title:`The pipeline said success`,
 symptom:`cat /nonexistent | sort > out.txt
echo $?   ->  0
out.txt is empty and the nightly job reports green`,
 file:`nightly.sh`,lang:`sh`,code:`cat $INPUT | sort > out.txt
echo "done"        # look here: no pipefail, status ignored`,
 opts:["sort swallowed the error, so it must be replaced by a faster tool","The input file is too large and must be split into several parts","echo should be moved before the pipeline so that it runs first","Add set -euo pipefail so a failing stage fails the pipeline"],ans:3,
 exp:`A pipeline returns the last command's status; pipefail (1 in the lab) makes failures visible and set -e stops the script.`},
{id:'linux-d-03',title:`Cannot read a file in a directory`,
 symptom:`$ cat secret/f
cat: secret/f: Permission denied
$ ls -ld secret   ->  drw-r--r-- ...`,
 file:`terminal`,lang:`text`,code:`chmod 644 secret        # look here: directories`,
 opts:["The directory lacks the execute bit; use chmod 755 (or 750)","The file needs write permission before it can be read by anyone","The shell cache is stale, so the command must be run a second time","The user needs to be in the root group to read ordinary files"],ans:0,
 exp:`Traversing a directory needs x. At 644 the lab's cat failed; at 755 it printed the data.`},
{id:'linux-d-04',title:`The counter is always zero`,
 symptom:`count=0
printf 'a\\nb\\nc\\n' | while read -r l; do count=$((count+1)); done
echo $count   ->  0`,
 file:`count.sh`,lang:`sh`,code:`printf ... | while read -r l; do   # look here: the loop is in a subshell
  count=$((count+1))
done`,
 opts:["The arithmetic syntax $(( )) is not valid in a bash script","The read command must be given the -s flag to keep its state","The loop runs in a subshell; read it from < <(...) instead","count must be exported so that the loop is able to modify it"],ans:2,
 exp:`Each side of a pipe has its own variables. Process substitution kept the loop in the current shell (count 3 in the lab).`},
{id:'linux-d-05',title:`A deploy script wiped the root directory`,
 symptom:`dir=""
rm -rf "$dir"/*        # expanded to rm -rf /*`,
 file:`clean.sh`,lang:`sh`,code:`rm -rf "$dir"/*        # look here: empty variable`,
 opts:["Use rm -rf $dir/* without quotes, since that is safer when empty","Use ${dir:?msg} so the script stops if it is empty","Run it under sudo so that the failures are logged by the system","Replace rm -rf with rm -r, which refuses to descend into the disk"],ans:1,
 exp:`An empty variable turns the path into /*. \${var:?msg} aborts instead (the lab's guarded delete printed 'dir is not set').`},
{id:'linux-d-06',title:`The wrong version of a tool runs`,
 symptom:`$ tool
old
(the new version was installed, but the old output continues)`,
 file:`terminal`,lang:`text`,code:`PATH=/opt/old/bin:/opt/new/bin:$PATH        # look here: order`,
 opts:["The old directory is first in PATH; reorder it or use command -v to check","The new version must be installed again, because the first install failed","The shell caches the tool and cannot be refreshed without a reboot","PATH is searched right to left, so the new one must be placed first"],ans:0,
 exp:`The first match in PATH wins: bin1 first printed old, bin2 first printed new.`},
{id:'linux-d-07',title:`The disk is full but du finds nothing`,
 symptom:`df -h /  ->  100% used
du -sh /*  ->  small; a 10 GB log was deleted an hour ago`,
 file:`terminal`,lang:`text`,code:`rm /var/log/app.log        # app keeps the file open and keeps writing`,
 opts:["du is wrong and df is right, so du should be replaced by df everywhere","The disk needs fsck to rebuild its allocation table before it recovers","The log must be deleted again because the first rm failed silently","A process holds the deleted file open; restart it"],ans:3,
 exp:`Deleted but open files hold their blocks (0 KB freed, then 10,240 KB after the close in the lab). ls -l /proc/*/fd | grep deleted finds them.`},
{id:'linux-d-08',title:`The lock file never goes away`,
 symptom:`worker killed by SIGTERM during a deploy
/tmp/worker.lock still exists; the next start says already running`,
 file:`worker.sh`,lang:`sh`,code:`touch /tmp/worker.lock
run_job        # look here: no cleanup on TERM`,
 opts:["Use SIGKILL for deploys, since it always removes lock files for you","Remove the lock file by hand after every deploy as a standing rule","Add trap 'rm -f /tmp/worker.lock; exit 0' TERM INT, or use flock","Store the lock in /dev/shm because the kernel clears it on signal"],ans:2,
 exp:`Without a trap the process died with 143 and left its lock (yes); with the trap the lock was removed. A hard kill needs flock or a stale-pid check.`},
{id:'linux-d-09',title:`The test fails with a cryptic error`,
 symptom:`v=""
if [ $v = "x" ]; then ...
-> [: =: unary operator expected`,
 file:`check.sh`,lang:`sh`,code:`if [ $v = "x" ]; then   # look here: an unquoted empty variable`,
 opts:["Quote the variable (\"$v\") or use [[ ]] for the test","The comparison operator should be ==, which is valid in every shell","The variable must be unset first, since an empty value is invalid","if needs a semicolon after the closing bracket to parse the line"],ans:0,
 exp:`The unquoted empty variable vanished and left [ = x ]. Quoted, the test is just false (no error in the lab).`},
{id:'linux-d-10',title:`The job hangs for minutes`,
 symptom:`exec 3<>/dev/tcp/10.255.255.1/80   # an unreachable host
(no error, no output, until the kernel gives up)`,
 file:`probe.sh`,lang:`sh`,code:`exec 3<>/dev/tcp/$HOST/80        # look here: no time limit`,
 opts:["Use a bigger machine so that the connection is established faster","Bound it with timeout (status 124 means it timed out)","Retry in a tight loop until the connection works for the script","Disable the firewall on the client so that packets are not dropped"],ans:1,
 exp:`Silence has no natural end. timeout 1 returned 124 in the lab; always set a limit on network calls.`},
];
