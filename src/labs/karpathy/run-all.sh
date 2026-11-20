#!/bin/sh
# Fetches the two small datasets if missing, runs every lab command in order and records the output in out/all.txt.
set -e
cd "$(dirname "$0")"
mkdir -p data out
[ -f data/input.txt ] || curl -sSfL -o data/input.txt https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt
[ -f data/names.txt ] || curl -sSfL -o data/names.txt https://raw.githubusercontent.com/karpathy/makemore/master/names.txt
: > out/all.txt
for c in micrograd mlp bigram bengio init backprop wavenet attention gpt bpe debug; do
  echo "## $c" >> out/all.txt
  .venv/bin/python lab.py $c >> out/all.txt 2>&1
  echo >> out/all.txt
done
echo "wrote out/all.txt"
