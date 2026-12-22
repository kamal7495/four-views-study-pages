// Builds one study page from src/<dir>/page.json + data.js using the shared engine template.
//   node src/engine/build-page.js <dir>          (dir is a folder under src/)
// Writes <slug>.html at the repo root (with the document skeleton, lang="en") and
// src/<dir>/out/<slug>.artifact.html (the body only, which the Artifact tool wraps itself).
var fs = require('fs'), path = require('path');
var ROOT = path.resolve(__dirname, '..', '..');
var embed = require('../embed/embed.js');
var WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

function build(dir) {
  var D = path.join(ROOT, 'src', dir);
  var cfg = JSON.parse(fs.readFileSync(path.join(D, 'page.json'), 'utf8'));
  var data = fs.readFileSync(path.join(D, 'data.js'), 'utf8').trim();
  // optional back-of-envelope prompts per Lab step: src/<dir>/estimates.json = { "<step index>": { q, a } }
  var estFile = path.join(D, 'estimates.json');
  if (fs.existsSync(estFile)) {
    var est = JSON.parse(fs.readFileSync(estFile, 'utf8'));
    Object.keys(est).forEach(function (i) { data += '\nSTEPS[' + (+i) + '].estimate = ' + JSON.stringify(est[i]).replace(/</g, '\\u003c') + ';'; });
  }
  var tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
  var debugKey = cfg.debugKey || 'debug';

  // Tab order: learn, build, [extras placed after a given tab], quiz, debug, [customs placed after a given tab].
  var tabs = [
    { key: 'learn', label: 'Learn' },
    { key: 'build', label: cfg.tabs.build },
    { key: 'quiz', label: 'Quiz' },
    { key: debugKey, label: cfg.tabs.debug }
  ];
  function insertAfter(after, tab) {
    var i = tabs.findIndex(function (t) { return t.key === after; });
    if (i < 0) throw new Error(cfg.slug + ': cannot place tab "' + tab.key + '" after unknown tab "' + after + '"');
    tabs.splice(i + 1, 0, tab);
  }
  var embeds = (cfg.embeds || []).map(function (e) {
    var block = embed.block({ view: e.view, key: e.key, json: path.join(D, e.json) });
    insertAfter(e.after, { key: e.key, label: e.label, heading: e.heading, lead: e.lead, host: true });
    return block;
  });
  var customs = (cfg.customs || []);
  customs.forEach(function (c) { insertAfter(c.after, { key: c.key, label: c.label }); });

  var count = tabs.length;
  var title = cfg.name + ' in ' + WORDS[count] + ' Views';
  var tabsHtml = tabs.map(function (t) {
    return '    <a role="tab" id="tab-' + t.key + '" href="#' + t.key + '" aria-controls="v-' + t.key + '" aria-selected="false" tabindex="-1">' + t.label + '</a>';
  }).join('\n');
  var sectionsHtml = tabs.map(function (t) {
    var inner = t.host ? '<header class="sec-head"><h2>' + esc(t.heading) + '</h2><p class="lead">' + esc(t.lead) + '</p></header><div id="nv-' + t.key + '" class="nv-host"></div>' : '';
    return '  <section id="v-' + t.key + '" role="tabpanel" aria-labelledby="tab-' + t.key + '" tabindex="-1"' + (t.key === 'learn' ? '' : ' hidden') + '>' + inner + '</section>';
  }).join('\n');

  var extraCss = '', extraJs = '', extraRender = '', extraBind = '';
  customs.forEach(function (c) {
    if (c.css) extraCss += fs.readFileSync(path.join(D, c.css), 'utf8') + '\n';
    if (c.js) extraJs += fs.readFileSync(path.join(D, c.js), 'utf8') + '\n';
    var cap = c.key.charAt(0).toUpperCase() + c.key.slice(1);
    extraRender += 'render' + cap + '();';
    extraBind += 'bind' + cap + '();';
  });

  var CFG = {
    mark: cfg.mark || 'code', tags: cfg.tags, leads: cfg.leads, learnButton: cfg.learnButton, buildHeading: cfg.buildHeading,
    hoodTag: cfg.hoodTag || 'Under the hood', terminalCaption: cfg.terminalCaption, debugHeading: cfg.debugHeading, debugKey: debugKey,
    debugPrompt: cfg.debugPrompt, evidenceCaption: cfg.evidenceCaption, quizLink: cfg.quizLink, verdicts: cfg.verdicts, ranks: cfg.ranks,
    debugWords: cfg.debugWords, quizWord: cfg.quizWord, further: cfg.further || []
  };
  var out = tpl
    .split('{{TITLE}}').join(esc(title))
    .replace('{{SUB}}', function () { return esc(cfg.sub); })
    .replace('{{PALETTE_LIGHT}}', function () { return cfg.palette.light.map(function (l) { return '  ' + l; }).join('\n'); })
    .replace('{{PALETTE_DARK_INDENTED}}', function () { return cfg.palette.dark.map(function (l) { return '    ' + l; }).join('\n'); })
    .replace('{{PALETTE_DARK}}', function () { return cfg.palette.dark.map(function (l) { return '  ' + l; }).join('\n'); })
    .replace('{{EXTRA_CSS}}', function () { return extraCss; })
    .replace('{{TABS_HTML}}', function () { return tabsHtml; })
    .replace('{{SECTIONS_HTML}}', function () { return sectionsHtml; })
    .replace('{{EMBED_BLOCKS}}', function () { return embeds.join('\n'); })
    .replace('{{VIEWS}}', function () { return JSON.stringify(tabs.map(function (t) { return t.key; })); })
    .replace('{{CFG}}', function () { return JSON.stringify(CFG).replace(/</g, '\\u003c'); })
    .replace('{{DATA}}', function () { return data; })
    .replace('{{EXTRA_JS}}', function () { return extraJs; })
    .replace('{{EXTRA_RENDER}}', function () { return extraRender; })
    .replace('{{EXTRA_BIND}}', function () { return extraBind; });
  if (/\{\{[A-Z_]+\}\}/.test(out)) throw new Error('unfilled placeholder: ' + out.match(/\{\{[A-Z_]+\}\}/)[0]);
  if (/<\/script>/i.test(data.replace(/<\\\/script>/g, ''))) throw new Error(cfg.slug + ': data.js contains a literal </script>');

  var skeleton = '<!doctype html><html lang="en"><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Study Views"><meta name="theme-color" content="#F3F3F1" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#111215" media="(prefers-color-scheme: dark)"><style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>\n';
  var local = skeleton + out + '\n</body></html>\n';
  fs.writeFileSync(path.join(ROOT, cfg.slug + '.html'), local);
  fs.mkdirSync(path.join(D, 'out'), { recursive: true });
  fs.writeFileSync(path.join(D, 'out', cfg.slug + '.artifact.html'), out);
  return { slug: cfg.slug, title: title, bytes: local.length, tabs: tabs.map(function (t) { return t.label; }) };
}
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

if (require.main === module) {
  var r = build(process.argv[2]);
  console.log('wrote ' + r.slug + '.html (' + r.bytes + ' bytes) "' + r.title + '" tabs: ' + r.tabs.join('/'));
}
module.exports = build;
