// Builds data-2-steps.js from the lab code and its recorded output (src/labs/finetune).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'finetune');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'base|sft|lora|lrate|data|quant|memory|seeds|adapters|gate|debug';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const common = rd('common.py');
const steps = [
 { title: 'Pretrain a small base model and show that it cannot follow the task',
   what: 'Train (or load from cache) a 211,777-parameter character-level GPT on TinyShakespeare for 1,500 steps, then define two tasks in a prompt format it has never seen: "up: word" must answer in capitals and "rot: word" with ROT13. Held-out test words are kept out of every training set. Predict the base model\'s exact-match score on each task before you run it.',
   files: [f('common.py (pretraining, tasks and exact match)', cut(common, '# ---- pretraining (cached) ----', '# ---- fixed evaluation') + '\n...\n' + cut(common, '# ---- the fine-tuning tasks', 'def batch_from')), cmdf('base')],
   hood: 'The base model reaches a validation loss of 1.831 nats per character on held-out Shakespeare (uniform guessing would be 4.174) after about 22 seconds of CPU training on the first run (the checkpoint is cached afterwards). The 8,035 training words and 300 held-out test words come from the same text. On both tasks the base model scores 0 of 300 exact matches, and after the prompt "up: sweet" it simply continues in Shakespeare style ("The the strue the world the st"). That zero is the baseline everything after this has to beat.',
   run: { cmd: run('base') } },
 { title: 'Fine-tune every weight, and mask the prompt',
   what: 'Fine-tune all parameters on 1,600 examples of the "up" task for 600 steps, in three variants: loss on the answer characters only, loss on every character, and answers only with half of each batch replaced by ordinary Shakespeare ("replay"). Measure exact match on the 300 held-out words and the Shakespeare validation loss. Predict which variant forgets least and which learns the task best.',
   files: [f('common.py (finetune loop with a loss mask)', cut(common, 'def batch_from', 'def generate')), cmdf('sft')],
   hood: 'Loss on answers only reached 277 of 300 (92.3%); loss on every token reached 247 (82.3%), because it spends capacity learning to produce prompts. Both forgot the original task: Shakespeare loss rose from 1.831 to 4.166 and 3.855, close to uniform guessing (4.174). Replay kept the Shakespeare loss at 1.870 but cut exact match to 24.3% in the same 600 steps. After tuning, "up: forsooth", a word it had never seen, gave FORSOOTH, and asked to write from a newline the model produced task-shaped fragments ("SEN, STIL, TED").',
   run: { cmd: run('sft') } },
 { title: 'Write LoRA from scratch and check it starts at the base model',
   what: 'Implement a LoRA layer (frozen W plus (alpha/r) B A with B starting at zero), attach it to the query and value matrices or to all linear layers, and train four adapters. Check that the adapted model equals the base before training and that merging the adapter back into W gives the same outputs. Predict how exact match changes with rank.',
   files: [f('common.py (LoRALinear, add_lora, merge_lora)', cut(common, 'class LoRALinear', 'def lora_state')), cmdf('lora')],
   hood: 'Before training the maximum logit difference between the adapted and the base model is 0.0, because B is zero. Rank 1 on query and value (2,560 trainable parameters, 1.21%) reached 0 of 300; rank 4 (10,240, 4.84%) reached 73 (24.3%); rank 16 (40,960, 19.34%) reached 245 (81.7%); rank 4 on all linear layers (27,648, 13.06%) reached 250 (83.3%); full fine-tuning reached 92.3%. The percentages are large only because this model is tiny (hidden size 64). Merging the rank-4 adapter changed the logits by at most 3.2e-05, floating point noise, and kept its 24.3%.',
   run: { cmd: run('lora') } },
 { title: 'Sweep the learning rate for full tuning and for LoRA',
   what: 'Run five learning rates for full fine-tuning and five for a rank-16 LoRA on the same 1,600 examples and 600 steps, and record exact match and the Shakespeare loss for each. Predict whether LoRA wants a higher or lower learning rate than full tuning.',
   files: [cmdf('lrate')],
   hood: 'Full fine-tuning gave 0.3% at 3e-5, 31.7% at 1e-4, 92.3% at 3e-4, 93.3% at 1e-3 and 90.3% at 3e-3, while the Shakespeare loss climbed from 3.25 to 6.39, far above the 4.174 of uniform guessing, so high rates did more damage than good. LoRA gave 0.0% at 1e-4, 1.0% at 3e-4, 50.0% at 1e-3, 84.3% at 3e-3 and 83.0% at 1e-2. LoRA needed a rate about ten times higher, and the final training loss alone (2.5 for the 0.0% run) would not have told you the task had not been learned.',
   run: { cmd: run('lrate') } },
 { title: 'Vary the amount and the quality of the data',
   what: 'Train a rank-16 LoRA on 25, 100, 400, 1,600 and 6,400 examples, scoring held-out words and training words separately, then add label noise (a share of answers replaced by another word\'s answer) to 1,600 examples. Predict how large the gap between training and held-out accuracy is for 100 examples.',
   files: [cmdf('data')],
   hood: 'With 25 examples the model got 84.0% of its training words right and 0.0% of new words; with 100 examples 95.0% against 1.0%; with 400, 54.0% (interval 48.3% to 59.6%) on new words; with 1,600, 81.7% (76.9% to 85.6%); with 6,400, 79.0%, no better, because the 600-step budget and the adapter capacity had become the limit. Label noise did more damage than the data shortage: 10% wrong answers gave 71.3%, 30% gave 37.0% and 50% gave 15.7%.',
   run: { cmd: run('data') } },
 { title: 'Freeze a 4-bit base and train an adapter on top',
   what: 'Quantise every linear layer except the output head to 4 bits (blocks of 64 weights, one fp16 scale per block, uniform levels: a simplification of the NF4 format used by QLoRA), measure the weight error, memory and effect on the untuned model, then train the same rank-16 adapter on the 4-bit base and on the fp32 base. Predict the exact-match cost.',
   files: [f('common.py (4-bit blocks and QuantLinear)', cut(common, 'def quantize4', 'LINEARS =')), cmdf('quant')],
   hood: 'Sixty linear layers were quantised at a mean relative weight error of 11.8% (worst 14.6%), and the linear weights shrank from 786,432 bytes to 104,448 (7.5 times smaller). The untuned model\'s Shakespeare loss moved only from 1.831 to 1.863. The adapter trained on the 4-bit base reached 77.0% exact match against 81.7% on the fp32 base, with exactly the same 40,960 trainable parameters; the cost was about five points here.',
   run: { cmd: run('quant') } },
 { title: 'Do the memory and break-even arithmetic',
   what: 'Count the bytes needed to train the toy model fully and with LoRA, then redo the arithmetic for an assumed 7-billion-parameter architecture (full tuning, LoRA at three ranks, QLoRA-style), and compute when replacing a long prompt with a tuned model pays back at two traffic levels. All sizes, prices and volumes in the second and third parts are assumptions printed at the top of the output.',
   files: [cmdf('memory')],
   hood: 'On the toy model full fine-tuning needs 16 bytes per parameter, 3,388,432 bytes in all, while LoRA at rank 16 needs 1,502,468 (44%). For the assumed 7B model full mixed-precision tuning needs 112 GB before activations; LoRA at rank 16 on all linear layers trains 40.0 million parameters (0.57%) and needs 14.6 GB; a 4-bit base brings it to about 4.4 GB. In the cost example 2,000,000 calls a month saves 15,000 USD against 1,200 USD extra serving and three 400 USD retrains a year, so it pays back in about a day; at 100,000 calls a month the net is minus 550 USD and it never does.',
   run: { cmd: run('memory') } },
 { title: 'Repeat with several seeds and report an interval',
   what: 'Run the same rank-16 LoRA and the same full fine-tune with three seeds each, scoring held-out words and training words, and pool the runs. Predict how far apart the best and worst LoRA seeds will be.',
   files: [cmdf('seeds')],
   hood: 'LoRA scored 81.7%, 73.0% and 73.0% on the held-out words, a spread of 8.7 points from nothing but the seed, with a pooled 95% interval of 73.0% to 78.6% and a mean of 75.9%. Full fine-tuning scored 92.3%, 92.0% and 90.0% (mean 91.4%, interval 89.4% to 93.1%). Reporting the first LoRA run would have said 81.7%; the three-seed mean says 75.9%. Shakespeare loss after tuning stayed between 3.93 and 4.32 for every run.',
   run: { cmd: run('seeds') } },
 { title: 'Keep two adapters on one base and route by task',
   what: 'Train a rank-16 adapter for "up" and another for "rot" on the same frozen base, attach adapter slots to one model, load each adapter by name, and score every adapter on both tasks, then switch the adapters off and measure the original task. Predict the cross-task scores and the loss with adapters off.',
   files: [cmdf('adapters')],
   hood: 'Each adapter file is 163,840 bytes, 19% of the 847,108-byte base. The "up" adapter scored 81.7% on "up" and 0.0% on "rot"; the "rot" adapter scored 36.3% on "rot" and 0.0% on "up" (a harder mapping that needs more training or capacity). With the adapters off both tasks scored 0.0% and the Shakespeare loss was exactly the base model\'s 1.831, while with the "up" adapter on it was 4.057. Ten adapters would need 1,638,400 bytes against 8,471,080 for ten full copies.',
   run: { cmd: run('adapters') } },
 { title: 'Apply release gates to the tuned model',
   what: 'Write three gates before looking at the results (a lower interval bound on held-out exact match, a budget for how much general loss may rise, and every seed above a floor) and apply them to the merged LoRA, the full fine-tune and the routed adapter, using the numbers measured in the earlier steps.',
   files: [cmdf('gate')],
   hood: 'No candidate passed every gate. The full fine-tune passed the task gate (pooled 91.4%, lower bound 89.4%) and the stability gate (worst seed 90.0%) but failed the general-loss budget: Shakespeare loss rose by 2.48 nats against a 0.30 allowance. The merged LoRA failed all three (lower bound 73.0%, +2.28 nats, worst seed 73.0%). The routed adapter kept general loss at exactly the base value (+0.00) but its single-seed 81.7% had a lower bound of 76.9%, below 80%, and with one seed there is no stability evidence. The right response is more capacity or data, not looser gates.',
   run: { cmd: run('gate') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
