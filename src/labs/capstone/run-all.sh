#!/bin/sh
# Runs every capstone lab command (a small help-bot: retrieval, scripted generator, guards, FastAPI service, evaluation) and records out/all.txt.
# Uses the FastAPI venv from src/labs/api. No LLM or network is used; the corpus is fictional. About 5 s.
set -e
cd "$(dirname "$0")"
PY="${PY:-../api/.venv/bin/python}"
mkdir -p out; : > out/all.txt
for c in chunking retrieval grounding service injection limits evaluation regression agent deploy; do
  echo "## $c" >> out/all.txt; $PY -W ignore lab.py $c >> out/all.txt 2>&1; echo >> out/all.txt
done
echo "wrote out/all.txt"
