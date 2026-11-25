/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'devops',short:'DevOps',title:`What DevOps is`,
 body:[
  `DevOps is a way of working in which the people who build software also own how it is built, tested, released and run. The aim is short, safe feedback loops: small changes reach production quickly, and problems are found and fixed quickly.`,
  `A common summary is CALMS: Culture, Automation, Lean (small batches, little waiting), Measurement and Sharing. The DORA research programme measures delivery performance with four key metrics:`],
 items:[
  `[[Deployment frequency]]: how often you release to production.`,
  `[[Lead time for changes]]: the time from a commit to that commit running in production.`,
  `[[Change failure rate]]: the share of releases that cause a failure needing a fix or rollback.`,
  `[[Time to restore service]]: how long it takes to recover from a production failure. Recent DORA reports call it failed deployment recovery time.`],
 after:[`High performers do well on all of them at once. Speed and stability are not a trade-off when changes are small and automated. The DORA site now lists a fifth metric, deployment rework rate (the share of deployments that are unplanned and triggered by a production incident), grouping change lead time, deployment frequency and failed deployment recovery time as throughput and change fail rate and rework rate as instability, and it advises measuring per application or service (from dora.dev; not run in the lab).`],
 analogy:`DevOps applies the fast feedback of a unit-test cycle to the whole path from commit to production. The shorter the loop, the cheaper each mistake.`,
 codes:[{file:'The delivery loop',lang:'log',code:`commit -> build -> test -> package -> deploy to staging -> checks -> deploy to production -> monitor
   ^                                                                                           |
   +------------------------------ feedback: alerts, metrics, users ---------------------------+`}],
 say:`DevOps is shared ownership of delivery and operations. I measure it with the DORA metrics: deployment frequency, lead time, change failure rate, recovery time and the newer rework rate.`},

{id:'ci',short:'CI',title:`Continuous integration`,
 body:[
  `Continuous integration means everyone merges small changes into the main branch often, at least daily, and every change is built and tested automatically. A broken main branch is fixed before any new work starts.`,
  `A pipeline is a series of stages that runs on each push or pull request: compile, unit tests, static analysis, packaging, and often integration tests. Each stage fails fast, and its output (a jar, an image, a test report) is stored as an artifact so later stages reuse it instead of rebuilding.`,
  `Define the pipeline as code in the repository, make it reproducible (pinned tool versions, a clean runner for every job), and keep it fast. Caching dependencies and running jobs in parallel keep feedback under about ten minutes.`],
 analogy:`CI is a compiler for the whole team's work: every change is checked against everyone else's straight away, instead of in one painful merge at the end.`,
 codes:[{file:'.github/workflows/ci.yml',lang:'yaml',code:`name: ci
on:
  pull_request:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'
          cache: maven              # reuse downloaded dependencies between runs
      - run: ./mvnw -B verify       # compile, unit tests and integration tests`}],
 say:`CI means small, frequent merges to main, each built and tested automatically, and a red build is fixed before anything else.`},

{id:'containers',short:'Containers',title:`Containers and images`,
 body:[
  `A container is an ordinary process isolated by the Linux kernel. Namespaces give it its own view of processes, network and files, and cgroups limit its CPU and memory. It shares the host's kernel, so it starts in milliseconds and carries no guest operating system.`,
  `An image is a read-only stack of layers plus metadata, such as the command to run. Each Dockerfile instruction adds a layer, and layers are cached: if an instruction and its inputs have not changed, the build reuses the layer. Put what changes rarely (base image, dependencies) before what changes often (your code).`,
  `Good images are small, built in several stages so build tools stay out of the final image, run as a non-root user, and are tagged immutably, for example with the Git commit hash, not only [[latest]].`],
 analogy:`An image is like a Git history of a filesystem: each layer is a commit named by a content hash, and the build cache reuses commits that have not changed.`,
 codes:[{file:'Dockerfile',lang:'docker',code:`# build stage: has the JDK and Maven
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -B dependency:go-offline        # cached until pom.xml changes
COPY src src
RUN ./mvnw -B package -DskipTests

# runtime stage: only a JRE and the jar
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 10001 app
COPY --from=build /src/target/*.jar app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]`}],
 say:`A container is an isolated process, not a virtual machine. I build small multi-stage images, order layers for caching, run as non-root and tag by commit.`},

{id:'k8s',short:'Kubernetes',title:`Kubernetes core objects`,
 body:[
  `Kubernetes runs containers across a cluster of machines. You describe the desired state in YAML, the API server stores it, and controllers keep working until the actual state matches. This reconcile loop is the core idea.`],
 items:[
  `[[Pod]]: one or more containers that share a network address and volumes. The smallest unit Kubernetes schedules. Pods are disposable and get replaced, not repaired.`,
  `[[Deployment]]: keeps a set number of identical pods running, and replaces them gradually when the pod template changes, through ReplicaSets.`,
  `[[Service]]: a stable name and virtual IP that load-balances across the pods whose labels match its selector.`,
  `[[Ingress]] or [[Gateway]]: routes outside HTTP traffic to Services by host name and path.`,
  `[[Namespace]]: a scope for names, permissions and quotas inside one cluster.`],
 after:[`Labels tie everything together: a Deployment's selector, its pod template labels and the Service's selector must agree.`],
 analogy:`Kubernetes is a thermostat: you set the target (desired state), and it keeps measuring and correcting until the room matches.`,
 codes:[{file:'k8s/app.yaml',lang:'yaml',code:`apiVersion: apps/v1
kind: Deployment
metadata:
  name: library
spec:
  replicas: 3
  selector:
    matchLabels: { app: library }
  template:
    metadata:
      labels: { app: library }       # must match the selector above
    spec:
      containers:
        - name: app
          image: ghcr.io/acme/library:9c0d1e2
          ports:
            - containerPort: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: library
spec:
  selector: { app: library }         # sends traffic to pods with this label
  ports:
    - port: 80
      targetPort: 8080`}],
 say:`Kubernetes is declarative: I describe desired state and controllers reconcile towards it. Deployments manage pods, and Services give them a stable address through label selectors.`},

