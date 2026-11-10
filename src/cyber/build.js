// Builds cyber-security-in-five-views.html from the AIF page's engine plus a Roadmap view.
var fs=require('fs'),path=require('path');
var DIR=path.resolve(__dirname, '..', '..');
var src=fs.readFileSync(path.join(__dirname,'..','aif','engine-base.html'),'utf8');   // AIF engine before its Explore tab
var data=fs.readFileSync(path.join(__dirname,'data.js'),'utf8').trim()+'\n\n';
var roadmap=fs.readFileSync(path.join(__dirname,'roadmap.js'),'utf8');
function once(from,to,label){var n=src.split(from).length-1;if(n!==1)throw new Error(label+': expected 1, found '+n);src=src.replace(from,function(){return to;});}
function all(from,to,label){if(src.indexOf(from)<0)throw new Error(label+': no match');src=src.split(from).join(to);}
function re(rx,to,label){if(!rx.test(src))throw new Error(label+': no match');src=src.replace(rx,to);}

var a=src.indexOf('/* ---------- LEARN data ---------- */'),b=src.indexOf('/* ---------- LEARN view ---------- */');
src=src.slice(0,a)+data+src.slice(b);

all('AWS AI Practitioner in Four Views','Cyber Security in Five Views','title');
re(/<p class="sub">[^<]*<\/p>/,'<p class="sub">Zero to hero for a senior Java and FinTech engineer who is new to security. Sixteen concepts across web, Java desktop and AI systems, an eight-step local lab, an interactive OAuth and TLS sign-in flow, fourteen interview questions, a nine-case vulnerability hunt, and a fourteen-week roadmap.</p>','sub');

// Palette: oxblood on cool slate.
once('--bg:#F5F3F9; --surface:#FFFFFF; --ink:#1C1630; --muted:#5D5673; --line:#DDD7EA;','--bg:#F2F3F5; --surface:#FFFFFF; --ink:#16171D; --muted:#575A66; --line:#D9DBE2;','lb');
once('--accent:#6A3FC0; --on-accent:#FFFFFF; --tint:#EEE7FA; --tag:#5530A3;','--accent:#A3233A; --on-accent:#FFFFFF; --tint:#F6E5E8; --tag:#8A1C30;','la');
once('--code-bg:#15102A; --code-head:#1F1840; --code-ink:#E6E1F5; --code-dim:#AAA2C6;','--code-bg:#16141A; --code-head:#231E27; --code-ink:#ECE6EA; --code-dim:#B0A7AE;','lc');
once('--t-k:#B9A3FF;','--t-k:#FF9EB1;','tk');
all('--bg:#100C1E; --surface:#19142C; --ink:#ECE8F6; --muted:#A49DBC; --line:#30284C;','--bg:#111217; --surface:#1A1B22; --ink:#ECECF1; --muted:#A3A5B2; --line:#2E303A;','db');
all('--accent:#B79BFF; --on-accent:#1A0F38; --tint:#251B46; --tag:#C9B5FF;','--accent:#FF8DA2; --on-accent:#33070F; --tint:#371820; --tag:#FFB1BF;','da');
all('--code-bg:#0B0816; --code-head:#17112E;','--code-bg:#0B0B0F; --code-head:#19171E;','dc');

// Highlighter: more shell commands.
once('(?:aws|pip|python|export|echo|cd|curl)','(?:docker|curl|javac|jar|javap|unzip|keytool|jarsigner|sudo|ollama|java|gitleaks|mvn|export|echo|cd|TOKEN=)','sh');

// Views: Build -> Lab, Debug -> Game, plus Roadmap.
all('v-debug','v-game','v-id');all('tab-debug','tab-game','tab-id');all('href="#debug"','href="#game"','href');
once("var VIEWS=['learn','build','quiz','debug'];","var VIEWS=['learn','build','quiz','game','roadmap'];",'views');
once('<a id="tab-build" href="#build">Build</a>','<a id="tab-build" href="#build">Lab</a>','tab lab');
once('<a id="tab-game" href="#game">Debug</a>','<a id="tab-game" href="#game">Game</a>\n    <a id="tab-roadmap" href="#roadmap">Roadmap</a>','tab game');
once('<section id="v-game" hidden></section>','<section id="v-game" hidden></section>\n  <section id="v-roadmap" hidden></section>','section');
once('/* ---------- routing ---------- */',roadmap+'/* ---------- routing ---------- */','roadmap code');
once('renderLearn();renderBuild();renderQuiz();renderDebug();','renderLearn();renderBuild();renderQuiz();renderDebug();renderRoadmap();','render');
once('bindBuild();bindQuiz();bindDebug();','bindBuild();bindQuiz();bindDebug();bindRoadmap();','bind');

