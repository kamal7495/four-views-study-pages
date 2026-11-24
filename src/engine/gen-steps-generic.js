// Generic builder for Lab steps: node gen-steps-generic.js <page-dir> <lab-dir>
// Reads src/<page-dir>/steps.json = [{title, what, hood, cmd, files:[{name, path, lang?, from?, to?}]}] and src/labs/<lab-dir>/out/all.txt
// and writes src/<page-dir>/data-2-steps.js. A file entry with from/to cuts the text between two markers; path is relative to the lab directory.
const fs = require('fs'), path = require('path');
const page = process.argv[2], lab = process.argv[3];
const LAB = path.join(__dirname, '..', 'labs', lab), PAGE = path.join(__dirname, '..', page);
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const steps = JSON.parse(fs.readFileSync(path.join(PAGE, 'steps.json'), 'utf8'));
const cmds = steps.map(s => s.cmd).concat(['debug']);
const out = {};
const parts = rd('out/all.txt').split(new RegExp('^## (' + cmds.join('|') + ')\\n', 'm')).slice(1);
for (let i = 0; i < parts.length; i += 2) out[parts[i]] = parts[i + 1].replace(/\s+$/, '');
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const lang = p => /\.py$/.test(p) ? 'py' : /\.js$/.test(p) ? 'js' : /\.ya?ml$/.test(p) ? 'yaml' : /\.json$/.test(p) ? 'json' : 'text';
const mkfile = f => { let code = rd(f.path); if (f.from) code = cut(code, f.from, f.to); return { name: f.name || f.path, lang: f.lang || lang(f.path), code }; };
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => {
  if (!out[s.cmd]) throw new Error('no recorded output for ' + s.cmd);
  const files = (s.files || [{ path: 'cmds/' + s.cmd + '.py' }]).map(mkfile);
  return '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc('$ python lab.py ' + s.cmd + '\n' + out[s.cmd]) + '`}}';
}).join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(PAGE, 'data-2-steps.js'), js);
console.log('wrote', page + '/data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