{id:'k8sconfig',short:'Probes',title:`Configuration, probes and resources`,
 body:[
  `Keep configuration out of the image. A [[ConfigMap]] holds settings, a [[Secret]] holds credentials, and both are injected as environment variables or files. Secrets are only base64-encoded by default, so restrict who can read them, turn on encryption at rest, or use an external store such as Vault or a cloud secret manager.`,
  `Probes tell Kubernetes about a container's health. When a [[readinessProbe]] fails, the pod is removed from the Service's endpoints and stops receiving traffic. When a [[livenessProbe]] fails, the container is restarted. A [[startupProbe]] holds off the other two while a slow application starts.`,
  `Resource [[requests]] are what the scheduler reserves for a container, and [[limits]] are the ceiling. A container that goes over its memory limit is killed (OOMKilled). One that goes over its CPU limit is only slowed down (throttled).`],
 analogy:`Readiness asks "can I take requests right now?". Liveness asks "am I stuck and need a restart?". Mixing them up is like rebooting a server every time it is busy.`,
 codes:[{file:'k8s/app.yaml (container section)',lang:'yaml',code:`containers:
  - name: app
    image: ghcr.io/acme/library:9c0d1e2
    envFrom:
      - configMapRef: { name: library-config }
      - secretRef: { name: library-db }
    resources:
      requests: { cpu: 250m, memory: 512Mi }
      limits: { memory: 768Mi }
    readinessProbe:
      httpGet: { path: /actuator/health/readiness, port: 8080 }
      periodSeconds: 5
    livenessProbe:
      httpGet: { path: /actuator/health/liveness, port: 8080 }
      periodSeconds: 10
    startupProbe:
      httpGet: { path: /actuator/health/liveness, port: 8080 }
      periodSeconds: 2
      failureThreshold: 30            # up to 60 seconds to start`}],
 say:`Readiness controls traffic and liveness controls restarts. Requests drive scheduling, limits cap usage, and breaking the memory limit means OOMKilled.`},

{id:'iac',short:'IaC',title:`Infrastructure as code`,
 body:[
  `Infrastructure as code describes servers, networks, databases and permissions in versioned files instead of clicks in a console. Changes go through review, environments can be rebuilt, and drift from the declared state can be detected.`,
  `Terraform, and its open-source fork OpenTofu, is declarative. [[terraform plan]] compares your code with the state file and the real resources, and shows what it would create, change or destroy. [[terraform apply]] makes those changes. The state file maps code to real resources, so keep it in a shared remote backend with locking, never in Git.`,
  `Split infrastructure into modules, give each environment its own state, and run plan in CI on every pull request so reviewers see the exact change.`],
 analogy:`Terraform is a diff-and-patch tool for infrastructure: the code is the desired version, the state file is the last known version, and plan is the diff.`,
 codes:[
  {file:'main.tf',lang:'sh',code:`terraform {
  backend "s3" {
    bucket       = "acme-tf-state"
    key          = "library/prod.tfstate"
    region       = "eu-west-1"
    use_lockfile = true      # S3 state locking in recent Terraform; older setups use a DynamoDB table
  }
}

resource "aws_s3_bucket" "reports" {
  bucket = "acme-library-reports-prod"
  tags   = { team = "library", env = "prod" }
}`},
  {file:'Terminal',lang:'sh',code:`terraform init
terraform plan -out=tfplan      # review the symbols: + create, ~ update, - destroy, -/+ replace
terraform apply tfplan`}],
 say:`I keep infrastructure in Terraform, review the plan on every pull request, and store state remotely with locking, one state per environment.`},

{id:'cm',short:'Ansible',title:`Configuration management and immutable infrastructure`,
 body:[
  `Configuration management tools such as Ansible, Chef and Puppet bring existing servers to a desired state: install packages, write files, restart services. Ansible needs no agent, connects over SSH and runs YAML playbooks. Good tasks are idempotent: running them a second time changes nothing.`,
  `The alternative is immutable infrastructure: never patch a running server. Build a new image (a container, or a VM image made with a tool such as Packer) and replace the old instance. It removes configuration drift, turns a rollback into redeploying the previous image, and is the model containers and Kubernetes assume.`],
 analogy:`Patching servers in place is like mutating a shared object. Immutable infrastructure is like returning a new object for every change, so nobody ever sees a half-updated state.`,
 codes:[{file:'site.yml',lang:'yaml',code:`- name: Configure web servers
  hosts: web
  become: true
  tasks:
    - name: Install nginx
      ansible.builtin.apt:
        name: nginx
        state: present            # idempotent: does nothing if already installed

    - name: Deploy the site config
      ansible.builtin.template:
        src: site.conf.j2
        dest: /etc/nginx/conf.d/site.conf
      notify: Reload nginx        # runs the handler only if the file changed

  handlers:
    - name: Reload nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded`}],
 say:`For servers I still manage, I use idempotent Ansible playbooks. For new systems I prefer immutable images that are replaced, not patched.`},

{id:'cd',short:'Releases',title:`Continuous delivery and release strategies`,
 body:[
  `Continuous delivery means every change that passes the pipeline can be released, and releasing is a routine, low-risk step. Continuous deployment goes one step further: every passing change goes to production automatically.`,
  `Build the artifact once and promote that same artifact through every environment; only configuration differs between them. Then choose how to move traffic:`],
 items:[
  `[[Rolling update]]: replace instances a few at a time. This is the Kubernetes default. Old and new versions run side by side for a while, so they must be compatible.`,
  `[[Blue/green]]: run the new version next to the old one, then switch all traffic at once. Rolling back means switching back. It needs double capacity during the release.`,
  `[[Canary]]: send a small share of traffic, say 5%, to the new version, watch the error rate and latency, then widen it step by step or roll back.`,
  `[[Feature flags]]: deploy code switched off, then turn it on separately, for chosen users first. Deploying and releasing become separate decisions.`],
 after:[`Database changes follow expand and contract: first add new columns or tables in a backward-compatible way, then deploy code that uses them, and remove the old ones only in a later release.`],
 analogy:`A canary release is an experiment for reliability: a small sample of real traffic decides whether the change is safe for everyone.`,
 codes:[{file:'k8s/app.yaml (rollout settings)',lang:'yaml',code:`spec:
  replicas: 4
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0     # never drop below 4 ready pods
      maxSurge: 1           # add one new pod at a time`}],
 say:`I build once and promote the same artifact. Rolling updates are the default, canaries and feature flags limit the blast radius, and schema changes follow expand and contract.`},

{id:'gitops',short:'GitOps',title:`GitOps`,
 body:[
  `GitOps keeps the desired state of each environment in a Git repository. An agent in the cluster, such as Argo CD or Flux, compares the cluster with the repository and applies the difference, continuously. Nobody runs kubectl against production by hand.`,
  `Deploying becomes a pull request that changes an image tag, and rolling back is reverting that commit. Git history is the audit log. Manual changes in the cluster show up as drift and, with self-heal on, are undone.`,
  `The CI pipeline builds and pushes the image, then updates the tag in the configuration repository. The cluster pulls the change, so CI never needs credentials for production.`],
 analogy:`GitOps is a reconcile loop with Git as the source of truth: the same idea as Kubernetes controllers, one level up.`,
 codes:[{file:'argocd/library-prod.yaml',lang:'yaml',code:`apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: library-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/acme/deploy-config.git
    path: library/prod
    targetRevision: main
  destination:
    server: https://kubernetes.default.svc
    namespace: library
  syncPolicy:
    automated:
      prune: true          # delete resources that were removed from Git
      selfHeal: true       # undo manual changes made in the cluster`}],
 say:`With GitOps the cluster pulls its desired state from Git. Deploys are pull requests, rollbacks are reverts, and drift is corrected automatically.`},

