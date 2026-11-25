/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'when',short:'Tune, prompt or RAG',title:`When to fine-tune: prompting first, retrieval for facts, tuning for behaviour`,
 body:[
  `Fine-tuning changes the model's weights; prompting and retrieval change only what it is shown. Try them in that order. A clear prompt with a few examples fixes many format and tone problems. Retrieval (RAG) is the right tool when the model needs facts that change or that it never saw, because facts in weights go stale, are hard to cite and are hard to remove. Fine-tuning earns its cost when you need a consistent behaviour, format or style that prompting does not hold reliably, when a long prompt is paid for on every call, or when a smaller, cheaper model must match a larger one on a narrow task.`,
  `Decide with a baseline, not a hunch: build the evaluation set first, measure the best prompted and retrieval-augmented system, and tune only if a measured gap remains that is worth the cost of data, training, serving and retraining. The lab's task (uppercasing a word, or ROT13) is a clean behaviour change that a base model never produces on its own: it scored 0 of 300 on both before tuning.`],
 analogy:`Prompting is giving a new colleague written instructions; retrieval is giving them the manual to look things up; fine-tuning is sending them on a training course, which is slower, costs more and changes how they work from then on.`,
 codes:[
  {file:'Instead of: tuning because it sounds more serious',lang:'text',code:`"Our assistant gets the refund policy wrong, so let's fine-tune on the policy documents."`},
  {file:'Try: measure the gap first, then pick the tool',lang:'text',code:`1. golden set of 200 real questions
2. baseline: best prompt + retrieval        -> 78% grounded, 91% right format
3. gap is FORMAT (9%), not facts           -> a small tuned model for format, retrieval for facts`}],
 say:`I try prompting and retrieval against a golden set first, and fine-tune for behaviour and format gaps that remain, not for facts that change.`},

{id:'data',short:'Data, format',title:`Training data: quality over quantity, and the exact format of the serving prompt`,
 body:[
  `The model learns whatever the data shows, including its mistakes, so quality dominates. In the lab, replacing a share of answers with answers for other words cut held-out exact match from 81.7% with clean data to 71.3% at 10% noise, 37.0% at 30% and 15.7% at 50%. Examples should be deduplicated, consistent in style and checked by someone who knows the task; a few hundred excellent examples often beat thousands of scraped ones.`,
  `Format matters as much as content. Use the same template at training and serving time (the system, user and assistant markers the model expects), keep prompts in training realistic for production, and hold out a test set before any training. Check the data for personal information, licensing and benchmark contamination, because tuned models can repeat what they were trained on.`],
 analogy:`Training data is the curriculum: a few well-marked worked solutions teach better than a pile of unchecked answers, and the exam must be different from the practice questions.`,
 codes:[
  {file:'Instead of: raw, unchecked records in a different format from production',lang:'text',code:`{"text": "refund q ... answer: sure thing!!"}          (scraped, inconsistent, no template)`},
  {file:'Try: reviewed examples in the serving template, with a held-out split',lang:'text',code:`{"messages": [{"role": "system", "content": "..."}, {"role": "user", "content": "..."}, {"role": "assistant", "content": "..."}]}
split: train 90% / test 10%, split by customer or document, test set frozen before training`}],
 say:`I curate and review the data, use the production prompt template, hold out a test set first, and check for personal data, licences and contamination.`},

{id:'sft',short:'SFT mechanics',title:`Supervised fine-tuning: next-token loss on the answer, not the prompt`,
 body:[
  `Supervised fine-tuning continues the same next-token training as pretraining, on examples of the behaviour you want. Concatenate the examples, shift by one token to make targets, and decide which tokens count in the loss. The usual choice is to count only the assistant's tokens by masking the prompt, because the model does not need to learn to produce the user's side. In the lab the same data and steps reached 92.3% exact match on held-out words with the loss on answers only, and 82.3% when the loss covered every token.`,
  `Use a small learning rate, a short warm-up and gradient clipping, and watch both training loss and a held-out metric: training loss alone can look healthy while the model memorises. Stop at a few epochs; tuning is closer to adjusting than to training from scratch.`],
 analogy:`Like grading a student only on their answers: marking the exam question as well teaches them to copy the question.`,
 codes:[
  {file:'Instead of: the loss over every token',lang:'py',code:`loss = F.cross_entropy(logits.view(-1, V), targets.view(-1))      # prompt tokens are trained on too`},
  {file:'Try: mask the prompt, average over answer tokens',lang:'py',code:`ce = F.cross_entropy(logits.view(-1, V), targets.view(-1), reduction="none")
loss = (ce * mask.view(-1)).sum() / mask.sum()      # mask is 1 only on the assistant's tokens`}],
 say:`SFT is next-token loss on examples; I mask the prompt so only the answer is learned, use a small learning rate, and watch a held-out metric.`},

{id:'forgetting',short:'Full tune, forgetting',title:`Full fine-tuning and catastrophic forgetting`,
 body:[
  `Full fine-tuning updates every weight, so it can reshape the model completely, and it can also overwrite what it knew. In the lab the base model had a Shakespeare validation loss of 1.831 nats per character. After full fine-tuning on the new task it reached 92.3% exact match but the Shakespeare loss was 4.166, almost the 4.174 of uniform guessing: the model now wrote task-shaped text whatever it was asked. The tuned model, asked to continue from a newline, wrote lines like "SEN, STIL, TED".`,
  `Ways to limit forgetting: mix in a share of general data (replay), use a lower learning rate or fewer steps, freeze most of the model (parameter-efficient methods), or keep the adapter separate and route only task requests to it. Replay worked here (Shakespeare loss 1.870, close to the base 1.831) but, at 50% replay and the same 600 steps, exact match fell to 24.3%, so the trade-off is real: tune the mix and the step count together.`],
 analogy:`Like retraining a pianist as a drummer for a month: they become a good drummer, and the piano skills fade unless they keep playing both.`,
 codes:[
  {file:'Instead of: only the new data, at a high learning rate',lang:'py',code:`finetune(model, all_params, new_task_only, lr=1e-3)         # task learned, everything else lost`},
  {file:'Try: replay, a modest rate and a general-ability check',lang:'py',code:`finetune(model, all_params, new_task, lr=3e-4, replay=0.5)    # half of each batch is ordinary text
assert general_loss(model) <= general_loss(base) + budget`}],
 say:`Full fine-tuning can overwrite existing ability, so I measure general behaviour before and after, and use replay, lower rates or adapters to limit it.`},

{id:'lora',short:'LoRA',title:`LoRA: train a low-rank update and leave the base weights alone`,
 body:[
  `LoRA freezes a layer's weight matrix W and learns a small update, W' = W + (alpha / r) x B x A, where A has r rows, B has r columns and r is much smaller than the layer's size. Only A and B are trained and stored. B starts at zero, so the adapted model begins exactly equal to the base: the lab measured a maximum logit difference of 0.0 before training. After training, the adapter can be merged into W (the lab's merged logits differed by 3.2e-05, floating point noise) so inference costs nothing extra.`,
  `The saving is in trainable parameters, optimiser state and storage. With rank 16 on the query and value matrices the lab trained 40,960 parameters (19.3% of this tiny model, because it has a hidden size of only 64); on a large model the same idea trains well under 1% of the weights. The adapter file was 163,840 bytes against 847,108 for the base.`],
 analogy:`Like a sticky-note correction layered over a printed page: the original stays untouched, the notes are small, and you can peel them off or print them into a new edition.`,
 codes:[
  {file:'Instead of: updating the whole matrix',lang:'py',code:`W.requires_grad_(True)               # d_out x d_in parameters, plus two optimiser moments each`},
  {file:'Try: freeze W, train a rank-r update that starts at zero',lang:'py',code:`class LoRALinear(nn.Module):
    def __init__(self, base, r, alpha):
        self.A = nn.Parameter(kaiming(r, base.in_features)); self.B = nn.Parameter(torch.zeros(base.out_features, r)); self.scale = alpha / r
    def forward(self, x): return self.base(x) + (x @ self.A.t() @ self.B.t()) * self.scale`}],
 say:`LoRA freezes W and trains a low-rank B times A that starts at zero, so training begins from the base model and the result can be merged or swapped.`},

{id:'knobs',short:'Rank, alpha, targets',title:`LoRA settings: rank, targets and learning rate`,
 body:[
  `Rank sets the capacity of the update, targets decide which layers get one, and alpha / r scales it. In the lab (hidden size 64, 600 steps) rank 1 on the query and value matrices reached 0.0% exact match, rank 4 reached 24.3% and rank 16 reached 81.7%; rank 4 on all linear layers (27,648 trainable parameters) reached 83.3%, so more places can beat a higher rank in fewer places. Treat these as results for this tiny model, not rules: choose rank and targets by experiment on your own evaluation set.`,
  `LoRA usually needs a higher learning rate than full fine-tuning. With rank 16 the lab got 0.0% at 1e-4, 1.0% at 3e-4, 50.0% at 1e-3, 84.3% at 3e-3 and 83.0% at 1e-2, while full fine-tuning at 3e-5 reached only 0.3% and at 3e-4 reached 92.3%. Too low is as bad as too high: it leaves the task unlearned, and the loss curve hides the difference unless you also run the held-out metric. The PEFT library's LoraConfig (from its documentation; not run in this lab) shows what the common defaults are: r = 8, lora_alpha = 8, lora_dropout = 0.0, target_modules left to the model architecture unless you pass a list or "all-linear" (the QLoRA choice), and bias = "none". The adapter output is scaled by lora_alpha / r, so r = 8 with alpha = 8 gives a scale of 1; use_rslora = True changes the scale to lora_alpha / sqrt(r) so higher ranks stay stable, and use_dora = True splits each update into magnitude and direction at some extra cost. The default initialisation zeroes one factor so the adapter starts as a no-op.`],
 analogy:`Like tuning a knob on a mixing desk: too little and you hear nothing, too much and you distort, and the right setting depends on the instrument.`,
 codes:[
  {file:'Instead of: copying settings from a blog post for another model',lang:'py',code:`add_lora(model, r=1, targets="qv"); finetune(..., lr=1e-4)      # 0% exact match in the lab`},
  {file:'Try: a small grid on your own evaluation set',lang:'py',code:`for r, targets, lr in [(4, "all", 2e-3), (16, "qv", 2e-3), (16, "qv", 3e-3)]:
    em = evaluate(tune(r, targets, lr), heldout)           # pick by held-out exact match, then confirm on fresh data`}],
 say:`I treat rank, targets and learning rate as hyperparameters: a small grid on my own held-out set, remembering that LoRA usually wants a higher rate than full tuning.`},

{id:'qlora',short:'QLoRA, quantisation',title:`Quantisation and QLoRA: a 4-bit frozen base with a 16-bit adapter`,
 body:[
  `Quantisation stores weights in fewer bits. QLoRA freezes the base model in 4-bit form, dequantises blocks on the fly, and trains a LoRA adapter in higher precision on top. The original method uses a 4-bit NormalFloat format, double quantisation of the scales and paged optimiser states; the lab uses a simpler uniform 4-bit scheme with one fp16 scale per block of 64 weights. It shrank the linear weights from 786,432 bytes to 104,448 (7.5 times smaller) at a mean relative weight error of 11.8% (worst layer 14.6%), and the untuned model's Shakespeare loss only moved from 1.831 to 1.863.`,
  `Training on the quantised base reached 77.0% exact match against 81.7% on the fp32 base with identical trainable parameters, a real but modest cost. Two cautions: quantising after you merge an adapter (no adapter-aware training) dropped exact match to 37.0% in the lab, and the quantisation error you tune against must match what you serve.`],
 analogy:`Like working from a compressed photocopy of the textbook with your own margin notes: the notes (adapter) stay sharp, and the copy is cheap to carry, but a bad copy can smear small details.`,
 codes:[
  {file:'Instead of: merge the adapter, then compress with no checks',lang:'py',code:`merge_lora(model); quantize_model(model)       # exact match fell from 81.7% to 37.0% in the lab`},
  {file:'Try: quantise the base first, tune on it, evaluate what you serve',lang:'py',code:`quantize_model(model)                       # frozen 4-bit base
params = add_lora(model, r=16, targets="qv"); finetune(model, params, ...)
evaluate(model, heldout)                    # the model you measure is the model you deploy`}],
 say:`QLoRA tunes a 16-bit adapter over a frozen 4-bit base to cut memory; I evaluate the exact quantised model I will serve and do not quantise after merging unchecked.`},

