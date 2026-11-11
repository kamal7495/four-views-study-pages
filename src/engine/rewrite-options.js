// Replaces the option texts of quiz/debug items by id. Usage: node rewrite-options.js <dir> <json-file>
// The JSON maps item id -> array of 4 option strings (answer index unchanged).
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.resolve(__dirname, '..', '..');
var dir = process.argv[2], map = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
var p = path.join(ROOT, 'src', dir, 'data.js'), s = fs.readFileSync(p, 'utf8');
var ctx = {}; vm.createContext(ctx); vm.runInContext(s + ';this.Q=QUIZ;this.C=CASES;', ctx);
var byId = {}; ctx.Q.concat(ctx.C).forEach(function (it) { byId[it.id] = it; });
var n = 0, bad = [];
Object.keys(map).forEach(function (id) {
  var it = byId[id]; if (!it) throw new Error('unknown id ' + id);
  var opts = map[id]; if (opts.length !== it.opts.length) throw new Error(id + ': expected ' + it.opts.length + ' options');
  var lens = opts.map(function (o) { return o.length; }), max = Math.max.apply(null, lens);
  if (lens[it.ans] === max && lens.filter(function (l) { return l === max; }).length === 1) bad.push(id + ' ans=' + it.ans + ' lens=' + lens.join('/'));
});
if (bad.length) { console.error(dir + ': correct option still longest in:\n  ' + bad.join('\n  ')); process.exit(1); }
Object.keys(map).forEach(function (id) {
  var it = byId[id], opts = map[id];
  var start = s.indexOf("{id:'" + id + "'"); if (start < 0) throw new Error(id + ': not found in source');
  var o = s.indexOf('opts:[', start), e = s.indexOf('],ans:', o); if (o < 0 || e < 0) throw new Error(id + ': opts not found');
  s = s.slice(0, o) + 'opts:[' + opts.map(function (x) { return JSON.stringify(x); }).join(',') + s.slice(e);
  n++;
});
fs.writeFileSync(p, s);
var ctx2 = {}; vm.createContext(ctx2); vm.runInContext(s + ';this.Q=QUIZ;this.C=CASES;', ctx2);   // must still parse
console.log(dir + ': rewrote ' + n + ' items');
