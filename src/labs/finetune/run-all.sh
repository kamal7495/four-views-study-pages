#!/bin/sh
# Runs every lab command in order and records the output in out/all.txt (takes about ten minutes on a laptop CPU).
# Needs the PyTorch CPU environment of the Karpathy lab: PY=../karpathy/.venv/bin/python
set -e
cd "$(dirname "$0")"
PY="${PY:-../karpathy/.venv/bin/python}"
mkdir -p out ckpt
: > out/all.txt
for c in base sft lora lrate data quant memory seeds adapters gate debug; do
  echo "## $c" >> out/all.txt
  $PY lab.py $c >> out/all.txt
  echo >> out/all.txt
done
echo "wrote out/all.txt"
