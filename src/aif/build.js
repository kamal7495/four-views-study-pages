// Builds aws-ai-practitioner-in-four-views.html from the DevOps page's engine and data.js.
var fs = require('fs'), path = require('path');
var DIR = path.resolve(__dirname, '..', '..');
var src = fs.readFileSync(path.join(__dirname, '..', 'devops', 'devops-base.html'), 'utf8');   // DevOps page before its Flow tab
var data = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8').trim() + '\n\n';
var hl = fs.readFileSync(path.join(__dirname, 'hl.js'), 'utf8');
function once(from, to, label) {
  var n = src.split(from).length - 1;
  if (n !== 1) throw new Error(label + ': expected 1 match, found ' + n);
  src = src.replace(from, function () { return to; });
}
function all(from, to, label) {
  if (src.indexOf(from) < 0) throw new Error(label + ': no match');
  src = src.split(from).join(to);
}
var a = src.indexOf('/* ---------- LEARN data ---------- */'), b = src.indexOf('/* ---------- LEARN view ---------- */');
if (a < 0 || b < a) throw new Error('data markers');
src = src.slice(0, a) + data + src.slice(b);

all('DevOps in Four Views', 'AWS AI Practitioner in Four Views', 'title+h1');
src = src.replace(/<p class="sub">[^<]*<\/p>/, '<p class="sub">Study guide for AWS Certified AI Practitioner (AIF-C01). Aligned to exam guide version 1.2 (October 2026), including agentic AI. Fourteen concepts tagged with their exam domains and tasks, a ten-step hands-on lab with Amazon Bedrock and SageMaker, twenty-five exam-style questions, and twelve broken AI projects to diagnose.</p>');

// Palette: violet.
once('--bg:#F2F4F8; --surface:#FFFFFF; --ink:#141A2B; --muted:#535C72; --line:#D5DAE6;', '--bg:#F5F3F9; --surface:#FFFFFF; --ink:#1C1630; --muted:#5D5673; --line:#DDD7EA;', 'light base');
once('--accent:#2F55C8; --on-accent:#FFFFFF; --tint:#E5EBFA; --tag:#2445A8;', '--accent:#6A3FC0; --on-accent:#FFFFFF; --tint:#EEE7FA; --tag:#5530A3;', 'light accent');
once('--code-bg:#0E1426; --code-head:#172038; --code-ink:#DFE5F4; --code-dim:#A0AAC6;', '--code-bg:#15102A; --code-head:#1F1840; --code-ink:#E6E1F5; --code-dim:#AAA2C6;', 'light code');
once('--t-k:#8DB4FF;', '--t-k:#B9A3FF;', 'tokens');
all('--bg:#0C1020; --surface:#141A2E; --ink:#E6EAF5; --muted:#9BA4BE; --line:#283150;', '--bg:#100C1E; --surface:#19142C; --ink:#ECE8F6; --muted:#A49DBC; --line:#30284C;', 'dark base');
all('--accent:#8FAEFF; --on-accent:#0A1430; --tint:#1A2548; --tag:#A9C1FF;', '--accent:#B79BFF; --on-accent:#1A0F38; --tint:#251B46; --tag:#C9B5FF;', 'dark accent');
all('--code-bg:#080C18; --code-head:#111830;', '--code-bg:#0B0816; --code-head:#17112E;', 'dark code');

// Highlighters.
once('(?:git|scp|ssh|mkdir|echo|printf|cd|docker|kubectl|kind|terraform|curl|helm|ansible-playbook)', '(?:aws|pip|python|export|echo|cd|curl)', 'sh commands');
once('function hlConflict(src){', hl + 'function hlConflict(src){', 'py/json');
once("  if(lang==='docker')return hlDocker(src);", "  if(lang==='docker')return hlDocker(src);\n  if(lang==='py')return hlPy(src);\n  if(lang==='json')return hlJson(src);", 'dispatch');

// Labels and leads.
once('<span class="tag">CS analogy</span>', '<span class="tag">Analogy</span>', 'analogy tag');
once('<span class="tag">Say it in an interview</span>', '<span class="tag">Exam tip</span>', 'say tag');
once('Twelve concepts. Each has a plain explanation, a CS analogy, code, and the line to say when an interviewer asks.', 'Fourteen concepts covering every task statement in the official exam guide. Each is tagged with its domain and tasks and has a plain explanation, an analogy, a worked example, and an exam tip.', 'learn lead');
src = src.replace(/(<h2>Build<\/h2><p class="lead">)[^<]*/, '$1Hands-on with Amazon Bedrock and SageMaker in ten steps: prompts, prompt engineering, embeddings, RAG, guardrails, tool use, evaluation, classic ML, and governance. The exam does not test code, but doing it makes the concepts stick. Running it costs a little money; delete resources afterwards.');
once('Twenty interview-style questions.', 'Twenty-five exam-style questions.', 'quiz lead');
once("'Ready to answer these in an interview.'", "'Exam ready on these topics.'", 'verdict');
once('Fix broken deployments</a>', 'Diagnose broken AI projects</a>', 'quiz link');
once('Ten broken deployments. Read the symptom', 'Twelve AI projects gone wrong. Read the symptom', 'debug lead');
once("'Staff engineer':(pct>=65?'Senior engineer':(pct>=40?'Mid-level engineer':'Junior engineer')", "'Exam ready':(pct>=65?'Nearly there':(pct>=40?'Keep studying':'Start with Learn')", 'ranks');

once("<div class=\"eyebrow\">Concept '+(i+1)+' of '+CONCEPTS.length+'</div>", "<div class=\"eyebrow\">Concept '+(i+1)+' of '+CONCEPTS.length+(c.domain?' · '+esc(c.domain):'')+'</div>", 'domain tag');
fs.writeFileSync(path.join(__dirname, 'engine-base.html'), src);   // template for other pages, before any embedded view
src = require('../embed/embed.js')(src, {view:'explorable', key:'explore', label:'Explore', afterTab:'tab-build',
  json: path.join(__dirname, 'explorable.json'), heading:'Explore',
  lead:'Six experiments on the numbers the exam asks about: temperature, top-p, token cost, Provisioned Throughput, and precision against recall. Predict first, then play with the live model. Built with the NthView Explorable view; values are illustrative.'});
var out = path.join(DIR, 'aws-ai-practitioner-in-four-views.html');
fs.writeFileSync(out, src);
console.log('wrote ' + out + ' (' + src.length + ' bytes)');
