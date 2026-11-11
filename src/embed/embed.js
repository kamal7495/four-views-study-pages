// Embeds one NthView view in a study page tab.
// block({view, key, json}) returns the HTML block to place before the page's engine script:
//   the view's data (JSON), its library tags, and its validate.js + view.js held as text and
//   evaluated the first time the tab opens, so a page with several views parses only the one in use
//   and each view gets a fresh window.NthView of its own.
var fs = require('fs'), path = require('path');
var REPO = path.join(__dirname, '..', 'vendor', 'nthview');   // NthView clone, see README

function block(opt) {
  var dir = path.join(REPO, 'skills', 'nthview-' + opt.view);
  var data = JSON.parse(fs.readFileSync(opt.json, 'utf8'));
  var validate = fs.readFileSync(path.join(dir, 'scripts', 'validate.js'), 'utf8');
  var view = fs.readFileSync(path.join(dir, 'assets', 'view.js'), 'utf8');
  var code = validate + '\n' + view;
  if (/<\/script/i.test(code)) throw new Error(opt.view + ': view code contains "</script"');
  var json = JSON.stringify(data).replace(/</g, '\\u003c');

  // Libraries the view declares in NthView.libs (scripts from cdnjs, stylesheets from Google Fonts).
  var libs = '', lm = view.match(/NthView\.libs\s*=\s*\[([\s\S]*?)\];/);
  if (lm) {
    (lm[1].match(/src:\s*"([^"]+)"/g) || []).forEach(function (x) { libs += '<script src="' + x.replace(/^src:\s*"|"$/g, '') + '"></script>\n'; });
    (lm[1].match(/href:\s*"([^"]+)"/g) || []).forEach(function (x) { libs += '<link rel="stylesheet" href="' + x.replace(/^href:\s*"|"$/g, '').replace(/&/g, '&amp;') + '">\n'; });
  }
  var k = opt.key;
  return libs +
    '<script type="application/json" id="nthview-data-' + k + '">' + json + '</script>\n' +
    '<script type="text/plain" id="nthview-code-' + k + '">\n' + code + '\n</script>\n' +
    '<script>\n(function(){\n' +
    '  var done=false;window.__nvMount=window.__nvMount||{};\n' +
    '  window.__nvMount["' + k + '"]=function(){if(done)return;done=true;\n' +
    '    var host=document.getElementById("nv-' + k + '");\n' +
    '    try{\n' +
    '      var s=document.createElement("script");s.textContent=document.getElementById("nthview-code-' + k + '").textContent;document.head.appendChild(s);\n' +
    '      NthView.build(host,JSON.parse(document.getElementById("nthview-data-' + k + '").textContent));\n' +
    '    }catch(e){host.textContent="This view could not be loaded: "+e.message;}\n' +
    '  };\n' +
    '  // The view reads arrow keys from the page body; ignore them while its tab is hidden.\n' +
    '  window.addEventListener("keydown",function(e){var s=document.getElementById("v-' + k + '");\n' +
    '    if(s&&s.hidden&&(e.target===document.body||e.target===document.documentElement))e.stopPropagation();},true);\n' +
    '})();\n</script>\n';
}
module.exports = { block: block };