{id:'observability',short:'Observability',title:`Observability: metrics, logs and traces`,
 body:[`Monitoring tells you that something is wrong. Observability lets you work out why, from what the system emits. It rests on three signals:`],
 items:[
  `[[Metrics]]: numbers over time. Cheap to store and query, so they suit dashboards and alerts. Prometheus collects them and Grafana graphs them.`,
  `[[Logs]]: timestamped events with detail. Write them to stdout as structured JSON with a request or trace id, and ship them to a central store.`,
  `[[Traces]]: the path of one request across services, made of timed spans. OpenTelemetry is the standard way to produce them, and the same id links a trace to its logs.`],
 after:[`For each service, watch the four golden signals: latency, traffic, errors and saturation. Alert on symptoms users feel, such as error rate and latency, rather than on causes such as CPU, and make every alert actionable with a runbook.`],
 analogy:`Metrics are the dashboard gauges, logs are the flight recorder, and traces are the route map of a single journey.`,
 codes:[{file:'alerts.yml (Prometheus rule)',lang:'yaml',code:`groups:
  - name: library
    rules:
      - alert: HighErrorRate
        expr: |
          sum(rate(http_server_requests_seconds_count{job="library", status=~"5.."}[5m]))
            / sum(rate(http_server_requests_seconds_count{job="library"}[5m])) > 0.02
        for: 10m                       # must hold for 10 minutes before paging
        labels:
          severity: page
        annotations:
          summary: "More than 2% of requests are failing"
          runbook: "https://wiki.example.com/runbooks/library-errors"`}],
 say:`I alert on user-facing symptoms such as error rate and latency. Metrics show trends, logs give detail, and traces show where a request spent its time.`},

{id:'sre',short:'SLOs',title:`SLOs, error budgets and incidents`,
 body:[
  `An SLI is a measurement of service quality, such as the share of requests answered successfully in under 300 ms. An SLO is the target for that measurement, for example 99.9% over 30 days. An SLA is a contract with penalties if it is missed, and is usually looser than the SLO.`,
  `The error budget is the amount of failure the SLO allows. 99.9% over 30 days allows about 43 minutes of full downtime, or the same share of failed requests. While budget remains, the team ships freely. When it runs out, reliability work comes first.`,
  `During an incident the priority is to restore service, often by rolling back, before looking for the root cause. Afterwards, write a blameless postmortem: the timeline, the impact, the contributing causes, and follow-up actions, each with an owner.`],
 analogy:`An error budget is a spending limit for risk. You can spend it on fast releases and experiments, but you cannot overdraw it.`,
 codes:[{file:'Error budget arithmetic',lang:'log',code:`SLO 99.9% over 30 days
30 days x 24 h x 60 min = 43,200 minutes
allowed failure = 0.1% x 43,200 = 43.2 minutes

SLO 99.99% over 30 days -> about 4.3 minutes`}],
 say:`SLIs measure, SLOs set the target, and the error budget decides when we slow down to fix reliability. Every incident ends with a blameless postmortem.`},

{id:'devsecops',short:'DevSecOps',title:`Security in the pipeline (DevSecOps)`,
 body:[`Security checks move into the pipeline so problems are found when they are cheapest to fix. This is often called shifting left.`],
 items:[
  `[[Secrets]]: never in Git or in images. Use the CI system's secret store or a vault, prefer short-lived credentials (such as OIDC federation from CI to the cloud) over long-lived keys, and scan commits for leaked secrets.`,
  `[[Dependencies and images]]: scan for known vulnerabilities with tools such as Trivy, Grype or Dependabot, and keep base images small and patched.`,
  `[[Code]]: static analysis (SAST) on every pull request, and dynamic testing (DAST) against a running test environment.`,
  `[[Supply chain]]: produce an SBOM (a list of every component), sign images (for example with cosign), and pin actions and base images to versions or digests.`,
  `[[Least privilege]]: CI jobs, service accounts and containers get only the permissions they need. Containers run as non-root, with a read-only filesystem where possible.`],
 analogy:`Shifting security left is like catching a bug with a unit test instead of in production: the same defect, found earlier, costs far less to fix.`,
 codes:[{file:'.github/workflows/deploy.yml (excerpt)',lang:'yaml',code:`permissions:
  contents: read          # the job token can only read the repository
  id-token: write         # allows OIDC login to the cloud, so no stored keys

steps:
  - uses: aws-actions/configure-aws-credentials@v4
    with:
      role-to-assume: arn:aws:iam::123456789012:role/ci-deploy
      aws-region: eu-west-1`}],
 say:`No secrets in code, short-lived credentials from CI, scans on every build, signed images with an SBOM, and least privilege everywhere.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Containerize the app`,
 what:`Start from the Library API built on the Spring page, or any Spring Boot app. Add a multi-stage Dockerfile and a [[.dockerignore]], then build and run the image.`,
 files:[
  {name:'Dockerfile',lang:'docker',code:`FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -B dependency:go-offline
COPY src src
RUN ./mvnw -B package -DskipTests

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --uid 10001 app
COPY --from=build /src/target/*.jar app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]`},
  {name:'.dockerignore',lang:'log',code:`target/
.git/
.idea/
*.log`}],
 hood:`The first stage has the JDK and Maven. The second has only a JRE and the jar, so the final image is smaller and contains no build tools. Copying [[pom.xml]] and downloading dependencies before copying [[src]] means a code change reuses the cached dependency layer. [[.dockerignore]] keeps local build output and Git history out of the build context.`,
 run:{cmd:`$ docker build -t library:dev .
 => [build 4/6] RUN ./mvnw -B dependency:go-offline      CACHED
 => [build 6/6] RUN ./mvnw -B package -DskipTests
 => naming to docker.io/library/library:dev

$ docker run --rm -p 8080:8080 library:dev
Started LibraryApplication in 3.1 seconds`}},

