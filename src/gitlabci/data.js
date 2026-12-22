/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'gitlab-dag',short:'GitLab CI DAG',title:`GitLab CI architecture: stages vs needs: DAG pipelines`,
 body:[
  `A [[.gitlab-ci.yml]] file defines jobs grouped into sequential [[stages:]] (such as build, test, package, deploy). By default, every job in a later stage waits for every job in the previous stage to finish—even when a frontend test only needs the frontend bundle and not a slow backend binary. Adding [[needs:]] turns the pipeline into a Directed Acyclic Graph (DAG): a job starts the instant its listed upstream jobs succeed, shrinking critical-path wall time without deleting stage structure.`,
  `Keep stages for visual clarity and fallback ordering, and use [[needs:]] only where real data or test dependencies exist. Remember that by default a job with [[needs:]] downloads artifacts ONLY from the jobs it names (and [[needs: []]] starts immediately at t=0 with zero upstream downloads). Pair DAGs with [[interruptible: true]] so superseded branch pushes cancel obsolete runs automatically.`],
 analogy:`Stages are like a restaurant where nobody gets dessert until every table finishes dinner; needs: lets each table get dessert as soon as its own plates are cleared.`,
 codes:[
  {file:'Instead of: strict stage barriers blocking unrelated work',lang:'yaml',code:`stages: [build, test]
build-go:   { stage: build, script: ["go build -o bin/api ./cmd/api"] }
build-ui:   { stage: build, script: ["npm ci && npm run build"] }
test-ui:    { stage: test,  script: ["npm test"] }   # waits for slow build-go too`},
  {file:'Try: DAG edges with needs: so each track moves at its own speed',lang:'yaml',code:`stages: [build, test]
build-go: { stage: build, script: ["go build -o bin/api ./cmd/api"] }
build-ui: { stage: build, script: ["npm ci && npm run build"], artifacts: { paths: ["web/dist/"] } }
test-ui:
  stage: test
  needs: ["build-ui"]          # starts immediately when build-ui finishes
  script: ["npm test"]`}],
 say:`I keep stages for readability and use needs: to form a DAG so independent tracks start as soon as their real prerequisites finish.`},

{id:'gitlab-rules',short:'Rules & workflow',title:`Controlling pipelines with workflow:rules and job rules:`,
 body:[
  `Modern GitLab CI replaces legacy [[only:]]/[[except:]] with [[rules:]], an ordered list of [[if:]], [[changes:]], and [[exists:]] clauses evaluated top to bottom—the first match wins. A classic trap is adding [[if: '$CI_PIPELINE_SOURCE == "merge_request_event"']] to a job without a top-level [[workflow:rules:]] block: pushing to a branch that has an open MR triggers two full pipelines (one branch pipeline and one MR pipeline), burning double runner capacity.`,
  `Solve duplicate pipelines once at the pipeline root with [[workflow:rules:]]: run MR pipelines when an MR is open, run branch pipelines for protected default/release branches and tags, and skip redundant branch runs when [[$CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS]] is set. Use [[changes:]] carefully—on scheduled or new-branch pushes without a base compare ref, [[changes:]] evaluates true unless constrained by [[compare_to:]].`],
 analogy:`workflow:rules is the bouncer at the club door deciding whether a pipeline enters at all; job rules: decide which rooms inside that pipeline open.`,
 codes:[
  {file:'Instead of: job rules without workflow:rules (duplicate pipelines on every MR push)',lang:'yaml',code:`test:
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
    - if: '$CI_COMMIT_BRANCH'   # fires a SECOND pipeline on the same push when an MR is open`},
  {file:'Try: top-level workflow:rules preventing branch + MR duplicates',lang:'yaml',code:`workflow:
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
    - if: '$CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS'
      when: never
    - if: '$CI_COMMIT_BRANCH || $CI_COMMIT_TAG'`}],
 say:`I use top-level workflow:rules to prevent duplicate branch and MR pipelines, and first-match job rules: instead of legacy only/except.`},

{id:'artifacts-cache',short:'Artifacts vs cache',title:`Artifacts vs cache: guaranteed handoffs vs best-effort speed`,
 body:[
  `[[artifacts:]] pass build outputs—compiled binaries, Docker image digests in [[reports:dotenv]], JUnit XML test reports, coverage files—from an upstream job to downstream jobs in the same pipeline, and optionally to the GitLab UI. GitLab guarantees artifact upload and download across distributed runners. Always set [[expire_in:]] (for example [[7 days]]) so object storage does not grow without bound.`,
  `[[cache:]] is strictly a best-effort performance optimization for external dependencies (Go module cache, [[node_modules]], Maven [[.m2]], pip wheels) shared across pipelines. A cache can be evicted, cold on a new autoscaled runner, or stale; your build must still pass if the cache is empty. Key caches by lockfile hashes ([[cache:key:files: [go.sum]]]) and set [[policy: pull]] on read-only test jobs so they do not waste time re-uploading an unchanged archive.`],
 analogy:`Artifacts are the cooked meal passed from kitchen to waiter (required); cache is pre-chopped vegetables in the fridge (faster when present, recoverable if empty).`,
 codes:[
  {file:'Instead of: passing a compiled binary through cache:',lang:'yaml',code:`build-go:
  script: ["go build -o bin/checkout ./cmd/checkout"]
  cache:
    paths: ["bin/checkout"]    # breaks whenever test/deploy lands on a cold runner`},
  {file:'Try: artifacts for build outputs, lockfile-keyed cache for dependencies',lang:'yaml',code:`build-go:
  cache:
    key: { files: ["go.sum"] }
    paths: [".cache/go-mod/"]
  script: ["go build -o bin/checkout ./cmd/checkout"]
  artifacts:
    paths: ["bin/checkout"]
    expire_in: 3 days`}],
 say:`Artifacts are guaranteed handoffs for build outputs and reports; cache is best-effort acceleration keyed by lockfiles with policy: pull on consumer jobs.`},

{id:'runners-kaniko',short:'Runners & Kaniko',title:`GitLab Runners, Docker-in-Docker risks and rootless Kaniko builds`,
 body:[
  `GitLab Runners poll GitLab over HTTPS and execute jobs via an executor—commonly [[docker]] or [[kubernetes]] for ephemeral isolated containers, or [[shell]] only for tightly locked-down hosts. Building container images inside containers often leads teams to enable [[docker:dind]] with [[privileged: true]] or to mount [[/var/run/docker.sock]]. Both patterns grant root-equivalent host escape paths to any contributor who can edit [[.gitlab-ci.yml]] in a feature branch.`,
  `Rootless builders such as [[Kaniko]] or rootless [[BuildKit]] eliminate the Docker daemon and privileged flag entirely: Kaniko unpacks the base image filesystem in userspace, runs each [[Dockerfile]] instruction, snapshots layer diffs ([[--snapshot-mode=redo]]), and pushes directly to the registry with remote layer caching ([[--cache=true]]). Separate untrusted merge-request runners from protected release runners using runner [[tags:]].`],
 analogy:`Mounting docker.sock is handing every guest the hotel master key just so they can use the coffee machine; Kaniko gives them a sealed pod brewer in their own room.`,
 codes:[
  {file:'Instead of: privileged Docker-in-Docker on shared runners',lang:'yaml',code:`build-image:
  image: docker:27
  services: ["docker:27-dind"]   # requires privileged = true on the runner
  script:
    - docker build -t $CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA .
    - docker push $CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA`},
  {file:'Try: rootless Kaniko pushing an immutable digest on unprivileged pods',lang:'yaml',code:`build-image:
  image: { name: gcr.io/kaniko-project/executor:v1.23.2-debug, entrypoint: [""] }
  script:
    - /kaniko/executor --context "$CI_PROJECT_DIR" --dockerfile Dockerfile
      --cache=true --destination "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
      --digest-file image.digest`}],
 say:`I avoid privileged Docker-in-Docker and host socket mounts on shared runners by using rootless Kaniko or BuildKit and isolating protected release runners via tags.`},

{id:'envs-vars',short:'Envs & secrets',title:`Environments, protected variables and deployment serialization`,
 body:[
  `GitLab [[environment:]] blocks link deployment jobs to live targets (staging, production), track deployment history, support [[on_stop:]] teardown jobs for ephemeral review apps, and scope CI/CD variables by environment name. Mark production credentials [[Protected]] (injected only on protected branches/tags) and [[Masked]] (scrubbed from job logs), and prefer [[File]] type variables for certificates or kubeconfigs.`,
  `Protected branches are not enough if two merges race to deploy: two concurrent pipelines on [[main]] can interleave Terraform applies or Helm upgrades and roll production backward. Adding [[resource_group: prod-deploy]] enforces a mutex across pipelines so only one job targets that environment at a time, while [[process_mode: newest_first]] or [[oldest_first]] controls queue order.`],
 analogy:`Protected variables lock the vault to authorized staff; resource_group is the single-lane bridge light that prevents two delivery trucks from colliding mid-span.`,
 codes:[
  {file:'Instead of: unprotected deploy vars and concurrent rollouts',lang:'yaml',code:`deploy-prod:
  script: ["helm upgrade --install checkout ./chart --set token=$PROD_TOKEN"]
  # no environment scope, no protected branch check, two pushes can race`},
  {file:'Try: environment-scoped, protected, serialized rollout',lang:'yaml',code:`deploy-prod:
  environment: { name: production, url: https://checkout.example.com }
  resource_group: prod-deploy
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
  script: ["helm upgrade --install checkout ./chart --atomic"]`}],
 say:`I scope secrets to protected environments, prevent concurrent rollout races with resource_group, and keep production credentials off unprotected feature branches.`},

