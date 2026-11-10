/* ---------- ROADMAP view ---------- */
var RP={};
try{RP=JSON.parse(localStorage.getItem('cyber-roadmap-v1')||'{}')||{};}catch(e){RP={};}
function rpSave(){try{localStorage.setItem('cyber-roadmap-v1',JSON.stringify(RP));}catch(e){}}
function rpCount(){var t=0,d=0;ROADMAP.forEach(function(p){p.items.forEach(function(it){t++;if(RP[it.w])d++;});});return {t:t,d:d};}
function renderRoadmap(){
  var el=$('#v-roadmap'),c=rpCount();
  var h='<header class="sec-head"><h2>Roadmap</h2><p class="lead">Fourteen weeks from zero to hero, at about five to eight hours a week. Each phase ends with a project you can show in an interview. Tick a week when you finish it; ticks are saved in this browser only.</p></header>';
  h+='<div class="status"><span id="rp-count">'+c.d+' of '+c.t+' weeks done</span><span>4 phases · 2 capstones</span></div><div class="meter"><i id="rp-meter" style="width:'+Math.round(c.d*100/c.t)+'%"></i></div>';
  ROADMAP.forEach(function(p,pi){
    h+='<section class="phase"><div class="eyebrow">Phase '+(pi+1)+' · '+esc(p.weeks)+'</div><h3>'+esc(p.phase)+'</h3><ol class="weeks">';
    p.items.forEach(function(it){
      h+='<li class="week"><label class="wk" for="wk-'+it.w+'"><input type="checkbox" id="wk-'+it.w+'" data-week="'+it.w+'"'+(RP[it.w]?' checked':'')+'><span class="wn">Week '+it.w+'</span></label>'+
        '<div class="wbody"><h4>'+esc(it.t)+'</h4><p>'+inl(it.d)+'</p><ul class="res">'+
        it.res.map(function(r){return '<li><a href="'+esc(r[1])+'" target="_blank" rel="noopener noreferrer">'+esc(r[0])+'</a></li>';}).join('')+'</ul></div></li>';
    });
    var cap=/^Capstone/.test(p.project);
    h+='</ol><div class="say project'+(cap?' cap':'')+'"><span class="tag">'+(cap?'Capstone':'Mini-project')+'</span>'+inl(p.project.replace(/^(Mini-project|Capstone \d): /,''))+'</div></section>';
  });
  h+='<p class="fine">All resources are free to start (some have optional paid tiers). Practise only on labs, CTFs and systems you own or are authorised to test.</p>';
  el.innerHTML=h;
}
function bindRoadmap(){
  $('#v-roadmap').addEventListener('change',function(e){
    var cb=e.target.closest('[data-week]');if(!cb)return;
    if(cb.checked)RP[cb.getAttribute('data-week')]=1;else delete RP[cb.getAttribute('data-week')];
    rpSave();var c=rpCount();
    $('#rp-count').textContent=c.d+' of '+c.t+' weeks done';$('#rp-meter').style.width=Math.round(c.d*100/c.t)+'%';
  });
}

