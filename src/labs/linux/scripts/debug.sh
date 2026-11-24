cd /tmp && rm -rf dbg && mkdir dbg && cd dbg
echo "## d01  rm with an unquoted variable"
f="my report.txt"; touch "my report.txt" "my" "report.txt"; rm $f 2>/dev/null; echo "after rm \$f the file left is: $(ls | tr '\n' ' '): it deleted the files 'my' and 'report.txt' and left the intended 'my report.txt' untouched"
echo
echo "## d02  a failing step hidden by a pipe"
bash -c 'cat /nonexistent 2>/dev/null | sort > /dev/null; echo "pipeline status: $?"'
bash -c 'set -o pipefail; cat /nonexistent 2>/dev/null | sort > /dev/null; echo "with pipefail: $?"'
echo
echo "## d03  the directory you could not enter"
mkdir locked && echo ok > locked/f && chmod 644 locked; (cat locked/f) 2>&1 | head -1
echo
echo "## d04  a counter that stays zero"
n=0; printf '1\n2\n3\n' | while read -r x; do n=$((n + 1)); done; echo "n after piping into while: $n"
echo
echo "## d05  rm -rf with an empty variable"
( dir=""; echo "would run: rm -rf $dir/* -> $(echo /*| cut -c1-40)..."; rm -rf "${dir:?not set}"/* ) 2>&1 | head -1
echo
echo "## d06  the wrong file wins in PATH"
mkdir -p bin1 bin2; printf '#!/bin/sh\necho old\n' > bin1/tool; printf '#!/bin/sh\necho new\n' > bin2/tool; chmod +x bin1/tool bin2/tool
echo "PATH=bin1:bin2 runs: $(PATH=$PWD/bin1:$PWD/bin2 tool); PATH=bin2:bin1 runs: $(PATH=$PWD/bin2:$PWD/bin1 tool); which tool decides: $(PATH=$PWD/bin1:$PWD/bin2 command -v tool | sed "s#$PWD/##")"
echo
echo "## d07  disk full, but du shows nothing"
dd if=/dev/zero of=held bs=1M count=10 2>/dev/null; exec 7< held; b=$(df -k . | awk 'NR==2{print $3}'); rm held; a=$(df -k . | awk 'NR==2{print $3}'); echo "deleted a 10 MB file held open: df used changed by $((b - a)) KB"; exec 7<&-
echo
echo "## d08  a service killed with SIGTERM leaves its lock file"
printf '#!/bin/bash\ntouch /tmp/x.lock; sleep 30\n' > svc.sh; chmod +x svc.sh; ./svc.sh & S=$!; sleep 0.5; kill -TERM $S; wait $S 2>/dev/null; echo "exit status $?; lock file present: $(test -f /tmp/x.lock && echo yes)"
echo
echo "## d09  a test with an unquoted empty variable"
v=""; ( [ $v = "x" ] ) 2>&1 | head -1; [ "$v" = "x" ] || echo 'quoted: false, no error'
echo
echo "## d10  a hanging connection with no timeout"
( timeout 1 bash -c 'exec 6<>/dev/tcp/10.255.255.1/80' ) 2>/dev/null; echo "timeout 1 -> status $? (124 = timed out); without it the script would wait for the kernel's default"