{title:`Run it with a real database`,
 what:`Use Docker Compose to run the app next to Postgres, the way it will run in production. Add the [[org.postgresql:postgresql]] dependency to the project first.`,
 files:[{name:'compose.yaml',lang:'yaml',code:`services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: library
      POSTGRES_USER: library
      POSTGRES_PASSWORD: devpassword        # local only, never a real password
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U library"]
      interval: 5s
      retries: 10

  app:
    build: .
    ports:
      - "8080:8080"
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/library
      SPRING_DATASOURCE_USERNAME: library
      SPRING_DATASOURCE_PASSWORD: devpassword
    depends_on:
      db:
        condition: service_healthy          # wait until Postgres accepts connections`}],
 hood:`Compose puts both containers on one network, where the service name [[db]] resolves to the database container. Environment variables override [[application.properties]] through Spring Boot's relaxed binding, so the same image talks to H2 by default and to Postgres here. A plain [[depends_on]] only waits for the container to start; the health-check condition waits until Postgres is actually ready.`,
 run:{cmd:`$ docker compose up --build
db-1   | database system is ready to accept connections
app-1  | Started LibraryApplication in 4.2 seconds

$ curl localhost:8080/api/books
[]`}},

{title:`Continuous integration`,
 what:`Add a workflow that builds and tests every pull request and every push to main.`,
 files:[{name:'.github/workflows/ci.yml',lang:'yaml',code:`name: ci
on:
  pull_request:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'
          cache: maven
      - run: ./mvnw -B verify
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: test-reports
          path: target/surefire-reports/`}],
 hood:`Each job runs on a fresh virtual machine, so the build cannot depend on anything left on a developer's laptop. [[cache: maven]] restores the local Maven repository between runs. Test reports are uploaded even when tests fail ([[if: always()]]), which is exactly when you need them. Protect [[main]] so a pull request can merge only when this job is green.`,
 run:{cmd:`ci / test (pull_request)
  Run ./mvnw -B verify
  Tests run: 14, Failures: 0, Errors: 0, Skipped: 0
  BUILD SUCCESS
  Success in 2m 41s`}},

{title:`Build, scan and push the image`,
 what:`Add a second job that runs only on main: build the image, fail on serious vulnerabilities, then push it to the GitHub container registry tagged with the commit hash.`,
 files:[{name:'.github/workflows/ci.yml (second job)',lang:'yaml',code:`  image:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write                       # allows pushing to ghcr.io
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/build-push-action@v6
        with:
          load: true                        # build into the local Docker engine first
          tags: library:scan
      - name: Scan for vulnerabilities
        run: >
          docker run --rm -v /var/run/docker.sock:/var/run/docker.sock
          aquasec/trivy image --exit-code 1 --severity CRITICAL,HIGH library:scan
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          push: true
          tags: ghcr.io/acme/library:\${{ github.sha }}`}],
 hood:`[[needs: test]] means the image is only built from code that passed the tests. The scan runs before anything is pushed, and [[--exit-code 1]] fails the job on critical or high findings. The second build reuses the cached layers, so it is fast. Tagging with [[github.sha]] makes every image traceable to one commit. In a real pipeline, pin the scanner image to a version instead of using its default tag.`,
 run:{cmd:`ci / image (push)
  Scan for vulnerabilities
    library:scan (ubuntu 24.04)
    Total: 0 (HIGH: 0, CRITICAL: 0)
  pushed ghcr.io/acme/library:9c0d1e2f...`}},

{title:`Deploy to Kubernetes`,
 what:`Create a local cluster with kind, load your image into it, and apply a Deployment and a Service.`,
 files:[
  {name:'k8s/app.yaml',lang:'yaml',code:`apiVersion: apps/v1
kind: Deployment
metadata:
  name: library
spec:
  replicas: 2
  selector:
    matchLabels: { app: library }
  template:
    metadata:
      labels: { app: library }
    spec:
      containers:
        - name: app
          image: library:dev
          imagePullPolicy: IfNotPresent    # use the image loaded into kind
          ports:
            - containerPort: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: library
spec:
  selector: { app: library }
  ports:
    - port: 80
      targetPort: 8080`},
  {name:'Terminal',lang:'sh',code:`kind create cluster
kind load docker-image library:dev
kubectl apply -f k8s/app.yaml
kubectl get pods -l app=library
kubectl port-forward svc/library 8080:80`}],
 hood:`[[kind]] runs a whole Kubernetes cluster inside Docker, which is enough to learn on. [[kind load]] copies the local image into the cluster's nodes, so no registry is needed. Here the app uses its default in-memory H2 database, so each pod has its own data. With a private registry such as GHCR you would add an [[imagePullSecrets]] entry instead.`,
 run:{cmd:`$ kubectl get pods -l app=library
NAME                       READY   STATUS    RESTARTS   AGE
library-6d9f7c8b5d-2xkqp   1/1     Running   0          20s
library-6d9f7c8b5d-h7m4z   1/1     Running   0          20s

$ curl localhost:8080/api/books
[]`}},

{title:`Configuration and secrets`,
 what:`Move settings into a ConfigMap and credentials into a Secret, and inject both as environment variables.`,
 files:[
  {name:'k8s/config.yaml',lang:'yaml',code:`apiVersion: v1
kind: ConfigMap
metadata:
  name: library-config
data:
  LIBRARY_MAXLOANDAYS: "21"          # binds to library.max-loan-days
  LOGGING_LEVEL_ROOT: INFO`},
  {name:'Terminal: create the secret without writing it to a file',lang:'sh',code:`kubectl create secret generic library-db \\
  --from-literal=SPRING_DATASOURCE_PASSWORD='change-me'`},
  {name:'k8s/app.yaml (container section)',lang:'yaml',code:`containers:
  - name: app
    image: library:dev
    envFrom:
      - configMapRef: { name: library-config }
      - secretRef: { name: library-db }`}],
 hood:`Spring Boot maps environment variables to properties by turning dots into underscores, removing dashes and upper-casing, so [[library.max-loan-days]] becomes [[LIBRARY_MAXLOANDAYS]]. Changing a ConfigMap does not restart running pods; roll the Deployment with [[kubectl rollout restart]] to pick it up. Never commit a Secret manifest with real values. In a team, values come from a vault or a tool such as External Secrets or Sealed Secrets.`,
 run:{cmd:`$ kubectl apply -f k8s/config.yaml -f k8s/app.yaml
configmap/library-config created
deployment.apps/library configured

$ kubectl exec deploy/library -- printenv LIBRARY_MAXLOANDAYS
21`}},

