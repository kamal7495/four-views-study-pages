#!/bin/sh
# Records every output the page quotes into out/all.txt (plain Python 3.10+, standard library only).
set -e
cd "$(dirname "$0")"
PY="${PY:-../langgraph/.venv/bin/python}"
mkdir -p out
{ for c in chunking hybrid fusion hnsw hnswfilter graph global agent cache ragas mismatch bench; do echo "## $c"; "$PY" lab.py $c; done; } > out/all.txt
echo "wrote out/all.txt"
