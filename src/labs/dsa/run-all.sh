#!/bin/sh
# Compiles for Java 17 and records every output the page quotes into out/all.txt and out/debug.txt.
set -e
cd "$(dirname "$0")"
mkdir -p out/classes
javac --release 17 -Xlint:all -d out/classes src/lab/*.java
{ for s in growth book vwap topk trie route deps dsu dp bench; do echo "## $s"; java -cp out/classes lab.Main $s; done; } > out/all.txt
java -cp out/classes lab.Debug > out/debug.txt
echo "wrote out/all.txt and out/debug.txt"
