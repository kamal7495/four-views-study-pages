// One-off: derive page.json (and data.js where missing) for every current page from its built HTML.
// Run once from the repo root; afterwards page.json files are the source of truth and this script is history.
var fs = require('fs'), path = require('path');
var ROOT = path.resolve(__dirname, '..', '..');
var PAGES = [
  { slug: 'spring', dir: 'spring', old: 'spring-in-four-views.html', name: 'Spring and Spring Boot' },
  { slug: 'cucumber-bdd', dir: 'cucumber', old: 'cucumber-bdd-in-four-views.html', name: 'Cucumber BDD' },
  { slug: 'angular', dir: 'angular', old: 'angular-in-four-views.html', name: 'Angular' },
  { slug: 'playwright', dir: 'playwright', old: 'playwright-in-four-views.html', name: 'Playwright' },
  { slug: 'git-and-gerrit', dir: 'git', old: 'git-and-gerrit-in-four-views.html', name: 'Git and Gerrit' },
  { slug: 'devops', dir: 'devops', old: 'devops-in-four-views.html', name: 'DevOps' },
  { slug: 'system-design', dir: 'sysdesign', old: 'system-design-in-four-views.html', name: 'System Design' },
  { slug: 'software-architecture', dir: 'architecture', old: 'software-architecture-in-four-views.html', name: 'Software Architecture' },
  { slug: 'aws-ai-practitioner', dir: 'aif', old: 'aws-ai-practitioner-in-four-views.html', name: 'AWS AI Practitioner' },
  { slug: 'cyber-security', dir: 'cyber', old: 'cyber-security-in-five-views.html', name: 'Cyber Security' },
  { slug: 'better-english', dir: 'english', old: 'better-english-in-four-views.html', name: 'Better English' }
];
function m(s, re, i) { var r = s.match(re); if (!r) throw new Error('no match: ' + re); return r[i == null ? 1 : i]; }
function opt(s, re, i) { var r = s.match(re); return r ? r[i == null ? 1 : i] : null; }
function unq(js) { return js.replace(/\\'/g, "'"); }

PAGES.forEach(function (p) {
  var html = fs.readFileSync(path.join(ROOT, p.old), 'utf8');
  var cfg = { name: p.name, slug: p.slug };
  cfg.sub = m(html, /<p class="sub">([\s\S]*?)<\/p>/).replace(/<[^>]+>/g, '');
  var light = m(html, /:root\{\n([\s\S]*?)\n  --font-display/);
  var dark = m(html, /:root\[data-theme="dark"\]\{\n([\s\S]*?)\n\}/);
  cfg.palette = { light: light.trim().split('\n').map(function (l) { return l.trim(); }), dark: dark.trim().split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return !/color-scheme/.test(l); }) };
  // fix dark lines that carried color-scheme on the same line
  cfg.palette.dark = dark.trim().split('\n').map(function (l) { return l.trim().replace(/\s*color-scheme:dark;/, ''); });
  var tabs = []; html.replace(/<a id="tab-([a-z]+)" href="#([a-z-]+)">([^<]*)<\/a>/g, function (_, id, hash, label) { tabs.push({ id: id, hash: hash, label: label }); });
  cfg.tabs = { build: tabs.filter(function (t) { return t.id === 'build'; })[0].label, debug: tabs.filter(function (t) { return t.id === 'debug' || t.id === 'game'; })[0].label };
  cfg.debugKey = tabs.some(function (t) { return t.id === 'game'; }) ? 'game' : 'debug';
  cfg.leads = {
    learn: m(html, /<h2>Learn<\/h2><p class="lead">([^<]*)/),
    build: m(html, /<h2>(?:Build|Lab|Rewrite)<\/h2><p class="lead">([^<]*)/),
    quiz: m(html, /<h2>Quiz<\/h2><p class="lead">([^<]*)/),
    debug: m(html, /<h2>(?:Debug|Game|Fix it)<\/h2><p class="lead">([^<]*)/)
  };
  cfg.buildHeading = m(html, /<h2>(Build|Lab|Rewrite)<\/h2><p class="lead">/);
  cfg.debugHeading = m(html, /<h2>(Debug|Game|Fix it)<\/h2><p class="lead">/);
  cfg.tags = {
    analogy: m(html, /<div class="analogy"><span class="tag">([^<]*)<\/span>'\+inl\(c\.analogy\)/),
    say: m(html, /<div class="say"><span class="tag">([^<]*)<\/span>'\+inl\(c\.say\)/),
    fin: opt(html, /<div class="fin"><span class="tag">([^<]*)<\/span>/) || 'What it means for you'
  };
  cfg.learnButton = m(html, /<a class="btn primary" href="#build">([^<]*)<\/a>/);
  cfg.terminalCaption = opt(html, /codeBlock\('(Terminal[^']*)'/) || 'Terminal (shape of the output)';
  cfg.debugPrompt = m(html, /esc\(c\.title\)\+': ([^<]*)<\/div>'/);
  cfg.evidenceCaption = opt(html, /codeBlock\('([^']+)',c\.symptom/) || null;
  cfg.quizLink = m(html, /<a class="btn" href="#(?:debug|game)">([^<]*)<\/a>/);
  var v = m(html, /var verdict=Q\.score>=QUIZ\.length-1\?'([^']*)':\(Q\.score>=Math\.ceil\(QUIZ\.length\*0\.6\)\?'([^']*)':'([^']*)'\)/, 0).match(/'([^']*)'/g).map(function (x) { return unq(x.slice(1, -1)); });
  cfg.verdicts = v;
  var r = m(html, /var rank=(?:pct|D\.score)>=90\?'([^']*)':\((?:pct|D\.score)>=65\?'([^']*)':\((?:pct|D\.score)>=40\?'([^']*)':'([^']*)'\)\)/, 0).match(/'([^']*)'/g).map(function (x) { return x.slice(1, -1); });
  cfg.ranks = r;
  cfg.debugWords = { right: m(html, /\(ok\?'([^']*)\. \+'\+D\.gain/), done: m(html, /\(ok\?'([^']*)':'Missed'\)\+'<\/span><span class="t">'\+esc\(c\.title\)/) };
  cfg.quizWord = m(html, /<strong>'\+\(ok\?'([^']*)':'Not quite\.'\)\+'<\/strong> '\+inl\(q\.exp\)/);
  cfg.mark = /<mark>\$1<\/mark>/.test(m(html, /function inl\(s\)\{[^\n]*/, 0)) ? 'mark' : 'code';
  // data
  var dir = path.join(ROOT, 'src', p.dir), dataFile = path.join(dir, 'data.js');
  if (!fs.existsSync(dataFile)) {
    var a = html.indexOf('/* ---------- LEARN data ---------- */'), b = html.indexOf('/* ---------- LEARN view ---------- */');
    fs.writeFileSync(dataFile, html.slice(a, b).trim() + '\n');
    cfg._dataExtracted = true;
  }
  // embedded tabs (NthView) and custom tabs are recorded by hand below
  fs.writeFileSync(path.join(dir, 'page.json'), JSON.stringify(cfg, null, 2) + '\n');
  console.log(p.slug, cfg._dataExtracted ? '(data extracted)' : '', '| mark:', cfg.mark, '| debug:', cfg.debugHeading, '| tabs:', tabs.map(function (t) { return t.label; }).join('/'));
});
