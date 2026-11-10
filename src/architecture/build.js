// Builds software-architecture-in-four-views.html from the AIF engine (before its Explore tab), data.js, and Map + Decide tabs.
var fs=require('fs'),path=require('path');
var DIR=path.resolve(__dirname,'..','..');
var src=fs.readFileSync(path.join(__dirname,'..','aif','engine-base.html'),'utf8');
var data=fs.readFileSync(path.join(__dirname,'data.js'),'utf8').trim()+'\n\n';
var hl=fs.readFileSync(path.join(__dirname,'..','sysdesign','hl-sql.js'),'utf8');
function once(from,to,label){var n=src.split(from).length-1;if(n!==1)throw new Error(label+': expected 1, found '+n);src=src.replace(from,function(){return to;});}
function all(from,to,label){if(src.indexOf(from)<0)throw new Error(label+': no match');src=src.split(from).join(to);}
function re(rx,to,label){if(!rx.test(src))throw new Error(label+': no match');src=src.replace(rx,to);}

var a=src.indexOf('/* ---------- LEARN data ---------- */'),b=src.indexOf('/* ---------- LEARN view ---------- */');
src=src.slice(0,a)+data+src.slice(b);

all('AWS AI Practitioner in Four Views','Software Architecture in Four Views','title');
re(/<p class="sub">[^<]*<\/p>/,'<p class="sub">Architecture for senior engineers and leads, built on the same margin platform as the System Design page. Twelve concepts from quality attributes to regulated finance, an eight-step lab that builds and breaks a Spring Modulith application for real, a zoomable map of the platform, eight architect decisions, fifteen questions and eight anti-patterns.</p>','sub');

// Palette: graphite with an ember accent.
once('--bg:#F5F3F9; --surface:#FFFFFF; --ink:#1C1630; --muted:#5D5673; --line:#DDD7EA;','--bg:#F3F3F4; --surface:#FFFFFF; --ink:#17181B; --muted:#5A5C63; --line:#D9DADF;','lb');
once('--accent:#6A3FC0; --on-accent:#FFFFFF; --tint:#EEE7FA; --tag:#5530A3;','--accent:#8A6100; --on-accent:#FFFFFF; --tint:#F7EEDB; --tag:#6E4D00;','la');
once('--code-bg:#15102A; --code-head:#1F1840; --code-ink:#E6E1F5; --code-dim:#AAA2C6;','--code-bg:#121619; --code-head:#1B2125; --code-ink:#E3E8EB; --code-dim:#A2ACB3;','lc');
once('--t-k:#B9A3FF;','--t-k:#F2C14E;','tk');
all('--bg:#100C1E; --surface:#19142C; --ink:#ECE8F6; --muted:#A49DBC; --line:#30284C;','--bg:#0F1214; --surface:#171B1F; --ink:#E8ECEF; --muted:#9AA5AE; --line:#2A3137;','db');
all('--accent:#B79BFF; --on-accent:#1A0F38; --tint:#251B46; --tag:#C9B5FF;','--accent:#E3B341; --on-accent:#251A00; --tint:#33290F; --tag:#F2C86A;','da');
all('--code-bg:#0B0816; --code-head:#17112E;','--code-bg:#0A0C0E; --code-head:#14191C;','dc');

// Highlighters: SQL, and the lab's shell commands.
once('(?:aws|pip|python|export|echo|cd|curl)','(?:docker|\\.\\/mvnw|\\.\\/start\\.sh|export|echo|cd|curl)','sh');
once('function hlConflict(src){',hl+'function hlConflict(src){','sql');
once("  if(lang==='py')return hlPy(src);","  if(lang==='py')return hlPy(src);\n  if(lang==='sql')return hlSql(src);",'dispatch');

// Labels and leads.
once('<span class="tag">Analogy</span>','<span class="tag">Software analogy</span>','analogy');
once('<span class="tag">Exam tip</span>','<span class="tag">Say it in an interview</span>','say');
re(/(<h2>Learn<\/h2><p class="lead">)[^<]*/,'$1Twelve concepts: what architecture is, quality attributes, styles, boundaries, integration, data ownership, decision records, C4, fitness functions, evolving legacy, resilience and regulated finance. Each has a plain explanation, a software analogy, an example and a line for interviews.','learn lead');
re(/(<h2>)Build(<\/h2><p class="lead">)[^<]*/,'$1Lab$2Build the margin platform as a modular monolith with Spring Boot 4.1 and Spring Modulith 2.1, then break its architecture on purpose and watch the build catch it. Every error and output below is copied from a run, including two mistakes of my own. The project is in src/labs/architecture.','build lead');
once('<a id="tab-build" href="#build">Build</a>','<a id="tab-build" href="#build">Lab</a>','tab');
once('Twenty-five exam-style questions.','Fifteen interview-style questions.','quiz lead');
once("'Exam ready on these topics.'","'Ready to discuss architecture with any panel.'",'verdict');
once('Diagnose broken AI projects</a>','Diagnose the anti-patterns</a>','quiz link');
re(/<h2>Debug<\/h2><p class="lead">[^<]*/,'<h2>Debug</h2><p class="lead">Eight architecture anti-patterns and failures, three of them straight from the lab. Read the evidence and find the cause. Correct answers in a row are worth more.','debug lead');
once("'Exam ready':(pct>=65?'Nearly there':(pct>=40?'Keep studying':'Start with Learn')","'Chief architect':(pct>=65?'Solution architect':(pct>=40?'Tech lead':'Getting there')",'ranks');
once("codeBlock('Terminal (shape of the output)'","codeBlock('Terminal (output from the lab run)'",'terminal caption');

var embed=require('../embed/embed.js');
src=embed(src,{view:'zoom-map',key:'map',label:'Map',afterTab:'tab-build',json:path.join(__dirname,'zoommap.json'),heading:'Map',
  lead:'The margin platform from the big idea down to the lab\'s files, as a zoomable map and a readable document. Click a region to zoom in; switch to Doc to read top to bottom. Built with the NthView Zoom Map view.'});
src=embed(src,{view:'scenario-quiz',key:'decide',label:'Decide',afterTab:'tab-map',json:path.join(__dirname,'scenario.json'),heading:'Decide',
  lead:'Your first year as lead architect of the margin platform, in eight decisions. Every option explains itself, and the famous wrong answer is marked. Built with the NthView Scenario Quiz view.'});
var out=path.join(DIR,'software-architecture-in-four-views.html');
fs.writeFileSync(out,src);
console.log('wrote',out,src.length,'bytes');
