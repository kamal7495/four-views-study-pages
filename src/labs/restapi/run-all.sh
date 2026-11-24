#!/bin/sh
# Runs every REST lab command (each starts its own server on port 8791) and records the output in out/all.txt.
# Needs fastapi, uvicorn and httpx: PY=../api/.venv/bin/python
set -e
cd "$(dirname "$0")"
PY="${PY:-../api/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in verbs errors idempotency paging caching versioning auth ratelimit contract debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
