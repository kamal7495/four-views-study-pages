function hlSql(src){
  var re=/(--[^\n]*)|('(?:[^']|'')*')|\b(SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|ON|CONFLICT|DO|NOTHING|RETURNING|BEGIN|COMMIT|ROLLBACK|CREATE|TABLE|PRIMARY|KEY|UNIQUE|NOT|NULL|AND|OR|ORDER|BY|LIMIT|AS|IF|EXISTS|DEFAULT|EXCLUDED|TRUNCATE|NUMERIC|TEXT|BIGSERIAL|BOOLEAN|INT|TIMESTAMPTZ|true|false)\b|\b(\d[\d.]*)\b/g,out='',last=0,m;
  while((m=re.exec(src))){
    out+=esc(src.slice(last,m.index));
    var cls=m[1]?'t-c':(m[2]?'t-s':(m[3]?'t-k':'t-n'));
    out+='<span class="'+cls+'">'+esc(m[0])+'</span>';last=re.lastIndex;
  }
  return out+esc(src.slice(last));
}
