cd /tmp && rm -rf q && mkdir q && cd q
count() { echo $#; }
name="my report.txt"
echo "== word splitting =="
echo "unquoted \$name passes $(count $name) arguments, quoted passes $(count "$name")"
touch "my report.txt" other.txt
echo "rm \$name (unquoted) would run: rm $(printf '[%s] ' $name); quoted: rm $(printf '[%s] ' "$name")"
echo "== globbing =="
echo "*.txt expands to: $(echo *.txt)"; echo "quoted '*.txt' stays: $(echo '*.txt')"
echo "a pattern with no match stays literal: $(echo *.nomatch)"
shopt -s nullglob; echo "with nullglob it expands to nothing: [$(echo *.nomatch)]"; shopt -u nullglob
echo "== single, double and no quotes =="
v=world; echo 'single: $v' "double: $v" 'and a command: $(date +%Y)' "\"in double: $(echo hi)\""
echo "== \$@ against \$* =="
f() { echo "\$@ gives $(count "$@") args, \$* quoted gives $(count "$*")"; }; f "a b" c
echo "== arrays keep elements whole =="
files=("my report.txt" "other.txt"); echo "array has ${#files[@]} elements; first: ${files[0]}"; for f in "${files[@]}"; do echo "  item: [$f]"; done
echo "== tests: [ ] against [[ ]] =="
empty=""; [ -z $empty ] && echo "[ -z \$empty ] with an unquoted empty value works by luck"
x="a b"; ( [ $x = "a b" ] ) 2>&1 | head -1; [[ $x = "a b" ]] && echo "[[ ]] handles the spaces"
echo "== parameter expansion =="
p=/var/log/app.log; echo "${p##*/} | ${p%.*} | ${p%/*} | ${v:-default} | ${unset_var:-default} | ${#p}"
echo "== command substitution and arithmetic =="
echo "$(( 7 * 6 )) | $(printf '%05d' 42) | $(echo ' padded ' | xargs)"
echo "== a safe delete pattern =="
dir=""; echo "rm -rf \"\$dir/\"*  with an empty dir would become: rm -rf /*  <- never do this; use: rm -rf \"\${dir:?dir is not set}\"/*"
( dir=""; rm -rf "${dir:?dir is not set}"/* ) 2>&1 | head -1
