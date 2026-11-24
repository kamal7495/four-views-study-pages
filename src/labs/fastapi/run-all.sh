#!/bin/sh
# Runs every FastAPI lab command (each starts its own uvicorn server) and records the output in out/all.txt.
set -e
cd "$(dirname "$0")"
PY="${PY:-../api/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in params models deps concurrency background middleware streaming testing workers debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt 2>/dev/null
  echo >> out/all.txt
done
echo "wrote out/all.txt"