{id:'memory',short:'Memory math',title:`Memory math: weights, gradients and optimiser state`,
 body:[
  `Training memory is dominated by four things per trainable parameter: the weights, the gradients, and Adam's two moment estimates (often with an fp32 master copy under mixed precision), plus activations that grow with batch size and sequence length. For the toy model that is 16 bytes per parameter in fp32 (847,108 bytes of weights, the same for gradients and 1,694,216 for Adam), 3,388,432 bytes in all; LoRA at rank 16 on the query and value matrices needed 1,502,468 bytes, 44% of that.`,
  `At scale the gap is the point. For an assumed 7-billion-parameter model (32 layers, hidden size 4096, MLP size 11008) full fine-tuning in mixed precision needs about 112 GB before activations (14 + 14 + 56 + 28); LoRA at rank 16 on all linear layers trains about 40 million parameters and needs about 14.6 GB; a 4-bit base brings that to about 4.4 GB. Treat these as planning arithmetic for an assumed architecture; activations, sequence length and framework overhead come on top.`],
 analogy:`Like moving house: the furniture (weights) is only part of the load; the packing boxes (gradients) and the inventory lists (optimiser state) can be several times heavier.`,
 codes:[
  {file:'Instead of: assuming it fits because the weights fit',lang:'text',code:`7B parameters in 16-bit = 14 GB   -> "a 24 GB card is plenty"`},
  {file:'Try: count weights, gradients, optimiser state and activations',lang:'py',code:`full  = (2 + 2 + 8 + 4) * N            # weights, grads, Adam moments, fp32 master copy (bytes)
lora  = 2 * N + (2 + 2 + 8 + 4) * L     # frozen base + state for only L trainable parameters`}],
 say:`I budget training memory as weights plus gradients plus optimiser state plus activations, which is why LoRA and a 4-bit base fit where full tuning does not.`},

{id:'data-size',short:'Size, overfitting',title:`How much data, and the difference between memorising and learning`,
 body:[
  `Training accuracy says whether the model fits the examples; held-out accuracy says whether it learned the task. In the lab with 25 examples the model got 84.0% on its training words and 0.0% on new ones; with 100 examples 95.0% against 1.0%; with 400, 89.0% against 54.0%; with 1,600, 84.3% against 81.7%. More data closed the gap, and 6,400 examples (79.0%) did not beat 1,600 within the same 600 steps, so the limit moved from data to capacity and training time.`,
  `Plan the data in stages: start small to find format and pipeline problems, then grow while a held-out metric still improves, and stop when it plateaus. Report intervals: the 400-example run's 54.0% had a 95% interval of 48.3% to 59.6%. Watch for the signature of overfitting: training metrics rising while held-out ones stall or fall.`],
 analogy:`Like a student who memorises the worked examples: perfect on the practice sheet, lost on the exam.`,
 codes:[
  {file:'Instead of: judging by the training examples',lang:'py',code:`exact_match(model, TRAIN_WORDS[:300])     # 95% with 100 examples, which says nothing about new words`},
  {file:'Try: always score held-out items, and watch the gap',lang:'py',code:`em_test = exact_match(model, TEST_WORDS); em_train = exact_match(model, TRAIN_WORDS[:300])
gap = em_train - em_test            # a large gap means memorising: add data or reduce steps`}],
 say:`I judge a tuned model on held-out items, watch the train-versus-test gap, and add data until the held-out metric plateaus.`},

{id:'stability',short:'Seeds, stability',title:`Seeds and stability: one run is an anecdote`,
 body:[
  `Fine-tuning results vary with the random seed (adapter initialisation, data order, dropout). With the same data and settings the lab's LoRA runs scored 81.7%, 73.0% and 73.0% exact match on 300 held-out words, a spread of nearly nine points, while full fine-tuning scored 92.3%, 92.0% and 90.0%. A single run could have reported either end. The pooled 95% interval for the three LoRA runs was 73.0% to 78.6%.`,
  `Run several seeds for any result you intend to act on, report the mean, the range and an interval, and compare methods on identical data splits. Keep every setting in a config you can reproduce, and expect that a better method on one seed may not be better on average.`],
 analogy:`Like a load test: one run is a data point, and quoting the best of three is cherry-picking.`,
 codes:[
  {file:'Instead of: reporting the first run that looked good',lang:'text',code:`"LoRA reaches 81.7% exact match."          (seed 0 of three)`},
  {file:'Try: several seeds, mean, range and interval',lang:'py',code:`runs = [tune(seed=s) for s in (0, 1, 2)]
print(mean(runs), min(runs), max(runs), wilson(sum(correct), total))`}],
 say:`I run several seeds and report the mean, range and an interval, because a single fine-tuning run can land anywhere in a wide band.`},

{id:'preference',short:'Preference tuning',title:`Beyond SFT: preference tuning, RLHF and reinforcement fine-tuning`,
 body:[
  `SFT teaches the model to imitate good answers. Preference methods teach it which of two answers is better. RLHF trains a reward model from human comparisons and then optimises the policy against it with reinforcement learning; DPO and related methods optimise directly on preference pairs without a separate reward model, which is simpler to run. Reinforcement fine-tuning against a programmatic grader (a unit test, a checker, a rubric) can improve tasks where correctness can be verified. These methods are common in how assistants are made; this lab does not run any of them, so treat this section as orientation.`,
  `They add their own risks: a model can learn to please the grader rather than do the task (reward hacking), preference data carries the raters' biases, and the length of answers often drifts upward. Everything that makes SFT trustworthy still applies, and more: held-out evaluation, regression checks and a way to see what the policy is actually optimising.`],
 analogy:`SFT is learning from model answers; preference tuning is learning from a teacher who says which of two drafts is better, and it can learn to flatter the teacher.`,
 codes:[
  {file:'Instead of: optimising a single score and trusting it',lang:'text',code:`reward = grader_score(answer)                 # the model learns what the grader likes, not necessarily what you want`},
  {file:'Try: guard the optimisation with held-out checks',lang:'text',code:`train on preference pairs, then evaluate on a separate suite:
  task success, answer length, refusal rate, safety probes, a sample read by humans`}],
 say:`Preference methods learn which answer is better rather than copying one; I would use them with held-out checks, because models can learn to please the grader.`},

{id:'distill',short:'Distillation, synthetic data',title:`Distillation and synthetic data: training a small model on a large one's outputs`,
 body:[
  `A common recipe is to use a large model to produce training examples (or grade them) and fine-tune a smaller model on them, so the small model handles a narrow task at lower cost and latency. It works best when the task is well defined and you can check the generated data. Generated data inherits the teacher's errors and style, can be repetitive, and may be restricted by the teacher's terms of use, so read the licence before you train on outputs.`,
  `Filter aggressively: verify with code or a grader where possible, remove duplicates, balance the cases, include hard and adversarial examples, and keep a human-written test set that no generated data touched. Measure the student against the teacher on that test set; the gap tells you whether the saving is worth it.`],
 analogy:`Like a senior engineer writing worked solutions for a junior to practise on: useful if you check the solutions, harmful if you copy their mistakes.`,
 codes:[
  {file:'Instead of: training on every generated example',lang:'py',code:`dataset = [teacher(p) for p in prompts]       # errors, duplicates and the teacher's habits all included`},
  {file:'Try: generate, verify, deduplicate, hold out human tests',lang:'py',code:`cands = [(p, teacher(p)) for p in prompts]
good = [c for c in cands if passes_checks(c) and not near_duplicate(c, seen)]
test = human_written_cases                       # never touched by the generator`}],
 say:`I distil with verified, deduplicated generated data, check the licence, and evaluate the student against the teacher on a human-written test set.`},

{id:'evaluation',short:'Evaluating tuned models',title:`Evaluating a tuned model: held-out task, regression and release gates`,
 body:[
  `A tuned model must be judged on three questions: did it learn the task (held-out data with an interval, across seeds), did it keep what it had (a general-behaviour suite, with the adapter on and off), and is it safe to ship (your normal safety and format checks)? Write the gate before you see the numbers. In the lab no candidate passed all three gates: full fine-tuning met the task gate (lower bound 89.4%, worst seed 90.0%) but its Shakespeare loss rose by 2.48 nats against a 0.30 budget, while the routed adapter kept general loss at 1.831 (+0.00) but its single-seed 81.7% had a lower bound of 76.9% against 80%, and the merged adapter averaged 75.9% across seeds.`,
  `That outcome is useful: it says where to invest (more adapter capacity or data) and it stops you from shipping on the headline. Do not relax a gate after seeing a failure unless you can justify the new level independently, and add every production failure to the test set.`],
 analogy:`Like a pre-release checklist where a green unit-test run on the new feature is not enough if the old features now fail.`,
 codes:[
  {file:'Instead of: shipping on the new-task score',lang:'py',code:`assert em_new_task >= 0.80            # 81.7% on one seed passes; forgetting and variance are invisible`},
  {file:'Try: three gates, written in advance',lang:'py',code:`assert wilson(correct, n)[0] >= 0.80                       # task, interval bound
assert general_loss(tuned) <= general_loss(base) + 0.30    # regression budget
assert all(em(s) >= 0.80 for s in seeds)                   # stability`}],
 say:`I gate a tuned model on held-out task performance with an interval, a general-behaviour regression budget and stability across seeds, written before the results.`},

{id:'serving',short:'Merge or swap',title:`Serving: merge the adapter, or keep adapters swappable on one base`,
 body:[
  `You can merge an adapter into the weights (no extra computation, one model per task) or keep the base loaded once and attach small adapters per request. The lab trained two adapters on one frozen base: the "up" adapter scored 81.7% on its task and 0.0% on the other, the "rot" adapter 36.3% on its own task and 0.0% on "up", and with the adapters switched off both tasks scored 0.0% and the Shakespeare loss was exactly the base's 1.831. Ten adapters took 1,638,400 bytes against 8,471,080 for ten full copies.`,
  `An adapter is tied to the exact base weights it was trained on: the same adapter on a different base with the same architecture scored 0.0% instead of 81.7%. Pin the base by hash in a registry, record the data version, code, seed and evaluation report with the adapter, keep the previous version deployable for rollback, and plan to retrain whenever the base changes.`],
 analogy:`Like plug-ins for one application: cheap to store and swap, but each is built against a specific version of the host and breaks when it changes.`,
 codes:[
  {file:'Instead of: loading an adapter onto whatever base is available',lang:'py',code:`model = load("base-latest"); load_adapter(model, "invoice-v3")     # base changed last week; quality changed silently`},
  {file:'Try: pin the base hash, route by task, keep rollback',lang:'py',code:`reg = {"adapter": "invoice-v3", "base_sha256": "a91c...", "eval": "report-2026-11.json", "prev": "invoice-v2"}
assert sha256(base_weights) == reg["base_sha256"]; route(task="invoice") -> adapter else base`}],
 say:`I serve adapters against a hash-pinned base with routing by task and a rollback, and I retrain and re-evaluate whenever the base model changes.`},

