// Inserts the new concept and quiz entries into each study page and updates the counts.
var fs = require('fs'), path = require('path');
var ADD = __dirname, DIR = path.resolve(__dirname, '..', '..')   // one-time script, already applied; kept for the record;
var PAGES = [
  { file: 'spring-in-four-views.html', key: 'spring', after: 'BUILD data', quizEnd: 'DEBUG data', unit: 'concepts', quizWord: 'interview-style' },
  { file: 'angular-in-four-views.html', key: 'angular', after: 'BUILD data', quizEnd: 'DEBUG data', unit: 'concepts', quizWord: 'interview-style' },
  { file: 'playwright-in-four-views.html', key: 'playwright', after: 'BUILD data', quizEnd: 'DEBUG data', unit: 'concepts', quizWord: 'interview-style' },
  { file: 'git-and-gerrit-in-four-views.html', key: 'git', after: 'BUILD data', quizEnd: 'DEBUG data', unit: 'concepts', quizWord: 'interview-style' },
  { file: 'better-english-in-four-views.html', key: 'english', after: 'REWRITE data', quizEnd: 'FIX IT data', unit: 'topics', quizWord: 'quick-fire' }
];

function replaceOnce(src, from, to, label) {
  var n = src.split(from).length - 1;
  if (n !== 1) throw new Error(label + ': expected 1 match, found ' + n);
  return src.replace(from, function () { return to; });
}

PAGES.forEach(function (p) {
  var f = path.join(DIR, p.file), src = fs.readFileSync(f, 'utf8');
  var concept = fs.readFileSync(path.join(ADD, p.key + '.concept.js'), 'utf8').trim();
  var quiz = fs.readFileSync(path.join(ADD, p.key + '.quiz.js'), 'utf8').trim();

  var conceptAnchor = '\n];\n\n/* ---------- ' + p.after + ' ---------- */';
  src = replaceOnce(src, conceptAnchor, ',\n\n' + concept + conceptAnchor, p.key + ' concept');

  var quizAnchor = '\n];\n\n/* ---------- ' + p.quizEnd + ' ---------- */';
  src = replaceOnce(src, quizAnchor, ',\n' + quiz + quizAnchor, p.key + ' quiz');

  src = replaceOnce(src, 'Nine short ' + p.unit + '.', 'Ten short ' + p.unit + '.', p.key + ' learn lead');
  src = replaceOnce(src, 'Ten ' + p.quizWord + ' questions.', 'Fifteen ' + p.quizWord + ' questions.', p.key + ' quiz lead');
  src = replaceOnce(src, 'var verdict=Q.score>=9?', 'var verdict=Q.score>=QUIZ.length-1?', p.key + ' verdict high');
  src = replaceOnce(src, '(Q.score>=6?', '(Q.score>=Math.ceil(QUIZ.length*0.6)?', p.key + ' verdict mid');

  fs.writeFileSync(f, src);
  console.log('updated ' + p.file);
});