{id:'jenkins-pipelines',short:'Declarative vs Scripted',title:`Jenkins Pipelines: Declarative vs Scripted and CPS gotchas`,
 body:[
  `A [[Jenkinsfile]] stores pipeline-as-code in Git. [[Declarative Pipeline]] wraps work in a structured [[pipeline {}]] block with [[agent]], [[options]], [[stages]], [[environment]], and [[post {}]]—providing built-in syntax validation, restart-from-stage support, and clean readability. [[Scripted Pipeline]] starts with [[node {}]] and runs arbitrary Groovy, which is powerful for dynamic matrix generation but harder to lint and standardize across dozens of teams.`,
  `Default to Declarative and drop into a small [[script {}]] block only when you genuinely need imperative loops. Both styles run on Jenkins' Continuation-Passing Style (CPS) Groovy engine, which serializes pipeline state to disk after every step so pipelines survive controller restarts. Holding non-serializable objects (like [[JsonSlurper]] [[LazyMap]] or iterators) across a pipeline step triggers [[NotSerializableException]] unless isolated in a [[@NonCPS]] helper that calls no pipeline steps.`],
 analogy:`Declarative is a pre-flight checklist with clear safety gates; Scripted is freehand flight notes where one stray variable can stall the autopilot on restart.`,
 codes:[
  {file:'Instead of: unstructured Scripted pipeline holding non-serializable state',lang:'java',code:`node {
  def parsed = new groovy.json.JsonSlurper().parseText(readFile('meta.json'))
  sh "echo \${parsed.version}"   // LazyMap is not Serializable across CPS steps
}`},
  {file:'Try: Declarative pipeline with explicit agent, post block and safe JSON read',lang:'java',code:`pipeline {
  agent none
  options { timestamps(); timeout(time: 20, unit: 'MINUTES') }
  stages {
    stage('Test') {
      agent { docker { image 'golang:1.22.5@sha256:...' } }
      steps { sh 'go test ./...' }
    }
  }
  post { always { junit 'reports/*.xml' } }
}`}],
 say:`I standardize on Declarative Jenkinsfiles for validation and restartability, keep imperative escapes tiny, and avoid CPS serialization errors by using readJSON or @NonCPS helpers.`},

{id:'jenkins-scaling',short:'Agents & libraries',title:`Jenkins scaling, credentials binding and pinned Shared Libraries`,
 body:[
  `Never run builds on the Jenkins [[built-in]] controller node: set its executor count to [[0]]. The controller orchestrates jobs, serves the UI/webhooks, and stores encrypted credentials; compiling code or running untrusted PR scripts on it causes JVM heap exhaustion and exposes the controller filesystem. Instead, use [[agent none]] at the pipeline top and dispatch stages to ephemeral Kubernetes pods or autoscaled VM agents selected by label.`,
  `Bind secrets exclusively with [[withCredentials]] and reference them inside single-quoted [[sh '... $API_TOKEN ...']] strings—never double-quoted Groovy GStrings, which expand the secret before the shell runs and can bypass masking or expose it in process args. Extract common build logic into a Jenkins [[Shared Library]] ([[vars/]]) and always pin consumers to an immutable tag or commit SHA ([[@Library('platform-ci@v2.4.1') _]]) so library changes never break every repo simultaneously.`],
 analogy:`The Jenkins controller is the air-traffic control tower: you never land cargo planes on top of the tower, and every pilot uses a versioned flight manual.`,
 codes:[
  {file:'Instead of: running on controller, GString secret leak and floating @main library',lang:'java',code:`@Library('platform-ci@main') _
pipeline {
  agent any   // can land on built-in controller if executors > 0
  stages { stage('Push') { steps {
    withCredentials([string(credentialsId: 'reg-tok', variable: 'TOK')]) {
      sh "curl -H 'Authorization: Bearer \${TOK}' https://reg.internal" // Groovy interpolation leak
    }
  } } }
}`},
  {file:'Try: pinned library, labeled ephemeral agent and single-quoted shell secret',lang:'java',code:`@Library('platform-ci@v2.4.1') _
pipeline {
  agent { label 'ephemeral-k8s' }
  stages { stage('Push') { steps {
    withCredentials([string(credentialsId: 'reg-tok', variable: 'TOK')]) {
      sh 'curl -fsS -H "Authorization: Bearer $TOK" https://reg.internal'
    }
  } } }
}`}],
 say:`I set built-in controller executors to zero, run builds on ephemeral labeled agents, bind credentials in single-quoted shell blocks, and pin Shared Libraries to immutable tags.`},

{id:'gerrit-workflow',short:'Gerrit patch sets',title:`Gerrit workflow: refs/for/main, Change-Id and atomic patch sets`,
 body:[
  `Unlike GitHub/GitLab pull requests that track a mutable feature branch of many commits, Gerrit reviews individual commits as atomic Changes. Developers push to the magic ref [[refs/for/main]] (not [[refs/heads/main]]), and Gerrit creates a Change number (e.g., [[1042]]) with Patch Set 1 stored at [[refs/changes/42/1042/1]]. Each commit message carries a [[Change-Id: I...]] trailer generated automatically by Gerrit's [[commit-msg]] Git hook.`,
  `To address review feedback, you do not add "fix lint" follow-up commits: you edit your files, run [[git commit --amend]] while keeping the identical [[Change-Id]] trailer, and push [[HEAD:refs/for/main]] again. Gerrit records Patch Set 2 and renders an exact diff between PS1 and PS2 so reviewers only inspect what changed. Multi-commit features form an ordered Relation Chain where each commit is reviewed and verified independently yet stacked cleanly.`],
 analogy:`A pull request is a folder of loose sticky notes stapled together at the end; a Gerrit change is a numbered manuscript revised in place with clean edition-to-edition redlines.`,
 codes:[
  {file:'Instead of: pushing directly to main or stacking "fixup" commits',lang:'sh',code:`git commit -m "Add idempotency check"
git push origin main                      # rejected by Gerrit; bypasses review
git commit -m "fix typo"                  # creates a second unrelated Gerrit change`},
  {file:'Try: commit-msg hook, refs/for/main and amend for Patch Set 2',lang:'sh',code:`curl -Lo .git/hooks/commit-msg https://gerrit.example.com/tools/hooks/commit-msg
chmod +x .git/hooks/commit-msg
git commit -m "Enforce idempotency keys on checkout POST"
git push origin HEAD:refs/for/main        # creates Change 1042, Patch Set 1
# ... address review comment ...
git commit --amend --no-edit              # preserves Change-Id trailer
git push origin HEAD:refs/for/main        # uploads Patch Set 2`}],
 say:`Gerrit reviews atomic commits pushed to refs/for/main; preserving the Change-Id trailer on git commit --amend iterates cleanly through Patch Sets with inter-patch-set diffs.`},

{id:'gerrit-labels',short:'Labels & submit',title:`Gerrit labels, Submit Requirements and submit strategies`,
 body:[
  `Gerrit gates submission through configurable voting labels stored in the [[refs/meta/config]] branch ([[project.config]]). The standard pair is [[Code-Review]] ([[-2]] veto to [[+2]] maintainer approval) and [[Verified]] ([[-1]] failed to [[+1]] passed, granted exclusively to CI service accounts). Modern Gerrit evaluates [[Submit Requirements]] using predicate expressions (such as [[label:Code-Review=MAX -label:Code-Review=MIN]]) and controls vote stickiness via [[copyCondition]]—typically copying [[Code-Review +2]] across trivial rebases or commit-message edits while dropping [[Verified +1]] on any code change.`,
  `Choosing the right [[submitType]] shapes Git history and merge throughput. [[Fast Forward Only]] keeps linear history but blocks submission whenever main moves; [[Merge If Necessary]] creates merge commits; [[Cherry Pick]] ignores parent relation chains; and [[Rebase If Necessary]] gives most teams the sweet spot—linear history with automatic server-side rebase whenever there is no textual conflict.`],
 analogy:`Code-Review +2 is the architect signing off on the blueprint, Verified +1 is the building inspector testing the wiring, and Rebase If Necessary aligns your floor cleanly on top of the latest foundation.`,
 codes:[
  {file:'Instead of: sticky Verified votes and manual-rebase bottlenecks',lang:'props',code:`[submit]
  action = fast forward only
[label "Verified"]
  copyCondition = is:ANY   # dangerous: old +1 survives broken Patch Set 2`},
  {file:'Try: Rebase If Necessary and Verified reset on code changes',lang:'props',code:`[submit]
  action = rebase if necessary
[label "Verified"]
  function = NoBlock
  value = -1 Fails
  value = 0 No score
  value = +1 Verified
  copyCondition = changekind:NO_CODE_CHANGE OR changekind:TRIVIAL_REBASE`}],
 say:`I pair Rebase If Necessary with Submit Requirements that keep Verified owned by CI and reset it whenever code changes, while preserving Code-Review across trivial rebases.`},

