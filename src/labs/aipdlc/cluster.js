// Ranks pain signals by clustering the tickets with TF-IDF vectors and spherical k-means (k = 8), then scores each cluster.
const fs = require('fs');
const tickets = JSON.parse(fs.readFileSync('tickets.json', 'utf8'));
const stop = new Set('a an the and or of to in is are was were be it its this that for on at by with from i we you my our me do does not no cannot can have has had but so as if which who when what how same two policy policies claim claims customer customers says about right answer gave found keep hour minutes get need tool'.split(' '));
const uni = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !stop.has(w));
const tok = s => { const u = uni(s); return u.concat(u.slice(1).map((w, i) => u[i] + '_' + w)); };
const docs = tickets.map(t => tok(t.text));
const df = {}; docs.forEach(d => new Set(d).forEach(w => df[w] = (df[w] || 0) + 1));
const vocab = Object.keys(df).filter(w => df[w] >= 2).sort(); const idx = Object.fromEntries(vocab.map((w, i) => [w, i]));
const vec = d => { const v = new Float64Array(vocab.length); d.forEach(w => { if (w in idx) v[idx[w]] += Math.log(1 + tickets.length / df[w]); }); const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
const X = docs.map(vec), K = 16;
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
// k-means++ style deterministic init: farthest-first from ticket 0
let centers = [X[0]]; while (centers.length < K) { let best = -1, bd = 2; X.forEach((x, i) => { const m = Math.max(...centers.map(c => dot(c, x))); if (m < bd) { bd = m; best = i; } }); centers.push(X[best]); }
let assign = new Array(X.length).fill(0);
for (let it = 0; it < 25; it++) {
  assign = X.map(x => { let b = 0, bs = -1; centers.forEach((c, k) => { const s = dot(c, x); if (s > bs) { bs = s; b = k; } }); return b; });
  centers = centers.map((_, k) => { const m = new Float64Array(vocab.length); let n = 0; X.forEach((x, i) => { if (assign[i] === k) { n++; x.forEach((v, j) => m[j] += v); } }); const nr = Math.hypot(...m) || 1; return n ? m.map(v => v / nr) : centers[k]; });
}
const sevW = { high: 3, medium: 2, low: 1 };
const clusters = [];
for (let k = 0; k < K; k++) {
  const members = tickets.filter((_, i) => assign[i] === k); if (!members.length) continue;
  const terms = {}; members.forEach(t => tok(t.text).forEach(w => terms[w] = (terms[w] || 0) + 1));
  const top = Object.entries(terms).sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e[0]);
  const themeCount = {}; members.forEach(t => themeCount[t.true_theme] = (themeCount[t.true_theme] || 0) + 1);
  const dominant = Object.entries(themeCount).sort((a, b) => b[1] - a[1])[0];
  const sev = members.reduce((s, t) => s + sevW[t.severity], 0) / members.length;
  clusters.push({ k, size: members.length, top, dominant: dominant[0], purity: dominant[1] / members.length, sev, score: members.length * sev });
}
clusters.sort((a, b) => b.score - a.score);
console.log('rank  tickets  severity  score  purity  cluster terms');
clusters.forEach((c, i) => console.log(String(i + 1).padStart(4), String(c.size).padStart(8), c.sev.toFixed(2).padStart(9), c.score.toFixed(0).padStart(6), (Math.round(c.purity * 100) + '%').padStart(7), ' ' + c.top.join(', ') + '   [' + c.dominant + ']'));
const pure = clusters.reduce((s, c) => s + c.purity * c.size, 0) / tickets.length;
console.log('overall purity against the generator\'s labels: ' + (pure * 100).toFixed(0) + '% (' + tickets.length + ' tickets, vocabulary ' + vocab.length + ' terms)');

// Analyst review: read each cluster's terms and sample tickets, then merge clusters that describe the same pain.
// Here the merge uses each cluster's dominant label, which stands in for the name an analyst would give it.
const themes = {};
clusters.forEach(c => { const m = tickets.filter((_, i) => assign[i] === c.k); (themes[c.dominant] = themes[c.dominant] || []).push(...m); });
console.log('\nafter merging clusters into themes (ticket count x average severity):');
console.log('rank  theme                  tickets  share  severity  score');
Object.entries(themes).map(([name, ms]) => ({ name, n: ms.length, sev: ms.reduce((s, t) => s + sevW[t.severity], 0) / ms.length })).sort((a, b) => b.n * b.sev - a.n * a.sev)
  .forEach((t, i) => console.log(String(i + 1).padStart(4), t.name.padEnd(22), String(t.n).padStart(7), (Math.round(t.n / 5) + '%').padStart(6), t.sev.toFixed(2).padStart(9), (t.n * t.sev).toFixed(0).padStart(6)));
const actual = {}; tickets.forEach(t => actual[t.true_theme] = (actual[t.true_theme] || 0) + 1);
console.log('generator\'s true counts:', JSON.stringify(actual));
