#!/bin/sh
# Runs every Linux lab command (bash scripts inside debian:bookworm-slim on the project-local Colima VM) and records out/all.txt.
# Needs: . .tools/docker/env.sh, a running Colima VM, and the images debian:bookworm-slim and nginx:alpine.
set -e
cd "$(dirname "$0")"
PY="${PY:-../api/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in files users text find processes pipes quoting proc network disk debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt 2>&1
  echo >> out/all.txt
done
echo "wrote out/all.txt"