{id:'gerrit-ci-bridge',short:'CI + Gerrit bridge',title:`Integrating Jenkins and GitLab CI with Gerrit Trigger and webhooks`,
 body:[
  `Gerrit does not execute builds itself; it emits lifecycle events ([[patchset-created]], [[comment-added]], [[change-merged]]) over SSH [[stream-events]] or HTTP webhooks. Jenkins typically consumes these via the [[Gerrit Trigger]] or [[Gerrit Code Review]] plugin, while GitLab CI integrates via Gerrit webhooks or repository replication mirrors (triggering post-merge release pipelines when Gerrit submits to [[main]]).`,
  `Two rules prevent subtle CI failures with Gerrit. First, pre-merge verification MUST fetch the exact patch set refspec ([[$GERRIT_REFSPEC]], e.g. [[refs/changes/42/1042/2]]) onto [[FETCH_HEAD]]—checking out [[origin/main]] silently tests already-merged code and votes false [[Verified +1]]. Second, configure superseded-build cancellation ([[abortPrevious]] / Gerrit Trigger's "Build Current Patches Only") so rapid Patch Set 2/3 uploads do not starve agents or post stale votes onto older patch sets.`],
 analogy:`Fetching origin/main instead of refs/changes/... is like inspecting yesterday's sample bottle while stamping "Approved" on today's batch.`,
 codes:[
  {file:'Instead of: checking out main on a Gerrit Trigger event',lang:'sh',code:`git fetch origin main
git checkout -f origin/main        # tests merged main, NOT the unmerged patch set!
go test ./...
ssh gerrit review $GERRIT_CHANGE_NUMBER,$GERRIT_PATCHSET_NUMBER --verified +1`},
  {file:'Try: fetching the exact Gerrit refspec and voting on that patch set',lang:'sh',code:`git fetch --depth=1 origin "$GERRIT_REFSPEC"
git checkout -f FETCH_HEAD
go test -race ./...
ssh -p 29418 ci@gerrit.example.com gerrit review \
  "$GERRIT_CHANGE_NUMBER,$GERRIT_PATCHSET_NUMBER" --verified +1 -m "CI passed"`}],
 say:`Pre-merge Gerrit CI must fetch $GERRIT_REFSPEC onto FETCH_HEAD, abort superseded patch-set runs, and post its Verified vote against that exact change and patch-set number.`},

{id:'supply-chain',short:'Supply-chain security',title:`Reproducible builds, digest pinning, OIDC tokens and artifact signing`,
 body:[
  `A green pipeline is meaningless if its inputs or outputs can be silently swapped. Pin container base images, CI runner images, and Jenkins Shared Libraries to immutable digests or tags ([[golang:1.22.5@sha256:...]], never [[:latest]]) and lock dependency trees ([[go.sum]], [[package-lock.json]], [[--frozen-lockfile]]) so rebuilding commit X next month yields identical inputs.`,
  `Eliminate long-lived static cloud keys in CI variables by exchanging short-lived [[OIDC ID tokens]] ([[id_tokens:]] in GitLab CI or workload identity federation on Jenkins agents) for scoped, minutes-long cloud credentials bound to repository, branch, and environment claims. Finally, sign the pushed image's [[@sha256]] digest—never a mutable tag—using [[Cosign]] keyless OIDC signing and attach an SBOM / SLSA provenance attestation verified by Kubernetes admission control before rollout.`],
 analogy:`Deploying :latest with a shared static password is shipping an unsealed box with a photocopied badge; digest pinning plus OIDC Cosign is a tamper-evident seal notarized at the factory door.`,
 codes:[
  {file:'Instead of: mutable :latest tags and long-lived static cloud keys',lang:'yaml',code:`deploy:
  image: alpine:latest
  variables:
    AWS_SECRET_ACCESS_KEY: $STATIC_PROD_KEY   # never rotates; leaked = full breach
  script: ["kubectl set image deploy/api api=registry.example.com/api:main"]`},
  {file:'Try: pinned image digest, short-lived OIDC token and Cosign signing',lang:'yaml',code:`sign-and-deploy:
  image: gcr.io/projectsigstore/cosign:v2.4.0@sha256:4a8d...19bc
  id_tokens:
    SIGSTORE_ID_TOKEN: { aud: sigstore }
  script:
    - cosign sign --yes "$CI_REGISTRY_IMAGE@$IMAGE_DIGEST"
    - kubectl set image deploy/api "api=$CI_REGISTRY_IMAGE@$IMAGE_DIGEST"`}],
 say:`I pin base images and libraries by immutable digest, replace static CI cloud keys with short-lived OIDC tokens, and sign and deploy @sha256 digests rather than mutable tags.`},

{id:'pipeline-speed',short:'Pipeline speed',title:`Optimizing CI latency: critical path, sharding and shallow clones`,
 body:[
  `Fast CI is a multiplier on review velocity. Start by measuring the pipeline's critical path—not total CPU minutes—because shaving 2 minutes off a non-critical lint job saves zero seconds of developer wait time. Use [[GIT_DEPTH: 1]] (shallow clones) for build/test jobs that do not inspect full history, enable remote build and Docker layer caches (Kaniko [[--cache=true]], Bazel/Gradle remote cache), and put sub-minute lint and compile checks first so broken commits fail fast.`,
  `When a single test suite dominates the critical path, split it horizontally with GitLab [[parallel: 4]] (using [[$CI_NODE_INDEX]] / [[$CI_NODE_TOTAL]]) or Jenkins Declarative [[parallel { stage(...) }]] across multiple agents, balancing shards by historical test duration rather than alphabetical file count. Always enable auto-cancellation ([[interruptible: true]] in GitLab, [[disableConcurrentBuilds(abortPrevious: true)]] in Jenkins) so rapid pushes never queue behind obsolete builds.`],
 analogy:`Optimizing a non-critical job is like painting the spare tire while the engine is disassembled; profile the critical path, shard the slowest stage, and drop stale work immediately.`,
 codes:[
  {file:'Instead of: full-history clone and one 16-minute serial test job',lang:'yaml',code:`test-all:
  script:
    - go test -v ./...        # single runner, 16 min, full git history cloned every time`},
  {file:'Try: shallow clone, interruptible auto-cancel and 4-way test sharding',lang:'yaml',code:`test-unit:
  interruptible: true
  variables: { GIT_DEPTH: "1" }
  parallel: 4
  script:
    - ./scripts/run-shard.sh "$CI_NODE_INDEX" "$CI_NODE_TOTAL"`}],
 say:`I profile the critical path first, cut checkout overhead with shallow clones, shard the bottleneck test suite in parallel across agents, and auto-cancel superseded builds.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Author a GitLab CI DAG pipeline with workflow:rules`,
 what:`Build the base .gitlab-ci.yml for checkout-api using top-level workflow:rules to eliminate duplicate branch and MR pipelines, then connect build-ui and test-ui with needs: so frontend tests skip waiting for the slower Go build. Predict how fast test-ui completes compared with strict stage ordering.`,
 files:[{name:`.gitlab-ci.yml`,lang:`yaml`,code:`stages:
  - build
  - test

workflow:
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
    - if: '$CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS'
      when: never
    - if: '$CI_COMMIT_BRANCH || $CI_COMMIT_TAG'

default:
  interruptible: true

build-go:
  stage: build
  image: golang:1.22.5-bookworm
  script:
    - go build -o bin/checkout ./cmd/checkout

build-ui:
  stage: build
  image: node:20.17-bookworm-slim
  script:
    - npm ci --prefer-offline
    - npm run build
  artifacts:
    paths: ["web/dist/"]
    expire_in: 1 day

test-ui:
  stage: test
  image: node:20.17-bookworm-slim
  needs: ["build-ui"]
  script:
    - npm test -- --ci`}],
 hood:`Because workflow:rules blocks the redundant branch pipeline whenever an open MR exists, pushing to the feature branch creates exactly one pipeline. With needs: ["build-ui"], test-ui downloads web/dist/ and begins at t=40 s while build-go is still compiling, cutting 50 s off UI feedback.`,
 run:{cmd:`$ glab ci lint .gitlab-ci.yml && git push origin feat/idempotency
Valid YAML: .gitlab-ci.yml (workflow:rules active, 3 jobs, 1 DAG edge)
Pipeline #48120 created (source: merge_request_event; branch pipeline skipped)
  [00:00] build-go   started  (runner: k8s-general-04)
  [00:00] build-ui   started  (runner: k8s-general-07)
  [00:40] build-ui   passed   (uploaded artifact web/dist/, 4.2 MB)
  [00:41] test-ui    started  (needs: [build-ui] satisfied; build-go still running)
  [01:30] build-go   passed
  [01:41] test-ui    passed   (total UI feedback: 101s vs 151s under stage barrier)`}},

