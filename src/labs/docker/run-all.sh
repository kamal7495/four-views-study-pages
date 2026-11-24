#!/bin/sh
# Runs every Docker lab command against the project-local Colima VM and records the output in out/all.txt.
# Needs: .tools/docker (docker CLI, colima, lima; see env.sh), a running VM (colima start --vm-type vz --cpu 2 --memory 3 --disk 10)
# and the images python:3.12-slim, alpine:3.20 and nginx:alpine (pulled on first use). Takes a few minutes.
set -e
cd "$(dirname "$0")"
PY="${PY:-../api/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in run images sizes limits network volumes signals health compose startup security debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt 2>&1
  echo >> out/all.txt
done
echo "wrote out/all.txt"
