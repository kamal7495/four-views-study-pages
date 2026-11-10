// Builds devops-in-four-views.html from the Git page's engine and the DevOps data in data.js.
var fs = require('fs'), path = require('path');
var DIR = path.resolve(__dirname, '..', '..');
var src = fs.readFileSync(path.join(__dirname, '..', 'git', 'git-base.html'), 'utf8');   // Git page before its Flow tab
var data = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8').trim() + '\n\n';

function once(from, to, label) {
  var n = src.split(from).length - 1;
  if (n !== 1) throw new Error(label + ': expected 1 match, found ' + n);
  src = src.replace(from, function () { return to; });
}
function all(from, to, label) {
  var n = src.split(from).length - 1;
  if (n < 1) throw new Error(label + ': no match');
  src = src.split(from).join(to);
}

// Data: everything from LEARN data up to the LEARN view.
var a = src.indexOf('/* ---------- LEARN data ---------- */'), b = src.indexOf('/* ---------- LEARN view ---------- */');
if (a < 0 || b < a) throw new Error('data markers not found');
src = src.slice(0, a) + data + src.slice(b);

// Title and header.
once('<title>Git and Gerrit in Four Views</title>', '<title>DevOps in Four Views</title>', 'title');
once('<h1>Git and Gerrit in Four Views</h1>', '<h1>DevOps in Four Views</h1>', 'h1');
once('<p class="sub">One subject, four ways in. Read the ideas, work through a hands-on lab, answer interview-style questions, then rescue broken repos. Covers everyday Git, merge and rebase, conflict resolution, and the Gerrit review flow.</p>',
  '<p class="sub">Extended edition. Twelve concepts from culture and CI to Kubernetes, Terraform, GitOps, observability, SLOs and security; a ten-step lab that takes a Spring Boot app to production; twenty interview-style questions; and ten broken deployments to fix.</p>', 'sub');

// Palette: blue instead of teal.
once('--bg:#F1F5F6; --surface:#FFFFFF; --ink:#12212A; --muted:#52646E; --line:#D3DEE3;', '--bg:#F2F4F8; --surface:#FFFFFF; --ink:#141A2B; --muted:#535C72; --line:#D5DAE6;', 'light base');
once('--accent:#0B6E8A; --on-accent:#FFFFFF; --tint:#E0F1F6; --tag:#0A5A72;', '--accent:#2F55C8; --on-accent:#FFFFFF; --tint:#E5EBFA; --tag:#2445A8;', 'light accent');
once('--code-bg:#0D1A20; --code-head:#152830; --code-ink:#DDE9EE; --code-dim:#9DB4BD;', '--code-bg:#0E1426; --code-head:#172038; --code-ink:#DFE5F4; --code-dim:#A0AAC6;', 'light code');
once('--t-a:#FFB77E; --t-k:#7FD0E8; --t-s:#A6E3A1; --t-c:#7F98A3; --t-n:#F29BB6;', '--t-a:#FFB77E; --t-k:#8DB4FF; --t-s:#A6E3A1; --t-c:#8590AE; --t-n:#F29BB6;', 'tokens');
all('--bg:#0B1418; --surface:#121E24; --ink:#E4EEF2; --muted:#96A9B2; --line:#25363E;', '--bg:#0C1020; --surface:#141A2E; --ink:#E6EAF5; --muted:#9BA4BE; --line:#283150;', 'dark base');
all('--accent:#5CC8E6; --on-accent:#04202A; --tint:#0F2E38; --tag:#7DD6EE;', '--accent:#8FAEFF; --on-accent:#0A1430; --tint:#1A2548; --tag:#A9C1FF;', 'dark accent');
all('--code-bg:#071014; --code-head:#0F1D23;', '--code-bg:#080C18; --code-head:#111830;', 'dark code');