{title:`Separate guaranteed artifacts: from lockfile-keyed cache:`,
 what:`Configure build-go to cache Go module downloads keyed by go.sum while passing the compiled bin/checkout binary and JUnit report via artifacts:, and set cache policy: pull on test-go. Predict what happens if test-go runs on a brand-new runner with an empty cache.`,
 files:[{name:`.gitlab-ci.yml (artifacts & cache)`,lang:`yaml`,code:`variables:
  GOPATH: "$CI_PROJECT_DIR/.go"

.go-cache:
  cache:
    key:
      files:
        - go.sum
    paths:
      - .go/pkg/mod/
    policy: pull-push

build-go:
  stage: build
  extends: .go-cache
  image: golang:1.22.5-bookworm
  script:
    - go build -trimpath -o bin/checkout ./cmd/checkout
  artifacts:
    paths:
      - bin/checkout
    expire_in: 3 days

test-go:
  stage: test
  extends: .go-cache
  cache:
    policy: pull
  image: golang:1.22.5-bookworm
  needs: ["build-go"]
  script:
    - ./bin/checkout --version
    - go test -v ./... | tee test.out
  artifacts:
    when: always
    reports:
      junit: report.xml
    expire_in: 7 days`}],
 hood:`GitLab always downloads artifacts from jobs listed in needs:, so bin/checkout is guaranteed present on any autoscaled runner. The .go/pkg/mod/ cache speeds up downloads when warm, degrades gracefully on a cold runner, and policy: pull avoids unnecessary cache re-uploads from test-go.`,
 run:{cmd:`$ glab ci trace test-go --pipeline 48121
Checking cache for 9a3f8e1c-go.sum-protected...
WARNING: cache miss on fresh runner k8s-autoscale-19 (continuing without cache)
Downloading artifacts for build-go (982104)...
  bin/checkout -> extracted (18.4 MB, verified)
$ ./bin/checkout --version
checkout-api commit=a8c3f1d
$ go test -v ./...
PASS ok github.com/acme/checkout/internal/orders 1.42s
Skipping cache upload (cache policy: pull)
Uploading artifacts for successful job (report.xml, expire_in: 7 days)`}},

{title:`Build a container image rootlessly with Kaniko and pinned digests`,
 what:`Pin the multi-stage Dockerfile base images to @sha256 digests and replace privileged docker:dind with rootless Kaniko in .gitlab-ci.yml, emitting the resulting image digest into a dotenv artifact. Predict why Kaniko works without privileged: true.`,
 files:[{name:`Dockerfile`,lang:`docker`,code:`FROM golang:1.22.5-bookworm@sha256:6b8c4e91a0d2f5c31e9a4b7d8e1c2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -o /out/checkout ./cmd/checkout

FROM gcr.io/distroless/static-debian12@sha256:1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809
USER nonroot:nonroot
COPY --from=builder /out/checkout /checkout
ENTRYPOINT ["/checkout"]`},
  {name:`.gitlab-ci.yml (kaniko job)`,lang:`yaml`,code:`package-image:
  stage: package
  image:
    name: gcr.io/kaniko-project/executor:v1.23.2-debug
    entrypoint: [""]
  needs: ["test-go"]
  script:
    - /kaniko/executor
      --context "$CI_PROJECT_DIR"
      --dockerfile "$CI_PROJECT_DIR/Dockerfile"
      --cache=true
      --snapshot-mode=redo
      --destination "$CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA"
      --digest-file image.digest
    - echo "IMAGE_DIGEST=$(cat image.digest)" > build.env
  artifacts:
    reports:
      dotenv: build.env
    expire_in: 7 days`}],
 hood:`Kaniko executes Dockerfile layers in userspace without talking to a Docker daemon or requiring Linux privileged capabilities. Writing IMAGE_DIGEST to a dotenv artifact lets downstream sign and deploy jobs reference the exact immutable content hash.`,
 run:{cmd:`$ glab ci trace package-image --pipeline 48122
Running on unprivileged pod runner-kaniko-03 (privileged=false, allowPrivilegeEscalation=false)
INFO[0001] Resolved base image golang@sha256:6b8c4e91...
INFO[0006] Found cached layer registry.example.com/checkout/cache:go-mod
INFO[0019] Taking snapshot of files (mode=redo)...
INFO[0024] Pushed registry.example.com/checkout:a8c3f1d
INFO[0024] Digest written to image.digest: sha256:9f2c7b4a81e4...
Uploading dotenv artifact: build.env (IMAGE_DIGEST=sha256:9f2c7b4a81e4...)`}},

{title:`Gate production deploys with environment:, resource_group: and OIDC`,
 what:`Wire a protected main-only production deploy job that mints a short-lived GitLab OIDC token (id_tokens:), exchanges it for scoped STS credentials, deploys the pinned @sha256 digest, and serializes concurrent merges with resource_group:. Predict what happens when two commits land 15 seconds apart.`,
 files:[{name:`.gitlab-ci.yml (deploy-prod)`,lang:`yaml`,code:`deploy-prod:
  stage: deploy
  image: bitnami/kubectl:1.30.4@sha256:3c9e7a1b2d4f5061728394a5b6c7d8e9f0a1b2c3d4e5f60718293a4b5c6d7e8f
  needs:
    - job: package-image
      artifacts: true
  environment:
    name: production
    url: https://checkout.example.com
  resource_group: prod-deploy
  id_tokens:
    CLOUD_ID_TOKEN:
      aud: https://sts.example.com
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
  script:
    - ./scripts/exchange-oidc.sh "$CLOUD_ID_TOKEN" "arn:aws:iam::123456789012:role/gitlab-prod-deploy"
    - kubectl -n prod set image deploy/checkout "api=$CI_REGISTRY_IMAGE@$IMAGE_DIGEST"
    - kubectl -n prod rollout status deploy/checkout --timeout=180s`}],
 hood:`GitLab injects CLOUD_ID_TOKEN signed with its JWKS key and scoped to project, ref_protected=true, and environment=production. The cloud STS trust policy rejects tokens from unprotected branches, while resource_group: prod-deploy queues the second merge until the first rollout finishes cleanly.`,
 run:{cmd:`$ glab ci status --branch main
Pipeline #48122 deploy-prod: running  (resource_group: prod-deploy lock acquired)
Pipeline #48123 deploy-prod: waiting_for_resource (queued behind #48122)
--- deploy-prod (#48122) ---
OIDC JWT claims verified: project=platform/checkout ref=main ref_protected=true env=production
Assumed temporary role gitlab-prod-deploy (expires in 900s; no static keys used)
deployment.apps/checkout image updated to registry.example.com/checkout@sha256:9f2c7b4a81e4...
deployment "checkout" successfully rolled out (3/3 pods ready)
Pipeline #48123 deploy-prod: lock acquired -> starting rollout`}},

{title:`Write a Declarative Jenkinsfile with ephemeral agents and withCredentials`,
 what:`Build a production Declarative Jenkinsfile that sets agent none at the root (never touching the built-in controller), aborts superseded builds on new pushes, binds a registry credential safely in a single-quoted shell block, and archives JUnit results in post { always {} }. Predict what happens if a second push arrives mid-run.`,
 files:[{name:`Jenkinsfile`,lang:`java`,code:`pipeline {
  agent none
  options {
    timestamps()
    timeout(time: 15, unit: 'MINUTES')
    disableConcurrentBuilds(abortPrevious: true)
  }
  stages {
    stage('Test & Scan') {
      agent { label 'k8s-golang-1-22' }
      steps {
        sh 'go test -race -v ./... | go-junit-report > junit.xml'
        withCredentials([string(credentialsId: 'sonar-token', variable: 'SONAR_TOK')]) {
          sh 'sonar-scanner -Dsonar.login="$SONAR_TOK"'
        }
      }
      post {
        always {
          junit allowEmptyResults: false, testResults: 'junit.xml'
        }
      }
    }
  }
}`}],
 hood:`With agent none at the top and controller executors set to 0, the controller only tracks pipeline state while an ephemeral Kubernetes agent pod runs the Go build and scan. Single quotes ensure Groovy never expands SONAR_TOK into the command string before Jenkins masks it, and abortPrevious: true frees the pod immediately when a newer commit arrives.`,
 run:{cmd:`$ jenkins-cli build platform/checkout/main -f
[Pipeline] Start of Pipeline (controller executors: 0/0 - orchestration only)
[Pipeline] Aborting previous build #410 (superseded by #411 via abortPrevious)
[Pipeline] Allocated ephemeral agent pod k8s-golang-1-22-9x4q2
[Pipeline] sh
+ go test -race -v ./...
[Pipeline] withCredentials (masking SONAR_TOK)
+ sonar-scanner -Dsonar.login=****
[Pipeline] junit: Recording 64 test results (0 failures)
Finished: SUCCESS (agent pod k8s-golang-1-22-9x4q2 terminated)`}},

