#!/bin/sh
# Regenerates data.js: lab steps come from the lab scripts and their recorded output (src/labs/linux), via the generic builder.
set -e
cd "$(dirname "$0")"
../../.tools/node/bin/node ../engine/gen-steps-generic.js linux linux
cat data-1-concepts.js data-2-steps.js data-3-quiz.js > data.js
