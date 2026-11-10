// Builds cucumber-bdd-in-four-views.html from the AIF engine (before its Explore tab), data.js, and a Flow tab.
var fs=require('fs'),path=require('path');
var DIR=path.resolve(__dirname, '..', '..');
var src=fs.readFileSync(path.join(__dirname,'..','aif','engine-base.html'),'utf8');
var data=fs.readFileSync(path.join(__dirname,'data.js'),'utf8').trim()+'\n\n';
var hl=fs.readFileSync(path.join(__dirname,'hl-gherkin.js'),'utf8');
function once(from,to,label){var n=src.split(from).length-1;if(n!==1)throw new Error(label+': expected 1, found '+n);src=src.replace(from,function(){return to;});}
function all(from,to,label){if(src.indexOf(from)<0)throw new Error(label+': no match');src=src.split(from).join(to);}
function re(rx,to,label){if(!rx.test(src))throw new Error(label+': no match');src=src.replace(rx,to);}

var a=src.indexOf('/* ---------- LEARN data ---------- */'),b=src.indexOf('/* ---------- LEARN view ---------- */');
src=src.slice(0,a)+data+src.slice(b);

all('AWS AI Practitioner in Four Views','Cucumber BDD in Four Views','title');
re(/<p class="sub">[^<]*<\/p>/,'<p class="sub">Behaviour-driven development with Cucumber JVM 8, Spring Boot 4 and JUnit 6. Ten concepts from the Three Amigos to anti-patterns, an eight-step lab whose outputs come from a real run, an interactive walk through one scenario, fifteen interview questions and seven broken suites to fix.</p>','sub');

// Palette: cucumber green.
once('--bg:#F5F3F9; --surface:#FFFFFF; --ink:#1C1630; --muted:#5D5673; --line:#DDD7EA;','--bg:#F2F5F2; --surface:#FFFFFF; --ink:#14201A; --muted:#55635A; --line:#D6DFD8;','lb');
once('--accent:#6A3FC0; --on-accent:#FFFFFF; --tint:#EEE7FA; --tag:#5530A3;','--accent:#2C7A3A; --on-accent:#FFFFFF; --tint:#E3F1E5; --tag:#22632F;','la');
once('--code-bg:#15102A; --code-head:#1F1840; --code-ink:#E6E1F5; --code-dim:#AAA2C6;','--code-bg:#101A14; --code-head:#18261D; --code-ink:#E2EEE5; --code-dim:#A3B8AA;','lc');
once('--t-k:#B9A3FF;','--t-k:#8FE3A2;','tk');
all('--bg:#100C1E; --surface:#19142C; --ink:#ECE8F6; --muted:#A49DBC; --line:#30284C;','--bg:#0D1410; --surface:#141D18; --ink:#E6F0E9; --muted:#9DB0A3; --line:#26352C;','db');
all('--accent:#B79BFF; --on-accent:#1A0F38; --tint:#251B46; --tag:#C9B5FF;','--accent:#7FD69A; --on-accent:#06210F; --tint:#173022; --tag:#9FE3B3;','da');
all('--code-bg:#0B0816; --code-head:#17112E;','--code-bg:#080E0B; --code-head:#111A15;','dc');

// Highlighters: Gherkin, and Maven in the shell list.
once('(?:aws|pip|python|export|echo|cd|curl)','(?:\\.\\/mvnw|mvn|git|export|echo|cd|curl)','sh');
once('function hlConflict(src){',hl+'function hlConflict(src){','gherkin');
once("  if(lang==='py')return hlPy(src);","  if(lang==='py')return hlPy(src);\n  if(lang==='gherkin')return hlGherkin(src);",'dispatch');

// Labels and leads.
once('<span class="tag">Analogy</span>','<span class="tag">Software analogy</span>','analogy');
once('<span class="tag">Exam tip</span>','<span class="tag">Say it in an interview</span>','say');
re(/(<h2>Learn<\/h2><p class="lead">)[^<]*/,'$1Ten concepts, from the BDD conversation to anti-patterns. Each has a plain explanation, a software analogy, real code or Gherkin, and the line to say in an interview.','learn lead');
re(/(<h2>)Build(<\/h2><p class="lead">)[^<]*/,'$1Lab$2Add BDD to the Library API from the Spring page: a borrowing feature with a loan limit and due dates, run with Cucumber 8.0.4, Spring Boot 4.1 and JUnit 6. Every error and output below comes from running it, including the two bugs the first run hit.','build lead');
once('<a id="tab-build" href="#build">Build</a>','<a id="tab-build" href="#build">Lab</a>','tab');
once('Twenty-five exam-style questions.','Fifteen interview-style questions.','quiz lead');
once("'Exam ready on these topics.'","'Ready to discuss BDD in an interview.'",'verdict');
once('Diagnose broken AI projects</a>','Fix broken suites</a>','quiz link');
re(/<h2>Debug<\/h2><p class="lead">[^<]*/,'<h2>Debug</h2><p class="lead">Seven broken Cucumber suites, most of them taken from the lab run. Read the evidence and find the cause. Correct answers in a row are worth more.','debug lead');
once("'Exam ready':(pct>=65?'Nearly there':(pct>=40?'Keep studying':'Start with Learn')","'BDD coach':(pct>=65?'Senior SDET':(pct>=40?'Test automation engineer':'Gherkin apprentice')",'ranks');
once("'Fixed. +'","'Fixed. +'",'noop');

src=require('../embed/embed.js')(src,{view:'sequence',key:'flow',label:'Flow',afterTab:'tab-build',
  json:path.join(__dirname,'sequence.json'),heading:'Flow',
  lead:'One scenario from the lab, message by message: JUnit discovery, Gherkin compiled to pickles, the Spring context, step matching, a custom parameter type, the real HTTP call and the assertions. Built with the NthView Sequence view.'});
once("codeBlock('Terminal (shape of the output)'","codeBlock('Terminal (output from the lab run, trimmed)'",'terminal caption');
var out=path.join(DIR,'cucumber-bdd-in-four-views.html');
fs.writeFileSync(out,src);
console.log('wrote',out,src.length,'bytes');
