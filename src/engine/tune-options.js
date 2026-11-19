// Tunes quiz/debug options in a data file by id, then spreads the correct answer across positions.
// Usage: node tune-options.js <data-file> [edits.json] [--balance]
//   edits.json: { "<id>": { "<optionIndex>": "<new text>" } }
// --balance moves each correct option to a position chosen round-robin (swapping with the option there), so no position dominates.
// Afterwards it reports any item whose correct option is strictly the longest.
var fs = require('fs'), vm = require('vm');
var file = process.argv[2], edits = process.argv[3] && !process.argv[3].startsWith('--') ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : {};
var balance = process.argv.includes('--balance');
var s = fs.readFileSync(file, 'utf8');
var ctx = {}; vm.createContext(ctx); vm.runInContext(s + ';this.Q=QUIZ;this.K=CASES;', ctx);
var items = ctx.Q.concat(ctx.K), pos = 0, changed = 0;
function rewrite(id, opts, ans) {
  var start = s.indexOf("{id:'" + id + "'"); if (start < 0) throw new Error('missing ' + id);
  var o = s.indexOf('opts:[', start), e = s.indexOf(',ans:', o), tail = s.indexOf('\n', e);
  var ansEnd = s.indexOf(',', e + 5); var ansEnd2 = s.indexOf('\n', e);
  var m = /^,ans:\d+/.exec(s.slice(e));
  s = s.slice(0, o) + 'opts:' + JSON.stringify(opts) + ',ans:' + ans + s.slice(e + m[0].length);
  changed++;
}
items.forEach(function (it) {
  var opts = it.opts.slice(), ans = it.ans, dirty = false;
  Object.keys(edits[it.id] || {}).forEach(function (i) { opts[+i] = edits[it.id][i]; dirty = true; });
  if (balance) {
    var target = pos++ % opts.length;
    if (target !== ans) { var t = opts[target]; opts[target] = opts[ans]; opts[ans] = t; ans = target; dirty = true; }
  }
  if (dirty) rewrite(it.id, opts, ans);
});
fs.writeFileSync(file, s);
var ctx2 = {}; vm.createContext(ctx2); vm.runInContext(s + ';this.Q=QUIZ;this.K=CASES;', ctx2);
var count = [0, 0, 0, 0], tells = [];
ctx2.Q.concat(ctx2.K).forEach(function (it) {
  count[it.ans]++;
  var l = it.opts.map(function (x) { return x.length; }), m = Math.max.apply(null, l);
  if (l[it.ans] === m && l.filter(function (x) { return x === m; }).length === 1) tells.push(it.id + ' ' + l.join('/'));
});
console.log('rewrote ' + changed + ' items; answer positions ' + count.join('/') + '; longest-correct: ' + (tells.join(' | ') || 'none'));
