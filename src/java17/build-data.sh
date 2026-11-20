#!/bin/sh
# Regenerates data.js: lab steps come from the Java sources and their recorded output (src/labs/java17).
set -e
cd "$(dirname "$0")"
../../.tools/node/bin/node gen-steps.js
cat data-1-concepts.js data-2-steps.js data-3-quiz.js > data.js
