// Builds index.html: the library of study pages plus a spaced-repetition review of every quiz and debug question.
// Reads the data section of each page (CONCEPTS, STEPS, QUIZ, CASES) and the Spring lesson's lesson.json.
var fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
var ROOT = path.resolve(__dirname, '..', '..');
var LESSON = path.resolve(ROOT, 'spring-and-spring-boot');

var PAGES = [
  { dir: 'spring', group: 'Java and Spring', verified: 'Lab run on Spring Boot 4.1' },
  { dir: 'java17', group: 'Java and Spring', verified: 'Lab run on JDK 17 (Temurin 17.0.21)' },
  { dir: 'cucumber', group: 'Java and Spring', verified: 'Lab run on Cucumber 8.0' },
  { dir: 'angular', group: 'Front end and testing', verified: 'Lab run on Angular 22' },
  { dir: 'playwright', group: 'Front end and testing', verified: 'Lab run on Playwright 1.65' },
  { dir: 'git', group: 'Platform and delivery', verified: 'Lab run on Git 2.50 and Gerrit 3.14' },
  { dir: 'devops', group: 'Platform and delivery', verified: null },
  { dir: 'sysdesign', group: 'Architecture and design', verified: 'Lab run on Postgres 17, Redis 7.4 and Redpanda 26.2' },
  { dir: 'architecture', group: 'Architecture and design', verified: 'Lab run on Spring Boot 4.1 and Spring Modulith 2.1' },
  { dir: 'aif', group: 'Certification and security', verified: 'Matches exam guide v1.2' },
  { dir: 'cyber', group: 'Certification and security', verified: null },
  { dir: 'english', group: 'Communication', verified: null },
  { dir: 'langgraph', group: 'AI and agents', verified: 'Lab run on langgraph 1.2.23 and mcp 2.3' },
  { dir: 'dsa', group: 'Algorithms and data', verified: 'Lab run on JDK 17 (Temurin 17.0.21)' },
  { dir: 'aipdlc', group: 'AI and agents', verified: 'Lab scripts on synthetic data' },
  { dir: 'rag', group: 'AI and agents', verified: 'Lab run in plain Python on a synthetic corpus' },
  { dir: 'sql', group: 'Algorithms and data', verified: 'Lab run on PostgreSQL 17.12' },
  { dir: 'karpathy', group: 'AI and agents', verified: 'Lab run on PyTorch (CPU), all outputs recorded' },
  { dir: 'mcp', group: 'AI and agents', verified: 'Lab run on the Python MCP SDK 2.3 (protocols 2026-07-28 and 2025-11-25)' },
  { dir: 'prompting', group: 'AI and agents', verified: 'Lab run offline against a scripted model; no live API calls' },
  { dir: 'aisec', group: 'AI and agents', verified: 'Lab run in plain Python 3; scripted and seeded-simulated model behaviour, no live API calls' },
  { dir: 'finetune', group: 'AI and agents', verified: 'Lab run on PyTorch 2.15 (CPU): a 211,777-parameter GPT, LoRA and 4-bit quantisation written from scratch' },
  { dir: 'classicml', group: 'AI and agents', verified: 'Lab run in numpy: every algorithm written from scratch on seeded synthetic data' },
  { dir: 'mathai', group: 'AI and agents', verified: 'Lab run in numpy: seeded simulations and exact arithmetic' },
  { dir: 'restapi', group: 'Platform and delivery', verified: 'Lab run against a local FastAPI 0.165 service with real HTTP requests (httpx)' },
  { dir: 'fastapi', group: 'Platform and delivery', verified: 'Lab run against a local FastAPI 0.165 service on uvicorn 0.54' },
  { dir: 'docker', group: 'Platform and delivery', verified: 'Lab run with Docker CLI 29.10 and Colima 0.10 (Linux VM, Docker Engine 29.5)' },
  { dir: 'python', group: 'Algorithms and data', verified: 'Lab run on Python 3.12.16, standard library only' },
  { dir: 'linux', group: 'Platform and delivery', verified: 'Lab run in debian:bookworm-slim on a local Colima VM' },
  { dir: 'data', group: 'Algorithms and data', verified: 'Lab run on pandas 3.1.1 and NumPy 2.5.5, synthetic data' },
  { dir: 'capstone', group: 'AI and agents', verified: 'Lab run on the project API venv; scripted generator, no model calls, fictional corpus' },
  // Added 2026-12-22: worked walkthroughs with illustrative output (no local lab run)
  { dir: 'datavec', group: 'AI and agents', verified: null },
  { dir: 'collateral', group: 'Finance and domain', verified: null },
  { dir: 'codingagents', group: 'AI and agents', verified: null },
  { dir: 'java21', group: 'Java and Spring', verified: null },
  { dir: 'javapatterns', group: 'Java and Spring', verified: null },
  { dir: 'xml', group: 'Algorithms and data', verified: null },
  { dir: 'swing', group: 'Java and Spring', verified: null },
  { dir: 'javatesting', group: 'Java and Spring', verified: null },
  { dir: 'typescript', group: 'Front end and testing', verified: null },
  { dir: 'rxjs', group: 'Front end and testing', verified: null },
  { dir: 'oauth', group: 'Certification and security', verified: null },
  { dir: 'awsserverless', group: 'Platform and delivery', verified: null },
  { dir: 'gitlabci', group: 'Platform and delivery', verified: null },
  { dir: 'observability', group: 'Platform and delivery', verified: null },
  { dir: 'docingest', group: 'AI and agents', verified: null },
  { dir: 'jdbcoracle', group: 'Algorithms and data', verified: null },
  { dir: 'hibernate', group: 'Java and Spring', verified: null },
  { dir: 'gradle', group: 'Java and Spring', verified: null },
  { dir: 'langchain', group: 'AI and agents', verified: null },
  { dir: 'graphql', group: 'Front end and testing', verified: null },
  { dir: 'fixedincome', group: 'Finance and domain', verified: null },
  { dir: 'neo4j', group: 'Algorithms and data', verified: null },
  { dir: 'jni', group: 'Java and Spring', verified: null }
].map(function (p) {
  var cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', p.dir, 'page.json'), 'utf8'));
  return { slug: cfg.slug, dir: p.dir, file: cfg.slug + '.html', name: cfg.name, group: p.group, verified: p.verified, cfg: cfg };
});

