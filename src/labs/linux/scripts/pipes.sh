cd /tmp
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
echo "value: ${UNSET_VARIABLE}"
echo "step 3 (never reached)"
S
bash strict.sh 2>&1 | head -3; echo "exit status of the strict script: ${PIPESTATUS[0]}"
cat > loose.sh <<'S'
echo "step 1"
echo "value: ${UNSET_VARIABLE}"
echo "step 3 reached with an empty value"
S
bash loose.sh
echo "== tee, here-documents and process substitution =="
printf 'b\na\nc\n' | tee copy.txt | sort | tr '\n' ' '; echo "| copy.txt has $(wc -l < copy.txt) lines"
cat <<'DOC'
a here-document keeps $VARIABLES and "quotes" unexpanded because of the quoted delimiter
DOC
diff <(printf 'a\nb\n') <(printf 'a\nc\n') && echo same || echo "diff found a difference (status $?)"
echo "== a variable set in a pipeline is lost =="
count=0; printf 'x\ny\nz\n' | while read -r l; do count=$((count + 1)); done; echo "count after piping into while: $count (the loop ran in a subshell)"
count=0; while read -r l; do count=$((count + 1)); done < <(printf 'x\ny\nz\n'); echo "with process substitution: $count"
echo "== xargs, command substitution and exit codes =="
echo "a b c" | xargs -n1 | wc -l; x=$(false); echo "status of x=\$(false): $?"
