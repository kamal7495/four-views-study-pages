#!/bin/sh
# Runs every lab command in order and records the output in out/all.txt (numpy only, well under a minute).
set -e
cd "$(dirname "$0")"
PY="${PY:-../karpathy/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in vectors matrices svd gradients optim prob dist stats numerics attention debug constrained; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