{title:`Health probes and resources`,
 what:`Add Spring Boot Actuator ([[spring-boot-starter-actuator]]), then give Kubernetes probes and resource settings so it knows when the app is ready, when it is stuck, and how much it needs.`,
 files:[
  {name:'application.properties',lang:'props',code:`management.endpoint.health.probes.enabled=true
management.endpoints.web.exposure.include=health,prometheus`},
  {name:'k8s/app.yaml (container section)',lang:'yaml',code:`    resources:
      requests: { cpu: 250m, memory: 512Mi }
      limits: { memory: 768Mi }
    readinessProbe:
      httpGet: { path: /actuator/health/readiness, port: 8080 }
      periodSeconds: 5
    livenessProbe:
      httpGet: { path: /actuator/health/liveness, port: 8080 }
      periodSeconds: 10
    startupProbe:
      httpGet: { path: /actuator/health/liveness, port: 8080 }
      periodSeconds: 2
      failureThreshold: 30`}],
 hood:`Actuator's liveness group checks only the application itself, so a slow database never triggers restarts. Readiness can include dependencies, so a pod that cannot serve is just taken out of rotation. Boot turns these groups on by itself when it detects Kubernetes; the property makes it explicit. No CPU limit is set here on purpose: a CPU limit throttles a busy JVM, while the memory limit protects the node.`,
 run:{cmd:`$ kubectl get endpoints library
NAME      ENDPOINTS                         AGE
library   10.244.0.7:8080,10.244.0.8:8080   5m

$ kubectl describe pod -l app=library | grep -A2 Readiness
    Readiness:  http-get http://:8080/actuator/health/readiness delay=0s timeout=1s period=5s`}},

{title:`Roll out and roll back`,
 what:`Ship a new version with no downtime, watch it, then practise undoing it.`,
 files:[
  {name:'k8s/app.yaml (spec)',lang:'yaml',code:`spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1`},
  {name:'Terminal',lang:'sh',code:`docker build -t library:v2 . && kind load docker-image library:v2
kubectl set image deployment/library app=library:v2
kubectl rollout status deployment/library
kubectl rollout history deployment/library
kubectl rollout undo deployment/library          # back to the previous version`}],
 hood:`With [[maxUnavailable: 0]] Kubernetes starts a new pod, waits until its readiness probe passes, and only then removes an old one, so capacity never drops. If new pods never become ready, the rollout stalls instead of taking the service down. [[rollout undo]] switches back to the previous ReplicaSet. With GitOps you would change the tag in Git and revert the commit instead.`,
 run:{cmd:`$ kubectl rollout status deployment/library
Waiting for deployment "library" rollout to finish: 1 out of 2 new replicas have been updated...
deployment "library" successfully rolled out

$ kubectl rollout undo deployment/library
deployment.apps/library rolled back`}},

{title:`Infrastructure as code`,
 what:`Describe the namespace and its resource quota in Terraform instead of creating them by hand. This example targets the kind cluster, so you can run it locally.`,
 files:[
  {name:'infra/main.tf',lang:'sh',code:`terraform {
  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.30"
    }
  }
}

provider "kubernetes" {
  config_path    = "~/.kube/config"
  config_context = "kind-kind"
}

resource "kubernetes_namespace" "library" {
  metadata {
    name   = "library"
    labels = { team = "library" }
  }
}

resource "kubernetes_resource_quota" "library" {
  metadata {
    name      = "library-quota"
    namespace = kubernetes_namespace.library.metadata[0].name
  }
  spec {
    hard = {
      "requests.cpu"    = "2"
      "requests.memory" = "4Gi"
      pods              = "20"
    }
  }
}`},
  {name:'Terminal',lang:'sh',code:`cd infra
terraform init
terraform plan -out=tfplan
terraform apply tfplan`}],
 hood:`[[plan]] shows exactly what will change before anything does, and the reference from the quota to the namespace tells Terraform the order to create them in. This lab keeps state in a local [[terraform.tfstate]] file. In a team, use a remote backend with locking and run plan in CI on every pull request.`,
 run:{cmd:`$ terraform plan -out=tfplan
  # kubernetes_namespace.library will be created
  + resource "kubernetes_namespace" "library" { ... }
  # kubernetes_resource_quota.library will be created
  + resource "kubernetes_resource_quota" "library" { ... }

Plan: 2 to add, 0 to change, 0 to destroy.

$ terraform apply tfplan
Apply complete! Resources: 2 added, 0 changed, 0 destroyed.`}},

