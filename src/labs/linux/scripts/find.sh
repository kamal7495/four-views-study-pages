set -u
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
echo "count with a naive 'for f in \$(find ...)': $(for f in $(find 'my files' -type f); do echo x; done | wc -l) files (the real number is 2)"
echo "find -print0 | xargs -0: $(find 'my files' -type f -print0 | xargs -0 -n1 echo | wc -l) files"
echo "== xargs runs one command for many inputs =="
find . -name '*.py' -print0 | xargs -0 -I{} sh -c 'echo "{}: $(wc -c < "{}") bytes"' | sort
echo "== grep through a tree =="
echo "import os" >> src/main.py; echo "import sys" >> src/util.py
grep -rn '^import' . | sort
grep -rl 'import' --include='*.py' . | sort
echo "== wc, sort and uniq =="
find . -type f | wc -l
find . -type f -printf '%f\n' | sed 's/.*\.//' | sort | uniq -c | sort -rn
echo "== a safer delete: print first, then act =="
find . -name '*.md' -print
find . -name '*.md' -delete; find . -name '*.md' | wc -l
