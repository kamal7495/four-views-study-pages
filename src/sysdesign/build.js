// Builds system-design-in-four-views.html from the AIF engine (before its Explore tab), data.js, and Explore + Flow tabs.
var fs=require('fs'),path=require('path');
var DIR=path.resolve(__dirname,'..','..');
var src=fs.readFileSync(path.join(__dirname,'..','aif','engine-base.html'),'utf8');
var data=fs.readFileSync(path.join(__dirname,'data.js'),'utf8').trim()+'\n\n';
var hl=fs.readFileSync(path.join(__dirname,'hl-sql.js'),'utf8');
function once(from,to,label){var n=src.split(from).length-1;if(n!==1)throw new Error(label+': expected 1, found '+n);src=src.replace(from,function(){return to;});}
function all(from,to,label){if(src.indexOf(from)<0)throw new Error(label+': no match');src=src.split(from).join(to);}
function re(rx,to,label){if(!rx.test(src))throw new Error(label+': no match');src=src.replace(rx,to);}

var a=src.indexOf('/* ---------- LEARN data ---------- */'),b=src.indexOf('/* ---------- LEARN view ---------- */');
src=src.slice(0,a)+data+src.slice(b);

all('AWS AI Practitioner in Four Views','System Design in Four Views','title');
re(/<p class="sub">[^<]*<\/p>/,'<p class="sub">System design for senior engineers, built around a margin-call service for a collateral desk and the classic interview problems. Fourteen concepts, a ten-step lab whose numbers come from real runs on Postgres, Redis and Kafka, an explorable of the arithmetic, a walk through one exactly-once margin call, twenty questions and ten production incidents.</p>','sub');

// Palette: graphite with an ember accent.
once('--bg:#F5F3F9; --surface:#FFFFFF; --ink:#1C1630; --muted:#5D5673; --line:#DDD7EA;','--bg:#F2F4F5; --surface:#FFFFFF; --ink:#14181C; --muted:#566069; --line:#D5DCE0;','lb');
once('--accent:#6A3FC0; --on-accent:#FFFFFF; --tint:#EEE7FA; --tag:#5530A3;','--accent:#B9470E; --on-accent:#FFFFFF; --tint:#FBEADF; --tag:#953A0C;','la');
once('--code-bg:#15102A; --code-head:#1F1840; --code-ink:#E6E1F5; --code-dim:#AAA2C6;','--code-bg:#121619; --code-head:#1B2125; --code-ink:#E3E8EB; --code-dim:#A2ACB3;','lc');
once('--t-k:#B9A3FF;','--t-k:#FDBA74;','tk');
all('--bg:#100C1E; --surface:#19142C; --ink:#ECE8F6; --muted:#A49DBC; --line:#30284C;','--bg:#0F1214; --surface:#171B1F; --ink:#E8ECEF; --muted:#9AA5AE; --line:#2A3137;','db');
all('--accent:#B79BFF; --on-accent:#1A0F38; --tint:#251B46; --tag:#C9B5FF;','--accent:#FB923C; --on-accent:#2B1103; --tint:#3A1F10; --tag:#FDBA74;','da');
all('--code-bg:#0B0816; --code-head:#17112E;','--code-bg:#0A0C0E; --code-head:#14191C;','dc');

// Highlighters: SQL, and the lab's shell commands.
once('(?:aws|pip|python|export|echo|cd|curl)','(?:docker|\\.\\/mvnw|\\.\\/start\\.sh|export|echo|cd|curl)','sh');
once('function hlConflict(src){',hl+'function hlConflict(src){','sql');
once("  if(lang==='py')return hlPy(src);","  if(lang==='py')return hlPy(src);\n  if(lang==='sql')return hlSql(src);",'dispatch');

// Labels and leads.
once('<span class="tag">Analogy</span>','<span class="tag">Software analogy</span>','analogy');
once('<span class="tag">Exam tip</span>','<span class="tag">Say it in an interview</span>','say');
re(/(<h2>Learn<\/h2><p class="lead">)[^<]*/,'$1Fourteen concepts, from the method and the numbers to idempotency, sagas, money systems and the classic interview problems. Each has a plain explanation, a software analogy, an example (often a real lab result) and a line for interviews.','learn lead');
re(/(<h2>)Build(<\/h2><p class="lead">)[^<]*/,'$1Lab$2Design the margin-call service, then run eight experiments against real Postgres 17, Redis 7.4 and Redpanda (Kafka API) containers. Every number below is copied from a run; your timings will differ, the shape will not. The project is in src/labs/sysdesign.','build lead');
once('<a id="tab-build" href="#build">Build</a>','<a id="tab-build" href="#build">Lab</a>','tab');
once('Twenty-five exam-style questions.','Twenty interview-style questions.','quiz lead');
once("'Exam ready on these topics.'","'Ready for the system design round.'",'verdict');
once('Diagnose broken AI projects</a>','Work the incidents</a>','quiz link');
re(/<h2>Debug<\/h2><p class="lead">[^<]*/,'<h2>Debug</h2><p class="lead">Ten production incidents, five of them reproduced in the lab. Read the evidence and find the cause. Correct answers in a row are worth more.','debug lead');
once("'Exam ready':(pct>=65?'Nearly there':(pct>=40?'Keep studying':'Start with Learn')","'Principal engineer':(pct>=65?'Staff engineer':(pct>=40?'Senior engineer':'Getting there')",'ranks');
once("codeBlock('Terminal (shape of the output)'","codeBlock('Terminal (output from the lab run)'",'terminal caption');

var embed=require('../embed/embed.js');
src=embed(src,{view:'explorable',key:'explore',label:'Explore',afterTab:'tab-build',json:path.join(__dirname,'explorable.json'),heading:'Explore',
  lead:'Six experiments on the arithmetic behind the lab: latency near full utilisation, cache miss ratio, storage growth, quorums, retry amplification and Little\'s law. Predict first, then change the inputs. Built with the NthView Explorable view.'});
src=embed(src,{view:'sequence',key:'flow',label:'Flow',afterTab:'tab-explore',json:path.join(__dirname,'sequence.json'),heading:'Flow',
  lead:'One margin call survives a lost response, a retry, a relay crash and a duplicate delivery, and the counterparty is still called and credited once. Every step matches the lab. Built with the NthView Sequence view.'});
var out=path.join(DIR,'system-design-in-four-views.html');
fs.writeFileSync(out,src);
console.log('wrote',out,src.length,'bytes');
