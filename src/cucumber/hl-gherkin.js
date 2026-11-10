function hlGStr(s){
  return esc(s).replace(/"[^"]*"/g,'<span class="t-s">$&</span>').replace(/&lt;[\w ]+&gt;/g,'<span class="t-a">$&</span>');
}
function hlGherkin(src){
  return src.split('\n').map(function(line){
    if(/^\s*#/.test(line))return '<span class="t-c">'+esc(line)+'</span>';
    if(/^\s*@/.test(line))return '<span class="t-n">'+esc(line)+'</span>';
    if(/^\s*\|/.test(line))return hlGStr(line).replace(/\|/g,'<span class="t-c">|</span>');
    var m=line.match(/^(\s*)(Feature:|Rule:|Background:|Scenario Outline:|Scenario Template:|Scenario:|Example:|Examples:|Given |When |Then |And |But |\* )(.*)$/);
    if(m)return esc(m[1])+'<span class="t-k">'+esc(m[2])+'</span>'+hlGStr(m[3]);
    return hlGStr(line);
  }).join('\n');
}
