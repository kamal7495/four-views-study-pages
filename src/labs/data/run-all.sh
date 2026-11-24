#!/bin/sh
# Runs every data-engineering lab command (NumPy and pandas, synthetic data with fixed seeds) and records out/all.txt (about 10 s).
set -e
cd "$(dirname "$0")"
PY="${PY:-.venv/bin/python}"
mkdir -p out; : > out/all.txt
for c in arrays dtypes messy clean merge groupby speed features leakage pipeline copies timeseries; do
  echo "## $c" >> out/all.txt; $PY lab.py $c >> out/all.txt 2>&1; echo >> out/all.txt
done
echo "wrote out/all.txt"
