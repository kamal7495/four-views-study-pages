#!/bin/sh
# Runs every lab command in order and records the output in out/all.txt (plain python3, standard library only).
set -e
cd "$(dirname "$0")"
PY="${PY:-python3}"
mkdir -p out
: > out/all.txt
for c in grounded benchmark contamination leakage injection output guardrails abuse audit gate debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
