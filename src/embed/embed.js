// Adds one NthView view as an extra tab to a "… in Four Views" page.
// The view's validate.js and view.js are inlined verbatim; the view is built the first time its tab opens.
var fs=require('fs'),path=require('path');
var REPO=path.join(__dirname,'..','vendor','nthview');   // NthView clone, see README
module.exports=function embed(src,opt){
  // opt: {view:'sequence', key:'flow', label:'Flow', json:'/path.json', lead:'…', heading:'…', afterTab:'tab-quiz'}
  function once(from,to,label){var n=src.split(from).length-1;if(n!==1)throw new Error('embed '+label+': expected 1, found '+n);src=src.replace(from,function(){return to;});}
  var dir=path.join(REPO,'skills','nthview-'+opt.view);
  var data=JSON.parse(fs.readFileSync(opt.json,'utf8'));
  var validate=fs.readFileSync(path.join(dir,'scripts','validate.js'),'utf8');
  var view=fs.readFileSync(path.join(dir,'assets','view.js'),'utf8');
  var json=JSON.stringify(data).replace(/</g,'\\u003c');
  // tab + section
  var tabRe=new RegExp('(<a id="'+opt.afterTab+'" href="#[^"]+">[^<]*</a>)');
  if(!tabRe.test(src))throw new Error('embed: tab '+opt.afterTab+' not found');
  src=src.replace(tabRe,'$1\n    <a id="tab-'+opt.key+'" href="#'+opt.key+'">'+opt.label+'</a>');
  once('</main>','  <section id="v-'+opt.key+'" hidden><header class="sec-head"><h2>'+opt.heading+'</h2><p class="lead">'+opt.lead+'</p></header><div id="nv-'+opt.key+'" class="nv-host"></div></section>\n</main>','section');
  // views list
  src=src.replace(/var VIEWS=\[([^\]]*)\];/,function(m,list){return 'var VIEWS=['+list+",'"+opt.key+"'];";});
  // mount hook in route()
  if(src.indexOf('window.__nvMount')<0){
    once("  if(!first)window.scrollTo(0,$('#sentinel').offsetTop);","  if(window.__nvMount&&window.__nvMount[v])window.__nvMount[v]();\n  if(!first)window.scrollTo(0,$('#sentinel').offsetTop);",'route hook');
    once('.fine{','.nv-host{margin-top:8px;min-width:0}\n.nv-host.nthview{min-height:0!important}\n/* keep embedded views inside their tab and below the sticky tab bar of the page (49px) */\n.nv-host .nthview-backdrop{position:absolute!important}\n.nv-host .nthview-top{top:calc(env(safe-area-inset-top,0px) + 49px)!important;z-index:4!important}\n.nv-host .nthview-colbench{top:calc(env(safe-area-inset-top,0px) + 49px + 4.6rem)!important;max-height:calc(100vh - 49px - 5.2rem)!important}\n.nv-host .nthview-dtools{top:calc(env(safe-area-inset-top,0px) + 49px)!important}\n.fine{','css');
  }
  // Libraries the view declares in NthView.libs (scripts from cdnjs, stylesheets from Google Fonts).
  var fonts='',lm=view.match(/NthView\.libs\s*=\s*\[([\s\S]*?)\];/);
  if(lm){
    (lm[1].match(/src:\s*"([^"]+)"/g)||[]).forEach(function(x){fonts+='<script src="'+x.replace(/^src:\s*"|"$/g,'')+'"></script>\n';});
    (lm[1].match(/href:\s*"([^"]+)"/g)||[]).forEach(function(x){fonts+='<link rel="stylesheet" href="'+x.replace(/^href:\s*"|"$/g,'').replace(/&/g,'&amp;')+'">\n';});
  }else{
    var fontsMatch=view.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"']+/);
    if(fontsMatch)fonts='<link rel="stylesheet" href="'+fontsMatch[0].replace(/&/g,'&amp;')+'">\n';
  }
  var block=fonts+'<script type="application/json" id="nthview-data-'+opt.key+'">'+json+'</script>\n'+
    '<script>\n'+validate+'\n</script>\n<script>\n'+view+'\n</script>\n'+
    // Several views can share one page: keep this view's NthView functions, restored before it is built.
    '<script>window.__nvSnap=window.__nvSnap||{};window.__nvSnap["'+opt.key+'"]=Object.assign({},window.NthView);</script>\n'+
    '<script>\n(function(){\n'+
    '  var done=false;window.__nvMount=window.__nvMount||{};\n'+
    '  window.__nvMount["'+opt.key+'"]=function(){if(done)return;done=true;\n'+
    '    var host=document.getElementById("nv-'+opt.key+'");\n'+
    '    try{Object.assign(window.NthView,window.__nvSnap["'+opt.key+'"]);NthView.build(host,JSON.parse(document.getElementById("nthview-data-'+opt.key+'").textContent));}\n'+
    '    catch(e){host.textContent="This view could not be loaded: "+e.message;}\n'+
    '  };\n'+
    '  // The view reads arrow keys from the page body; ignore them while its tab is hidden.\n'+
    '  window.addEventListener("keydown",function(e){var s=document.getElementById("v-'+opt.key+'");\n'+
    '    if(s&&s.hidden&&(e.target===document.body||e.target===document.documentElement))e.stopPropagation();},true);\n'+
    '})();\n</script>\n';
  // insert before the engine's main script
  var i=src.indexOf('<script>\n(function(){\n"use strict";');
  if(i<0)throw new Error('embed: engine script not found');
  src=src.slice(0,i)+block+src.slice(i);
  return src;
};