{title:`Extract repeatable Jenkins logic into a pinned Shared Library`,
 what:`Move standardized Go build, test and JUnit reporting into a shared library step vars/goServicePipeline.groovy and consume it from checkout-api pinned to immutable tag v2.4.1. Predict how pinned repos behave when a breaking refactor lands on the library's main branch.`,
 files:[{name:`vars/goServicePipeline.groovy`,lang:`java`,code:`def call(Map cfg = [:]) {
  String agentLabel = cfg.get('agentLabel', 'k8s-golang-1-22')
  String testFlags  = cfg.get('testFlags', '-race')
  pipeline {
    agent { label agentLabel }
    options {
      timeout(time: 15, unit: 'MINUTES')
      disableConcurrentBuilds(abortPrevious: true)
    }
    stages {
      stage('Verify') {
        steps {
          sh "go vet ./..."
          sh "go test \${testFlags} ./... | go-junit-report > junit.xml"
        }
      }
    }
    post { always { junit 'junit.xml' } }
  }
}`},
  {name:`Jenkinsfile (consumer)`,lang:`java`,code:`@Library('platform-ci@v2.4.1') _

goServicePipeline(
  agentLabel: 'k8s-golang-1-22',
  testFlags: '-race -count=1'
)`}],
 hood:`Shared Libraries let platform teams standardize timeouts, agent labels, and reporting across dozens of services without copy-pasting 100-line Jenkinsfiles. Pinning @v2.4.1 guarantees reproducible builds even if platform-ci main changes, allowing teams to upgrade deliberately via tested release PRs.`,
 run:{cmd:`$ jenkins-cli build platform/checkout/main -f
Loading library platform-ci@v2.4.1 (resolved commit: 7e2a91c0)
Checking out vars/goServicePipeline.groovy
Running on k8s-golang-1-22-m2p9k
+ go vet ./...
+ go test -race -count=1 ./...
Recording JUnit results: 64 passed, 0 failed
Note: breaking refactor on platform-ci@main (commit f14b09d) did not affect pinned tag v2.4.1`}},

{title:`Push an atomic Gerrit change and iterate to Patch Set 2`,
 what:`Install Gerrit's commit-msg hook, create a single atomic commit with a Change-Id trailer, push it to refs/for/main for review, and then amend the commit to upload Patch Set 2 after review feedback. Predict how many open Gerrit changes exist after the second push.`,
 files:[{name:`gerrit-workflow.sh`,lang:`sh`,code:`#!/usr/bin/env bash
set -euo pipefail
curl -fsSL -o .git/hooks/commit-msg https://gerrit.example.com/tools/hooks/commit-msg
chmod +x .git/hooks/commit-msg

git checkout -b idempotency-fix origin/main
git add internal/orders/handler.go internal/orders/handler_test.go
git commit -m "Enforce Idempotency-Key header on POST /v1/orders"
git push origin HEAD:refs/for/main

# After reviewer requests an edge-case test:
git add internal/orders/handler_test.go
git commit --amend --no-edit
git push origin HEAD:refs/for/main`}],
 hood:`The commit-msg hook appends a deterministic-format Change-Id: I... trailer on initial commit. Because git commit --amend --no-edit preserves that trailer, Gerrit matches the second push to Change 1042 and creates Patch Set 2 (refs/changes/42/1042/2) instead of opening a duplicate review.`,
 run:{cmd:`$ ./gerrit-workflow.sh
[idempotency-fix 4c91a2e] Enforce Idempotency-Key header on POST /v1/orders
  Change-Id: I9c4e2b7a1f8d30e6c5a1b2c3d4e5f60718293a4b
remote: Processing changes: refs: 1, new: 1, done
remote:   https://gerrit.example.com/c/checkout/+/1042 [NEW] (Patch Set 1)

--- after review feedback and git commit --amend ---
remote: Processing changes: refs: 1, updated: 1, done
remote:   https://gerrit.example.com/c/checkout/+/1042 [Patch Set 2]
Open Gerrit changes for this work: 1 (with clean PS1 -> PS2 diff)`}},

{title:`Configure Gerrit labels, Submit Requirements and Rebase If Necessary`,
 what:`Define refs/meta/config project.config with REBASE_IF_NECESSARY submission, CI-owned Verified (-1..+1) that resets on code changes, and Code-Review (-2..+2) that stays sticky across trivial rebases. Predict what happens when main advances before Submit and when Patch Set 3 edits code.`,
 files:[{name:`project.config (refs/meta/config)`,lang:`props`,code:`[submit]
  action = rebase if necessary
[label "Code-Review"]
  function = NoBlock
  defaultValue = 0
  value = -2 Do not submit
  value = -1 I would prefer this is not submitted as is
  value = 0 No score
  value = +1 Looks good to me, but someone else must approve
  value = +2 Looks good to me, approved
  copyCondition = changekind:TRIVIAL_REBASE OR changekind:NO_CODE_CHANGE
[label "Verified"]
  function = NoBlock
  defaultValue = 0
  value = -1 Fails
  value = 0 No score
  value = +1 Verified
  copyCondition = changekind:NO_CODE_CHANGE
[submit-requirement "Code-Review"]
  applicableIf = branch:refs/heads/main
  submittableIf = label:Code-Review=MAX AND -label:Code-Review=MIN
[submit-requirement "Verified"]
  applicableIf = branch:refs/heads/main
  submittableIf = label:Verified=MAX AND -label:Verified=MIN`}],
 hood:`Rebase If Necessary automatically replays a conflict-free approved change onto the latest main tip without creating merge commits. copyCondition preserves human Code-Review +2 across trivial rebases while dropping Verified +1 whenever Patch Set 3 modifies code, forcing CI to re-verify.`,
 run:{cmd:`$ ssh -p 29418 admin@gerrit.example.com gerrit query --format=TEXT change:1042
change 1042 (checkout, main) | submitType: REBASE_IF_NECESSARY
  Patch Set 2: Code-Review +2 (alice), Verified +1 (jenkins-ci) -> SUBMITTABLE
  Main advanced by 1 commit (no conflict) -> Gerrit auto-rebased onto main tip
  Simulation (Patch Set 3 edits handler.go):
    Code-Review +2 -> DROPPED (changekind: REWORK)
    Verified +1    -> DROPPED (changekind: REWORK; awaiting CI re-run)`}},

{title:`Wire Jenkins Gerrit Trigger to fetch $GERRIT_REFSPEC and vote Verified`,
 what:`Configure a Jenkins verification pipeline triggered by Gerrit patchset-created events that checks out $GERRIT_REFSPEC (never origin/main), runs tests on an ephemeral agent, and votes Verified +1 or -1 back to Gerrit against that exact change and patch set. Predict which ref Jenkins fetches.`,
 files:[{name:`Jenkinsfile (Gerrit verify)`,lang:`java`,code:`pipeline {
  agent { label 'k8s-golang-1-22' }
  options {
    timeout(time: 15, unit: 'MINUTES')
    disableConcurrentBuilds(abortPrevious: true)
  }
  stages {
    stage('Fetch Patch Set') {
      steps {
        sh 'git fetch --depth=1 origin "$GERRIT_REFSPEC" && git checkout -f FETCH_HEAD'
      }
    }
    stage('Verify') {
      steps {
        sh 'go vet ./... && go test -race ./...'
      }
    }
  }
  post {
    success {
      sshagent(['gerrit-ci-ssh']) {
        sh 'ssh -p 29418 ci@gerrit.example.com gerrit review "$GERRIT_CHANGE_NUMBER,$GERRIT_PATCHSET_NUMBER" --verified +1 -m "Passed: $BUILD_URL"'
      }
    }
    failure {
      sshagent(['gerrit-ci-ssh']) {
        sh 'ssh -p 29418 ci@gerrit.example.com gerrit review "$GERRIT_CHANGE_NUMBER,$GERRIT_PATCHSET_NUMBER" --verified -1 -m "Failed: $BUILD_URL"'
      }
    }
  }
}`}],
 hood:`Fetching $GERRIT_REFSPEC (refs/changes/42/1042/2) ensures Jenkins compiles and tests the exact unmerged patch set rather than stale main. Posting the vote inside post { success / failure } against $GERRIT_CHANGE_NUMBER,$GERRIT_PATCHSET_NUMBER keeps Gerrit labels synchronized with actual test outcomes.`,
 run:{cmd:`$ # Event received: patchset-created (change=1042, patchset=2, refspec=refs/changes/42/1042/2)
+ git fetch --depth=1 origin refs/changes/42/1042/2
+ git checkout -f FETCH_HEAD
HEAD is now at 9d72b14 Enforce Idempotency-Key header on POST /v1/orders
+ go vet ./... && go test -race ./...
PASS ok github.com/acme/checkout/internal/orders 1.38s
+ ssh -p 29418 ci@gerrit.example.com gerrit review 1042,2 --verified +1 -m "Passed: https://ci.example.com/job/checkout/813/"
Gerrit change 1042 Patch Set 2 -> Verified +1 recorded`}},