// Highlighters: more shell commands, plus YAML and Dockerfile.
once('(?:git|scp|ssh|mkdir|echo|printf|cd)', '(?:git|scp|ssh|mkdir|echo|printf|cd|docker|kubectl|kind|terraform|curl|helm|ansible-playbook)', 'sh commands');
once('function hlConflict(src){',
  'function hlYamlVal(s){\n' +
  '  var re=/("(?:[^"\\\\]|\\\\.)*"|\'[^\']*\')/g,out=\'\',last=0,m;\n' +
  '  while((m=re.exec(s))){out+=esc(s.slice(last,m.index))+\'<span class="t-s">\'+esc(m[0])+\'</span>\';last=re.lastIndex;}\n' +
  '  return out+esc(s.slice(last));\n' +
  '}\n' +
  'function hlYaml(src){\n' +
  '  return src.split(\'\\n\').map(function(line){\n' +
  '    var cm=\'\',i=line.search(/(^|\\s)#/);\n' +
  '    if(i>=0){cm=line.slice(i);line=line.slice(0,i);}\n' +
  '    var m=line.match(/^(\\s*(?:-\\s+)?)([\\w.\\/-]+)(:)(?=\\s|$)(.*)$/);\n' +
  '    var out=m?esc(m[1])+\'<span class="t-a">\'+esc(m[2])+\'</span>:\'+hlYamlVal(m[4]):hlYamlVal(line);\n' +
  '    return out+(cm?\'<span class="t-c">\'+esc(cm)+\'</span>\':\'\');\n' +
  '  }).join(\'\\n\');\n' +
  '}\n' +
  'function hlDocker(src){\n' +
  '  return src.split(\'\\n\').map(function(l){\n' +
  '    if(/^\\s*#/.test(l))return \'<span class="t-c">\'+esc(l)+\'</span>\';\n' +
  '    var m=l.match(/^(\\s*)(FROM|RUN|COPY|ADD|WORKDIR|EXPOSE|ENTRYPOINT|CMD|USER|ENV|ARG|LABEL|HEALTHCHECK)\\b(.*)$/);\n' +
  '    if(!m)return esc(l);\n' +
  '    var rest=m[3],ci=rest.search(/\\s#/),cm=\'\';\n' +
  '    if(ci>=0){cm=rest.slice(ci);rest=rest.slice(0,ci);}\n' +
  '    return esc(m[1])+\'<span class="t-k">\'+m[2]+\'</span>\'+esc(rest)+(cm?\'<span class="t-c">\'+esc(cm)+\'</span>\':\'\');\n' +
  '  }).join(\'\\n\');\n' +
  '}\n' +
  'function hlConflict(src){', 'yaml/docker highlighters');
once("  if(lang==='sh')return hlSh(src);", "  if(lang==='sh')return hlSh(src);\n  if(lang==='yaml')return hlYaml(src);\n  if(lang==='docker')return hlDocker(src);", 'hl dispatch');

// View text.
once('Ten short concepts.', 'Twelve concepts.', 'learn lead');
once('Work through a hands-on lab in eight steps. Paste the commands into a scratch folder and compare each result with the output shown.',
  'Take the Library API from the Spring page to production in ten steps: container, Compose, CI, image scanning, Kubernetes, configuration, probes, rollouts, Terraform and monitoring.', 'build lead');
once('Fifteen interview-style questions.', 'Twenty interview-style questions.', 'quiz lead');
once('Rescue broken repos</a>', 'Fix broken deployments</a>', 'quiz link');
once('Seven repos in trouble. Read the symptom and find the root cause.', 'Ten broken deployments. Read the symptom and find the root cause.', 'debug lead');

// Debug score: scale to 100 for any number of cases (first right answer 10, streak answers 15).
once("    var rank=D.score>=90?", "    var pct=Math.round(D.score*100/(10+15*(CASES.length-1)));\n    var rank=pct>=90?", 'pct');
once("(D.score>=65?'Senior engineer':(D.score>=40?", "(pct>=65?'Senior engineer':(pct>=40?", 'rank thresholds');
once("h+='<div class=\"score\">'+D.score+' / 100</div>", "h+='<div class=\"score\">'+pct+' / 100</div>", 'score display');

fs.writeFileSync(path.join(__dirname, 'devops-base.html'), src);   // template for the AWS page, before the Flow tab
src = require('../embed/embed.js')(src, {view:'sequence', key:'flow', label:'Flow', afterTab:'tab-build',
  json: path.join(__dirname, 'sequence.json'), heading:'Flow',
  lead:'What happens after kubectl apply, message by message: the API request pipeline, etcd, controllers, the scheduler, the kubelet and the image pull, until the new pod is ready. Built with the NthView Sequence view.'});
fs.writeFileSync(path.join(DIR, 'devops-in-four-views.html'), src);
console.log('wrote devops-in-four-views.html (' + src.length + ' bytes)');