function pageData(p) {
  var s = fs.readFileSync(path.join(ROOT, p.file), 'utf8');
  var a = s.indexOf('/* ---------- LEARN data ---------- */'), b = s.indexOf('/* ---------- LEARN view ---------- */');
  if (a < 0 || b < a) throw new Error(p.file + ': data markers not found');
  var ctx = {}; vm.createContext(ctx);
  vm.runInContext(s.slice(a, b) + ';this.Q=QUIZ;this.C=CASES;this.K=CONCEPTS;this.S=STEPS;', ctx);
  var sub = ((s.match(/<p class="sub">([\s\S]*?)<\/p>/) || [])[1] || '').replace(/<[^>]+>/g, '');
  var tabs = []; s.replace(/<a role="tab" id="tab-([a-z]+)" href="#([a-z-]+)"[^>]*>([^<]*)<\/a>/g, function (m, id, hash, label) { tabs.push({ hash: hash, label: label }); });
  var accent = (s.match(/--accent:(#[0-9A-Fa-f]{6})/) || [])[1];
  var accentDark = (s.match(/prefers-color-scheme:\s*dark\)[\s\S]*?--accent:(#[0-9A-Fa-f]{6})/) || [])[1];
  var prompt = p.cfg.debugPrompt, evidence = p.cfg.evidenceCaption || 'Symptom';
  var quizTab = 'quiz', debugTab = p.cfg.debugKey || 'debug';
  function id(kind, text, item) { if (!item.id) throw new Error(p.slug + ': item without a stable id: ' + text.slice(0, 40)); return p.slug + ':' + item.id; }
  var cards = [];
  ctx.Q.forEach(function (q) {
    cards.push({ id: id('q', q.q, q), s: p.slug, k: 'q', t: q.short || '', q: q.q, f: q.file || null, c: q.code || null,
      o: q.opts, a: q.ans, x: q.exp, h: quizTab });
  });
  ctx.C.forEach(function (c) {
    cards.push({ id: id('d', c.title, c), s: p.slug, k: 'd', t: c.title, q: c.title + ': ' + prompt,
      e: c.symptom, el: c.cap || evidence, f: c.file || null, c: c.code || null, o: c.opts, a: c.ans, x: c.exp, h: debugTab });
  });
  return { slug: p.slug, file: p.file, name: p.name, group: p.group, verified: p.verified, sub: sub, tabs: tabs,
    accent: accent || '#3b5bdb', accentDark: accentDark || accent || '#8fa8ff',
    kc: ctx.K.map(function (k) { return { t: k.title, say: k.say || '' }; }),
    concepts: ctx.K.length, steps: ctx.S.length, quiz: ctx.Q.length, debug: ctx.C.length, cards: cards };
}

var subjects = PAGES.map(pageData);
var cards = [];
subjects.forEach(function (s) { cards = cards.concat(s.cards); delete s.cards; });
var ids = {}; cards.forEach(function (c) { if (ids[c.id]) throw new Error('duplicate card id ' + c.id); ids[c.id] = 1; });

var lesson = null;
try {
  var L = JSON.parse(fs.readFileSync(path.join(LESSON, 'lesson.json'), 'utf8'));
  lesson = { title: L.title, description: L.description, href: 'spring-and-spring-boot/index.html',
    chapters: L.chapters.map(function (c) { return { title: c.title, view: c.view.replace('nthview-', ''), minutes: c.minutes, href: 'spring-and-spring-boot/chapters/' + c.file + '.html' }; }) };
} catch (e) { console.warn('Spring lesson not found; its card is left out'); }

subjects.forEach(function (s) { delete s.cfg; });
var template = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
function render(data) {
  var json = JSON.stringify(data).replace(/</g, '\\u003c');
  return template.replace('/*__DATA__*/', function () { return json; });
}
// Local library: links to the HTML files next to it, progress in browser storage.
fs.writeFileSync(path.join(ROOT, 'index.html'), render({ subjects: subjects, cards: cards, lesson: lesson }));

// Artifact library: links to the published artifacts, progress synced through the db capability.
// The Spring lesson is several files and is not published, so its card is left out.
// Subjects without a published artifact URL are left out of the artifact library.
var links = JSON.parse(fs.readFileSync(path.join(__dirname, 'artifacts.json'), 'utf8'));
var artSubjects = subjects.filter(function (s) { return links[s.slug]; });
var artCards = cards.filter(function (c) { return links[c.s]; });
var page = render({ subjects: artSubjects, cards: artCards, lesson: null, links: links });
var head = page.indexOf('<title>'), bodyOpen = page.indexOf('<body>'), headClose = page.lastIndexOf('</head>', bodyOpen);
var art = page.slice(head, headClose).replace('</title>', '</title>\n<meta name="claude:viewport-fit-sides" content="cover">') +
  page.slice(bodyOpen + '<body>'.length).replace(/<\/body>\s*<\/html>\s*$/, '');
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'four-views-library.html'), art);

// Offline Service Worker (caches index.html, all study pages, Spring lesson, manifest and icons).
var precache = ['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg'];
subjects.forEach(function (s) { precache.push('./' + s.file); });
if (lesson) {
  precache.push('./' + lesson.href);
  lesson.chapters.forEach(function (c) { precache.push('./' + c.href); });
}
var swHash = crypto.createHash('sha256').update(precache.join('\n') + '|' + cards.length).digest('hex').slice(0, 10);
var sw = [
  '/* Auto-generated offline Service Worker for Study Views Library */',
  'const CACHE = "study-views-' + swHash + '";',
  'const ASSETS = ' + JSON.stringify(precache, null, 2) + ';',
  'self.addEventListener("install", e => {',
  '  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));',
  '});',
  'self.addEventListener("activate", e => {',
  '  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("study-views-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));',
  '});',
  'self.addEventListener("fetch", e => {',
  '  if (e.request.method !== "GET") return;',
  '  const url = new URL(e.request.url);',
  '  if (url.origin === self.location.origin) {',
  '    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {',
  '      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }',
  '      return res;',
  '    }).catch(() => caches.match("./index.html"))));',
  '  } else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {',
  '    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {',
  '      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }',
  '      return res;',
  '    }).catch(() => new Response("", { status: 200 }))));',
  '  }',
  '});',
  ''
].join('\n');
fs.writeFileSync(path.join(ROOT, 'sw.js'), sw);
console.log('wrote index.html:', subjects.length, 'subjects,', cards.length, 'review cards', lesson ? '+ Spring lesson' : '', '+ sw.js (' + precache.length + ' assets)');