{title:`Shard slow tests in parallel and sign the digest with Cosign OIDC`,
 what:`Cut a 12-minute Go test suite down to ~3 minutes with GitLab CI parallel: 4 and shallow clones (GIT_DEPTH: 1), then attach a keyless OIDC Cosign signature and SBOM attestation to the immutable @sha256 image digest. Predict the test-stage wall time and why signing the digest beats signing a tag.`,
 files:[{name:`.gitlab-ci.yml (shard & sign)`,lang:`yaml`,code:`test-integration:
  stage: test
  image: golang:1.22.5-bookworm@sha256:6b8c4e91a0d2f5c31e9a4b7d8e1c2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e
  interruptible: true
  variables:
    GIT_DEPTH: "1"
  parallel: 4
  script:
    - PKGS=$(go list ./... | awk -v i="$CI_NODE_INDEX" -v n="$CI_NODE_TOTAL" '(NR-1)%n == (i-1)')
    - go test -race $PKGS

sign-image:
  stage: deploy
  image: gcr.io/projectsigstore/cosign:v2.4.0@sha256:4a8d9b1c2e3f405162738495a6b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e7f
  needs:
    - job: package-image
      artifacts: true
  id_tokens:
    SIGSTORE_ID_TOKEN:
      aud: sigstore
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
  script:
    - cosign sign --yes "$CI_REGISTRY_IMAGE@$IMAGE_DIGEST"
    - cosign verify --certificate-oidc-issuer https://gitlab.example.com --certificate-identity-regexp "^https://gitlab.example.com/platform/checkout//" "$CI_REGISTRY_IMAGE@$IMAGE_DIGEST"`}],
 hood:`Sharding packages deterministically across 4 concurrent runners turns a 12-minute serial suite into ~3.2 minutes wall time while GIT_DEPTH: 1 eliminates full-history fetches. Keyless Cosign exchanges SIGSTORE_ID_TOKEN for a short-lived Fulcio certificate bound to the exact GitLab repo and branch, signing the immutable @sha256 digest so a moved tag cannot spoof a verified image.`,
 run:{cmd:`$ glab ci status --pipeline 48125
  test-integration 1/4: passed (3m 08s)
  test-integration 2/4: passed (3m 14s)
  test-integration 3/4: passed (3m 02s)
  test-integration 4/4: passed (3m 19s)  <- wall time 3m 19s (down from 12m 10s)
  sign-image:
    Pushing signature to registry.example.com/checkout:sha256-9f2c7b4a81e4.sig
    tlog entry created with index 142889012
    Verified OK: issuer=https://gitlab.example.com identity=.../platform/checkout//.gitlab-ci.yml@refs/heads/main`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'gitlabci-q-01',short:`GitLab CI needs:`,q:`In .gitlab-ci.yml, what is the primary effect of adding needs: ["build-ui"] to job test-ui in stage test?`,
 opts:["test-ui starts as soon as build-ui finishes instead of waiting for other build jobs","test-ui merges its script into build-ui so both commands execute inside the exact same container process","test-ui automatically downloads artifacts from every job across all earlier stages regardless of listing","test-ui skips running on merge request pipelines unless build-ui fails with a non-zero exit code"],ans:0,
 exp:`needs: builds a DAG edge: test-ui launches as soon as build-ui succeeds (downloading only build-ui's artifacts by default) without waiting for unrelated jobs in stage build.`},

{id:'gitlabci-q-02',short:`Duplicate MR runs`,q:`Every push to a branch with an open Merge Request spawns two GitLab CI pipelines. What is the cleanest fix?`,
 opts:["Delete all rules: blocks from every job and switch the repository back to legacy only/except filters","Add workflow:rules to suppress branch pipelines when $CI_OPEN_MERGE_REQUESTS is set","Set allow_failure: true on the branch pipeline so GitLab automatically cancels the duplicate MR pipeline","Increase runner concurrency limits so both identical pipelines complete in parallel without queuing"],ans:1,
 exp:`workflow:rules evaluates once before pipeline creation; returning when: never for branch pushes while an MR is open eliminates duplicate branch + MR pipelines cleanly.`},

{id:'gitlabci-q-03',short:`Artifacts vs cache`,q:`Why should a compiled release binary be passed between GitLab CI jobs using artifacts: rather than cache:?`,
 opts:["Cache entries are permanently read-only and cannot store files generated during the script section","Artifacts are stored locally inside the runner's RAM disk while cache always writes over slow NFS","Artifacts are guaranteed pipeline handoffs; cache is best-effort and may miss","Cache archives are stripped of execute permissions on Linux unless the runner runs in privileged mode"],ans:2,
 exp:`GitLab guarantees artifact delivery to downstream jobs across autoscaled runners; cache is best-effort acceleration for dependencies and can be cold or evicted.`},

{id:'gitlabci-q-04',short:`Cache pull policy`,q:`A read-only test job uses a Go module cache populated by the build job. Which cache setting saves time safely?`,
 opts:["Setting expire_in: 0 so GitLab deletes the cache immediately after the test job reads it","Setting key: $CI_JOB_ID so every test run gets a completely isolated and unique cache archive","Setting untracked: true so GitLab archives every untracked build file into the shared dependency cache","Setting policy: pull so the test job downloads the cache without re-uploading it at the end"],ans:3,
 exp:`policy: pull skips compressing and uploading an unchanged cache archive after read-only jobs, cutting job duration and object-storage traffic.`},

{id:'gitlabci-q-05',short:`Rootless Kaniko`,q:`Why do platform security teams prefer Kaniko over docker:dind on shared Kubernetes GitLab runners?`,
 opts:["Kaniko builds images in userspace without requiring privileged pods or a Docker daemon socket","Kaniko skips Dockerfile RUN instructions entirely and pulls pre-compiled binaries from GitLab directly","Kaniko automatically encrypts container filesystem layers with a cluster-wide KMS key at runtime","Kaniko executes inside the GitLab web server process so no Kubernetes runner pod needs to be scheduled"],ans:0,
 exp:`docker:dind requires privileged: true (a major container-escape risk on multi-tenant runners); Kaniko builds and pushes images rootlessly in userspace.`},

{id:'gitlabci-q-06',short:`resource_group`,q:`Two commits merge to main 10 seconds apart and trigger two deploy-prod jobs in GitLab CI. What prevents them from racing?`,
 opts:["Setting interruptible: true on deploy-prod so GitLab kills the running production helm upgrade mid-apply","Adding resource_group: prod-deploy to deploy-prod so GitLab serializes deploys to that environment","Marking the deployment variables as Masked so only one runner can decrypt the kubeconfig at a time","Moving deploy-prod into the build stage so GitLab restricts it to a single CPU core on the runner"],ans:1,
 exp:`resource_group enforces a cross-pipeline mutex on the target environment; never kill a production deploy mid-flight with interruptible: true.`},

{id:'gitlabci-q-07',short:`Protected variables`,q:`When will GitLab CI inject a CI/CD variable marked as Protected into a job's environment?`,
 opts:["On every merge request pipeline once at least one code owner approves the merge request","On any branch whose name starts with release/ regardless of repository protection settings","Only on pipelines running against protected branches or protected tags","Only when the job declares an explicit id_tokens: block requesting OIDC federation"],ans:2,
 exp:`Protected variables are withheld from unprotected feature branches and forks so untrusted MR commits cannot exfiltrate production secrets.`},

{id:'gitlabci-q-08',short:`Declarative Jenkins`,q:`What is a key advantage of Jenkins Declarative Pipeline over Scripted Pipeline for standardizing team repos?`,
 opts:["Declarative Pipeline compiles Groovy into native C binaries and skips the JVM entirely during runs","Declarative Pipeline runs exclusively outside the CPS engine so non-serializable objects never throw errors","Declarative Pipeline automatically isolates every build inside a rootless Kaniko container by default","Declarative Pipeline enforces a structured schema with upfront syntax validation and restart-from-stage"],ans:3,
 exp:`Declarative Pipeline provides strict structure, upfront validation, clean post {} blocks, and restart-from-stage while still allowing small script {} escapes when needed.`},

{id:'gitlabci-q-09',short:`Jenkins controller`,q:`What should the executor count on the Jenkins built-in controller node be in a production setup?`,
 opts:["0, so all build workloads run on isolated ephemeral agents rather than the controller","Equal to the controller's CPU core count so fast lint jobs avoid agent startup overhead","At least 4 so Jenkins can execute Shared Library Groovy code without provisioning an agent","Unlimited, because Jenkins throttles controller heap usage automatically under heavy build load"],ans:0,
 exp:`Running builds on the built-in controller causes CPU/heap outages and exposes controller credentials and config files to untrusted build scripts.`},

{id:'gitlabci-q-10',short:`Jenkins credentials`,q:`Inside a Jenkins withCredentials block binding API_KEY, why is sh 'curl -H "X-Key: $API_KEY" ...' safer than double quotes?`,
 opts:["Double-quoted strings are forbidden inside Declarative steps blocks and cause a syntax error","Single quotes prevent Groovy GString interpolation from expanding the secret before the shell executes","Single quotes instruct Jenkins to encrypt the HTTP payload automatically using TLS client certificates","Double quotes disable Jenkins agent isolation and force the sh step to execute on the controller"],ans:1,
 exp:`Double-quoted GStrings interpolate \${API_KEY} in Groovy before passing the string to sh, risking masking bypass and warning notices; single quotes let the shell read the env var safely.`},

{id:'gitlabci-q-11',short:`Jenkins CPS`,q:`A Scripted Jenkins step parses JSON with groovy.json.JsonSlurper and crashes with java.io.NotSerializableException. Why?`,
 opts:["JsonSlurper cannot parse JSON payloads larger than 64 KB inside a Jenkins agent workspace","The Jenkins agent pod lacks permission to serialize files to the shared workspace volume","CPS checkpoints pipeline variables to disk across steps, and JsonSlurper's LazyMap is not Serializable","Groovy pipelines forbid importing classes from the groovy.json package unless sandbox mode is disabled"],ans:2,
 exp:`Jenkins CPS persists execution state across steps for restartability. Use Pipeline Utility Steps' readJSON or isolate non-serializable parsing inside a @NonCPS method that calls no steps.`},

{id:'gitlabci-q-12',short:`Shared Libraries`,q:`Why should consumer Jenkinsfiles declare @Library('platform-ci@v2.4.1') _ instead of @Library('platform-ci@main') _?`,
 opts:["Jenkins refuses to cache Shared Library repositories locally unless the ref matches semantic versioning","Using @main triggers a full Jenkins controller restart every time a library file is modified","Only Git tags can expose custom global steps under the Shared Library's vars/ directory","Pinning an immutable tag or SHA keeps builds reproducible and prevents breaking all repos at once"],ans:3,
 exp:`Pinning library consumers to immutable tags or commit SHAs prevents an upstream helper refactor from instantly breaking every repository's CI and historical release branches.`},

{id:'gitlabci-q-13',short:`Gerrit magic ref`,q:`What happens when a developer runs git push origin HEAD:refs/for/main against a Gerrit server?`,
 opts:["Gerrit creates or updates a reviewable Change under refs/changes/ without advancing main","Gerrit fast-forwards refs/heads/main immediately and sends an email notification to reviewers","Gerrit creates a new remote feature branch named for/main visible to every contributor who fetches","Gerrit rejects the commit unless the developer holds Administrator permissions on All-Projects"],ans:0,
 exp:`refs/for/<branch> is Gerrit's magic upload namespace: it turns commits into reviewable patch sets under refs/changes/XX/YYYY/Z while keeping refs/heads/main protected.`},

{id:'gitlabci-q-14',short:`Gerrit Change-Id`,q:`How does Gerrit know that a newly pushed amended commit belongs as Patch Set 2 of an existing review?`,
 opts:["It compares the Git commit SHA-1 hash, which stays identical after running git commit --amend","It matches the Change-Id: I... footer inserted by Gerrit's commit-msg hook","It matches the developer's local Git branch name stored inside the SSH push protocol headers","It inspects the commit author timestamp and groups all pushes made within the same 24-hour window"],ans:1,
 exp:`git commit --amend changes the commit SHA, so Gerrit relies on the stable Change-Id footer to attach the amended commit as Patch Set 2 of the same change.`},

{id:'gitlabci-q-15',short:`Gerrit labels`,q:`In a typical Gerrit project, who should hold permission to vote Verified +1, and what should happen when Patch Set 2 edits code?`,
 opts:["Any reviewer with Code-Review +1 should vote Verified +1, and it should stay sticky across all uploads","Only the change author should vote Verified +1 after running tests locally, persisting across rebases","Only CI service accounts should vote Verified +1, and copyCondition should drop it on code changes","Gerrit automatically grants Verified +1 whenever two humans approve with Code-Review +2"],ans:2,
 exp:`Restricting Verified to CI prevents humans from bypassing tests, and dropping Verified on code changes (REWORK) forces CI to re-validate every modified patch set.`},

{id:'gitlabci-q-16',short:`Submit strategy`,q:`Your team wants linear Git history in Gerrit without forcing developers to manually rebase every time another change lands on main. Which submitType fits best?`,
 opts:["Merge If Necessary, because it eliminates all merge commits while rebasing conflicts automatically","Cherry Pick, because it preserves every commit's parent chain and rewrites history linearly","Fast Forward Only, because Gerrit automatically rebases approved changes on submit without conflicts","Rebase If Necessary, which auto-rebases conflict-free changes onto main without merge commits"],ans:3,
 exp:`Rebase If Necessary keeps history linear and handles non-conflicting advances on main automatically, whereas Fast Forward Only blocks submission until the author rebases manually.`},

{id:'gitlabci-q-17',short:`Gerrit refspec`,q:`A Jenkins job triggered by Gerrit patchset-created needs to test Change 1042 Patch Set 2. Which ref must it fetch?`,
 opts:["$GERRIT_REFSPEC (refs/changes/42/1042/2) checked out onto FETCH_HEAD","refs/heads/main with --depth=1 so Jenkins verifies the target branch tip directly","refs/for/main so Git downloads the latest pending commit from Gerrit's upload queue","refs/meta/config so Jenkins reads the patch set diff directly from project.config"],ans:0,
 exp:`Each Gerrit patch set lives at refs/changes/<last-2-digits>/<change-num>/<patchset-num>, passed as $GERRIT_REFSPEC; checking out main tests already-merged code instead.`},

{id:'gitlabci-q-18',short:`OIDC vs static keys`,q:`Why is a GitLab CI id_tokens: OIDC exchange more secure than storing an AWS_SECRET_ACCESS_KEY variable?`,
 opts:["OIDC tokens encrypt the entire container filesystem on the runner before executing the deploy script","OIDC mints a short-lived JWT scoped to repo, branch and env with no static key","OIDC tokens work even when the runner has no outbound HTTPS connectivity to the cloud provider's STS endpoint","OIDC automatically grants cluster-admin privileges only to protected merge requests opened by maintainers"],ans:1,
 exp:`Short-lived OIDC JWTs are validated against CI's JWKS and scoped to exact claims (project, protected ref, environment), eliminating permanent static secrets.`},

{id:'gitlabci-q-19',short:`Digest signing`,q:`Why should Cosign sign and Kubernetes deploy registry.example.com/app@sha256:9f2c... rather than app:v1.4.2?`,
 opts:["Cosign cannot verify signatures unless the image reference omits the repository path and port","Container registries garbage-collect signed tags automatically after 24 hours unless pinned by digest","Tags are mutable pointers, while a @sha256 digest locks the exact tested bytes","Kubernetes admission controllers reject tag-based image pulls by default in every standard cluster"],ans:2,
 exp:`A mutable tag can be silently repointed after verification; signing and deploying the content-addressed @sha256 digest ensures production runs the exact bytes CI tested.`},

{id:'gitlabci-q-20',short:`Critical path`,q:`A CI pipeline runs a 1-minute lint job in parallel with a 14-minute test job, followed by a 2-minute package job. What cuts total wall time most?`,
 opts:["Optimizing the lint job from 60 seconds down to 5 seconds using an aggressive dependency cache","Increasing the artifact expiration window on the package job from 3 days to 30 days","Running git gc on the runner after every build to shrink the repository object store on disk","Sharding the 14-minute test job across 4 parallel runners cuts the critical path"],ans:3,
 exp:`The critical path is 14 + 2 = 16 minutes; speeding up the non-critical 1-minute lint job saves 0 seconds, whereas 4-way test sharding attacks the bottleneck directly.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'gitlabci-d-01',title:`Every Merge Request push runs two identical GitLab CI pipelines`,
 symptom:`git push origin feat/tax-calc (MR !412 open)
GitLab Pipelines UI:
  #90211  merge request  running  (6 jobs)
  #90210  branch         running  (6 jobs)
Runner fleet hits 100% saturation during normal workday traffic.`,
 file:`.gitlab-ci.yml`,lang:`yaml`,code:`test-unit:
  stage: test
  rules:                                                      # look here: no workflow:rules at pipeline root
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
    - if: '$CI_COMMIT_BRANCH'`,
 opts:["Both MR and branch pipelines match because workflow:rules is missing","GitLab Runner always executes every job twice unless retry: 0 is set","The merge_request_event rule forces GitLab to re-trigger the branch push","Interruptible jobs automatically fork a shadow pipeline on every commit"],ans:0,
 exp:`Without a top-level workflow:rules block suppressing branch runs when $CI_OPEN_MERGE_REQUESTS is set, a push to an MR branch satisfies both the MR pipeline and the branch pipeline.`},

{id:'gitlabci-d-02',title:`Deploy job fails randomly with "bin/checkout: No such file or directory"`,
 symptom:`Job deploy-staging (#90418) on runner k8s-autoscale-22:
  Checking cache for main-build-cache... WARNING: file does not exist
  $ ./scripts/package.sh bin/checkout
  ERROR: bin/checkout: No such file or directory (exit code 1)
Re-running on an older runner occasionally passes.`,
 file:`.gitlab-ci.yml`,lang:`yaml`,code:`build-go:
  stage: build
  script: ["go build -o bin/checkout ./cmd/checkout"]
  cache:                                       # look here: build output placed in cache
    key: "$CI_COMMIT_REF_SLUG-build-cache"
    paths: ["bin/checkout"]`,
 opts:["The Go compiler failed silently and returned exit code 0 without writing any binary","Build output was stored in best-effort cache: instead of guaranteed artifacts:","Autoscaled Kubernetes runners delete files inside bin/ unless mounted as a hostPath","The deploy job needs GIT_DEPTH: 0 so Git downloads compiled binaries from origin"],ans:1,
 exp:`cache: is best-effort dependency acceleration and misses on cold runners; required downstream outputs like bin/checkout must use artifacts: (with expire_in).`},

{id:'gitlabci-d-03',title:`Production deploy fails with empty credentials on a new release branch`,
 symptom:`Job deploy-release on branch release/2.4:
  $ test -n "$DEPLOY_API_TOKEN"
  ERROR: DEPLOY_API_TOKEN is empty (exit code 1)
The variable exists in Settings -> CI/CD -> Variables and works on main.`,
 file:`.gitlab-ci.yml`,lang:`yaml`,code:`deploy-release:
  stage: deploy
  rules:
    - if: '$CI_COMMIT_BRANCH =~ /^release\\//'    # look here: branch pattern not protected in GitLab settings
  script:
    - test -n "$DEPLOY_API_TOKEN"
    - ./scripts/deploy.sh`,
 opts:["GitLab hides all masked variables from bash test -n commands to prevent reflection","Regular expression rules in .gitlab-ci.yml clear every project-level CI variable","DEPLOY_API_TOKEN is Protected, and release/2.4 is not a protected branch","Variables scoped to staging automatically overwrite variables on release branches"],ans:2,
 exp:`Protected variables are only injected into pipelines on protected branches or protected tags. Protect release/* (or switch to OIDC trust policies matching the protected branch pattern).`},

{id:'gitlabci-d-04',title:`Jenkins web UI freezes and webhooks time out every afternoon`,
 symptom:`15:04 UTC: Jenkins UI HTTP 503; Gerrit Trigger drops SSH stream-events
Controller host top:
  java (jenkins): 100% heap (16G/16G), GC pause 14s
  mvn (6 processes) + docker build (2 processes) running on jenkins-controller-01`,
 file:`Jenkinsfile`,lang:`java`,code:`pipeline {
  agent any                  // look here: no label restriction + controller executors enabled
  stages {
    stage('Build') {
      steps { sh 'mvn -B clean verify' }
    }
  }
}`,
 opts:["Maven's -B batch flag allocates unbounded threads inside the Jenkins controller JVM","Gerrit stream-events flood Jenkins whenever more than five patch sets open at once","Declarative pipelines execute shell steps inside the controller JVM heap by design","Builds are running directly on the built-in controller because executors > 0"],ans:3,
 exp:`Setting built-in controller executors to 0 and requiring labeled ephemeral agents keeps heavy compilations off the controller so orchestration and UI stay responsive.`},

{id:'gitlabci-d-05',title:`Jenkins Pipeline crashes with NotSerializableException after reading JSON`,
 symptom:`java.io.NotSerializableException: groovy.json.internal.LazyMap
  at org.jenkinsci.plugins.workflow.cps.CpsThreadGroup.saveProgram
  at WorkflowScript.run(Jenkinsfile:9)`,
 file:`Jenkinsfile`,lang:`java`,code:`stage('Release') {
  steps {
    script {
      def raw = readFile('manifest.json')
      def cfg = new groovy.json.JsonSlurper().parseText(raw)  // look here: LazyMap kept across sh step
      sh "echo Deploying \${cfg.service}"
    }
  }
}`,
 opts:["CPS failed because JsonSlurper's LazyMap is not Serializable across steps","The manifest.json file contained UTF-8 characters unsupported by Jenkins readFile","Groovy's script block cannot call sh steps after reading a file from the workspace","Jenkins agents cannot serialize JSON files larger than the default 1 MB step buffer"],ans:0,
 exp:`Jenkins CPS persists local variables across steps so builds survive restarts, and LazyMap is not Serializable. Use readJSON (or JsonSlurperClassic / a @NonCPS helper returning a plain Map/String).`},

{id:'gitlabci-d-06',title:`Secret token appeared in Jenkins build logs despite withCredentials`,
 symptom:`Jenkins Security Warning: A secret was passed to "sh" using Groovy String interpolation
Console output / audit trace:
  Warning: insecure interpolation of sensitive variable REG_TOKEN
  Process args on agent exposed plaintext bearer token`,
 file:`Jenkinsfile`,lang:`java`,code:`withCredentials([string(credentialsId: 'reg-token', variable: 'REG_TOKEN')]) {
  sh "curl -fsS -H 'Authorization: Bearer \${REG_TOKEN}' https://reg.internal/v2/"   // look here: double quotes
}`,
 opts:["withCredentials only masks usernamePassword credentials, never secret text strings","Double-quoted GString interpolated the secret in Groovy instead of shell single quotes","curl prints all Authorization headers to stdout unless the --silent-headers flag is passed","The agent workspace cached REG_TOKEN in plain text from the previous pipeline build"],ans:1,
 exp:`Double quotes cause Groovy to interpolate \${REG_TOKEN} before invoking sh, exposing the secret in command arguments and risking masking leaks. Use single quotes: sh 'curl ... "$REG_TOKEN" ...'.`},

{id:'gitlabci-d-07',title:`Gerrit rejects developer's push with "missing Change-Id in message footer"`,
 symptom:`$ git push origin HEAD:refs/for/main
remote: ERROR: commit 7a1b9c2: missing Change-Id in message footer
remote: Hint: to automatically insert a Change-Id, install the hook:
! [remote rejected] HEAD -> refs/for/main (missing Change-Id in message footer)`,
 file:`setup-repo.sh`,lang:`sh`,code:`git clone ssh://alice@gerrit.example.com:29418/checkout
cd checkout
# look here: no commit-msg hook installed after clone
git commit -m "Add rate limiter config"
git push origin HEAD:refs/for/main`,
 opts:["The developer pushed to refs/for/main instead of creating a remote branch first","Gerrit requires every commit to be GPG-signed before accepting pushes to main","Gerrit's commit-msg hook was never installed, so no Change-Id trailer was added","The commit message subject exceeded Gerrit's maximum 50-character header length"],ans:2,
 exp:`Gerrit relies on the commit-msg hook (downloaded into .git/hooks/commit-msg) to generate a Change-Id trailer. Install the hook, run git commit --amend --no-edit, and push again.`},

{id:'gitlabci-d-08',title:`Fixing a Gerrit review comment opened a brand-new duplicate change`,
 symptom:`Original review: https://gerrit.example.com/c/checkout/+/1042 (Patch Set 1)
After fixing a comment and pushing HEAD:refs/for/main:
remote: New Changes:
remote:   https://gerrit.example.com/c/checkout/+/1049   # expected 1042 Patch Set 2!`,
 file:`rework.sh`,lang:`sh`,code:`git reset --soft origin/main
git commit -m "Enforce Idempotency-Key header on POST /v1/orders"   # look here: fresh commit overwrote original message
git push origin HEAD:refs/for/main`,
 opts:["Gerrit always opens a new change number whenever more than one file is modified","Pushing twice from the same local branch name is forbidden by Gerrit's upload filter","Another commit merged to main first, which permanently archived Change 1042","The commit was recreated with a new Change-Id instead of amending the original"],ans:3,
 exp:`Recreating the commit via git reset --soft and git commit generated a brand-new Change-Id, so Gerrit opened Change 1049. Use git commit --amend (keeping the original Change-Id) to upload Patch Set 2.`},

{id:'gitlabci-d-09',title:`Jenkins keeps voting Verified +1 on Gerrit patch sets with failing unit tests`,
 symptom:`Change 1055 Patch Set 1 introduces a syntax error in checkout.go.
Jenkins Build #914:
  > git checkout -f origin/main
  > go test ./...  -> PASS (64 tests)
  > gerrit review 1055,1 --verified +1
Change merges and breaks main immediately.`,
 file:`Jenkinsfile`,lang:`java`,code:`stage('Checkout & Verify') {
  steps {
    sh 'git fetch origin main && git checkout -f origin/main'   // look here: wrong ref checked out
    sh 'go test ./...'
  }
}`,
 opts:["Jenkins checked out origin/main instead of $GERRIT_REFSPEC (refs/changes/...)","Gerrit Trigger sends patchset-created events only after a change is merged to main","go test caches successful test results across different Git commits unless -count=1 is set","The Jenkins agent lacked SSH permissions to vote Verified -1 so it fell back to +1"],ans:0,
 exp:`Testing origin/main only re-verifies already-merged code. Pre-merge Gerrit CI must fetch and check out $GERRIT_REFSPEC (refs/changes/XX/YYYY/Z) onto FETCH_HEAD.`},

{id:'gitlabci-d-10',title:`Production ran different container bytes than the image verified in staging`,
 symptom:`10:05 UTC: staging smoke tests PASS on registry.example.com/checkout:main
10:12 UTC: another commit merges and overwrites checkout:main
10:25 UTC: manual deploy-prod promotes checkout:main -> checkout crashes with panic`,
 file:`.gitlab-ci.yml`,lang:`yaml`,code:`deploy-prod:
  stage: deploy
  when: manual
  script:
    - kubectl -n prod set image deploy/checkout "api=$CI_REGISTRY_IMAGE:main"   # look here: mutable tag`,
 opts:["Manual GitLab jobs automatically re-run the build stage with the newest commit on main","Deploying mutable tag :main allowed a newer build to replace the tested image","Kubernetes set image commands ignore new tags unless imagePullPolicy is set to Never","Staging and production namespaces cannot pull from the same container registry repository"],ans:1,
 exp:`Mutable tags like :main or :latest can be overwritten between staging verification and production promotion. Pass and deploy the immutable @sha256 digest via dotenv artifact and verify its Cosign signature.`}
];
