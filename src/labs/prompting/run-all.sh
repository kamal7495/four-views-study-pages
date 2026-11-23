#!/bin/sh
# Runs every lab command in order and records the output in out/all.txt.
# Needs a Python with jsonschema (the MCP lab's .venv has it): PY=../mcp/.venv/bin/python
set -e
cd "$(dirname "$0")"
PY="${PY:-../mcp/.venv/bin/python}"
mkdir -p out
: > out/all.txt
for c in anatomy delimiters fewshot structured retry tools evals cost injection registry debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
