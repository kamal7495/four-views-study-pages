#!/bin/sh
# Runs every lab command in order and records the output in out/all.txt.
# Needs: .venv (mcp 2.3, uvicorn, httpx, pyjwt) and .venv-agent (langgraph, langchain-mcp-adapters) next to this file.
set -e
cd "$(dirname "$0")"
mkdir -p out
: > out/all.txt
for c in stdio resources tools errors prompt elicit sample http probe inspector agent debug; do
  echo "## $c" >> out/all.txt
  .venv/bin/python lab.py $c 2>/dev/null >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
