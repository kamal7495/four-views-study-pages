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
