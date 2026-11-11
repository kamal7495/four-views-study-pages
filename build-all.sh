#!/bin/sh
# Rebuilds every study page from src/<page>/page.json + data.js with the shared engine, then the library.
set -e
cd "$(dirname "$0")"
NODE="${NODE:-.tools/node/bin/node}"
[ -x "$NODE" ] || NODE=node
for d in spring cucumber angular playwright git devops sysdesign architecture aif cyber english; do
  "$NODE" src/engine/build-page.js "$d"
done
"$NODE" src/hub/build.js            # index.html + src/hub/out/four-views-library.html (run last: it reads the pages)
echo "All pages rebuilt."