{title:`Metrics and an alert`,
 what:`Add [[io.micrometer:micrometer-registry-prometheus]], expose the metrics endpoint, and write an alert on the error rate.`,
 files:[
  {name:'Prometheus scrape config',lang:'yaml',code:`scrape_configs:
  - job_name: library
    metrics_path: /actuator/prometheus
    static_configs:
      - targets: ["library.default.svc:80"]`},
  {name:'alerts.yml',lang:'yaml',code:`groups:
  - name: library
    rules:
      - alert: HighErrorRate
        expr: |
          sum(rate(http_server_requests_seconds_count{job="library", status=~"5.."}[5m]))
            / sum(rate(http_server_requests_seconds_count{job="library"}[5m])) > 0.02
        for: 10m
        labels:
          severity: page
        annotations:
          summary: "More than 2% of library requests are failing"`}],
 hood:`Micrometer records a timer for every HTTP request, with labels for the URI, method and status, and Prometheus scrapes them from [[/actuator/prometheus]]. The alert compares failing requests with all requests, a symptom users feel, and [[for: 10m]] stops a brief spike from paging anyone. Real clusters usually discover targets automatically (for example with the Prometheus Operator) rather than listing them statically.`,
 run:{cmd:`$ curl -s localhost:8080/actuator/prometheus | grep http_server_requests_seconds_count
http_server_requests_seconds_count{error="none",exception="none",method="GET",outcome="SUCCESS",status="200",uri="/api/books"} 42.0`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'devops-q-01',short:`Containers and the kernel`,
 q:`What does a container share with its host that a virtual machine does not?`,
 opts:["The host's operating system kernel","Nothing: a container is a lightweight VM with its own kernel","The host's filesystem, mounted read-write at the container's root","The host's process list, which the container can see and signal"],ans:0,
 exp:`A container is a process isolated with namespaces and limited with cgroups, running on the host's kernel. A VM runs its own kernel on virtual hardware. That is why containers start in milliseconds, and why a Linux container needs a Linux kernel underneath.`},
{id:'devops-q-02',short:`Layer caching`,
 q:`Every small code change makes this build download all dependencies again. Why?`,
 file:`Dockerfile`,lang:`docker`,code:`FROM eclipse-temurin:21-jdk
WORKDIR /src
COPY . .
RUN ./mvnw -B package`,
 opts:["Docker never caches Maven downloads, because they are network reads","[[COPY . .]] copies the source first, so a code change invalidates every later layer","The base image is too large for Docker to keep its layers in the cache between two builds","[[WORKDIR]] disables caching for every instruction that follows it"],ans:1,
 exp:`A layer is reused only if the instruction and its inputs are unchanged. Copy [[pom.xml]] first, download dependencies, and copy the source afterwards, so code changes only rebuild the last layers.`},
{id:'devops-q-03',short:`Why not deploy latest`,
 q:`Why is deploying an image tagged [[:latest]] to production a bad idea?`,
 opts:["It is always slower to pull, because the registry cannot cache a tag that keeps moving","The tag can point at different images over time, so you cannot tell what is running","Kubernetes refuses the latest tag and falls back to the previous image","It disables layer caching, so every node downloads the full image"],ans:1,
 exp:`Tags are movable. Two pods started a day apart can run different code under the same tag. Tag with the commit hash or a version, or pin to the image digest, so every deployment names exactly one image.`},
{id:'devops-q-04',short:`Readiness or liveness`,
 q:`The database goes down for two minutes. Which probe should fail on your app pods?`,
 opts:["Liveness, so the pods are restarted until the dependency recovers","Readiness, so the pods stop receiving traffic until they can serve again","Both, so the pods restart and are removed from the Service at once","Neither: probes ignore dependencies and check only the health of the process itself"],ans:1,
 exp:`Restarting the app does not fix the database, and restarting every pod at once makes recovery slower. Readiness takes pods out of rotation and puts them back when they are healthy. Liveness should only check whether the process itself is stuck.`},
{id:'devops-q-05',short:`Memory and CPU limits`,
 q:`A container goes over its memory limit, and another goes over its CPU limit. What happens?`,
 opts:["Both are killed, because exceeding any resource limit terminates the container at once","The first is killed (OOMKilled); the second is throttled and keeps running","Both are throttled until their usage drops back under the limits","Kubernetes moves both to bigger nodes that can satisfy the limits"],ans:1,
 exp:`Memory cannot be taken back from a process, so the kernel kills it (exit code 137, reason OOMKilled). CPU is a shareable resource, so a container over its limit just gets less CPU time.`},
{id:'devops-q-06',short:`Pods during a rollout`,
 q:`A Deployment has 4 replicas with [[maxUnavailable: 0]] and [[maxSurge: 1]]. What is the most pods that run at once during a rolling update?`,
 opts:[`4`,`5`,`8`,`3`],ans:1,
 exp:`[[maxSurge: 1]] allows one pod above the desired count, and [[maxUnavailable: 0]] means none may be missing. Kubernetes starts one new pod, waits for it to be ready, removes one old pod, and repeats, so there are never more than 5.`},
{id:'devops-q-07',short:`Service selectors`,
 q:`A Service selects [[app: library]], but the pods are labelled [[app: library-api]]. What happens to requests sent to the Service?`,
 opts:["They reach the pods anyway, because the Service falls back to the Deployment","They fail, because the Service has no endpoints","Kubernetes rewrites the labels so the selector matches the pods","They go to a random pod in the namespace until the labels are fixed"],ans:1,
 exp:`A Service routes only to pods whose labels match its selector. With no match, its endpoint list is empty and connections fail. [[kubectl get endpoints <service>]] shows this immediately.`},
{id:'devops-q-08',short:`Terraform replacement`,
 q:`[[terraform plan]] shows your production database as [[-/+ must be replaced]]. What should you do?`,
 opts:["Apply it: Terraform copies the data to the replacement before destroying the old one","Stop: an attribute forces replacement, and apply would destroy the database","Run apply twice; the first run creates the replacement and the second migrates the data","Delete the state file so Terraform adopts the existing database instead"],ans:1,
 exp:`Some attribute changes cannot be made in place, so Terraform deletes and recreates the resource, and the data goes with it. Plan marks the attribute that forces this. [[lifecycle { prevent_destroy = true }]] on critical resources turns such a plan into an error.`},
{id:'devops-q-09',short:`Where Terraform state lives`,
 q:`Why should Terraform state not be committed to Git?`,
 opts:["Git cannot store JSON files of the size Terraform produces","It can hold secrets in plain text, and Git gives no locking against concurrent applies","Terraform deletes the file after each apply, so Git would always show it as missing or changed","State files are too large for Git and must go in object storage instead"],ans:1,
 exp:`State often holds passwords and keys from the resources it tracks, and it changes on every apply. A remote backend stores it centrally, encrypts it, keeps versions and locks it while an apply runs.`},
{id:'devops-q-10',short:`Idempotent tasks`,
 q:`Which Ansible task is NOT idempotent?`,
 opts:[`[[apt: name=nginx state=present]]`,`[[shell: echo "max_conn=100" >> /etc/app.conf]]`,`[[template: src=app.conf.j2 dest=/etc/app.conf]]`,`[[service: name=nginx state=started]]`],ans:1,
 exp:`Appending with [[>>]] adds another line on every run. The others describe an end state, so a second run finds it already true and changes nothing. Use [[lineinfile]] or a template for file content.`},
{id:'devops-q-11',short:`Canary releases`,
 q:`Which strategy sends a small share of real traffic to the new version first, then widens it while watching metrics?`,
 opts:[`Blue/green`,`Canary`,`Recreate`,`Rolling update with maxSurge 0`],ans:1,
 exp:`A canary limits the blast radius to a few percent of users while you compare error rates and latency. Blue/green switches all traffic at once, and recreate stops the old version before starting the new one.`},
{id:'devops-q-12',short:`Renaming a column safely`,
 q:`You need to rename [[title]] to [[name]] in a table, and the app is deployed with rolling updates. What is the safe approach?`,
 opts:["Rename the column in the same release as the code change, under one migration","Expand and contract: add [[name]], write both, backfill, switch reads, drop [[title]]","Stop all pods, rename the column, start the new version, and accept a short outage for the users","Rename it and let the old pods fail; the rollout replaces them within minutes"],ans:1,
 exp:`During a rolling update, old and new versions run at the same time against the same database. Every schema step must work with both versions, so a rename becomes a sequence of small, backward-compatible releases.`},
{id:'devops-q-13',short:`Rolling back with GitOps`,
 q:`Production is managed by Argo CD from a configuration repository. A release is bad. What is the GitOps way to roll back?`,
 opts:["[[kubectl rollout undo]] in the cluster, which Argo CD then records as the desired state","Revert the commit that changed the image tag in the configuration repository","Delete the Argo CD application so the cluster stops syncing the bad version","Push the old image under the new tag so the running manifests pick it up"],ans:1,
 exp:`Git is the source of truth, so the fix goes through Git. A manual undo in the cluster is drift: with self-heal on, Argo CD would put the bad version straight back.`},
{id:'devops-q-14',short:`DORA metrics`,
 q:`Which DORA metric measures the time from a commit to that change running in production?`,
 opts:[`Deployment frequency`,`Lead time for changes`,`Change failure rate`,`Time to restore service`],ans:1,
 exp:`Lead time for changes covers review, build, test and deploy. Small batches and automation shorten it, which also makes each change easier to understand and to undo.`},
{id:'devops-q-15',short:`Error budget`,
 q:`Your SLO is 99.9% availability over 30 days. About how much full downtime does the error budget allow?`,
 opts:[`About 4 minutes`,`About 43 minutes`,`About 7 hours`,`About 3 days`],ans:1,
 exp:`0.1% of 43,200 minutes is 43.2 minutes. At 99.99% it would be about 4.3 minutes, which is why each extra nine is so expensive.`},
{id:'devops-q-16',short:`What to alert on`,
 q:`Which alert is most likely to be actionable and to reflect real user pain?`,
 opts:["CPU above 80% on one node for five minutes in a row","More than 2% of requests failing for 10 minutes","A pod restarted once in the last hour","Disk usage above 50% on a persistent volume"],ans:1,
 exp:`Alert on symptoms users feel (errors, latency) and keep causes (CPU, restarts) on dashboards. A high CPU reading with healthy responses is not an emergency, and paging on it trains people to ignore alerts.`},
{id:'devops-q-17',short:`Cloud credentials in CI`,
 q:`A GitHub Actions workflow deploys to AWS. What is the most secure way to give it credentials?`,
 opts:["Store an access key and secret as repository secrets and rotate them yearly","Use OIDC federation so the job assumes a role with short-lived credentials","Put the keys in the workflow file, encrypted with the repository's public key","Run the deploy from a developer's laptop, where credentials are already present"],ans:1,
 exp:`OIDC removes long-lived keys entirely. The cloud trusts tokens issued for a specific repository and branch, and the credentials expire after the job. Stored keys can leak and must be rotated by hand.`},
{id:'devops-q-18',short:`Build once`,
 q:`Why do teams build the artifact once and promote it through staging to production, instead of rebuilding for each environment?`,
 opts:["To save disk space in the registry by storing one image per release","So the exact artifact that was tested is the one that runs in production","Because registries allow only one image per repository and tag combination","Rebuilding is not possible in CI, because the build cache is cleared between jobs"],ans:1,
 exp:`A rebuild can pick up a different dependency, base image or compiler and produce untested code. Promoting one immutable artifact, with environment-specific configuration injected at run time, removes that risk.`},
{id:'devops-q-19',short:`Container logging`,
 q:`Where should an application running in a container write its logs?`,
 opts:["To a file inside the container, rotated by the application itself","To stdout and stderr as structured lines, for the platform to collect","Directly to the database, so logs can be queried alongside business data","Nowhere: use only metrics, because logs cannot be aggregated at scale"],ans:1,
 exp:`Files inside a container disappear with it and fill its filesystem. The container runtime captures stdout and stderr, [[kubectl logs]] reads them, and a log agent ships them to a central store.`},
{id:'devops-q-20',short:`Compose depends_on`,
 q:`In Compose, the app [[depends_on: [db]]] with no condition. The app still fails at startup to connect to Postgres. Why?`,
 opts:["[[depends_on]] does not work with Postgres, which uses its own readiness protocol instead of TCP","A plain [[depends_on]] waits for the container to start, not for Postgres to accept connections","The containers are on different networks, so the app resolves the wrong host","The app must start first so that Postgres can register it as a client"],ans:1,
 exp:`Postgres needs a few seconds to initialise after its container starts. Add a health check to the database and use [[condition: service_healthy]], and make the app retry its connection anyway.`},
{id:'devops-q-21',short:`Deployment vs StatefulSet`,q:`Stateless API pods that are interchangeable, versus a database that needs a stable identity and its own volume. Which controllers?`,
 opts:["StatefulSet for the API, so every request lands on the same pod each time","Deployment for the API, StatefulSet for the database (stable name, own volume)","Deployment for both, because a Service already gives every pod a stable identity","StatefulSet for both, since it is the newer controller and replaces Deployments"],ans:1,
 exp:`A Deployment treats pods as interchangeable. A StatefulSet gives each pod a stable name and its own persistent volume, which is what a database needs.`},
{id:'devops-q-22',short:`DORA metrics`,q:`Which metric did DORA add to the original four, measuring unplanned deployments triggered by production incidents?`,
 opts:["Mean time between failures per service", "Lead time for incident tickets to be closed", "Customer-reported defect density per release", "Deployment rework rate"],ans:3,
 exp:`The DORA site lists five metrics: change lead time, deployment frequency, failed deployment recovery time, change fail rate and deployment rework rate.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'devops-d-01',title:`CrashLoopBackOff`,
 symptom:`$ kubectl get pods
NAME                       READY   STATUS             RESTARTS      AGE
library-7f6d8c9b4-x2kqp    0/1     CrashLoopBackOff   5 (40s ago)   4m

$ kubectl logs library-7f6d8c9b4-x2kqp --previous
APPLICATION FAILED TO START
Failed to configure a DataSource: 'url' attribute is not specified`,
 file:`k8s/config.yaml`,lang:`yaml`,code:`data:
  SPRING_DATASOURCE_ULR: jdbc:postgresql://db:5432/library     # look here`,
 opts:["The ConfigMap key is misspelled, so the datasource URL never reaches the app","The node is out of memory, so the container is killed during startup","The liveness probe is too aggressive and restarts the container before it is ready","The image cannot be pulled, so the container never starts"],ans:0,
 exp:`CrashLoopBackOff means the container starts and then exits, again and again, with growing delays. [[kubectl logs --previous]] shows the last crash, and here Spring says exactly what is missing. Kubernetes injects the misspelled key as a variable that nothing reads.`},
{id:'devops-d-02',title:`ImagePullBackOff`,
 symptom:`$ kubectl describe pod library-5c7b9d6f8-q9w2m
Events:
  Failed  kubelet  Failed to pull image "ghcr.io/acme/library:9c0d1e2":
          failed to authorize: 401 Unauthorized
  Warning kubelet  Error: ImagePullBackOff`,
 file:`k8s/app.yaml`,lang:`yaml`,code:`spec:
  containers:
    - name: app
      image: ghcr.io/acme/library:9c0d1e2
  # no imagePullSecrets                              # look here`,
 opts:["The tag does not exist in the registry, so the pull returns not found","The registry is private and the pod has no pull credentials","The node has no internet access, so it cannot reach the registry at all","The image is too large for the node's disk, so the pull is abandoned"],ans:1,
 exp:`[[401 Unauthorized]] means the registry was reached but refused the anonymous pull. A missing tag would give "not found" instead. The kubelet needs a pull secret for private registries.`},
{id:'devops-d-03',title:`OOMKilled`,
 symptom:`$ kubectl describe pod library-6b8f7d5c9-m4n8p
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
    Restart Count:  7
    Limits:
      memory:  512Mi`,
 file:`k8s/app.yaml`,lang:`yaml`,code:`resources:
  limits: { memory: 512Mi }
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-Xmx512m"                      # look here`,
 opts:["The CPU limit is too low, so the JVM is killed for running too slowly","The JVM's heap plus metaspace, threads and buffers exceed the 512Mi limit","The liveness probe is failing, so Kubernetes terminates the container","The image has a memory leak in the base layer that grows at startup until the limit is hit"],ans:1,
 exp:`The container limit covers the whole process, not just the heap. Exit code 137 with reason OOMKilled means the kernel killed it for going over. Leave headroom for non-heap memory, then watch real usage before tuning further.`},
{id:'devops-d-04',title:`Running but never ready`,
 symptom:`$ kubectl get pods
NAME                       READY   STATUS    RESTARTS   AGE
library-58d9c7b6f-k2l9z    0/1     Running   0          3m

Events:
  Warning  Unhealthy  Readiness probe failed: HTTP probe failed with statuscode: 404`,
 file:`k8s/app.yaml and pom.xml`,lang:`yaml`,code:`readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }

# pom.xml has spring-boot-starter-web and data-jpa,
# but no spring-boot-starter-actuator                  # look here`,
 opts:["Increase [[initialDelaySeconds]] so the probe starts only after the application is ready","The readiness endpoint does not exist, because Actuator is not on the classpath","Change the probe to TCP on port 80, which the container always answers","Delete the pod so the Deployment creates a fresh one with the probe reset"],ans:1,
 exp:`A 404 means the app is up and answering, just not on that path. Waiting longer would not help. With Actuator present, Boot exposes [[/actuator/health/readiness]] and [[/actuator/health/liveness]].`},
{id:'devops-d-05',title:`Service with no endpoints`,
 symptom:`$ curl http://library/api/books
curl: (7) Failed to connect to library port 80: Connection refused

$ kubectl get endpoints library
NAME      ENDPOINTS   AGE
library   <none>      10m`,
 file:`k8s/app.yaml`,lang:`yaml`,code:`kind: Service
spec:
  selector: { app: library }             # look here
---
kind: Deployment
spec:
  template:
    metadata:
      labels: { app: library-api }`,
 opts:["The Service's selector matches no pods: the labels disagree","CoreDNS is down, so the Service name does not resolve inside the cluster","The pods need a NodePort before a ClusterIP Service can route to them","The Service needs [[type: LoadBalancer]] to receive traffic from other pods"],ans:0,
 exp:`An empty endpoint list always points at selectors or readiness. Here the labels simply differ. Compare [[kubectl get pods --show-labels]] with the Service's selector.`},
{id:'devops-d-06',title:`Pod stuck in Pending`,
 symptom:`$ kubectl describe pod library-74c8d9f6b-r7t5w
Status:  Pending
Events:
  Warning  FailedScheduling  0/3 nodes are available: 3 Insufficient cpu.`,
 file:`k8s/app.yaml`,lang:`yaml`,code:`resources:
  requests:
    cpu: "4"                               # look here
    memory: 512Mi`,
 opts:["The image is still downloading, so the pod waits in Pending","No node has 4 free CPUs to reserve for the pod's request","The namespace has no permissions to schedule pods on the nodes","The liveness probe fails before the pod is scheduled"],ans:1,
 exp:`The scheduler places pods by their requests, not their actual usage. A request larger than any node's free capacity means the pod waits forever. Base requests on observed usage.`},
{id:'devops-d-07',title:`Slow image builds`,
 symptom:`Every CI build takes 9 minutes, and most of it is spent downloading Maven dependencies,
even when only one Java file changed.`,
 file:`Dockerfile`,lang:`docker`,code:`FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .                                   # look here
RUN ./mvnw -B package -DskipTests`,
 opts:["Use a bigger CI runner, so the dependency download takes less time","The source is copied before dependencies are resolved, so every change busts the cache","Switch to Alpine, whose smaller base layer makes every rebuild faster","Remove [[-DskipTests]], so Maven caches the compiled classes and test results between runs"],ans:1,
 exp:`Layer caching follows instruction order. Separate the rarely changing dependency layer from the often changing source layer. In CI, also enable a build cache (for example the GitHub Actions cache backend for Buildx).`},
{id:'devops-d-08',title:`Terraform state lock`,
 symptom:`$ terraform apply
Error: Error acquiring the state lock
Lock Info:
  ID:        6f1c2e3a-...
  Operation: OperationTypeApply
  Who:       ci-runner@runner-42
  Created:   2026-11-06 08:14:03 UTC`,
 file:`Terminal`,lang:`sh`,code:`terraform apply                           # look here`,
 opts:["Delete the state file and apply again from a clean state","Another apply holds the lock, here a CI run that may still be working","Run [[terraform init -upgrade]] so the backend releases stale locks","Add [[-lock=false]] to every command so applies never wait for each other"],ans:1,
 exp:`The lock stops two applies from writing state at the same time. Forcing it while the other run is still going can corrupt state or the real infrastructure. Check who holds it first.`},
{id:'devops-d-09',title:`Restarts under load`,
 symptom:`During a database slowdown, every pod restarted within a minute,
and the service was down far longer than the database was.`,
 file:`k8s/app.yaml`,lang:`yaml`,code:`livenessProbe:
  httpGet: { path: /actuator/health, port: 8080 }       # look here
  periodSeconds: 5
  failureThreshold: 2`,
 opts:["The liveness probe includes the database check, so a slow database restarts healthy pods","The pods need more replicas so that restarts do not reduce capacity","The CPU limit is too low, so the probe times out under load","The database needs a liveness probe of its own so Kubernetes can restart it when it is slow"],ans:0,
 exp:`Liveness must fail only when restarting would help. Restarting every pod during a dependency outage adds cold starts on top of the outage. Readiness can safely reflect dependencies.`},
{id:'devops-d-10',title:`Green locally, red in CI`,
 symptom:`Integration tests pass on every developer laptop but fail in CI:

org.postgresql.util.PSQLException: Connection to localhost:5432 refused.`,
 file:`src/test/resources/application-test.properties`,lang:`props`,code:`spring.datasource.url=jdbc:postgresql://localhost:5432/library     # look here`,
 opts:["The CI runner is too slow for the integration tests' timeouts","The tests rely on a Postgres that happens to run on each developer's laptop","Add retries to the CI job so transient database connection errors are absorbed","Skip integration tests in CI and run them only before a release"],ans:1,
 exp:`A clean CI runner exposes hidden dependencies on a developer's machine. Testcontainers starts a throwaway database for each test run, the same way on every machine, which keeps the test self-contained.`}
];

