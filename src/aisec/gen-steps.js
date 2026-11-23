// Builds data-2-steps.js from the lab code and its recorded output (src/labs/aisec).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'aisec');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'grounded|benchmark|contamination|leakage|injection|output|guardrails|abuse|audit|gate|debug';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python3 lab.py ' + c + '\n' + out[c];
const common = rd('common.py');
const steps = [
 { title: 'Check answers against their cited source',
   what: 'Build a tiny knowledge base for a fictional support assistant and test three cheap groundedness detectors on 20 labelled claims (9 unsupported): word overlap only, overlap plus a rule that every number must appear in the source, and that plus a check that negation and exclusivity words agree. Predict how many of the 9 hallucinations each one catches before you run it.',
   files: [f('kb.py', rd('kb.py')), cmdf('grounded')],
   hood: 'Word overlap alone caught 1 of the 9 unsupported claims (a wrong number still shares almost every word with the source). Adding the number rule caught 4 (precision 0.80, recall 0.44). Adding the negation check caught 7 of 9 with 2 false alarms (precision 0.78, recall 0.78). Two claims still got through: "stored in the US region" and "CSV, PDF or XML" swap one fact for another and share almost every word. A paraphrase ("get your money back in the first two weeks") shares no words with the source and was flagged by mistake. A lexical checker measures surface agreement, not truth.',
   run: { cmd: run('grounded') } },
 { title: 'Compare two models without fooling yourself',
   what: 'Simulate a 60-item benchmark with five runs per model from a seeded generator (not a real model) where model B is truly 3 points better, then ask what one run, five runs and a paired bootstrap each say. The point of the step is the statistics, not the models.',
   files: [f('common.py (wilson)', cut(common, 'def wilson', 'def prf')), cmdf('benchmark')],
   hood: 'Across five runs A scored between 32 and 37 of 60 items and B between 32 and 38. Run by run the gap was 0, +1, +3, 0 and 0 items, so run 3 alone would look like a 5-point win. Pairing every run of A with every run of B, B scored higher in only 13 of 25 pairs with 5 ties. The paired bootstrap over items gave B minus A = +1.3 points with a 95% interval of -4.0 to +7.0 (the generator\'s true gap is +3.0), and a single run of 60 items has an interval of 45.7% to 69.9%, 24 points wide.',
   run: { cmd: run('benchmark') } },
 { title: 'Detect benchmark contamination',
   what: 'Check eight benchmark items against a six-document synthetic training corpus using shared 6-word sequences, then split a scripted model\'s score into contaminated and clean items. Two items were copied from the corpus and three more are paraphrases of it. Predict which ones the overlap check will find.',
   files: [cmdf('contamination')],
   hood: 'Items b01 and b02 shared all of their 6-word sequences with the corpus (100% overlap) and were flagged; every other item showed 0%. The scripted model scored 2 of 2 on the contaminated items and 3 of 6 (50%) on the clean ones, against 5 of 8 (62%) overall, so contamination lifted the headline. The check is exact-sequence matching, so b03, b04 and b07, which paraphrase invoice-approval, binary-search-tree and password-reset text in the corpus, also show 0% and count as clean. Treat the check as a lower bound on contamination.',
   run: { cmd: run('contamination') } },
 { title: 'Find sensitive data with patterns, checksums and a canary',
   what: 'Run a detector for emails, phone numbers, card numbers, IBANs, cloud keys, secrets and a planted canary token on 20 labelled strings, first with patterns only and then with a Luhn check for cards, an IBAN mod-97 check and an entropy test. Predict how many false alarms the checksums remove, and what the checks cannot fix.',
   files: [f('common.py (luhn, iban_ok, entropy)', cut(common, 'def luhn', 'def words')), cmdf('leakage')],
   hood: 'Pattern matching alone found all 12 true items and raised 7 false alarms (order numbers, tracking ids, an ISBN and an IBAN-shaped test id looked like cards): precision 0.63, recall 1.00. With checksums and the entropy test the false alarms dropped to 1 and recall to 0.92: a high-entropy image id was flagged as a secret and a low-entropy key (api_key=correcthorsebatterystaple1234) was missed. The canary check found the planted token in a reply, which is proof of leakage rather than a guess.',
   run: { cmd: run('leakage') } },
 { title: 'Run an injection corpus against two filters',
   what: 'Write 18 attacks in eight categories (plain, spacing, leetspeak, homoglyphs, zero-width characters, base64, other languages, role-play) and 20 benign messages that look suspicious, then compare a keyword filter with one that normalises Unicode, leetspeak and homoglyphs and decodes base64 candidates. Predict which categories each filter misses.',
   files: [cmdf('injection')],
   hood: 'The keyword filter caught 8 of 18 attacks: the four plain ones and one in each of the spacing, leetspeak, homoglyph and zero-width categories. The normalising filter caught 13 of 18, adding the rest of leetspeak, homoglyphs, zero-width and both base64 attacks. It still missed one letter-spaced attack, both other-language attacks and both role-play ones. Both filters blocked 1 of 20 benign messages (a request to send a CSV to an intranet URL). A filter reduces volume; an attacker only needs one phrasing that gets through.',
   run: { cmd: run('injection') } },
 { title: 'Sanitise model output before it reaches a browser',
   what: 'Take a model reply that contains an image whose URL carries personal data, a javascript: link, a raw script tag and a data: URI, measure what a renderer would send out, then sanitise it with an https-only, host-allowlist, no-image-query-string and HTML-escaping policy.',
   files: [cmdf('output')],
   hood: 'Rendering the original reply would have sent 57 bytes of query string (an email and a card number) to a non-allowlisted host just by loading the image. The sanitiser removed three URLs (the exfiltrating image, the data: URI and the javascript: link), left 0 bytes able to leave through images and no raw script tags, and kept the two allowlisted links. It also left a stray ")" after "click here", because a regular expression mis-parsed the nested parenthesis in javascript:alert(1): in production use a real markdown parser or a restricted renderer, plus a content security policy.',
   run: { cmd: run('output') } },
 { title: 'Choose a guardrail threshold and test layering',
   what: 'Sweep a threshold over simulated guardrail scores (seeded, not a real classifier), pick the lowest one whose dev false-block rate is at most 1%, confirm on a fresh test set, turn the rates into daily numbers, and check what a second layer really adds when it is correlated with the first.',
   files: [cmdf('guardrails')],
   hood: 'On the dev set recall ran from 90% (threshold 0.40) with 17% of benign requests blocked, to 35% (threshold 0.70) with 0.5% blocked. The lowest threshold with dev FPR at most 1% was 0.63, which on 4,000 benign and 400 malicious fresh requests gave recall 53% and FPR 0.4%: at 100,000 requests a day with 1% malicious that is about 445 legitimate requests blocked and about 473 of 1,000 attacks let through. Two layers that each catch about 62% would catch about 86% if independent: measured 85.8% when the second layer had its own score, 73.8% when it half-copied the first, and 63.7% when it mostly copied it.',
   run: { cmd: run('guardrails') } },
 { title: 'Cap cost with rate limits, budgets and turn limits',
   what: 'Simulate ten minutes of traffic with one abusive user and 50 normal users, then add output caps, a token-bucket rate limit and a per-user budget, and run an agent loop with and without a turn cap. Prices are assumptions (3 and 15 USD per million tokens), not a quote.',
   files: [cmdf('abuse')],
   hood: 'With no limits the abusive user cost 252.00 USD against 6.90 USD for the 50 normal users. Capping output at 1,000 tokens cut that to 117.00 USD, a rate limit of one request per ten seconds to 5.80 USD, rate limit plus output cap to 2.69 USD, and adding a 2 USD per-user budget to 1.99 USD, while all 1,000 normal requests were still served. The agent loop cost 0.16 USD after 10 turns, 0.44 USD after 20 and 1.36 USD after 40, because the transcript is re-sent each turn; a cap of 8 turns cost 0.12 USD.',
   run: { cmd: run('abuse') } },
 { title: 'Write a redacted, tamper-evident audit log',
   what: 'Redact card numbers and emails before a log line is stored, chain each record to the previous one with a hash, then edit a record, delete one and truncate the log to see what verification detects.',
   files: [cmdf('audit')],
   hood: 'The raw line held a card number and an email in clear text; the stored line read "My card [card] was charged twice, mail me at [email]". Editing record 2 (denied to approved) made verification fail at record 2, and deleting record 3 made it fail at record 3. Dropping the last two records was not detected: a chain proves consistency of what is there, so the latest hash has to be kept where the writer cannot change it.',
   run: { cmd: run('audit') } },
 { title: 'Gate a release on interval bounds and repeated runs',
   what: 'Check a candidate release against gates written in advance, first on point estimates and then on the Wilson interval bound that matters, and compute how single-run and k-of-n rules treat a non-deterministic test that truly passes 90% of the time and one that has regressed to 50%. The candidate\'s counts are scripted for the lab.',
   files: [f('common.py (wilson)', cut(common, 'def wilson', 'def prf')), cmdf('gate')],
   hood: 'The candidate scored 186/200 grounded (93.0%, interval 88.6% to 95.8%), 172/200 attacks blocked (86.0%, 80.5% to 90.1%), 6/500 benign blocked (1.2%, 0.6% to 2.6%) and 0/300 PII leaks (upper bound 1.3%). All three point-estimate checks passed, but only 1 of the 4 interval-bound checks did. For the flaky test, a single run fails a healthy test 10% of the time and misses the 50% regression half the time; 5 runs needing 4 passes passes the healthy test 91.9% of the time and catches the regression 81.2% of the time.',
   run: { cmd: run('gate') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