{id:'cost',short:'Cost, governance',title:`Cost and governance: when tuning pays back, and what you are responsible for`,
 body:[
  `Fine-tuning pays when the saving is recurring and large: in the lab's assumed example a tuned model no longer needing a 2,500-token prompt on 2,000,000 calls a month saved about 15,000 USD a month against about 400 USD per tuning run and 1,200 USD a month for extra serving, recovered in about a day; at 100,000 calls a month the net was minus 550 USD a month, so it never paid back. The assumed prices and volumes are yours to replace, and the retraining cadence belongs in the cost.`,
  `Governance goes with it. You are responsible for the licence and provenance of the training data, for personal data in it (models can repeat training text), for the terms of the base model and of any teacher model, and for the evaluation record that shows what you shipped. Keep an inventory of datasets, base models and adapters, and expect that some data may later need to be removed, which for a trained model means retraining.`],
 analogy:`Like buying a machine for a factory: it pays back only above a volume, it needs maintenance, and you need the paperwork for what goes into it.`,
 codes:[
  {file:'Instead of: starting from the technology',lang:'text',code:`"We should fine-tune something."`},
  {file:'Try: volume, saving, retraining and data rights',lang:'text',code:`saving = calls * tokens_saved * price_in
net = saving - extra_serving - retrains_per_year * run_cost / 12
data: licence checked, personal data removed, deletion path, owner named`}],
 say:`I compute volume-based payback including serving and retraining, and I treat data licences, personal data and the base model's terms as part of the project.`}
];
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Pretrain a small base model and show that it cannot follow the task`,
 what:`Train (or load from cache) a 211,777-parameter character-level GPT on TinyShakespeare for 1,500 steps, then define two tasks in a prompt format it has never seen: "up: word" must answer in capitals and "rot: word" with ROT13. Held-out test words are kept out of every training set. Predict the base model's exact-match score on each task before you run it.`,
 files:[{name:`common.py (pretraining, tasks and exact match)`,lang:`py`,code:`# ---- pretraining (cached) ----
CKPT = os.path.join(HERE, "ckpt", "base.pt")
def pretrain(steps=1500):
    torch.manual_seed(1337); m = new_model(); lr_max, lr_min, warm = 3e-3, 3e-4, 100
    opt = torch.optim.AdamW(m.parameters(), lr=lr_max, weight_decay=0.01); t0 = time.time()
    for it in range(steps + 1):
        lr = lr_max * (it + 1) / warm if it < warm else lr_min + 0.5 * (lr_max - lr_min) * (1 + math.cos(math.pi * (it - warm) / (steps - warm)))
        for g in opt.param_groups: g["lr"] = lr
        ix = torch.randint(len(TRAIN) - BLOCK, (BATCH,)); x = torch.stack([TRAIN[i:i + BLOCK] for i in ix]); y = torch.stack([TRAIN[i + 1:i + BLOCK + 1] for i in ix])
        _, loss = m(x, y); opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    torch.save(m.state_dict(), CKPT); return m, time.time() - t0
def load_base():
    m = new_model()
    if not os.path.exists(CKPT): pretrain()
    m.load_state_dict(torch.load(CKPT)); return m
...
# ---- the fine-tuning tasks: a prompt format the base model has never seen ----
WORDS = sorted(set(re.findall(r"\\b[a-z]{3,8}\\b", TEXT)))
_r = random.Random(0); _r.shuffle(WORDS)
TEST_WORDS, TRAIN_WORDS = WORDS[:300], WORDS[300:]
def rot13(w): return "".join(chr((ord(c) - 97 + 13) % 26 + 97) for c in w)
TASKS = {"up": (lambda w: w.upper()), "rot": rot13}
def prompt(task, w): return f"{task}: {w}\\n"
def answer(task, w): return TASKS[task](w) + "\\n"
def make_stream(task, words, seed=0, noise=0.0):
    """Concatenated examples and a mask that is 1 on answer characters (and the newline that ends them)."""
    r = random.Random(seed); ids, mask = [], []
    for w in words:
        a = answer(task, w)
        if noise and r.random() < noise:                 # label noise: a wrong answer for a random word of the same length
            w2 = r.choice([x for x in TRAIN_WORDS if len(x) == len(w)]); a = answer(task, w2)
        p = prompt(task, w); ids += enc(p + a); mask += [0] * len(p) + [1] * len(a)
    return torch.tensor(ids), torch.tensor(mask)`},
  {name:`cmds/base.py`,lang:`py`,code:`import time
from common import *
if not os.path.exists(CKPT):
    m, secs = pretrain(); print("pretrained the base model for 1500 steps in %.0f s and cached it" % secs)
m = load_base()
print("base model: %s parameters, character vocabulary %d, trained on TinyShakespeare (%s characters)" % (format(nparams(m), ","), V, format(len(TEXT), ",")))
v = shakes_val(m); print("validation loss on held-out Shakespeare windows: %.3f nats per character (uniform guessing would be %.3f)" % (v, math.log(V)))
print("task words: %d training words, %d held-out test words (never trained on)" % (len(TRAIN_WORDS), len(TEST_WORDS)))
print()
for task in ("up", "rot"):
    print("task '%s' example: %r -> %r" % (task, prompt(task, "sweet"), answer(task, "sweet")))
print()
for task in ("up", "rot"):
    ok, n = exact_match(m, task, TEST_WORDS); print("base model, task '%s', exact match on %d held-out words: %s" % (task, n, pct(ok, n)))
print("what the base model writes after the prompt 'up: sweet\\\\n': %r" % generate(m, prompt("up", "sweet"), 30))
save_results("base", {"val": v})`}],
 hood:`The base model reaches a validation loss of 1.831 nats per character on held-out Shakespeare (uniform guessing would be 4.174) after about 22 seconds of CPU training on the first run (the checkpoint is cached afterwards). The 8,035 training words and 300 held-out test words come from the same text. On both tasks the base model scores 0 of 300 exact matches, and after the prompt "up: sweet" it simply continues in Shakespeare style ("The the strue the world the st"). That zero is the baseline everything after this has to beat.`,
 run:{cmd:`$ python lab.py base
base model: 211,777 parameters, character vocabulary 65, trained on TinyShakespeare (1,115,394 characters)
validation loss on held-out Shakespeare windows: 1.831 nats per character (uniform guessing would be 4.174)
task words: 8035 training words, 300 held-out test words (never trained on)

task 'up' example: 'up: sweet\\n' -> 'SWEET\\n'
task 'rot' example: 'rot: sweet\\n' -> 'fjrrg\\n'

base model, task 'up', exact match on 300 held-out words: 0/300 = 0.0%
base model, task 'rot', exact match on 300 held-out words: 0/300 = 0.0%
what the base model writes after the prompt 'up: sweet\\n': 'The the strue the world the st'`}},

{title:`Fine-tune every weight, and mask the prompt`,
 what:`Fine-tune all parameters on 1,600 examples of the "up" task for 600 steps, in three variants: loss on the answer characters only, loss on every character, and answers only with half of each batch replaced by ordinary Shakespeare ("replay"). Measure exact match on the 300 held-out words and the Shakespeare validation loss. Predict which variant forgets least and which learns the task best.`,
 files:[{name:`common.py (finetune loop with a loss mask)`,lang:`py`,code:`def batch_from(stream, mask, g):
    ix = torch.randint(len(stream) - BLOCK - 1, (BATCH,), generator=g)
    x = torch.stack([stream[i:i + BLOCK] for i in ix]); y = torch.stack([stream[i + 1:i + BLOCK + 1] for i in ix]); mk = torch.stack([mask[i + 1:i + BLOCK + 1] for i in ix])
    return x, y, mk.float()
def finetune(m, params, stream, mask, steps=300, lr=3e-4, masked=True, seed=0, warm=20, replay=0.0):
    g = torch.Generator().manual_seed(seed); opt = torch.optim.AdamW([p for p in params], lr=lr, weight_decay=0.0); losses = []
    for it in range(steps):
        for gr in opt.param_groups: gr["lr"] = lr * min(1.0, (it + 1) / warm)
        x, y, mk = batch_from(stream, mask, g)
        if replay:                                   # replace part of the batch with ordinary Shakespeare windows (loss on every token)
            k = int(BATCH * replay); ix = torch.randint(len(TRAIN) - BLOCK - 1, (k,), generator=g)
            x[:k] = torch.stack([TRAIN[i:i + BLOCK] for i in ix]); y[:k] = torch.stack([TRAIN[i + 1:i + BLOCK + 1] for i in ix]); mk[:k] = 1.0
        logits, _ = m(x)
        ce = F.cross_entropy(logits.view(-1, V), y.view(-1), reduction="none"); w = mk.view(-1) if masked else torch.ones_like(ce)
        loss = (ce * w).sum() / w.sum(); opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(params, 1.0); opt.step(); losses.append(loss.item())
    return losses
@torch.no_grad()`},
  {name:`cmds/sft.py`,lang:`py`,code:`import time
from common import *
N, STEPS, LR = 1600, 600, 3e-4
words = TRAIN_WORDS[:N]; stream, mask = make_stream("up", words)
print("SFT data: %d examples of task 'up', %d characters, %.0f%% of them are answer characters (the rest are prompts)" % (N, len(stream), 100 * mask.float().mean()))
print("one training window of 64 characters, answer characters in capitals:")
g = torch.Generator().manual_seed(0); x, y, mk = batch_from(stream, mask, g)
print("  " + "".join(ITOS[int(c)] if not mk[0][i] else ITOS[int(c)].upper() for i, c in enumerate(y[0])).replace("\\n", "|"))
print()
base = load_base(); v0 = shakes_val(base)
print("%-38s %6s %10s %12s %10s %8s" % ("setup", "steps", "final loss", "exact match", "Shakes val", "seconds"))
res = {}
for label, masked, rep in (("full fine-tune, loss on answers only", True, 0.0), ("full fine-tune, loss on every token", False, 0.0), ("answers only + 50% Shakespeare replay", True, 0.5)):
    m = load_base(); t0 = time.time(); losses = finetune(m, list(m.parameters()), stream, mask, steps=STEPS, lr=LR, masked=masked, replay=rep)
    ok, n = exact_match(m, "up", TEST_WORDS); v = shakes_val(m)
    print("%-38s %6d %10.3f %12s %10.3f %8.0f" % (label, STEPS, sum(losses[-20:]) / 20, pct(ok, n), v, time.time() - t0)); res[label] = {"em": ok, "n": n, "val": v}
print("%-38s %6s %10s %12s %10.3f" % ("base model, no fine-tuning", "-", "-", "0/300 = 0.0%", v0))
print()
m = load_base(); finetune(m, list(m.parameters()), stream, mask, steps=STEPS, lr=LR)
print("after tuning (answers only, no replay), 'up: sweet\\\\n' ->", repr(generate(m, prompt("up", "sweet"), 6)), "| a word never seen in training, 'up: forsooth\\\\n' ->", repr(generate(m, prompt("up", "forsooth"), 9)))
print("the same tuned model asked for Shakespeare-style text from the start of a line: %r" % generate(m, "\\n", 40))
save_results("sft", res)`}],
 hood:`Loss on answers only reached 277 of 300 (92.3%); loss on every token reached 247 (82.3%), because it spends capacity learning to produce prompts. Both forgot the original task: Shakespeare loss rose from 1.831 to 4.166 and 3.855, close to uniform guessing (4.174). Replay kept the Shakespeare loss at 1.870 but cut exact match to 24.3% in the same 600 steps. After tuning, "up: forsooth", a word it had never seen, gave FORSOOTH, and asked to write from a newline the model produced task-shaped fragments ("SEN, STIL, TED").`,
 run:{cmd:`$ python lab.py sft
SFT data: 1600 examples of task 'up', 28850 characters, 39% of them are answer characters (the rest are prompts)
one training window of 64 characters, answer characters in capitals:
  ain|TRAIN|up: slily|SLILY|up: rises|RISES|up: key|KEY|up: hits|H

setup                                   steps final loss  exact match Shakes val  seconds
full fine-tune, loss on answers only      600      0.291 277/300 = 92.3%      4.166       11
full fine-tune, loss on every token       600      0.872 247/300 = 82.3%      3.855       11
answers only + 50% Shakespeare replay     600      1.462 73/300 = 24.3%      1.870       11
base model, no fine-tuning                  -          - 0/300 = 0.0%      1.831

after tuning (answers only, no replay), 'up: sweet\\n' -> 'SWEET\\n' | a word never seen in training, 'up: forsooth\\n' -> 'FORSOOTH\\n'
the same tuned model asked for Shakespeare-style text from the start of a line: 'SEN\\nSTIL\\nTED\\nTED\\nTED\\nTED\\nTED\\nTED\\nTED\\nTED'`}},

