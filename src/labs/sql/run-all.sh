#!/bin/sh
# Starts PostgreSQL 17, runs every lab command in order and records the output in out/all.txt.
set -e
cd "$(dirname "$0")"
./start.sh
mkdir -p out
: > out/all.txt
for c in setup scan index stats patterns mvcc isolation locks partition vacuum ops; do
  echo "## $c" >> out/all.txt
  .venv/bin/python lab.py $c >> out/all.txt 2>&1
  echo >> out/all.txt
done
echo "wrote out/all.txt"
