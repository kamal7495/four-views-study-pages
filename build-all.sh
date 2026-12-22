#!/bin/sh
# Rebuilds every study page from src/<page>/page.json + data.js with the shared engine, then the library.
set -e
cd "$(dirname "$0")"
NODE="${NODE:-.tools/node/bin/node}"
[ -x "$NODE" ] || NODE=node
src/langgraph/build-data.sh          # data.js for these pages comes from their lab files
src/dsa/build-data.sh
src/aipdlc/build-data.sh
src/rag/build-data.sh
src/sql/build-data.sh
src/karpathy/build-data.sh
src/mcp/build-data.sh
src/prompting/build-data.sh
src/aisec/build-data.sh
src/finetune/build-data.sh
src/classicml/build-data.sh
src/mathai/build-data.sh
src/restapi/build-data.sh
src/fastapi/build-data.sh
src/docker/build-data.sh
src/python/build-data.sh
src/linux/build-data.sh
src/data/build-data.sh
src/capstone/build-data.sh
src/java17/build-data.sh
for d in spring cucumber angular playwright git devops sysdesign architecture aif cyber english langgraph dsa aipdlc rag java17 sql karpathy mcp prompting aisec finetune classicml mathai restapi fastapi docker python linux data capstone \
         datavec collateral codingagents java21 javapatterns xml swing javatesting typescript rxjs oauth awsserverless \
         gitlabci observability docingest jdbcoracle hibernate gradle langchain graphql fixedincome neo4j jni; do
  "$NODE" src/engine/build-page.js "$d"
done
"$NODE" src/hub/build.js            # index.html + src/hub/out/four-views-library.html (run last: it reads the pages)
echo "All pages rebuilt."
