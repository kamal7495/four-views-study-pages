(function(){
  var R={errors:[],notes:[]};
  window.addEventListener('error',function(e){R.errors.push(String(e.message)+' @'+e.lineno);});
  function q(s,r){return (r||document).querySelector(s);}
  function qa(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}
  function go(v){location.hash='#'+v;window.dispatchEvent(new HashChangeEvent('hashchange'));}
  function visibleView(){return qa('main section').filter(function(s){return !s.hidden;}).map(function(s){return s.id;});}
  function playMCQ(id,pick){
    var sec=q('#'+id),n=0,correct=[],guard=0;
    while(!q('.score',sec)&&guard++<60){
      var opts=qa('.opt',sec);
      if(!opts.length){R.notes.push(id+': no options at item '+n);break;}
      var target=pick?pick(opts,n):opts[0];
      target.click();
      var ok=q('.opt[data-state="ok"]',sec);
      if(!ok)R.notes.push(id+': no correct option marked at item '+n);
      correct.push(ok?ok.querySelector('.txt').textContent:null);
      if(!q('.fb',sec))R.notes.push(id+': no feedback at item '+n);
      var nx=q('[data-next]',sec);if(!nx){R.notes.push(id+': no next at '+n);break;}
      nx.click();n++;
    }
    return {count:n,correct:correct,score:(q('.score',sec)||{}).textContent};
  }
  function run(){
    var out={};
    out.title=document.title;
    // Learn
    go('learn');out.learnVisible=visibleView();
    out.concepts=qa('#v-learn .concept').length;
    out.chips=qa('#v-learn [data-jump]').length;
    // Build
    go('build');out.buildVisible=visibleView();
    var steps=1,g=0;
    while(q('#v-build [data-dir="1"]')&&g++<40){q('#v-build [data-dir="1"]').click();steps++;}
    out.buildSteps=steps;out.buildLastHasQuizLink=!!q('#v-build a[href="#quiz"]');
    out.buildChips=qa('#v-build [data-step]').length;
    // Quiz pass 1 (first option), pass 2 (all correct)
    go('quiz');out.quizVisible=visibleView();
    var p1=playMCQ('v-quiz');out.quizCount=p1.count;out.quizScoreFirstPass=p1.score;
    q('#v-quiz [data-restart]').click();
    var p2=playMCQ('v-quiz',function(opts,n){return opts.filter(function(o){return o.querySelector('.txt').textContent===p1.correct[n];})[0]||opts[0];});
    out.quizScoreAllCorrect=p2.score;
    // Debug
    var DK=['debug','game','cases'].filter(function(k){return q('#v-'+k);})[0]||'debug';   // the debug view's key differs on some pages (cyber: game)
    go(DK);out.debugVisible=visibleView();
    var d1=playMCQ('v-'+DK);out.debugCount=d1.count;out.debugScoreFirstPass=d1.score;
    q('#v-'+DK+' [data-restart]').click();
    var d2=playMCQ('v-'+DK,function(opts,n){return opts.filter(function(o){return o.querySelector('.txt').textContent===d1.correct[n];})[0]||opts[0];});
    out.debugScoreAllCorrect=d2.score;
    out.debugRank=(q('#v-'+DK+' .score + p')||{}).textContent;
    // Stray markup scan over all rendered text (re-render every build step for coverage)
    function prose(el){var c=el.cloneNode(true);[].slice.call(c.querySelectorAll('pre')).forEach(function(p){p.remove();});return c.textContent;} /* code blocks may legitimately contain ]] or ${ */
    go('build');var all='';qa('#v-build [data-step]').forEach(function(b,k){q('#v-build [data-step="'+k+'"]').click();all+=prose(q('#v-build'));});
    all+=prose(q('#v-learn'));
    all=all.replace(/undefined steps/g,'');   /* Cucumber's own term for steps without a definition is not leaked JavaScript; the word NaN is legitimate prose on the maths and numerics pages, so only NaN used as a value (NaN%, $NaN, NaN / 20) counts as a leak */
    var bad=[];[/\[\[[A-Za-z][\w ]*\]\]/, /\bundefined\b/, /\bNaN(?=%|\s*\/\s*\d|\s*(points?|items?|ms|px)\b)|\$NaN\b/, /\$\{\w+(\.\w+)+\}/, /<\/?(span|code|mark)/].forEach(function(re){var m=all.match(re);if(m)bad.push(re+': ...'+all.substr(Math.max(0,m.index-40),90).replace(/\n/g,' ')+'...');});
    out.strayMarkup=bad;
    out.errors=R.errors;out.notes=R.notes;
    var pre=document.createElement('pre');pre.id='harness-result';pre.textContent=JSON.stringify(out);document.body.appendChild(pre);
  }
  window.addEventListener('load',function(){setTimeout(function(){try{run();}catch(e){var pre=document.createElement('pre');pre.id='harness-result';pre.textContent=JSON.stringify({crash:String(e&&e.stack||e),errors:R.errors,notes:R.notes});document.body.appendChild(pre);}},300);});
})();
