# Study pages

Learner guide: see [HOW-TO-USE.md](HOW-TO-USE.md) for how to work through the pages and the review library.

Self-contained HTML study pages, one subject each, in the "… in Four Views" format
(Learn, Build or Lab, Quiz, Debug), with extra tabs built from NthView views.

| Page | Extra tabs | Source |
| :- | :- | :- |
| `spring.html` | Flow (Sequence) | `src/spring/` |
| `cucumber-bdd.html` | Flow (Sequence) | `src/cucumber/` |
| `angular.html` | Flow (Sequence) | `src/angular/` |
| `playwright.html` | Flow (Sequence) | `src/playwright/` |
| `git-and-gerrit.html` | Flow (Sequence) | `src/git/` |
| `devops.html` | Flow (Sequence) | `src/devops/` |
| `system-design.html` | Explore (Explorable), Flow (Sequence) | `src/sysdesign/` |
| `software-architecture.html` | Map (Zoom Map), Decide (Scenario Quiz) | `src/architecture/` |
| `aws-ai-practitioner.html` | Explore (Explorable) | `src/aif/` |
| `cyber-security.html` | Flow (Sequence), Roadmap | `src/cyber/` |
| `better-english.html` | Town (Courier) | `src/english/` |
| `langgraph.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/langgraph/`, lab in `src/labs/langgraph/` |
| `dsa.html` | Explore (Explorable), Flow (Sequence) | `src/dsa/`, lab in `src/labs/dsa/` (run on JDK 17) |
| `aipdlc.html` | Simulate (Explorable), Decide (Scenario Quiz) | `src/aipdlc/`, lab in `src/labs/aipdlc/` (synthetic data) |
| `rag-systems.html` | Explore (Explorable), Flow (Sequence) | `src/rag/`, lab in `src/labs/rag/` (synthetic corpus, standard-library Python) |
| `model-context-protocol.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/mcp/`, lab in `src/labs/mcp/` (Python mcp SDK 2.3, protocols 2026-07-28 and 2025-11-25) |
| `prompt-engineering.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/prompting/`, lab in `src/labs/prompting/` (offline, scripted model, no API key; uses the MCP lab's Python for `jsonschema`) |
| `ai-security-and-evaluation.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/aisec/`, lab in `src/labs/aisec/` (plain Python 3, offline; scripted and seeded-simulated model behaviour) |
| `fine-tuning-llms.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/finetune/`, lab in `src/labs/finetune/` (PyTorch CPU from the Karpathy lab; LoRA and 4-bit quantisation written from scratch; toy 211,777-parameter GPT) |
| `classical-machine-learning.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/classicml/`, lab in `src/labs/classicml/` (numpy only, every algorithm from scratch; seeded synthetic loans and house data) |
| `maths-for-ai.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/mathai/`, lab in `src/labs/mathai/` (numpy only; seeded simulations and exact arithmetic) |
| `rest-api-design.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/restapi/`, lab in `src/labs/restapi/` (FastAPI service app.py and real httpx requests; Python in `src/labs/api/.venv`) |
| `fastapi.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/fastapi/`, lab in `src/labs/fastapi/` (tasks_app.py on uvicorn, real requests; shares `src/labs/api/.venv`) |
| `docker.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/docker/`, lab in `src/labs/docker/` (real docker commands on a Colima VM; Dockerfiles and compose files in `app/` and `compose/`) |
| `python-fundamentals.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/python/`, lab in `src/labs/python/` (Python 3.12, standard library only) |
| `linux-and-shell.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/linux/`, lab in `src/labs/linux/` (bash scripts in debian:bookworm-slim via the project-local Colima VM) |
| `data-engineering-numpy-pandas.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/data/`, lab in `src/labs/data/` (pandas 3.1.1, NumPy 2.5.5, synthetic data with fixed seeds) |
| `ai-capstone-projects.html` | Flow (Sequence), Decide (Scenario Quiz) | `src/capstone/`, lab in `src/labs/capstone/` (help bot over a fictional handbook; scripted generator, no model calls; FastAPI venv from the API lab) |
| `zero-to-hero.html` | Explore (Explorable), Flow (Sequence) | `src/karpathy/`, lab in `src/labs/karpathy/` (PyTorch on CPU; code written for the course) |
| `sql-postgresql-17.html` | Explore (Explorable), Flow (Sequence) | `src/sql/`, lab in `src/labs/sql/` (real PostgreSQL 17.12, synthetic ledger) |
| `java-5-to-17.html` | Explore (Explorable), Flow (Sequence) | `src/java17/`, lab in `src/labs/java17/` (run on JDK 17, Temurin 17.0.21, in `.tools/jdk17`) |

The 23 pages below were added on 2026-12-22. Each has Flow (Sequence) and Decide (Scenario Quiz) tabs. Their Build tab is a worked walkthrough with **illustrative output**: no local lab was run for them, so the library shows no "Lab run on" line for these subjects. Each source folder holds `page.json`, `data.js`, `estimates.json`, `sequence.json` and `scenario.json`.

| Page | Source |
| :- | :- |
| `data-vectorization.html` | `src/datavec/` |
| `collateral-management.html` | `src/collateral/` |
| `ai-coding-agents.html` | `src/codingagents/` |
| `java-18-to-21.html` | `src/java21/` |
| `design-patterns-in-java.html` | `src/javapatterns/` |
| `xml-xsd-xslt.html` | `src/xml/` |
| `swing-and-edt.html` | `src/swing/` |
| `java-testing.html` | `src/javatesting/` |
| `typescript-for-angular.html` | `src/typescript/` |
| `rxjs-and-ngrx.html` | `src/rxjs/` |
| `oauth-oidc-jwt.html` | `src/oauth/` |
| `aws-serverless-core.html` | `src/awsserverless/` |
| `gitlab-ci-jenkins-gerrit.html` | `src/gitlabci/` |
| `observability.html` | `src/observability/` |
| `document-ingestion-for-rag.html` | `src/docingest/` |
| `jdbc-and-oracle-sql.html` | `src/jdbcoracle/` |
| `hibernate-and-jpa.html` | `src/hibernate/` |
| `gradle-multi-module.html` | `src/gradle/` |
| `langchain-essentials.html` | `src/langchain/` |
| `graphql-apollo-ag-grid.html` | `src/graphql/` |
| `fixed-income-structured-finance.html` | `src/fixedincome/` |
| `neo4j-and-cypher.html` | `src/neo4j/` |
| `jni-swig-jvm.html` | `src/jni/` |

The NthView Spring lesson is in `spring-and-spring-boot/` in this repo, and the library links to it there. Its chapters are rebuilt with the vendored NthView copy (see `spring-and-spring-boot/REBUILD.md`); the lesson's own earlier git history is not carried over.

**Start at `index.html`** (Study Views Library): the library of every page and the Spring lesson, plus a daily
spaced-repetition review of all quiz and debug questions (5 boxes: 1, 3, 7, 14 and 30 days;
progress is kept in the browser's localStorage). `src/hub/build.js` pulls the questions out of
each page, so rebuild after changing any page's quiz or debug data; `build-all.sh` does this last.
Review progress is keyed by each question's stable `id`, so rewording a question keeps its progress; a *Recall first* toggle hides the options until you have answered in your head. Cards climb seven boxes (1, 3, 7, 14, 30, 90, 180 days). A Sure / Not sure tap before each answer feeds a calibration readout, and a right answer marked Not sure keeps its box. The home screen shows first-try accuracy and retention on cards due after 30+ days (target roughly 85–90%). Sessions are ordered so neighbouring questions differ in subject and type, and a closed-book audit (8 cards you last saw 30+ days ago, answered in writing first) records a score without touching the schedule.

## Published artifacts (private to you)

- Design Interview Coach: https://claude.ai/artifact/C9EjvK8G55hWy1uKi5Q5Xm (from `src/coach/design-interview-coach.html`; uses the `sample`, `db`, `user` and `dictation` capabilities, so it only gives feedback inside claude.ai)
- Library with synced review: https://claude.ai/artifact/T7BsVFcgcoBpcrfvRKpWhh (from `src/hub/out/four-views-library.html`)
- Page artifacts: listed in `src/hub/artifacts.json`. To update one, rebuild, then publish the page's HTML file to its URL. Subjects with no entry there (currently the 23 pages added on 2026-12-22) are left out of the artifact library and appear only in the local `index.html`.

The artifact library links to the page artifacts and keeps review progress in a private record
on your claude.ai account (the `db` capability, path `data/users/<you>/review`), so it follows you
across devices. The local `index.html` keeps progress in the browser only. The two are separate.

## Sharing

The repo is private on GitHub (`kamal7495/four-views-study-pages`). A zip copy also exists in 10 parts for email. Mail filters block script and program files, so those carry an extra `.txt`; `restore-extensions.sh` (listing in `RENAMED-FILES.txt`) removes it after unzipping.

## Rebuild

```sh
./build-all.sh
```

Then open the HTML files in a browser. Never edit a generated page by hand; change its
source and rebuild. Every page is `src/<dir>/page.json` (name, palette, tab labels, leads,
embedded views) plus `data.js` (concepts, lab steps, quiz and debug items, each with a stable
`id`), rendered by the shared engine in `src/engine/template.html` via `src/engine/build-page.js`.
A page's title counts its tabs ("Angular in Five Views"). Quiz and debug options are written so
the correct answer is not the longest option; `src/engine/rewrite-options.js` rewrites options
by id and refuses a rewrite that reintroduces that tell.

Extra tabs are NthView views: a JSON file (`sequence.json`, `explorable.json`,
`courier.json`) validated and embedded by `src/embed/embed.js`, which inlines the view's
`validate.js` and `view.js` from the NthView repository.

Validate a view's JSON before rebuilding, for example:

```sh
.tools/node/bin/node src/vendor/nthview/skills/nthview-sequence/scripts/validate.js src/devops/sequence.json
```

## Restoring the tools (not in git)

The tools were deleted from the author's machine on 2026-11-26 (`.tools`, the Docker VM and image, virtual environments, `node_modules`, Maven and build caches), so the `.tools/...` paths in this README and the lab notes describe where to put them again, not what is installed now. The pages in the repo need none of them; they matter only for rebuilding pages or re-running labs.

- **NthView** (`src/vendor/nthview`):
  `git clone https://github.com/patrickp1702/NthView.git src/vendor/nthview && git -C src/vendor/nthview checkout 7d393c3`
- **Node.js** (`.tools/node`): any Node 22 or newer works; `build-all.sh` falls back to `node`
  on the PATH. The copy here is Node 24.22.2 for macOS arm64 from nodejs.org.

- **JDK 17** (`.tools/jdk17`, for `src/labs/java17` and `src/labs/dsa`): Temurin 17.0.21 for macOS arm64 from `https://api.adoptium.net/v3/binary/latest/17/ga/mac/aarch64/jdk/hotspot/normal/eclipse`, extracted into `.tools/jdk17`; put `.tools/jdk17/Contents/Home/bin` on the PATH and set `JAVA_HOME` before `./run-all.sh`.
- **PyTorch** (`src/labs/karpathy/.venv`, git-ignored): `uv venv --python 3.12 src/labs/karpathy/.venv` then `uv pip install torch numpy regex`; `run-all.sh` downloads TinyShakespeare (`input.txt`) and `names.txt` into `data/` (also ignored).
- **MCP lab** (`src/labs/mcp/.venv`, `.venv-agent`, git-ignored): `.venv` has `mcp==2.3.0`, `uvicorn`, `httpx`, `pyjwt`; `.venv-agent` has `langgraph` and `langchain-mcp-adapters` (which pins `mcp<2`, so it needs its own environment). `src/labs/mcp/inspector` holds `@modelcontextprotocol/inspector` 2.16.0 (`npm install` with the project Node; its CLI mode runs from `run-all.sh`, with `MCP_CATALOG_PATH` pointed into that folder).
- **PostgreSQL 17** (`.tools/pg17`, for `src/labs/sql`): download `embedded-postgres-binaries-darwin-arm64v8-17.12.0.jar` from Maven Central (`io/zonky/test/postgres/`), unzip it, and extract the `postgres-darwin-arm_64.txz` inside into `.tools/pg17`. The lab also needs a Python 3.12 venv with `psycopg[binary]` at `src/labs/sql/.venv`.

## Labs

`src/labs/` holds the projects used to check the lab steps against real output:

- `mcp/`: the MCP lab. `./run-all.sh` (about 20 seconds) runs the stdio, HTTP, OAuth and agent steps and writes `out/all.txt`; then `src/mcp/build-data.sh`
- `prompting/`: the prompt-engineering lab. `./run-all.sh` (under a second) runs eleven commands against a scripted model (no network, no key) and writes `out/all.txt`; then `src/prompting/build-data.sh`. Prompt sizes are estimates (about four characters per token) and prices are stated assumptions. A live-API variant needs an API key and the `anthropic` package and has not been run.
- `aisec/`: the AI security and evaluation lab. `./run-all.sh` (about a second) runs eleven commands with the standard library only, no network and no key, and writes `out/all.txt`; then `src/aisec/build-data.sh`. Benchmark, guardrail and abuse numbers come from seeded simulations, the release-gate counts are scripted, and prices are stated assumptions.
- `finetune/`: the fine-tuning lab. `./run-all.sh` (about ten minutes on a laptop CPU) pretrains a small GPT once (cached in `ckpt/`, git-ignored) and runs eleven commands, writing `out/all.txt` and result JSONs that later steps read; then `src/finetune/build-data.sh`. Results are deterministic on this machine with fixed seeds; the model is tiny, so ranks and learning rates that work there are not recipes for large models. Memory and break-even sections are arithmetic on stated assumptions.
- `classicml/`: the classical machine-learning lab. `./run-all.sh` (about 30 seconds) runs twelve commands (including an SVM) with numpy from the Karpathy venv and writes `out/all.txt`; then `src/classicml/build-data.sh`. Regression, logistic regression, trees, forests, boosting, k-means, PCA, cross-validation and calibration are written from scratch (no scikit-learn); the boosting is a simplified first-order version. Data is synthetic and seeded, so results are reproducible but behave differently from real data.
- `mathai/`: the maths-for-AI lab. `./run-all.sh` (a few seconds) runs twelve commands (including constrained optimisation) with numpy from the Karpathy venv and writes `out/all.txt`; then `src/mathai/build-data.sh`. Covers vectors and cosine, conditioning, SVD, gradient checks, optimisers, Bayes, maximum likelihood, interval coverage, floating-point stability and attention scaling; the harness treats the word NaN as legitimate prose (it flags NaN%, $NaN and NaN / 20 only).
- `restapi/`: the REST lab. `./run-all.sh` (about 20 seconds) starts a local FastAPI service on port 8791 for each command and records real HTTP exchanges in `out/all.txt`; then `src/restapi/build-data.sh`. Needs `src/labs/api/.venv` (`uv venv` plus `uv pip install fastapi uvicorn httpx`, installed on 2026-11-24 with the user's approval; FastAPI 0.165.0, uvicorn 0.54.0, httpx 0.28.1, pydantic 2.14.4). Rate-limit counts depend on timing. The bearer tokens are a hand-made HMAC demonstration, not a security recommendation.
- `fastapi/`: the FastAPI lab. `./run-all.sh` (about 15 seconds) starts `tasks_app.py` with uvicorn per command (port 8792, and 8793 for the workers case) and records real requests in `out/all.txt`; then `src/fastapi/build-data.sh`. The worker split and some timings vary from run to run; the recorded run is on the page. The app is also what the Docker lab containerises.
- `docker/`: the Docker lab. Tools live in git-ignored `.tools/docker` (Docker CLI 29.10.0, buildx 0.39.1, compose 5.8.0, Colima 0.10.3, Lima 2.3.0, installed 2026-11-24 with the user's approval; `. .tools/docker/env.sh` sets PATH and DOCKER_CONFIG; Colima keeps a small config dir in `~/.colima`). Start the VM with `colima start --vm-type vz --cpu 2 --memory 3 --disk 10` and stop it with `colima stop`. Images python:3.12-slim, alpine:3.20 and nginx:alpine come from Docker Hub. `./run-all.sh` (about three minutes) runs twelve commands (including Compose startup order) and records real output in `out/all.txt`; then `src/docker/build-data.sh`. Container ids, timings and the Compose request split vary from run to run. The app is `tasks_app.py` from the FastAPI lab, copied into `app/`.
- `python/`: the Python lab. `./run-all.sh` (about ten seconds) runs thirteen commands (the last, py314, is run by `./run-py314.sh` on the standard and free-threaded Python 3.14 builds, installed with `UV_PYTHON_INSTALL_DIR=.tools/python .tools/uv/uv python install 3.14 3.14t`) with the standard library only and records output in `out/all.txt`; then `src/python/build-data.sh` (uses the generic step builder `src/engine/gen-steps-generic.js` with `src/python/steps.json`). Timings and memory vary a little between runs; the multiprocessing step needs the `__main__` guard in lab.py and an importable `jobs.py`.
- `linux/`: the Linux lab. `./run-all.sh` (needs `. .tools/docker/env.sh`, a running Colima VM and the debian:bookworm-slim and nginx:alpine images; about ten seconds) runs bash scripts from `scripts/` in a fresh container each and records `out/all.txt`; then `src/linux/build-data.sh`. Host-specific values (CPU count, kernel, disk and inode figures) vary by machine.
- `data/`: the data lab. Needs its own venv (`uv venv src/labs/data/.venv` then install pandas and numpy); `./run-all.sh` (about ten seconds) runs twelve commands (including MultiIndex, time series and query) and records `out/all.txt`; then `src/data/build-data.sh`. Timings vary between machines.
- `capstone/`: the capstone lab. `./run-all.sh` (about five seconds) runs ten commands with the API lab venv and records `out/all.txt`; then `src/capstone/build-data.sh`. The generator is scripted (no LLM), the corpus is fictional and the Dockerfile is shown but was not built here.
- `pw/` (Playwright lab): `./run-new.sh` checks the 1.62 to 1.65 features (ariaSnapshotJSON, retryStrategy, shuffle, within, visible, WebP, lock, shard behaviour) with `new/*.spec.ts` and `playwright.new.config.ts`; needs `PLAYWRIGHT_BROWSERS_PATH=.tools/pw-browsers` and `npx playwright install chromium`. `inert.spec.ts` checks the inert-element wait.
- `spring/` (Spring lab): the Boot 4 checks are JUnit tests in `src/test/java/com/example/library/boot4/` (API versioning, `@HttpExchange`, `RestTestClient`, versions, Spring Security core); run with `./mvnw -Dtest=Boot4FeaturesTest test` using JDK 21 or later (the lab was run on JDK 25). Output is recorded in `out/`.
- `book-tracker/` (Angular lab): `new-features.spec.ts` and `signal-forms.spec.ts` run with `npx ng test --watch=false --reporters=verbose` (Angular 22.2.5); output is in `out/new-angular.txt`.
- `sql/` also has `cmds/replication.py` (logical replication and point-in-time recovery on two throwaway PostgreSQL 17 clusters under `.tools/pg-scratch`). Streaming replication is not covered because this build has no `pg_basebackup`.
- `karpathy/`: the Neural Networks and LLMs lab. `./run-all.sh` (about a minute on CPU) writes `out/all.txt`; then `src/karpathy/build-data.sh`
- `sql/`: the SQL and PostgreSQL 17 lab. `./run-all.sh` starts the local server on port 54317, runs each command in `cmds/` and writes `out/all.txt`; then `src/sql/build-data.sh`
- `spring/`: the Spring page lab (Spring Boot 4.1.2). `./mvnw test`
- `cucumber/`: the Cucumber page lab (Cucumber JVM 8.0.4). `./mvnw clean test`
- `book-tracker/`: the Angular page lab (Angular 22.2). `npm install`, then `npx ng test --watch=false`
- `sysdesign/`: the System Design lab (Postgres 17, Redis 7.4, Redpanda 26.2, Java 21). `./start.sh`, then `./mvnw -q exec:java -Dexec.args=seed` and each experiment (cache, stampede, idempotency, outbox, partitions, ratelimit, pool); `./stop.sh`. Recorded output: `RESULTS.txt`
- `architecture/`: the Architecture lab (Spring Boot 4.1, Spring Modulith 2.1). `./mvnw test`; C4 docs in `target/spring-modulith-docs`. Recorded output: `RESULTS.txt`
- `pw/`: the Playwright lab tests and a small stand-in app. `npm install`, `npx playwright install`, `npx playwright test`

## Checking a page

`src/harness/harness.js` clicks through every view in headless Chrome and reports counts,
scores and errors. Inject it into a copy of a page with
`<script src="harness.js"></script>` right after `<body>` and load it with
`--dump-dom`; the result appears in `<pre id="harness-result">`.
