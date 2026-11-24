#!/bin/sh
# Runs every Python lab command and records the output in out/all.txt (standard library only; about a minute).
set -e
cd "$(dirname "$0")"
PY="${PY:-../api/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in names defaults generators speed closures exceptions classes concurrency profiling testing debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