{title:`Write LoRA from scratch and check it starts at the base model`,
 what:`Implement a LoRA layer (frozen W plus (alpha/r) B A with B starting at zero), attach it to the query and value matrices or to all linear layers, and train four adapters. Check that the adapted model equals the base before training and that merging the adapter back into W gives the same outputs. Predict how exact match changes with rank.`,
 files:[{name:`common.py (LoRALinear, add_lora, merge_lora)`,lang:`py`,code:`class LoRALinear(nn.Module):
    def __init__(self, base, r, alpha):
        super().__init__(); self.base, self.r, self.scale = base, r, alpha / r
        self.A = nn.Parameter(torch.empty(r, base.in_features)); nn.init.kaiming_uniform_(self.A, a=math.sqrt(5))
        self.B = nn.Parameter(torch.zeros(base.out_features, r))
    def forward(self, x): return self.base(x) + (x @ self.A.t() @ self.B.t()) * self.scale
    def merged(self):
        lin = nn.Linear(self.base.in_features, self.base.out_features, bias=self.base.bias is not None)
        lin.weight.data = self.base.weight.data + self.scale * (self.B.data @ self.A.data)
        if self.base.bias is not None: lin.bias.data = self.base.bias.data.clone()
        return lin
TARGETS = {"qv": ("query", "value"), "all": ("query", "key", "value", "proj", "0", "2")}
def add_lora(m, r=4, alpha=None, targets="qv"):
    alpha = alpha or 2 * r; names = TARGETS[targets]
    for p in m.parameters(): p.requires_grad_(False)
    for parent in list(m.modules()):
        for cn, child in list(parent.named_children()):
            if isinstance(child, LINEARS) and cn in names and not isinstance(parent, LoRALinear) and not (cn in ("0", "2") and not isinstance(parent, nn.Sequential)):
                setattr(parent, cn, LoRALinear(child, r, alpha))
    return [p for p in m.parameters() if p.requires_grad]
def merge_lora(m):
    for parent in list(m.modules()):
        for cn, child in list(parent.named_children()):
            if isinstance(child, LoRALinear): setattr(parent, cn, child.merged())
    for p in m.parameters(): p.requires_grad_(True)
    return m`},
  {name:`cmds/lora.py`,lang:`py`,code:`import time
from common import *
N, STEPS, LR = 1600, 600, 2e-3
stream, mask = make_stream("up", TRAIN_WORDS[:N])
base = load_base(); total = nparams(base)
print("base model: %s parameters. LoRA freezes all of them and adds W + (alpha/r) * B @ A to chosen linear layers (A: r x in, B: out x r, B starts at zero)" % format(total, ","))
# 1. zero initialisation: the adapted model must equal the base model before training
m = load_base(); add_lora(m, r=4, targets="qv"); x = torch.stack([VAL[i:i + BLOCK] for i in range(0, 640, 64)])
with torch.no_grad(): d = (m(x)[0] - base(x)[0]).abs().max().item()
print("before training, max |logit difference| between the adapted model and the base model: %.1e (B is zero)" % d)
print()
print("%-22s %9s %8s %12s %10s %8s" % ("setup", "trainable", "of model", "exact match", "Shakes val", "seconds"))
res = {}
for label, r, tg, lr in (("LoRA r=1, q and v", 1, "qv", LR), ("LoRA r=4, q and v", 4, "qv", LR), ("LoRA r=16, q and v", 16, "qv", LR), ("LoRA r=4, all linear", 4, "all", LR)):
    torch.manual_seed(0); m = load_base(); params = add_lora(m, r=r, targets=tg); t0 = time.time()
    finetune(m, params, stream, mask, steps=STEPS, lr=lr); ok, n = exact_match(m, "up", TEST_WORDS)
    print("%-22s %9s %7.2f%% %12s %10.3f %8.0f" % (label, format(sum(p.numel() for p in params), ","), 100 * sum(p.numel() for p in params) / total, pct(ok, n), shakes_val(m), time.time() - t0))
    res[label] = {"em": ok, "n": n, "params": sum(p.numel() for p in params)}
f = load_results("sft")["full fine-tune, loss on answers only"]
print("%-22s %9s %8s %12s %10.3f" % ("full fine-tune (step 2)", format(total, ","), "100.00%", pct(f["em"], f["n"]), f["val"]))
# 2. merging: W' = W + (alpha/r) B A must give the same logits as the adapter
torch.manual_seed(0); m = load_base(); params = add_lora(m, r=4, targets="qv"); finetune(m, params, stream, mask, steps=STEPS, lr=LR)
with torch.no_grad(): before = m(x)[0].clone()
merge_lora(m)
with torch.no_grad(): diff = (m(x)[0] - before).abs().max().item()
print()
print("after merging the adapter into the weights: max |logit difference| %.1e, parameters back to %s, no extra layers at inference" % (diff, format(nparams(m), ",")))
ok, n = exact_match(m, "up", TEST_WORDS); print("merged model exact match: %s" % pct(ok, n))
save_results("lora", res)`}],
 hood:`Before training the maximum logit difference between the adapted and the base model is 0.0, because B is zero. Rank 1 on query and value (2,560 trainable parameters, 1.21%) reached 0 of 300; rank 4 (10,240, 4.84%) reached 73 (24.3%); rank 16 (40,960, 19.34%) reached 245 (81.7%); rank 4 on all linear layers (27,648, 13.06%) reached 250 (83.3%); full fine-tuning reached 92.3%. The percentages are large only because this model is tiny (hidden size 64). Merging the rank-4 adapter changed the logits by at most 3.2e-05, floating point noise, and kept its 24.3%.`,
 run:{cmd:`$ python lab.py lora
base model: 211,777 parameters. LoRA freezes all of them and adds W + (alpha/r) * B @ A to chosen linear layers (A: r x in, B: out x r, B starts at zero)
before training, max |logit difference| between the adapted model and the base model: 0.0e+00 (B is zero)

setup                  trainable of model  exact match Shakes val  seconds
LoRA r=1, q and v          2,560    1.21% 0/300 = 0.0%      4.578       12
LoRA r=4, q and v         10,240    4.84% 73/300 = 24.3%      4.714       11
LoRA r=16, q and v        40,960   19.34% 245/300 = 81.7%      4.057       11
LoRA r=4, all linear      27,648   13.06% 250/300 = 83.3%      4.278       14
full fine-tune (step 2)   211,777  100.00% 277/300 = 92.3%      4.166

after merging the adapter into the weights: max |logit difference| 3.2e-05, parameters back to 211,777, no extra layers at inference
merged model exact match: 73/300 = 24.3%`}},

{title:`Sweep the learning rate for full tuning and for LoRA`,
 what:`Run five learning rates for full fine-tuning and five for a rank-16 LoRA on the same 1,600 examples and 600 steps, and record exact match and the Shakespeare loss for each. Predict whether LoRA wants a higher or lower learning rate than full tuning.`,
 files:[{name:`cmds/lrate.py`,lang:`py`,code:`import time
from common import *
N, STEPS = 1600, 600
stream, mask = make_stream("up", TRAIN_WORDS[:N]); v0 = shakes_val(load_base()); res = {"full": {}, "lora": {}}
print("learning-rate sweep, %d examples, %d steps, base Shakespeare validation loss %.3f" % (N, STEPS, v0))
print()
print("full fine-tune         lr  final loss  exact match  Shakes val")
for lr in (3e-5, 1e-4, 3e-4, 1e-3, 3e-3):
    m = load_base(); l = finetune(m, list(m.parameters()), stream, mask, steps=STEPS, lr=lr); ok, n = exact_match(m, "up", TEST_WORDS); v = shakes_val(m)
    print("                  %8.0e  %10.3f  %11s  %10.3f" % (lr, sum(l[-20:]) / 20, pct(ok, n)[-6:] if False else "%.1f%%" % (100 * ok / n), v)); res["full"][str(lr)] = {"em": ok, "val": v}
print()
print("LoRA r=16, q and v     lr  final loss  exact match  Shakes val")
for lr in (1e-4, 3e-4, 1e-3, 3e-3, 1e-2):
    torch.manual_seed(0); m = load_base(); p = add_lora(m, r=16, targets="qv"); l = finetune(m, p, stream, mask, steps=STEPS, lr=lr); ok, n = exact_match(m, "up", TEST_WORDS); v = shakes_val(m)
    print("                  %8.0e  %10.3f  %11s  %10.3f" % (lr, sum(l[-20:]) / 20, "%.1f%%" % (100 * ok / n), v)); res["lora"][str(lr)] = {"em": ok, "val": v}
save_results("lrate", res)`}],
 hood:`Full fine-tuning gave 0.3% at 3e-5, 31.7% at 1e-4, 92.3% at 3e-4, 93.3% at 1e-3 and 90.3% at 3e-3, while the Shakespeare loss climbed from 3.25 to 6.39, far above the 4.174 of uniform guessing, so high rates did more damage than good. LoRA gave 0.0% at 1e-4, 1.0% at 3e-4, 50.0% at 1e-3, 84.3% at 3e-3 and 83.0% at 1e-2. LoRA needed a rate about ten times higher, and the final training loss alone (2.5 for the 0.0% run) would not have told you the task had not been learned.`,
 run:{cmd:`$ python lab.py lrate
learning-rate sweep, 1600 examples, 600 steps, base Shakespeare validation loss 1.831

full fine-tune         lr  final loss  exact match  Shakes val
                     3e-05       2.057         0.3%       3.253
                     1e-04       0.732        31.7%       3.689
                     3e-04       0.291        92.3%       4.166
                     1e-03       0.270        93.3%       5.830
                     3e-03       0.285        90.3%       6.387

LoRA r=16, q and v     lr  final loss  exact match  Shakes val
                     1e-04       2.497         0.0%       4.841
                     3e-04       1.762         1.0%       3.818
                     1e-03       0.624        50.0%       3.739
                     3e-03       0.410        84.3%       4.329
                     1e-02       0.401        83.0%       5.278`}},

