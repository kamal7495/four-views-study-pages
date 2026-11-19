#!/bin/sh
# Regenerates the synthetic tickets and records every output the page quotes into out/all.txt.
set -e
cd "$(dirname "$0")"
NODE="${NODE:-../../../.tools/node/bin/node}"
mkdir -p out
"$NODE" gen_tickets.js > /dev/null
{ echo "## cluster"; "$NODE" cluster.js; for c in audit spike golden econ margin ux shadow flywheel; do echo "## $c"; "$NODE" lab.js $c; done; } > out/all.txt
echo "wrote out/all.txt"
