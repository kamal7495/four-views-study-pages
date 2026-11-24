#!/bin/sh
# Runs every lab command in order and records the output in out/all.txt (numpy only, a minute or two).
# Needs numpy: PY=../karpathy/.venv/bin/python
set -e
cd "$(dirname "$0")"
PY="${PY:-../karpathy/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in regress regularize classify trees cluster cv imbalance calibrate compare slices debug svm; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
