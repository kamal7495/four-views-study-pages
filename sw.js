/* Auto-generated offline Service Worker for Study Views Library */
const CACHE = "study-views-04958b261b";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg",
  "./spring.html",
  "./java-5-to-17.html",
  "./cucumber-bdd.html",
  "./angular.html",
  "./playwright.html",
  "./git-and-gerrit.html",
  "./devops.html",
  "./system-design.html",
  "./software-architecture.html",
  "./aws-ai-practitioner.html",
  "./cyber-security.html",
  "./better-english.html",
  "./langgraph.html",
  "./dsa.html",
  "./aipdlc.html",
  "./rag-systems.html",
  "./sql-postgresql-17.html",
  "./zero-to-hero.html",
  "./model-context-protocol.html",
  "./prompt-engineering.html",
  "./ai-security-and-evaluation.html",
  "./fine-tuning-llms.html",
  "./classical-machine-learning.html",
  "./maths-for-ai.html",
  "./rest-api-design.html",
  "./fastapi.html",
  "./docker.html",
  "./python-fundamentals.html",
  "./linux-and-shell.html",
  "./data-engineering-numpy-pandas.html",
  "./ai-capstone-projects.html",
  "./data-vectorization.html",
  "./collateral-management.html",
  "./ai-coding-agents.html",
  "./java-18-to-21.html",
  "./design-patterns-in-java.html",
  "./xml-xsd-xslt.html",
  "./swing-and-edt.html",
  "./java-testing.html",
  "./typescript-for-angular.html",
  "./rxjs-and-ngrx.html",
  "./oauth-oidc-jwt.html",
  "./aws-serverless-core.html",
  "./gitlab-ci-jenkins-gerrit.html",
  "./observability.html",
  "./document-ingestion-for-rag.html",
  "./jdbc-and-oracle-sql.html",
  "./hibernate-and-jpa.html",
  "./gradle-multi-module.html",
  "./langchain-essentials.html",
  "./graphql-apollo-ag-grid.html",
  "./fixed-income-structured-finance.html",
  "./neo4j-and-cypher.html",
  "./jni-swig-jvm.html",
  "./spring-and-spring-boot/index.html",
  "./spring-and-spring-boot/chapters/00-highlights.html",
  "./spring-and-spring-boot/chapters/01-how-spring-fits-together.html",
  "./spring-and-spring-boot/chapters/02-a-requests-journey.html",
  "./spring-and-spring-boot/chapters/03-your-first-week-at-crumb.html",
  "./spring-and-spring-boot/chapters/04-the-ghost-orders.html",
  "./spring-and-spring-boot/chapters/05-spring-archipelago.html",
  "./spring-and-spring-boot/chapters/06-inside-a-boot-app.html"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("study-views-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin === self.location.origin) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match("./index.html"))));
  } else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => new Response("", { status: 200 }))));
  }
});