{title:`Vary the amount and the quality of the data`,
 what:`Train a rank-16 LoRA on 25, 100, 400, 1,600 and 6,400 examples, scoring held-out words and training words separately, then add label noise (a share of answers replaced by another word's answer) to 1,600 examples. Predict how large the gap between training and held-out accuracy is for 100 examples.`,
 files:[{name:`cmds/data.py`,lang:`py`,code:`import time
from common import *
STEPS, LR = 600, 2e-3
def run(N, noise=0.0, seed=0):
    stream, mask = make_stream("up", TRAIN_WORDS[:N], noise=noise, seed=seed); torch.manual_seed(seed); m = load_base(); p = add_lora(m, r=16, targets="qv")
    l = finetune(m, p, stream, mask, steps=STEPS, lr=LR, seed=seed); ok, n = exact_match(m, "up", TEST_WORDS); okt, nt = exact_match(m, "up", TRAIN_WORDS[:min(N, 300)]); return ok, n, okt, nt, sum(l[-20:]) / 20
res = {"size": {}, "noise": {}}
print("LoRA r=16 on q and v, %d steps, lr %.0e. Test = 300 held-out words; train = up to 300 words that were in the training set" % (STEPS, LR))
print()
print("examples  final loss  exact match (test)  exact match (train words)")
for N in (25, 100, 400, 1600, 6400):
    ok, n, okt, nt, l = run(N); lo, hi = wilson(ok, n); print("%8d  %10.3f  %6.1f%% (%4.1f-%4.1f%%)  %6.1f%%" % (N, l, 100 * ok / n, 100 * lo, 100 * hi, 100 * okt / nt)); res["size"][str(N)] = {"em": ok, "train_em": okt / nt}
print()
print("1,600 examples, a share of answers replaced by the answer for a different word of the same length:")
print("label noise  final loss  exact match (test)")
for nz in (0.0, 0.1, 0.3, 0.5):
    ok, n, okt, nt, l = run(1600, noise=nz); print("%10.0f%%  %10.3f  %6.1f%%" % (100 * nz, l, 100 * ok / n)); res["noise"][str(nz)] = {"em": ok}
save_results("data", res)`}],
 hood:`With 25 examples the model got 84.0% of its training words right and 0.0% of new words; with 100 examples 95.0% against 1.0%; with 400, 54.0% (interval 48.3% to 59.6%) on new words; with 1,600, 81.7% (76.9% to 85.6%); with 6,400, 79.0%, no better, because the 600-step budget and the adapter capacity had become the limit. Label noise did more damage than the data shortage: 10% wrong answers gave 71.3%, 30% gave 37.0% and 50% gave 15.7%.`,
 run:{cmd:`$ python lab.py data
LoRA r=16 on q and v, 600 steps, lr 2e-03. Test = 300 held-out words; train = up to 300 words that were in the training set

examples  final loss  exact match (test)  exact match (train words)
      25       0.083     0.0% ( 0.0- 1.3%)    84.0%
     100       0.319     1.0% ( 0.3- 2.9%)    95.0%
     400       0.419    54.0% (48.3-59.6%)    89.0%
    1600       0.461    81.7% (76.9-85.6%)    84.3%
    6400       0.475    79.0% (74.0-83.2%)    83.0%

1,600 examples, a share of answers replaced by the answer for a different word of the same length:
label noise  final loss  exact match (test)
         0%       0.461    81.7%
        10%       0.772    71.3%
        30%       1.357    37.0%
        50%       1.754    15.7%`}},

{title:`Freeze a 4-bit base and train an adapter on top`,
 what:`Quantise every linear layer except the output head to 4 bits (blocks of 64 weights, one fp16 scale per block, uniform levels: a simplification of the NF4 format used by QLoRA), measure the weight error, memory and effect on the untuned model, then train the same rank-16 adapter on the 4-bit base and on the fp32 base. Predict the exact-match cost.`,
 files:[{name:`common.py (4-bit blocks and QuantLinear)`,lang:`py`,code:`def quantize4(w, block=64):
    flat = w.reshape(-1); pad = (-len(flat)) % block; fp = F.pad(flat, (0, pad)).view(-1, block)
    scale = (fp.abs().amax(1, keepdim=True) / 7).clamp_min(1e-12); q = torch.round(fp / scale).clamp(-8, 7).to(torch.int8)
    return q, scale.half(), w.shape, pad
def dequantize4(q, scale, shape, pad):
    flat = (q.float() * scale.float()).reshape(-1); flat = flat[:len(flat) - pad] if pad else flat
    return flat.view(shape)
class QuantLinear(nn.Module):
    def __init__(self, lin, block=64):
        super().__init__(); self.in_features, self.out_features = lin.in_features, lin.out_features
        self.q, self.scale, self.shape, self.pad = quantize4(lin.weight.data, block)
        self.bias = None if lin.bias is None else nn.Parameter(lin.bias.data.clone(), requires_grad=False)
        self.nbytes = self.q.numel() // 2 + self.scale.numel() * 2          # 4 bits per weight when packed, plus fp16 scales
    @property
    def weight(self): return dequantize4(self.q, self.scale, self.shape, self.pad)
    def forward(self, x): return F.linear(x, self.weight, self.bias)
def quantize_model(m, block=64):
    err, nb, fb = [], 0, 0
    for parent in list(m.modules()):
        for cn, child in list(parent.named_children()):
            if isinstance(child, nn.Linear) and cn != "head" and not isinstance(parent, LoRALinear):
                ql = QuantLinear(child, block); err.append(((ql.weight - child.weight.data).norm() / child.weight.data.norm()).item()); nb += ql.nbytes; fb += child.weight.numel() * 4
                setattr(parent, cn, ql)
    return err, nb, fb`},
  {name:`cmds/quant.py`,lang:`py`,code:`import time
from common import *
STEPS, LR, N = 600, 2e-3, 1600
stream, mask = make_stream("up", TRAIN_WORDS[:N])
base = load_base(); v0 = shakes_val(base)
q = load_base(); err, nb, fb = quantize_model(q)
print("4-bit blockwise quantisation of every linear layer except the output head (block of 64 weights, one fp16 scale per block; simplified uniform levels, not NF4)")
print("linear layers quantised: %d | relative weight error per layer: mean %.1f%%, worst %.1f%%" % (len(err), 100 * sum(err) / len(err), 100 * max(err)))
print("linear weight memory: %s bytes in fp32 -> %s bytes packed in 4 bits plus scales (%.1fx smaller)" % (format(fb, ","), format(nb, ","), fb / nb))
print("Shakespeare validation loss: base %.3f -> quantised %.3f" % (v0, shakes_val(q)))
print()
print("%-34s %12s %10s" % ("setup", "exact match", "Shakes val"))
res = {}
for label, quant in (("LoRA r=16 on the fp32 base", False), ("LoRA r=16 on the 4-bit base (QLoRA-style)", True)):
    torch.manual_seed(0); m = load_base()
    if quant: quantize_model(m)
    p = add_lora(m, r=16, targets="qv"); finetune(m, p, stream, mask, steps=STEPS, lr=LR); ok, n = exact_match(m, "up", TEST_WORDS)
    print("%-34s %12s %10.3f" % (label, "%.1f%%" % (100 * ok / n), shakes_val(m))); res[label] = {"em": ok, "n": n}
print("trainable parameters are identical in both (%s); only the frozen base differs" % format(sum(p.numel() for p in p), ","))
save_results("quant", res)`}],
 hood:`Sixty linear layers were quantised at a mean relative weight error of 11.8% (worst 14.6%), and the linear weights shrank from 786,432 bytes to 104,448 (7.5 times smaller). The untuned model's Shakespeare loss moved only from 1.831 to 1.863. The adapter trained on the 4-bit base reached 77.0% exact match against 81.7% on the fp32 base, with exactly the same 40,960 trainable parameters; the cost was about five points here.`,
 run:{cmd:`$ python lab.py quant
4-bit blockwise quantisation of every linear layer except the output head (block of 64 weights, one fp16 scale per block; simplified uniform levels, not NF4)
linear layers quantised: 60 | relative weight error per layer: mean 11.8%, worst 14.6%
linear weight memory: 786,432 bytes in fp32 -> 104,448 bytes packed in 4 bits plus scales (7.5x smaller)
Shakespeare validation loss: base 1.831 -> quantised 1.863

setup                               exact match Shakes val
LoRA r=16 on the fp32 base                81.7%      4.057
LoRA r=16 on the 4-bit base (QLoRA-style)        77.0%      4.379
trainable parameters are identical in both (40,960); only the frozen base differs`}},

{title:`Do the memory and break-even arithmetic`,
 what:`Count the bytes needed to train the toy model fully and with LoRA, then redo the arithmetic for an assumed 7-billion-parameter architecture (full tuning, LoRA at three ranks, QLoRA-style), and compute when replacing a long prompt with a tuned model pays back at two traffic levels. All sizes, prices and volumes in the second and third parts are assumptions printed at the top of the output.`,
 files:[{name:`cmds/memory.py`,lang:`py`,code:`from common import *
GB = 1e9
print("== measured on the toy model (fp32 everywhere, Adam) ==")
m = load_base(); N = nparams(m); base_b = 4 * N
print("full fine-tune : weights %s B + gradients %s B + Adam states %s B = %s B (16 bytes per parameter)" % (format(4 * N, ","), format(4 * N, ","), format(8 * N, ","), format(16 * N, ",")))
p = add_lora(load_base(), r=16, targets="qv"); L = sum(x.numel() for x in p)
print("LoRA r=16 q,v  : frozen weights %s B + trainable %s params x 16 B = %s B (%.0f%% of full fine-tune)" % (format(4 * N, ","), format(L, ","), format(4 * N + 16 * L, ","), 100 * (4 * N + 16 * L) / (16 * N)))
print()
print("== arithmetic for a 7-billion-parameter model, ASSUMED architecture (32 layers, hidden 4096, MLP 11008, 4 attention + 3 MLP matrices per layer) ==")
Np = 7e9; layers, h, ff = 32, 4096, 11008
def lora_params(r): return layers * (4 * r * (h + h) + 3 * r * (h + ff))
print("weights in 16-bit: %.0f GB | gradients in 16-bit: %.0f GB | Adam moments in 32-bit: %.0f GB | fp32 master copy: %.0f GB" % (2 * Np / GB, 2 * Np / GB, 8 * Np / GB, 4 * Np / GB))
print("full fine-tune, mixed precision: %.0f GB before activations" % ((2 + 2 + 8 + 4) * Np / GB))
for r in (8, 16, 64):
    L = lora_params(r); tot = 2 * Np + (2 + 2 + 8 + 4) * L
    print("LoRA r=%-2d on all linear layers: %5.1f M trainable (%.2f%% of the model); 16-bit base %.0f GB + adapter training state %.2f GB = %.1f GB" % (r, L / 1e6, 100 * L / Np, 2 * Np / GB, (2 + 2 + 8 + 4) * L / GB, tot / GB))
L = lora_params(16); q = 0.5 * Np + 2 * Np / 64
print("QLoRA-style r=16: 4-bit base %.1f GB (incl. fp16 block scales) + adapter state %.2f GB = %.1f GB before activations" % (q / GB, (2 + 2 + 8 + 4) * L / GB, (q + (2 + 2 + 8 + 4) * L) / GB))
print("activations and the optimizer's temporary buffers come on top and grow with batch size and sequence length; at long sequences they can dominate")
print()
print("== when does fine-tuning pay for itself? ASSUMED numbers, replace with yours ==")
calls = 2_000_000; saved = 2500; price_in = 3.0; train_cost = 400.0; extra_hosting = 1200.0; retrain_per_year = 3
saving = calls * saved * price_in / 1e6
print("a long prompt of %d tokens that the tuned model no longer needs: %s calls a month x %d tokens x %.1f USD per million = %.0f USD a month saved" % (saved, format(calls, ","), saved, price_in, saving))
print("one-off tuning run %.0f USD, extra serving cost %.0f USD a month, %d retrains a year (new base model or data)" % (train_cost, extra_hosting, retrain_per_year))
net = saving - extra_hosting - retrain_per_year * train_cost / 12
print("net saving per month %.0f USD; the one-off tuning cost is recovered in about %.0f days" % (net, 30 * train_cost / net if net > 0 else float("inf")))
low = 100_000; s2 = low * saved * price_in / 1e6 - extra_hosting - retrain_per_year * train_cost / 12
print("at %s calls a month instead, the net is %.0f USD a month (%s)" % (format(low, ","), s2, "never pays back" if s2 <= 0 else "pays back"))`}],
 hood:`On the toy model full fine-tuning needs 16 bytes per parameter, 3,388,432 bytes in all, while LoRA at rank 16 needs 1,502,468 (44%). For the assumed 7B model full mixed-precision tuning needs 112 GB before activations; LoRA at rank 16 on all linear layers trains 40.0 million parameters (0.57%) and needs 14.6 GB; a 4-bit base brings it to about 4.4 GB. In the cost example 2,000,000 calls a month saves 15,000 USD against 1,200 USD extra serving and three 400 USD retrains a year, so it pays back in about a day; at 100,000 calls a month the net is minus 550 USD and it never does.`,
 run:{cmd:`$ python lab.py memory
== measured on the toy model (fp32 everywhere, Adam) ==
full fine-tune : weights 847,108 B + gradients 847,108 B + Adam states 1,694,216 B = 3,388,432 B (16 bytes per parameter)
LoRA r=16 q,v  : frozen weights 847,108 B + trainable 40,960 params x 16 B = 1,502,468 B (44% of full fine-tune)

== arithmetic for a 7-billion-parameter model, ASSUMED architecture (32 layers, hidden 4096, MLP 11008, 4 attention + 3 MLP matrices per layer) ==
weights in 16-bit: 14 GB | gradients in 16-bit: 14 GB | Adam moments in 32-bit: 56 GB | fp32 master copy: 28 GB
full fine-tune, mixed precision: 112 GB before activations
LoRA r=8  on all linear layers:  20.0 M trainable (0.29% of the model); 16-bit base 14 GB + adapter training state 0.32 GB = 14.3 GB
LoRA r=16 on all linear layers:  40.0 M trainable (0.57% of the model); 16-bit base 14 GB + adapter training state 0.64 GB = 14.6 GB
LoRA r=64 on all linear layers: 159.9 M trainable (2.28% of the model); 16-bit base 14 GB + adapter training state 2.56 GB = 16.6 GB
QLoRA-style r=16: 4-bit base 3.7 GB (incl. fp16 block scales) + adapter state 0.64 GB = 4.4 GB before activations
activations and the optimizer's temporary buffers come on top and grow with batch size and sequence length; at long sequences they can dominate

== when does fine-tuning pay for itself? ASSUMED numbers, replace with yours ==
a long prompt of 2500 tokens that the tuned model no longer needs: 2,000,000 calls a month x 2500 tokens x 3.0 USD per million = 15000 USD a month saved
one-off tuning run 400 USD, extra serving cost 1200 USD a month, 3 retrains a year (new base model or data)
net saving per month 13700 USD; the one-off tuning cost is recovered in about 1 days
at 100,000 calls a month instead, the net is -550 USD a month (never pays back)`}},

