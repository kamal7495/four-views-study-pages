// Builds data-2-steps.js from the lab code and its recorded output (src/labs/prompting).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'prompting');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'anatomy|delimiters|fewshot|structured|retry|tools|evals|cost|injection|registry|debug';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const prompts = rd('prompts.py'), common = rd('common.py'), tools = rd('tools_impl.py');
const steps = [
 { title: 'Assemble a prompt from five labelled parts',
   what: 'Build the support-ticket triage prompt for a fictional invoicing product from a role, context, rules, format and the variable ticket, and compare it with a vague one-liner. The lab has no API key: the model is a scripted stand-in, so this step shows only how the prompt is put together and how large each part is (a rough characters-divided-by-four estimate, not a real tokenizer).',
   files: [f('prompts.py (the parts and the builder)', cut(prompts, 'ROLE =', 'TICKETS = [')), cmdf('anatomy')],
   hood: 'The vague prompt is 109 characters (about 27 tokens) and names no categories, no meaning for urgent and no output shape. The structured prompt is about 178 estimated tokens: role 19, context 45, rules 54, format 28 and the ticket turn 32. The stable parts (everything except the ticket) come first, which matters for caching in step 8, and the ticket is wrapped in <ticket> tags so the rules can refer to it.',
   run: { cmd: run('anatomy') } },
 { title: 'Wrap untrusted input in tags and escape it',
   what: 'Feed the builder a ticket that contains a closing </ticket> tag followed by a fake instruction. Compare three ways of building the prompt: plain concatenation, tags without escaping, and tags with the ticket text escaped. Predict how many closing tags the final prompt contains before you run it.',
   files: [f('prompts.py (escape and build)', cut(prompts, 'def escape', 'TICKETS = [')), cmdf('delimiters')],
   hood: 'With concatenation there are no boundaries at all. With tags but no escaping the attacker\'s </ticket> ends the data section early, so the prompt has two closing tags and the fake instruction sits outside the data. With escaping the angle brackets became &lt; and &gt; and exactly one real </ticket> remains. This keeps the structure intact; it does not make injection impossible (step 9).',
   run: { cmd: run('delimiters') } },
 { title: 'Add few-shot examples and measure what they cost',
   what: 'Add 0, 1, 3, 6 and 10 worked examples to the prompt, estimate the size each time and check that the labels are balanced. Predict how much the prompt grows with ten toy examples and whether a set with three billing examples out of five is balanced.',
   files: [cmdf('fewshot')],
   hood: 'Estimated size went from 180 tokens (zero-shot) to 212, 276, 368 and 483 for 1, 3, 6 and 10 examples, which is 2.68x at ten, and each toy example here is only about 30 tokens; real examples are several times longer. The balance check passed six varied examples and flagged the billing-heavy set: three of five examples were billing. These are prompt-size numbers; whether the examples improve accuracy needs a live model and the evaluation set from step 7.',
   run: { cmd: run('fewshot') } },
 { title: 'Parse and validate structured output against a schema',
   what: 'Define a JSON Schema for the triage result (an enum of categories, required fields, no extra properties) and write an extractor that strips a markdown fence and takes the first balanced JSON object. Run eight scripted replies through it: one clean, three with wrappers or extras, and four broken in different ways. Predict how many are accepted.',
   files: [f('common.py (schema, extractor, validation)', cut(common, 'TICKET_SCHEMA =', 'def wilson')), cmdf('structured')],
   hood: 'Three of eight replies were accepted: the clean one, the fenced one and the chatty one. Plain json.loads fails on the fenced and chatty replies ("Expecting value"), so the extractor saves two of them. The other five were rejected with a precise reason: wrong enum ("payment"), a missing required field, an additional property ("confidence"), a truncated reply (unterminated object) and a string "yes" where a boolean was required. Shape validity says nothing about whether the category is right.',
   run: { cmd: run('structured') } },
 { title: 'Repair invalid output with error feedback and a retry bound',
   what: 'Wrap the model call in a loop that validates every reply, tells the model exactly what failed and gives up after three attempts. Run three scenarios: a reply fixed after one repair, a model that repeats its mistake, and a retry that does not say what was wrong.',
   files: [cmdf('retry')],
   hood: 'Scenario A: the first reply used category "payment"; the correction quoted the validator\'s message and the second reply was valid. The second request carried three messages (the original, the failed reply and the correction). Scenario B stopped after three attempts and returned None, which is where a real system routes to a human or fallback. Scenario C sent the identical single-message request three times and got three invalid replies, because nothing about the input changed.',
   run: { cmd: run('retry') } },
 { title: 'Run a tool-use loop with is_error results and a turn limit',
   what: 'Give the model three tools described by JSON Schema and run the request, execute, return loop in the Messages API block format (tool_use, tool_result, stop_reason). Scripted replies cover two parallel calls in one turn, a call with bad arguments followed by a call to a tool that does not exist, and a model that never stops. Predict how the harness reports each failure.',
   files: [f('tools_impl.py (run_tool and agent_loop)', cut(tools, 'def tool_defs', undefined)), cmdf('tools')],
   hood: 'Scenario A: two tool_use blocks arrived in one assistant turn, both ran, and their two tool_result blocks went back in a single user message with matching ids, then the model ended with end_turn after two turns. Scenario B: invoice_id "1042" came back as an is_error result quoting the schema pattern, the unknown tool lookup_invoice came back with the list of real tools, and the third call succeeded (four turns). Scenario C: the model asked for another call every turn and the harness stopped it at four, leaving four scripted replies unused.',
   run: { cmd: run('tools') } },
 { title: 'Evaluate two prompt versions on a golden set',
   what: 'Score two prompt variants on twelve golden tickets using their recorded outputs, then ask whether the improvement is real: per-class recall, a 95% interval on each accuracy, a paired comparison on the tickets that changed and what the interval would look like with 120 tickets. The variant outputs are scripted for the lab; the statistics are computed by the code.',
   files: [f('common.py (wilson and sign test)', cut(common, 'def wilson', 'def sha')), f('evalset.py', rd('evalset.py')), cmdf('evals')],
   hood: 'v1 scored 8 of 12 (66.7%, interval 39.1% to 86.2%) and v2 scored 11 of 12 (91.7%, interval 64.6% to 98.5%): the intervals overlap. v2 fixed three tickets v1 got wrong and broke none, so the exact sign test on the three changed tickets gives p = 0.250. The one remaining miss was the VAT-certificate ticket labelled billing instead of other. The same 91.7% on 120 tickets would give 85.3% to 95.4%, about a third as wide. Twelve tickets are enough to find problems, not to prove a win.',
   run: { cmd: run('evals') } },
 { title: 'Work out cost and the value of caching',
   what: 'Compute the monthly cost of one million triage calls for three illustrative model tiers with no caching, with a cached prefix (95% hit rate) and with caching plus a batch interface, then test how prompt order changes the cacheable prefix. The prices and discount multipliers are assumptions printed at the top of the script, not a quote; check your provider\'s current price list.',
   files: [cmdf('cost')],
   hood: 'On the middle tier the workload costs 10,350 USD a month uncached, 2,768 with the prefix cached (73% less) and 1,384 with batch on top (87% less); the same percentages hold on the other tiers because the discounts are multiplicative. Adding ten assumed 150-token examples raised the uncached input bill from 9,450 to 13,950 USD. Prompt order decided the cache: with instructions first the two consecutive requests shared about 164 of 180 estimated tokens, with the ticket first only about 16.',
   run: { cmd: run('cost') } },
 { title: 'Contain prompt injection with the harness, not the prompt',
   what: 'Script a model that obeys every injected instruction, then run four attacks (a refund hidden in the ticket, a refund hidden in a fetched page, a read of another customer\'s invoice, a call to a tool that does not exist) against four harness settings: none, a read-only allowlist, human approval and an allowlist plus an argument check. Predict which attacks each setting stops.',
   files: [cmdf('injection')],
   hood: 'With no defence both refund attacks executed. The read-only allowlist and the human-approval step each stopped both refunds. Attack C, reading another customer\'s invoice, is a legitimate read-only call with a wrong argument: it ran under the allowlist and under human approval (approval was only asked for destructive tools) and was stopped only by the argument check. The made-up tool was refused in every setting because it was never registered. The model replies are scripted worst cases, so this shows what the harness enforces, not how often a real model is fooled.',
   run: { cmd: run('injection') } },
 { title: 'Version prompts and gate releases on the evaluation set',
   what: 'Treat the prompt as a versioned file: hash it, diff it and gate each candidate against the current baseline on the golden set. Compare v2 (a sentence added about payment wording) with v1, then v3 (another sentence added) with v2, using recorded outputs. Predict whether an accuracy-only gate would catch v3.',
   files: [cmdf('registry')],
   hood: 'Each prompt version has a hash (v1 6cbd9eab, v2 ea15adbd, v3 c701ba2a) and a sentence-level diff shows exactly what v2 added. v2 passed its gate: 11 of 12 against 8 of 12 and no class lost a correct ticket. v3 also scored 11 of 12, so an accuracy-only gate would have passed it, but it fixed the "other" ticket and broke a billing one, and the per-class check failed it (billing recall 3 to 2 of 3).',
   run: { cmd: run('registry') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
