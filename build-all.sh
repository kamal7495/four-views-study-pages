#!/bin/sh
# Rebuilds every generated study page from src/. Order matters: some pages use another page's engine as their template.
set -e
cd "$(dirname "$0")"
NODE="${NODE:-.tools/node/bin/node}"
[ -x "$NODE" ] || NODE=node
"$NODE" src/devops/build.js                 # writes src/devops/devops-base.html, then devops page + Flow tab
"$NODE" src/aif/build.js                    # template: devops-base; writes src/aif/engine-base.html, then AWS page + Explore tab
"$NODE" src/cyber/build.js                  # template: aif engine-base; Cyber page + Roadmap + Flow, plus the artifact copy
"$NODE" src/sysdesign/build.js              # template: aif engine-base; System Design page + Explore + Flow
"$NODE" src/architecture/build.js           # template: aif engine-base; Architecture page + Map + Decide
"$NODE" src/cucumber/build.js               # template: aif engine-base; Cucumber page + Flow
"$NODE" src/git/build-tabs.js               # git-base.html + Flow tab
"$NODE" src/embed/tabs.js angular "One click, message by message: router matching and guards, component input binding, signals, HttpClient with interceptors, the dev proxy and the Spring API, then a zoneless re-render. Built with the NthView Sequence view."
"$NODE" src/embed/tabs.js playwright "One test, message by message: a fresh browser context, a mocked API answered from Node, auto-waiting actions and retrying assertions. Built with the NthView Sequence view."
"$NODE" src/english/build-tabs.js           # english-base.html + Courier "Town" tab
"$NODE" src/hub/build.js                    # index.html: library + review cards from every page (run last)
echo "All pages rebuilt. spring-in-four-views.html has no build step: edit it directly."