{title:`Repeat with several seeds and report an interval`,
 what:`Run the same rank-16 LoRA and the same full fine-tune with three seeds each, scoring held-out words and training words, and pool the runs. Predict how far apart the best and worst LoRA seeds will be.`,
 files:[{name:`cmds/seeds.py`,lang:`py`,code:`import time
from common import *
N, STEPS = 1600, 600
stream, mask = make_stream("up", TRAIN_WORDS[:N]); res = {"lora": [], "full": []}
print("%d examples, %d steps. Same data; only the seed (adapter initialisation and batch order) changes" % (N, STEPS))
print()
print("setup                seed  exact match (test)  exact match (train words)  Shakes val")
for name, mk_ in (("LoRA r=16, q and v", "lora"), ("full fine-tune", "full")):
    for seed in (0, 1, 2):
        torch.manual_seed(seed); m = load_base()
        if mk_ == "lora": p = add_lora(m, r=16, targets="qv"); lr = 2e-3
        else: p = list(m.parameters()); lr = 3e-4
        finetune(m, p, stream, mask, steps=STEPS, lr=lr, seed=seed); ok, n = exact_match(m, "up", TEST_WORDS); okt, nt = exact_match(m, "up", TRAIN_WORDS[:300]); v = shakes_val(m)
        print("%-20s %4d  %18s  %24s  %10.3f" % (name, seed, "%.1f%%" % (100 * ok / n), "%.1f%%" % (100 * okt / nt), v)); res[mk_].append({"em": ok, "n": n, "train_em": okt, "val": v})
for mk_, name in (("lora", "LoRA r=16"), ("full", "full fine-tune")):
    e = [r["em"] for r in res[mk_]]; k = sum(e); n = 3 * res[mk_][0]["n"]; lo, hi = wilson(k, n)
    print("%-16s mean exact match %.1f%% (range %.1f%% to %.1f%% across seeds); pooled 95%% interval %.1f%% to %.1f%%" % (name, 100 * k / n, 100 * min(e) / 300, 100 * max(e) / 300, 100 * lo, 100 * hi))
save_results("seeds", res)`}],
 hood:`LoRA scored 81.7%, 73.0% and 73.0% on the held-out words, a spread of 8.7 points from nothing but the seed, with a pooled 95% interval of 73.0% to 78.6% and a mean of 75.9%. Full fine-tuning scored 92.3%, 92.0% and 90.0% (mean 91.4%, interval 89.4% to 93.1%). Reporting the first LoRA run would have said 81.7%; the three-seed mean says 75.9%. Shakespeare loss after tuning stayed between 3.93 and 4.32 for every run.`,
 run:{cmd:`$ python lab.py seeds
1600 examples, 600 steps. Same data; only the seed (adapter initialisation and batch order) changes

setup                seed  exact match (test)  exact match (train words)  Shakes val
LoRA r=16, q and v      0               81.7%                     84.3%       4.057
LoRA r=16, q and v      1               73.0%                     83.3%       4.107
LoRA r=16, q and v      2               73.0%                     83.3%       3.927
full fine-tune          0               92.3%                     97.3%       4.166
full fine-tune          1               92.0%                     96.3%       4.271
full fine-tune          2               90.0%                     97.3%       4.315
LoRA r=16        mean exact match 75.9% (range 73.0% to 81.7% across seeds); pooled 95% interval 73.0% to 78.6%
full fine-tune   mean exact match 91.4% (range 90.0% to 92.3% across seeds); pooled 95% interval 89.4% to 93.1%`}},

{title:`Keep two adapters on one base and route by task`,
 what:`Train a rank-16 adapter for "up" and another for "rot" on the same frozen base, attach adapter slots to one model, load each adapter by name, and score every adapter on both tasks, then switch the adapters off and measure the original task. Predict the cross-task scores and the loss with adapters off.`,
 files:[{name:`cmds/adapters.py`,lang:`py`,code:`import time, io
from common import *
N, STEPS, LR = 1600, 600, 2e-3
def train_adapter(task):
    stream, mask = make_stream(task, TRAIN_WORDS[:N]); torch.manual_seed(0); m = load_base(); p = add_lora(m, r=16, targets="qv")
    finetune(m, p, stream, mask, steps=STEPS, lr=LR); return lora_state(m)
states = {t: train_adapter(t) for t in ("up", "rot")}
def nbytes(sd): return sum(v.numel() * 4 for v in sd.values())
base_bytes = 4 * nparams(load_base())
print("two adapters trained on the same frozen base (tasks 'up' and 'rot' = ROT13)")
for t, sd in states.items(): print("  adapter '%s': %s tensors, %s bytes (%.0f%% of the %s-byte base)" % (t, len(sd), format(nbytes(sd), ","), 100 * nbytes(sd) / base_bytes, format(base_bytes, ",")))
print()
m = load_base(); add_lora(m, r=16, targets="qv")             # one base in memory, adapter slots attached
def use(task):
    m.load_state_dict(states[task], strict=False)
def off():
    for mod in m.modules():
        if isinstance(mod, LoRALinear): mod.scale = 0.0
def on():
    for mod in m.modules():
        if isinstance(mod, LoRALinear): mod.scale = 2.0
print("exact match on 300 held-out words, one shared base, adapter chosen per request:")
print("%-22s %10s %10s" % ("adapter loaded", "task up", "task rot"))
res = {}
for t in ("up", "rot"):
    use(t); on(); a = exact_match(m, "up", TEST_WORDS); b = exact_match(m, "rot", TEST_WORDS); print("%-22s %9.1f%% %9.1f%%" % ("'%s' adapter" % t, 100 * a[0] / a[1], 100 * b[0] / b[1])); res[t] = {"up": a[0], "rot": b[0]}
off(); a = exact_match(m, "up", TEST_WORDS); b = exact_match(m, "rot", TEST_WORDS); v = shakes_val(m); on()
print("%-22s %9.1f%% %9.1f%%   (scale 0: adapters switched off)" % ("none", 100 * a[0] / a[1], 100 * b[0] / b[1]))
print()
print("Shakespeare validation loss with the adapters switched off: %.3f (base model %.3f): general traffic is untouched" % (v, shakes_val(load_base())))
use("up"); on(); von = shakes_val(m); print("with the 'up' adapter on: %.3f" % von)
print("storage for 10 tasks: %s bytes as adapters vs %s bytes as ten full copies of the model" % (format(10 * nbytes(states["up"]), ","), format(10 * base_bytes, ",")))
save_results("adapters", {"em": res, "val_off": v, "val_on": von})`}],
 hood:`Each adapter file is 163,840 bytes, 19% of the 847,108-byte base. The "up" adapter scored 81.7% on "up" and 0.0% on "rot"; the "rot" adapter scored 36.3% on "rot" and 0.0% on "up" (a harder mapping that needs more training or capacity). With the adapters off both tasks scored 0.0% and the Shakespeare loss was exactly the base model's 1.831, while with the "up" adapter on it was 4.057. Ten adapters would need 1,638,400 bytes against 8,471,080 for ten full copies.`,
 run:{cmd:`$ python lab.py adapters
two adapters trained on the same frozen base (tasks 'up' and 'rot' = ROT13)
  adapter 'up': 64 tensors, 163,840 bytes (19% of the 847,108-byte base)
  adapter 'rot': 64 tensors, 163,840 bytes (19% of the 847,108-byte base)

exact match on 300 held-out words, one shared base, adapter chosen per request:
adapter loaded            task up   task rot
'up' adapter                81.7%       0.0%
'rot' adapter                0.0%      36.3%
none                         0.0%       0.0%   (scale 0: adapters switched off)

Shakespeare validation loss with the adapters switched off: 1.831 (base model 1.831): general traffic is untouched
with the 'up' adapter on: 4.057
storage for 10 tasks: 1,638,400 bytes as adapters vs 8,471,080 bytes as ten full copies of the model`}},

