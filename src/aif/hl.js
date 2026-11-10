function hlPy(src){
  var re=/(#[^\n]*)|("""[\s\S]*?"""|f?"(?:[^"\\\n]|\\.)*"|f?'(?:[^'\\\n]|\\.)*')|\b(import|from|def|return|for|in|if|else|elif|print|as|with|True|False|None|and|or|not|lambda|class|try|except|next)\b|\b(\d[\d_.]*)\b/g,out='',last=0,m;
  while((m=re.exec(src))){
    out+=esc(src.slice(last,m.index));
    var cls=m[1]?'t-c':(m[2]?'t-s':(m[3]?'t-k':'t-n'));
    out+='<span class="'+cls+'">'+esc(m[0])+'</span>';last=re.lastIndex;
  }
  return out+esc(src.slice(last));
}
function hlJson(src){
  var re=/("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d[\d.]*)/g,out='',last=0,m;
  while((m=re.exec(src))){
    out+=esc(src.slice(last,m.index));
    if(m[1])out+='<span class="'+(m[2]?'t-a':'t-s')+'">'+esc(m[1])+'</span>'+(m[2]||'');
    else out+='<span class="'+(m[3]?'t-k':'t-n')+'">'+esc(m[0])+'</span>';
    last=re.lastIndex;
  }
  return out+esc(src.slice(last));
}