// Learn: labels and the "what it means for you" box.
once('<span class="tag">Analogy</span>','<span class="tag">Software analogy</span>','analogy');
once("  if(c.say)h+='<div class=\"say\"><span class=\"tag\">Exam tip</span>'+inl(c.say)+'</div>';",
     "  if(c.fin)h+='<div class=\"fin\"><span class=\"tag\">What it means for you</span>'+inl(c.fin)+'</div>';\n  if(c.say)h+='<div class=\"say\"><span class=\"tag\">Say it in an interview</span>'+inl(c.say)+'</div>';",'say');
re(/(<h2>Learn<\/h2><p class="lead">)[^<]*/,'$1Sixteen concepts from beginner to advanced: core security, then Java desktop and mobile, then AI systems. Each has a plain explanation, a software analogy, vulnerable and fixed code where it fits, what it means for financial systems, and a line for interviews.','learn lead');
re(/(<h2>)Build(<\/h2><p class="lead">)[^<]*/,'$1Lab$2Eight steps in a sandbox on your own machine: a vulnerable web shop, a vulnerable Swing client and a vulnerable chatbot, each broken and then fixed. Use only local, deliberately vulnerable apps you run yourself; never test systems you do not own or are not authorised to test. Outputs show the typical shape.','build lead');
once('Twenty-five exam-style questions.','Fourteen interview-style questions.','quiz lead');
once("'Exam ready on these topics.'","'Ready to discuss these in an interview.'",'verdict');
once('Diagnose broken AI projects</a>','Play the vulnerability hunt</a>','quiz link');
re(/<h2>Debug<\/h2><p class="lead">[^<]*/,'<h2>Game</h2><p class="lead">Nine cases from code reviews, pen tests and incidents. Find the vulnerability: +10 for a correct answer, +15 when you are on a streak.','game lead');
once("'Exam ready':(pct>=65?'Nearly there':(pct>=40?'Keep studying':'Start with Learn')","'Security architect':(pct>=65?'AppSec engineer':(pct>=40?'Security champion':'Curious developer')",'ranks');
once("': what is the root cause?</div>'+codeBlock('Symptom'","': where is the vulnerability?</div>'+codeBlock('Evidence'",'qtext');
once("'Fixed. +'","'Found it. +'",'fb');
once("(ok?'Fixed':'Missed')","(ok?'Found':'Missed')",'review');

// CSS for the new parts.
once('.fine{','.fin{background:var(--surface);border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:8px;padding:12px 14px;margin:14px 0;max-width:66ch}\n'+
 '.phase{padding-block:24px 4px;border-top:1px solid var(--line);margin-top:22px}\n'+
 '.weeks{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:12px}\n'+
 '.week{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;padding:14px;border:1px solid var(--line);border-radius:8px;background:var(--surface)}\n'+
 '.wk{display:flex;flex-direction:column;align-items:center;gap:6px;cursor:pointer;min-width:58px}\n'+
 '.wk input{width:22px;height:22px;accent-color:var(--accent);margin:0}\n'+
 '.wn{font:500 11px var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);white-space:nowrap}\n'+
 '.wbody{min-width:0}.wbody h4{font:700 17px/1.3 var(--font-display);margin:0 0 6px;text-wrap:balance}.wbody p{margin:0 0 8px}\n'+
 '.res{margin:0;padding-left:18px;display:grid;gap:4px;font-size:15px}\n'+
 '.week:has(input:checked) h4{color:var(--muted);text-decoration:line-through;text-decoration-color:var(--accent)}\n'+
 '.project.cap{border-color:var(--accent)}\n'+
 '@media (max-width:480px){.week{grid-template-columns:1fr}.wk{flex-direction:row;min-width:0}}\n'+
 '.fine{','css');

src=require('../embed/embed.js')(src,{view:'sequence',key:'flow',label:'Flow',afterTab:'tab-build',
  json:path.join(__dirname,'sequence.json'),heading:'Flow',
  lead:'One sign-in, step by step: a Java desktop client logs in with OAuth 2.0 and PKCE through the system browser, with the TLS 1.3 handshake nested inside. Predict who sends each message, open the full sequence diagram, and use the arrow keys to move. Built with the NthView Sequence view.'});
var out=path.join(DIR,'cyber-security-in-five-views.html');
fs.writeFileSync(out,src);
// Artifact copy: the publisher adds its own document skeleton.
var art=src.replace(/^<!doctype html><html><head>[\s\S]*?<\/head><body>\n?/,'').replace(/<\/body><\/html>\s*$/,'');
fs.writeFileSync(path.join(__dirname,'cyber-security-in-five-views.html'),art);
console.log('wrote',out,src.length,'bytes; artifact copy',art.length,'bytes; skeleton stripped:',art.length<src.length);