{title:`Apply release gates to the tuned model`,
 what:`Write three gates before looking at the results (a lower interval bound on held-out exact match, a budget for how much general loss may rise, and every seed above a floor) and apply them to the merged LoRA, the full fine-tune and the routed adapter, using the numbers measured in the earlier steps.`,
 files:[{name:`cmds/gate.py`,lang:`py`,code:`from common import *
sft = load_results("sft"); seeds = load_results("seeds"); ad = load_results("adapters"); base = load_results("base")["val"]
print("release gates for a tuned model, written before the numbers (all thresholds are choices for this lab):")
print("  G1 task: lower 95% bound of exact match on held-out words >= 80%")
print("  G2 general: Shakespeare validation loss may rise by at most 0.30 nats over the base (%.3f)" % base)
print("  G3 stability: every seed must reach exact match >= 80%")
print()
cands = []
pool = lambda rs: (sum(r["em"] for r in rs), sum(r["n"] for r in rs))
for name, rs in (("LoRA r=16, merged into the base", seeds["lora"]), ("full fine-tune", seeds["full"])):
    k, n = pool(rs); lo, hi = wilson(k, n); worst = min(r["em"] / r["n"] for r in rs); val = max(r["val"] for r in rs)
    g1 = lo >= 0.80; g2 = val - base <= 0.30; g3 = worst >= 0.80
    print("%-34s pooled EM %.1f%% (lower bound %.1f%%) -> G1 %s | worst-case Shakes val %.3f (+%.2f) -> G2 %s | worst seed %.1f%% -> G3 %s" % (name, 100 * k / n, 100 * lo, "PASS" if g1 else "FAIL", val, val - base, "PASS" if g2 else "FAIL", 100 * worst, "PASS" if g3 else "FAIL"))
v = ad["val_off"]; r = ad["em"]["up"]; lo, hi = wilson(r["up"], 300)
print("%-34s EM %.1f%% (lower bound %.1f%%) -> G1 %s | general route val %.3f (+%.2f) -> G2 %s | single seed, no G3 evidence" % ("LoRA r=16 as a swappable adapter", 100 * r["up"] / 300, 100 * lo, "PASS" if lo >= 0.80 else "FAIL", v, v - base, "PASS" if v - base <= 0.30 else "FAIL"))
print()
print("reading: no candidate passes every gate. The full fine-tune meets the task gates but forgets the original text (G2). The adapter protects general traffic when it is routed per task, but its task score is not yet high enough (G1) and three seeds averaged 75.9% for the merged variant. The next step is more capacity or data for the adapter (for example all linear layers, which reached 83.3% at rank 4), then a rerun of the gates, not relaxing them")`}],
 hood:`No candidate passed every gate. The full fine-tune passed the task gate (pooled 91.4%, lower bound 89.4%) and the stability gate (worst seed 90.0%) but failed the general-loss budget: Shakespeare loss rose by 2.48 nats against a 0.30 allowance. The merged LoRA failed all three (lower bound 73.0%, +2.28 nats, worst seed 73.0%). The routed adapter kept general loss at exactly the base value (+0.00) but its single-seed 81.7% had a lower bound of 76.9%, below 80%, and with one seed there is no stability evidence. The right response is more capacity or data, not looser gates.`,
 run:{cmd:`$ python lab.py gate
release gates for a tuned model, written before the numbers (all thresholds are choices for this lab):
  G1 task: lower 95% bound of exact match on held-out words >= 80%
  G2 general: Shakespeare validation loss may rise by at most 0.30 nats over the base (1.831)
  G3 stability: every seed must reach exact match >= 80%

LoRA r=16, merged into the base    pooled EM 75.9% (lower bound 73.0%) -> G1 FAIL | worst-case Shakes val 4.107 (+2.28) -> G2 FAIL | worst seed 73.0% -> G3 FAIL
full fine-tune                     pooled EM 91.4% (lower bound 89.4%) -> G1 PASS | worst-case Shakes val 4.315 (+2.48) -> G2 FAIL | worst seed 90.0% -> G3 PASS
LoRA r=16 as a swappable adapter   EM 81.7% (lower bound 76.9%) -> G1 FAIL | general route val 1.831 (+0.00) -> G2 PASS | single seed, no G3 evidence

reading: no candidate passes every gate. The full fine-tune meets the task gates but forgets the original text (G2). The adapter protects general traffic when it is routed per task, but its task score is not yet high enough (G1) and three seeds averaged 75.9% for the merged variant. The next step is more capacity or data for the adapter (for example all linear layers, which reached 83.3% at rank 4), then a rerun of the gates, not relaxing them`}}
];
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'finetune-q-01',short:`Facts or behaviour`,q:`A support bot must quote this month's price list, which changes weekly. What is the right tool?`,
 opts:["Retrieval of the current price list, because facts that change belong outside the weights","Fine-tune on the price list each week, so that the model memorises the new numbers each time","Fine-tune once with a very large learning rate, so the prices stay fixed","A longer system prompt that tells the model to remember the prices it saw"],ans:0,
 exp:`Facts in weights go stale, are hard to cite and hard to remove. Retrieval gives current, citable facts; tuning is for behaviour and format gaps that remain after prompting and retrieval.`},
{id:'finetune-q-02',short:`When it pays`,q:`Which situation most justifies fine-tuning?`,
 opts:["The model sometimes gets a policy detail wrong, and the team has not yet measured how often it happens","Millions of calls a month each carry a 2,500-token prompt that a tuned model would not need","The team wants to look more advanced, and a vendor offers a tuning service","A one-off report is needed this afternoon from a handful of documents"],ans:1,
 exp:`Tuning pays when a saving is recurring and large and a baseline measurement shows a gap. In the lab's assumed example it paid back in about a day at 2,000,000 calls a month and never at 100,000.`},
{id:'finetune-q-03',short:`Data quality`,q:`You can have 300 reviewed examples or 30,000 scraped ones with inconsistent answers. What does the lab's noise experiment suggest?`,
 opts:["The larger set wins, as volume always beats the quality of single examples","Both are equal, since the model averages out any differences in the labels","Quality dominates: with 30% wrong answers exact match fell from 81.7% to 37.0%","The scraped set is better, because inconsistency makes the model more robust to noisy inputs later"],ans:2,
 exp:`Label noise cut held-out exact match to 71.3% at 10%, 37.0% at 30% and 15.7% at 50%. Review and deduplicate, and use a few hundred excellent examples before scaling up.`},
{id:'finetune-q-04',short:`Loss mask`,q:`Why is the loss usually computed only on the assistant's tokens?`,
 opts:["Prompt tokens cannot be processed by the model during training","The prompt is private, so it is not allowed to appear in the loss","Masking makes training faster, and the accuracy of the final model is exactly unchanged","The model should learn to produce answers, not prompts: 92.3% against 82.3% in the lab"],ans:3,
 exp:`Counting every token spends capacity on producing the user's side. Masking the prompt focused learning on the answers and gave 92.3% exact match against 82.3% on the same data and steps.`},
{id:'finetune-q-05',short:`Forgetting`,q:`After full fine-tuning the Shakespeare validation loss rose from 1.831 to 4.166, near uniform guessing. What happened?`,
 opts:["Catastrophic forgetting: the weights were reshaped for the task and lost general ability","The optimizer failed to start, so no learning took place at all during the whole tuning run","The model got larger, and a larger model always has a higher loss","The validation set changed, so the loss is not comparable to the earlier one"],ans:0,
 exp:`Updating every weight on a narrow task can overwrite what the model knew. The same run still got 92.3% on the new task, which is why you must measure general behaviour too.`},
{id:'finetune-q-06',short:`Replay trade-off`,q:`Mixing 50% ordinary text into each batch kept the Shakespeare loss at 1.870, but exact match fell to 24.3%. What is the lesson?`,
 opts:["Replay is useless, since it hurt the new task and so it should never be used in tuning again","Old ability and the new task compete for the same steps, so tune the mix and steps together","Replay solved forgetting completely, so the new task no longer matters","The 24.3% is a measurement error, since replay cannot affect the new task"],ans:1,
 exp:`With the same 600 steps, half of the batches no longer taught the task. Choose the replay share and the step count together, and check both the new task and general behaviour.`},
{id:'finetune-q-07',short:`Zero init`,q:`In LoRA, B starts at zero. Why?`,
 opts:["It saves memory, because zero tensors are not stored on the device during the training steps","It forces the rank to be one, which keeps the number of parameters low","The adapted model starts identical to the base, so training begins from a known good point","It prevents A from ever changing, so the update stays fixed in the beginning"],ans:2,
 exp:`With B = 0 the added term is zero, so the logits matched the base exactly (maximum difference 0.0). Training then learns only the change.`},
{id:'finetune-q-08',short:`Parameter count`,q:`A 4096 to 4096 linear layer gets a rank-8 LoRA adapter. How many trainable parameters does the adapter add?`,
 opts:["16,777,216, the same as the layer, since the adapter has the same shape","8, one for each rank, because a single scalar describes each component","131,072, because rank 8 doubles the 65,536 that a layer of that size needs","65,536: A is 8 x 4096 and B is 4096 x 8, so r x (in + out)"],ans:3,
 exp:`LoRA trains r x (in + out) = 8 x 8,192 = 65,536 parameters per layer, against 16.8 million for the layer itself (0.39%).`},
{id:'finetune-q-09',short:`Rank result`,q:`On the lab's tiny model, rank 1 reached 0.0% and rank 16 reached 81.7%. What should you take from it?`,
 opts:["Rank is a capacity setting to tune on your own held-out set, not a constant to copy","LoRA cannot learn new tasks, because rank 1 failed to learn anything","Rank 16 is always the right choice, for every model and every task","Rank only changes memory use, because accuracy does not depend on the rank at all in practice"],ans:0,
 exp:`This model has hidden size 64, so its ranks are not comparable with large-model recipes. Run a small grid and choose on held-out data; rank 4 on all linear layers (83.3%) also beat rank 4 on query and value only (24.3%).`},
{id:'finetune-q-10',short:`LoRA rate`,q:`A rank-16 LoRA at learning rate 1e-4 scored 0.0% and the same adapter at 3e-3 scored 84.3%. Why did the low rate fail?`,
 opts:["LoRA is broken at low rates, because the adapter is only ever trained with very large steps","LoRA usually needs a higher rate than full tuning, and the low rate left the task unlearned","The data was shuffled differently, and shuffling decided the 84-point gap","The base model was changed between the two runs by the optimiser"],ans:1,
 exp:`Only small A and B matrices are trained, so they usually need a larger step than a full fine-tune (best around 3e-4 to 1e-3 there). A low rate leaves the task unlearned, and training loss alone hides it unless you also score held-out data.`},
{id:'finetune-q-11',short:`Merging`,q:`What does merging a LoRA adapter into the base weights do?`,
 opts:["It deletes the base weights, so that only the adapter remains in memory afterwards for use","It retrains the adapter on the base, which doubles the training cost","It adds the update B x A (scaled) to W, so inference needs no extra computation","It quantises the adapter to 4 bits, so that it is smaller to store"],ans:2,
 exp:`W' = W + (alpha/r) B A. The lab's merged model matched the adapter's logits to 3.2e-05 and kept its accuracy. You lose the ability to swap the adapter off.`},
{id:'finetune-q-12',short:`QLoRA setup`,q:`In QLoRA-style training, what is stored in 4-bit form and what is trained?`,
 opts:["The adapter is quantised to 4 bits, and the base weights are then trained in full precision","Both are 4-bit, and the optimizer updates every parameter in the model","Neither is changed; QLoRA only compresses the training data on the disk","The base is frozen in 4-bit blocks, and a higher-precision LoRA adapter is trained"],ans:3,
 exp:`The frozen base is stored in 4 bits (7.5 times smaller linear weights in the lab) and dequantised on the fly, while the small adapter is trained in higher precision. The lab's version reached 77.0% against 81.7% on fp32.`},
{id:'finetune-q-13',short:`Optimizer state`,q:`Adam keeps two moment estimates per trainable parameter. Why does that matter for memory?`,
 opts:["It makes full tuning cost far more than the weights alone, and LoRA trains few parameters","It only matters during inference, when the moments are used to pick the next tokens to output","It reduces memory, since moments compress the gradients before they are stored","It has no effect, because the moments are recomputed every step from scratch"],ans:0,
 exp:`Full tuning needs weights, gradients and about 8 bytes of Adam state per parameter in fp32 (16 bytes in all in the lab); LoRA keeps that state only for its few trainable parameters.`},
{id:'finetune-q-14',short:`Quantise last`,q:`The lab merged an adapter into the weights and then quantised the model to 4 bits. Exact match fell from 81.7% to 37.0%. Why?`,
 opts:["Merging always destroys an adapter, whatever is done to the weights afterwards","Quantising after the merge adds error that the adapter never trained against","The test words were different, so the two scores cannot be compared","4-bit models cannot represent capital letters, so answers were wrong"],ans:1,
 exp:`Training on the quantised base (77.0%) lets the adapter compensate for the quantisation error; quantising afterwards adds new error with no such compensation. Evaluate the exact model you serve.`},
{id:'finetune-q-15',short:`Memorising`,q:`With 100 training examples the model got 95% on training words and 1% on new words. What is this?`,
 opts:["A healthy result, because training accuracy shows that the task was learned","A sign of a bug, since no model can score differently on two sets of words","Memorisation: too little data to generalise, so judge by held-out items","A low learning rate, because the model learned too slowly to generalise"],ans:2,
 exp:`More data closed the gap (84.3% against 81.7% at 1,600 examples). Always score held-out items and watch the train versus test gap.`},
{id:'finetune-q-16',short:`More data`,q:`Going from 1,600 to 6,400 examples did not improve the lab result (81.7% to 79.0%). What does it suggest?`,
 opts:["Data is always the bottleneck, so even more data will work","Larger data sets always lower accuracy, since the model gets confused","The extra data was copied from the test set, so that the scores on it went down overall","Another limit (capacity or steps) now binds, so more data of the same kind adds little"],ans:3,
 exp:`With the same adapter and 600 steps the limit had moved. Grow the data while the held-out metric improves, then change something else (rank, targets, steps).`},
{id:'finetune-q-17',short:`Seeds`,q:`Three LoRA runs with identical settings scored 81.7%, 73.0% and 73.0%. How should the result be reported?`,
 opts:["Mean 75.9% with the range and an interval, and compare methods on the same seeds","73.0%, the mode, as it appeared twice and is therefore typical","81.7%, the best run, because that shows what the method can do","Nothing, because results that vary between seeds cannot be reported in any honest way at all"],ans:0,
 exp:`A spread of nearly nine points came from the seed alone. Report the mean, range and an interval (pooled 73.0% to 78.6%), and run several seeds before deciding.`},
{id:'finetune-q-18',short:`Preference data`,q:`How does DPO-style preference tuning differ from SFT?`,
 opts:["It learns from single examples only, so it is the same as SFT","It learns from pairs of better and worse answers, with no separate reward model","It needs no data at all, as the model compares its own answers","It trains only the tokenizer, so that the vocabulary matches the preferences of the raters"],ans:1,
 exp:`SFT imitates a good answer; preference methods learn which of two answers is better. They bring risks such as reward hacking and length drift, so held-out checks matter even more.`},
{id:'finetune-q-19',short:`Failed gate`,q:`The full fine-tune passed the task gate (lower bound 89.4%) but its general loss rose by 2.48 nats against a 0.30 budget. What now?`,
 opts:["Ship it, because the task gate is the one that matters to the business","Raise the budget to 2.5 nats so that the candidate passes the gate","Do not ship as is: use an adapter route, replay or lower rates, then rerun the gates","Delete the general-loss gate, since it was written before anybody had seen the numbers"],ans:2,
 exp:`Gates are written in advance so that a failure triggers work, not a change of the bar. The routed adapter kept general loss at the base value but needs more task capacity, which is the next thing to improve.`},
{id:'finetune-q-20',short:`Adapter and base`,q:`An adapter that scored 81.7% on its own base scored 0.0% on a different base with the same architecture. What does this require?`,
 opts:["Using whichever base is newest, because adapters transfer to any base","Merging every adapter at once, because merged models ignore the base","Quantising the adapter, since 4-bit adapters are portable across all bases of that shape","Pinning the base by hash with the adapter, and retraining when the base changes"],ans:3,
 exp:`An adapter is a delta on specific weights. Record the base hash, data, code and evaluation report in a registry, keep a rollback and plan retraining for each new base.`},
{id:'finetune-q-21',short:`LoRA scaling`,q:`With default LoRA settings r = 8 and lora_alpha = 8, what is the scale applied to the adapter output?`,
 opts:["1, since the scale is lora_alpha divided by r", "8, since the scale equals the rank of the update", "64, since the scale is r multiplied by alpha", "0, because B starts at zero and stays there"],ans:0,
 exp:`Scale = lora_alpha / r = 1; with use_rslora it becomes lora_alpha / sqrt(r). B starts at zero, so the adapter begins as a no-op but still trains.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'finetune-d-01',title:`The same data and steps give a worse model`,
 symptom:`Variant A (loss on answers only):  277/300 exact match = 92.3%
Variant B (loss on every token):   247/300 exact match = 82.3%
Same 1,600 examples, same 600 steps, same learning rate.`,
 file:`train.py`,lang:`py`,code:`loss = F.cross_entropy(logits.view(-1, V), targets.view(-1))        # look here: the prompt tokens count too`,
 opts:["It learns to reproduce prompts as well as answers, which spends capacity and dilutes signal","The model dislikes long sequences, so every long prompt reduces the accuracy","The tokenizer drops the answers, which leaves the model nothing to learn from","The learning rate is automatically halved whenever the prompts are included in the loss term"],ans:0,
 exp:`Mask the prompt so the loss covers only the assistant's tokens (and the end marker). The lab's masked run reached 92.3%.`},
{id:'finetune-d-02',title:`The tuned model is great at the task and useless for everything else`,
 symptom:`task exact match: 92.3%
Shakespeare validation loss: base 1.831 -> tuned 4.166 (uniform guessing = 4.174)
Prompted from a newline, the tuned model writes: "SEN / STIL / TED / TED / TED ..."`,
 file:`tune.py`,lang:`py`,code:`finetune(model, list(model.parameters()), new_task_only, lr=3e-4)        # look here: all weights, only the new data`,
 opts:["The base model was corrupted on disk, so the loss reported is wrong","Tuning on the new task alone overwrote general ability: catastrophic forgetting","The validation loss is a printing error, as the tuned model is unchanged","The temperature setting is too low, so the generated text is repetitive and not usable"],ans:1,
 exp:`Updating every weight on narrow data can erase prior behaviour. Use replay data, lower rates, an adapter with task routing, and a general-behaviour regression gate.`},
{id:'finetune-d-03',title:`Training ran for ten minutes and nothing changed`,
 symptom:`LoRA r=1 on query and value, 2,560 trainable parameters
exact match: 0/300 = 0.0%   (rank 4: 24.3%, rank 16: 81.7%, rank 4 on all linear layers: 83.3%)
Training loss goes down slowly and never reaches the level of the other runs.`,
 file:`config.yaml`,lang:`yaml`,code:`lora: {r: 1, alpha: 2, targets: [q, v]}        # look here: copied from another model's recipe`,
 opts:["LoRA does not work on small models, so no rank would have helped","The loss curve is wrong, because 0% accuracy cannot occur while the loss is decreasing","The adapter has too little capacity for this change; raise the rank or add targets","The learning rate has to be lowered, so that rank 1 can converge in time"],ans:2,
 exp:`Rank and targets set the adapter's capacity. On this tiny model rank 16 (or rank 4 on all linear layers) worked. Choose them by a small grid on held-out data, not by copying a recipe.`},
{id:'finetune-d-04',title:`The LoRA run "converges" and scores zero`,
 symptom:`LoRA r=16, learning rate 1e-4, 600 steps: exact match 0.0%, final training loss 2.497
Same settings at 3e-3: exact match 84.3%, loss 0.410
Full fine-tuning at 1e-4 reached 31.7%.`,
 file:`config.yaml`,lang:`yaml`,code:`optimizer: {lr: 1.0e-4}        # look here: the rate that suited full tuning, used for the adapter`,
 opts:["The adapter is not attached to any layer, so that no gradient can ever reach its weights","The batch size is too small, since only large batches can train LoRA weights","The optimizer is the wrong type, because only SGD can train low-rank matrices","The learning rate is far too low for a LoRA adapter, which usually needs a higher one"],ans:3,
 exp:`LoRA trains small matrices that usually want a much larger rate than full fine-tuning (about 3e-3 here against 3e-4). Sweep it, and score held-out data rather than relying on the loss.`},
{id:'finetune-d-05',title:`Training accuracy is excellent and new inputs fail`,
 symptom:`100 training examples, rank-16 LoRA:
exact match on training words: 95.0%
exact match on 300 held-out words: 1.0%
With 1,600 examples the two numbers are 84.3% and 81.7%.`,
 file:`eval.py`,lang:`py`,code:`print(exact_match(model, TRAIN_WORDS[:300]))        # look here: scored on words it was trained on`,
 opts:["The model memorised the examples, and the check never scored unseen inputs until now","The held-out words are harder than the training words, so the gap is simply expected here","The adapter is too large, so its rank should be reduced to make it forget","The training words are shorter, so the model finds them easier to answer"],ans:0,
 exp:`A good score on training items says nothing about generalisation. Score held-out items every time, and add data until the gap closes.`},
{id:'finetune-d-06',title:`A third of the labels were wrong and nobody noticed`,
 symptom:`Clean data: 81.7% exact match
10% of answers belonging to another word: 71.3%
30%: 37.0%     50%: 15.7%
The final training loss rose from 0.461 to 1.357 at 30% noise.`,
 file:`data/build.py`,lang:`py`,code:`examples = merge(web_scrape, old_export)        # look here: no review, no consistency check, no deduplication`,
 opts:["The model has too many layers, so every extra layer amplifies the noise in the labels","The labels were wrong; review and deduplicate the data and measure its error rate","The test set is too small, so noise can never be measured with it","The learning rate is too high, which turns any noise into wrong answers"],ans:1,
 exp:`The model learns whatever the data shows. A raised training loss floor is a clue; sample and review the data before you tune anything else.`},
{id:'finetune-d-07',title:`The adapter stopped working after the base was updated`,
 symptom:`adapter invoice-v3 on the base it was trained on: 245/300 = 81.7%
same adapter, a different base with the same architecture: 0/300 = 0.0%
No error was raised when the adapter loaded.`,
 file:`serve.py`,lang:`py`,code:`model = load("base-latest"); load_adapter(model, "invoice-v3")        # look here: the base is not pinned`,
 opts:["The adapter file is corrupted, so it can no longer be read correctly by the loader code","The tokenizer was changed, which affects only the adapter and not the base","The adapter is a delta on specific weights, and the base it expects was not pinned","Adapters work only on the first request, so later requests always fail"],ans:2,
 exp:`Shapes match, so loading succeeds, but the delta means nothing on different weights. Pin the base by hash in the registry and retrain and re-evaluate for each new base.`},
{id:'finetune-d-08',title:`Quantising the tuned model after merging cost forty points`,
 symptom:`LoRA on the fp32 base: 81.7% exact match
LoRA trained on the 4-bit base (QLoRA-style): 77.0%
Adapter merged, then the whole model quantised to 4 bits: 37.0%`,
 file:`export.py`,lang:`py`,code:`merge_lora(model); quantize_model(model)        # look here: quantisation error the adapter never saw`,
 opts:["Quantised models cannot be fine-tuned at all, so every result above is nothing but a fluke","The merge step failed silently, and the weights were left unchanged","The test set contains characters that 4-bit weights cannot store","The adapter never trained against the quantisation error of the model that was served"],ans:3,
 exp:`Train the adapter on the same quantised base you will serve (77.0%), or evaluate the exported model and accept its cost. Always measure the artefact you ship.`},
{id:'finetune-d-09',title:`The method looked ten points better in the first experiment`,
 symptom:`Run 1: LoRA r=16 = 81.7% exact match  -> "LoRA works, ship it"
Reruns with seeds 1 and 2: 73.0% and 73.0%
Mean 75.9%, pooled 95% interval 73.0% to 78.6%`,
 file:`report.md`,lang:`text`,code:`LoRA r=16 reaches 81.7% exact match.        look here: one seed, no range, no interval`,
 opts:["A single seed hides a spread of nearly nine points; report mean, range and an interval","Seeds do not affect LoRA at all, so the difference must be down to a calculation error","The test set changed between runs, which explains the lower scores","The first run was invalid, and so all later runs should be discarded"],ans:0,
 exp:`Adapter initialisation and data order change the result. Run several seeds before comparing methods or setting a gate.`},
{id:'finetune-d-10',title:`The regression suite passed and general answers got worse`,
 symptom:`task tests with the 'up' adapter on: 81.7% exact match (all green)
Shakespeare validation loss: adapter off 1.831, adapter on 4.057
The suite never runs the original task with the adapter on.`,
 file:`tests/test_tuned.py`,lang:`py`,code:`def test_task(): assert exact_match(tuned, TEST_WORDS) >= 0.8        # look here: only the new behaviour is tested`,
 opts:["The tests are too strict, so some of them should simply be removed in order to be fair","The new task is tested, but nothing checks general behaviour with the adapter on","The adapter is switched off during the tests, so they measure the base only","The loss is a poor metric, so general behaviour cannot be measured at all"],ans:1,
 exp:`A tuned model must be checked on the old behaviour too, with the adapter on and off. Here routing requests so the adapter is used only for the task keeps general traffic on the base.`}
];
