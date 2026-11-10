// Builds index.html: the library of study pages plus a spaced-repetition review of every quiz and debug question.
// Reads the data section of each page (CONCEPTS, STEPS, QUIZ, CASES) and the Spring lesson's lesson.json.
var fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
var ROOT = path.resolve(__dirname, '..', '..');
var LESSON = path.resolve(ROOT, '..', 'spring-and-spring-boot');

var PAGES = [
  { slug: 'spring', file: 'spring-in-four-views.html', name: 'Spring and Spring Boot', group: 'Java and Spring', verified: 'Lab run on Spring Boot 4.1' },
  { slug: 'cucumber', file: 'cucumber-bdd-in-four-views.html', name: 'Cucumber BDD', group: 'Java and Spring', verified: 'Lab run on Cucumber 8.0' },
  { slug: 'angular', file: 'angular-in-four-views.html', name: 'Angular', group: 'Front end and testing', verified: 'Lab run on Angular 22' },
  { slug: 'playwright', file: 'playwright-in-four-views.html', name: 'Playwright', group: 'Front end and testing', verified: 'Lab run on Playwright 1.65' },
  { slug: 'git', file: 'git-and-gerrit-in-four-views.html', name: 'Git and Gerrit', group: 'Platform and delivery', verified: 'Lab run on Git 2.50 and Gerrit 3.14' },
  { slug: 'devops', file: 'devops-in-four-views.html', name: 'DevOps', group: 'Platform and delivery', verified: null },
  { slug: 'sysdesign', file: 'system-design-in-four-views.html', name: 'System Design', group: 'Architecture and design', verified: 'Lab run on Postgres 17, Redis 7.4 and Redpanda 26.2' },
  { slug: 'architecture', file: 'software-architecture-in-four-views.html', name: 'Software Architecture', group: 'Architecture and design', verified: 'Lab run on Spring Boot 4.1 and Spring Modulith 2.1' },
  { slug: 'aif', file: 'aws-ai-practitioner-in-four-views.html', name: 'AWS AI Practitioner', group: 'Certification and security', verified: 'Matches exam guide v1.2' },
  { slug: 'cyber', file: 'cyber-security-in-five-views.html', name: 'Cyber Security', group: 'Certification and security', verified: null },
  { slug: 'english', file: 'better-english-in-four-views.html', name: 'Better English', group: 'Communication', verified: null }
];

function pageData(p) {
  var s = fs.readFileSync(path.join(ROOT, p.file), 'utf8');
  var a = s.indexOf('/* ---------- LEARN data ---------- */'), b = s.indexOf('/* ---------- LEARN view ---------- */');
  if (a < 0 || b < a) throw new Error(p.file + ': data markers not found');
  var ctx = {}; vm.createContext(ctx);
  vm.runInContext(s.slice(a, b) + ';this.Q=QUIZ;this.C=CASES;this.K=CONCEPTS;this.S=STEPS;', ctx);
  var sub = ((s.match(/<p class="sub">([\s\S]*?)<\/p>/) || [])[1] || '').replace(/<[^>]+>/g, '');
  var tabs = []; s.replace(/<a id="tab-([a-z]+)" href="#([a-z-]+)">([^<]*)<\/a>/g, function (m, id, hash, label) { tabs.push({ hash: hash, label: label }); });
  var accent = (s.match(/--accent:(#[0-9A-Fa-f]{6})/) || [])[1];
  var accentDark = (s.match(/prefers-color-scheme:\s*dark\)[\s\S]*?--accent:(#[0-9A-Fa-f]{6})/) || [])[1];
  var prompt = (s.match(/esc\(c\.title\)\+': ([^<]+)<\/div>'/) || [])[1] || 'what is the root cause?';
  var evidence = (s.match(/codeBlock\('([^']+)',c\.symptom/) || [])[1] || 'Symptom';
  var quizTab = 'quiz', debugTab = (tabs.filter(function (t) { return t.hash === 'game' || t.hash === 'debug'; })[0] || { hash: 'debug' }).hash;
  function id(kind, text) { return p.slug + ':' + kind + ':' + crypto.createHash('sha1').update(text).digest('hex').slice(0, 10); }
  var cards = [];
  ctx.Q.forEach(function (q) {
    cards.push({ id: id('q', q.q + '\n' + q.opts.join('\n')), s: p.slug, k: 'q', t: q.short || '', q: q.q, f: q.file || null, c: q.code || null,
      o: q.opts, a: q.ans, x: q.exp, h: quizTab });
  });
  ctx.C.forEach(function (c) {
    cards.push({ id: id('d', c.title + c.symptom), s: p.slug, k: 'd', t: c.title, q: c.title + ': ' + prompt,
      e: c.symptom, el: c.cap || evidence, f: c.file || null, c: c.code || null, o: c.opts, a: c.ans, x: c.exp, h: debugTab });
  });
  return { slug: p.slug, file: p.file, name: p.name, group: p.group, verified: p.verified, sub: sub, tabs: tabs,
    accent: accent || '#3b5bdb', accentDark: accentDark || accent || '#8fa8ff',
    concepts: ctx.K.length, steps: ctx.S.length, quiz: ctx.Q.length, debug: ctx.C.length, cards: cards };
}

var subjects = PAGES.map(pageData);
var cards = [];
subjects.forEach(function (s) { cards = cards.concat(s.cards); delete s.cards; });
var ids = {}; cards.forEach(function (c) { if (ids[c.id]) throw new Error('duplicate card id ' + c.id); ids[c.id] = 1; });

var lesson = null;
try {
  var L = JSON.parse(fs.readFileSync(path.join(LESSON, 'lesson.json'), 'utf8'));
  lesson = { title: L.title, description: L.description, href: '../spring-and-spring-boot/index.html',
    chapters: L.chapters.map(function (c) { return { title: c.title, view: c.view.replace('nthview-', ''), minutes: c.minutes, href: '../spring-and-spring-boot/chapters/' + c.file + '.html' }; }) };
} catch (e) { console.warn('Spring lesson not found; its card is left out'); }

var template = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
function render(data) {
  var json = JSON.stringify(data).replace(/</g, '\\u003c');
  return template.replace('/*__DATA__*/', function () { return json; });
}
// Local library: links to the HTML files next to it, progress in browser storage.
fs.writeFileSync(path.join(ROOT, 'index.html'), render({ subjects: subjects, cards: cards, lesson: lesson }));

// Artifact library: links to the published artifacts, progress synced through the db capability.
// The Spring lesson is several files and is not published, so its card is left out.
var links = JSON.parse(fs.readFileSync(path.join(__dirname, 'artifacts.json'), 'utf8'));
subjects.forEach(function (s) { if (!links[s.slug]) throw new Error('no artifact URL for ' + s.slug); });
var page = render({ subjects: subjects, cards: cards, lesson: null, links: links });
var head = page.indexOf('<title>'), bodyOpen = page.indexOf('<body>'), headClose = page.lastIndexOf('</head>', bodyOpen);
var art = page.slice(head, headClose).replace('</title>', '</title>\n<meta name="claude:viewport-fit-sides" content="cover">') +
  page.slice(bodyOpen + '<body>'.length).replace(/<\/body>\s*<\/html>\s*$/, '');
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'four-views-library.html'), art);
console.log('wrote index.html:', subjects.length, 'subjects,', cards.length, 'review cards', lesson ? '+ Spring lesson' : '');
