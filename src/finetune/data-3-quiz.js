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
