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
