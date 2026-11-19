/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'aipdlc-q-01',short:`SDLC vs AIPDLC`,q:`What is the main difference between a traditional SDLC and an AI product lifecycle?`,
 opts:["Quality is a distribution measured continuously, with production data feeding back","AI work needs a longer testing phase at the end of each release","AI teams skip requirements because the model simply learns what is needed over time","The tools differ, but the stages and their order stay the same"],ans:0,
 exp:`Outputs vary, so requirements become acceptable error rates by severity, evaluation runs from the first prototype, and production telemetry feeds problem framing and data. The loop never closes.`},
{id:'aipdlc-q-02',short:`Dual track`,q:`In the dual-track AIPDLC, what does the Discovery track decide?`,
 opts:["How to deploy the model with the fewest incidents","Whether and what to build, validated with real users","Which model version to use in production this quarter","How to scale the data pipeline for peak traffic"],ans:1,
 exp:`Discovery reads signals, ideates, prototypes and validates value. Delivery builds it safely: data preparation, eval-driven build, guardrails and rollout, then calibration. Production data feeds both tracks.`},
{id:'aipdlc-q-03',short:`Suitability`,q:`Adjusters need status emails written for every large claim. What does the suitability check usually conclude?`,
 opts:["Use a generative model, because the text is plain natural language","Fine-tune a model on past emails to match the house style","A template and a rule are cheaper, deterministic and auditable","Use an agent that decides when and what to send"],ans:2,
 exp:`If a rule, template or lookup solves the problem, prefer it: cheaper, predictable and easy to audit. Reserve generative AI for problems that need flexibility and where errors can be reviewed.`},
{id:'aipdlc-q-04',short:`Triangle`,q:`Which three tests must all pass before committing to an AI feature?`,
 opts:["Novelty, differentiation and brand fit","Accuracy, latency and cost per request","Speed, scalability and security of the system","Desirability, feasibility and viability"],ans:3,
 exp:`Users must want it (desirability), the data and model must be able to do it (feasibility), and it must pay off and be allowed (viability). A strong model with no demand or no business case is still a failure.`},
{id:'aipdlc-q-05',short:`VoC`,q:`An LLM clusters 500 tickets into themes. What should you do before quoting theme counts to executives?`,
 opts:["Audit a hand-labelled sample, since impure clusters can inflate counts","Quote the counts directly, since the model has read every single ticket","Re-run the clustering until all clusters have equal size","Replace the counts with the model's own confidence scores"],ans:0,
 exp:`In the lab, merged clusters put 199 tickets in the top theme when 123 truly belonged. The ranking held, the counts did not. Sample and hand-label to know how far to trust them.`},
{id:'aipdlc-q-06',short:`Working Backwards`,q:`What is the purpose of writing the PR/FAQ before building?`,
 opts:["It gives marketing time to prepare the launch campaign","It forces clarity on customer value and the hard questions early","It records the architecture so that engineers can start building earlier","It replaces the product requirements document entirely"],ans:1,
 exp:`Writing the launch announcement and the hard FAQ exposes unclear value, scope and risks early. For AI, add the questions on errors, evaluation, cost, data and human override.`},
{id:'aipdlc-q-07',short:`KPIs vs metrics`,q:`A team's retrieval recall rose from 82% to 91%, but adjuster handling time did not change. What does this show?`,
 opts:["The handling-time measurement is probably broken, so it can be ignored for now","Retrieval recall is the wrong metric and should be removed","The business KPI is what matters, and the model metric did not move it","Recall must reach 100% before any business effect appears"],ans:2,
 exp:`Model metrics are for steering; business KPIs are why the product exists. If they diverge, find out why (UX, trust, wrong bottleneck) rather than optimising the model metric further.`},
{id:'aipdlc-q-08',short:`Upstream bottleneck`,q:`AI coding assistants cut build time sharply. Where does the bottleneck of product development move?`,
 opts:["To deployment, since releases now happen far more frequently than they used to","To testing, because more code is produced in less time","To code review, as reviewers cannot keep up with output","To discovery: deciding which problem is worth solving, and proving it"],ans:3,
 exp:`When building is cheap, the scarce skill is choosing the right problem and validating that users want the outcome. Teams that skip discovery ship polished answers to the wrong question faster.`},
{id:'aipdlc-q-09',short:`Wizard of Oz`,q:`Why run a Wizard of Oz test before building an AI feature?`,
 opts:["It lets you test whether users value the outcome before any AI is built","It trains the model with expert answers before the real build","It proves the model can reach the accuracy target on real production data","It is required by regulation before any user-facing AI launch"],ans:0,
 exp:`A person plays the AI behind a real interface, so you learn whether the outcome is wanted and how users react. Whether a model can do it is a separate technical spike.`},
{id:'aipdlc-q-10',short:`Demo accuracy`,q:`A prototype scored 92% on the team's demo questions. What is the main risk in reading that number?`,
 opts:["92% is below the usual bar for any AI product","Demo questions are curated by the builders, so severe cases are missing","The model was probably trained on the demo questions deliberately","Accuracy should be reported as a percentage of tokens, not of questions asked"],ans:1,
 exp:`A builder-chosen set shows what works. The lab prototype scored 100% on 25 friendly questions but found the needed evidence for only 73% of cross-policy cases. Discovery has to go looking for failures.`},
{id:'aipdlc-q-11',short:`Data moat`,q:`Foundation models are available to every competitor. What is the most durable advantage for an AI product?`,
 opts:["A prompt that has been tuned for several months","A larger model than any competitor can afford to run","Proprietary data and a feedback loop from real usage","An exclusive contract with a single model provider"],ans:2,
 exp:`Prompts and models can be copied or replaced. Rights-cleared proprietary data, labelled outcomes and the loop that turns user edits into new data are hard to replicate.`},
{id:'aipdlc-q-12',short:`Approach ladder`,q:`A team wants to fine-tune a model on day one to create a moat. What does the approach ladder advise?`,
 opts:["Fine-tune immediately; it always beats prompting and retrieval on every task","Train a model from scratch to avoid dependence on providers","Skip RAG, because fine-tuning makes retrieval redundant","Start with prompting and RAG, and climb only when evals show a gap"],ans:3,
 exp:`Each rung costs more and locks you in. Prompting and RAG ship fast and improve with each new base model; fine-tune only for a stable, measured behaviour gap that cheaper rungs cannot close.`},
{id:'aipdlc-q-13',short:`Eval-driven`,q:`What does eval-driven development require you to do before building a new feature?`,
 opts:["Define evals from the requirements: golden cases, rubrics and pass bars","Choose the model, then decide how to measure it afterwards","Collect user feedback for a quarter and write the evals from that feedback","Write unit tests for the prompt strings used in the code"],ans:0,
 exp:`Like test-driven development for probabilistic systems: requirements become a golden dataset, scoring rules and thresholds first, and every change is judged by them.`},
{id:'aipdlc-q-14',short:`Offline vs online`,q:`A new retrieval version improves the offline golden-set score by 4 points, but adjuster acceptance falls. What is the most likely lesson?`,
 opts:["Online metrics are noisy, so offline results should always win","They measure different things, and the golden set may be out of date","Adjusters need training, and the next quarter will show the gain clearly","The acceptance metric should be dropped from the dashboards"],ans:1,
 exp:`Offline evals are fast but can drift from real usage. Confirm with online measures (shadow runs, acceptance, edit rate) and refresh the golden set from real adjuster edits.`},
{id:'aipdlc-q-15',short:`Probabilistic UX`,q:`Which pattern best supports trust when an AI answer can be wrong?`,
 opts:["A single confident answer with no extra clutter around it for the user","A hidden chain of reasoning that users cannot inspect","Inline citations the user can open, with a one-click override","A warning page that users must accept before every use"],ans:2,
 exp:`Verification must be cheap. Citation chips, honest evidence strength and an easy override let users check and correct, and the corrections feed the flywheel.`},
{id:'aipdlc-q-16',short:`AI gross margin`,q:`Why is the gross margin of an AI feature usually lower than that of traditional SaaS?`,
 opts:["Regulations require AI vendors to give large discounts to all small customers","AI features need more sales staff to explain them to customers","Cloud storage for model weights is billed per customer account","Each use has a marginal model cost that heavy users can push above the price"],ans:3,
 exp:`Software usually has near-zero marginal cost. Each AI request pays for tokens, so costs scale with use; in the lab, a flat $20 seat cost $85 in API usage for the heaviest 10% of users.`},
{id:'aipdlc-q-17',short:`Cost levers`,q:`Which change most directly cuts the cost of a long, stable system prompt that every request repeats?`,
 opts:["Prompt caching of the stable prefix, which is billed at a lower rate","Raising the temperature to make the generated answers shorter on average","Asking users to type shorter questions in the input box","Switching all requests to the largest available model"],ans:0,
 exp:`Cached input tokens cost a fraction of normal input. In the lab, caching the 3,000-token prefix cut the cost per claim from $0.093 to $0.073, before routing and trimming context cut it further.`},
{id:'aipdlc-q-18',short:`Shadow mode`,q:`What does a shadow deployment do?`,
 opts:["Shows suggestions to a small group of users for one week","Runs on live traffic without showing outputs, then compares with human decisions","Duplicates the whole production database so that tests can never affect live users","Replays last year's tickets through the new model overnight"],ans:1,
 exp:`Shadow mode measures quality, latency and guardrails on real traffic at no risk to users. A canary then exposes a few users, expanding only while the written gates stay green.`},
{id:'aipdlc-q-19',short:`Flywheel`,q:`How does a data flywheel improve an AI product over time?`,
 opts:["The model retrains itself automatically on every user message","More users produce more traffic, which then lowers the model's price per call","User edits and rejections become labelled eval cases that drive fixes","Support tickets are summarised weekly for the leadership team"],ans:2,
 exp:`Each adjuster edit is a labelled example. Sampling them into the golden set each week reveals the product's real failure modes, so the next fix targets them and acceptance rises.`},
{id:'aipdlc-q-20',short:`Responsible AI gate`,q:`A claims copilot only suggests, and adjusters decide. Which statement about launch governance is the best practice?`,
 opts:["Governance applies only to fully automated decisions, so no extra checks are needed","Rely on the model provider's safety work and skip your own testing","Delay legal review until after launch, when real usage data exists","Classify regulatory risk early, run red-team and privacy gates, keep a kill switch"],ans:3,
 exp:`Assistive systems still need privacy, security and fairness checks and a documented risk classification (for example under the EU AI Act, confirmed with counsel). Gates with named owners and evidence belong before launch.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'aipdlc-d-01',title:`The demo-ware trap`,
 symptom:`Stakeholder demo: 10 of 10 prompts answered well. Launch approved.
Week 1 in production (lab spike results):
  hand-picked demo set (25): 100% correct
  cross-policy exclusion questions (37): evidence found 73%, correct 86%, 5 confidently wrong
Support: 41 complaints about wrong coverage answers in 5 days.`,
 file:`launch-checklist.md`,lang:`log`,code:`Acceptance: demo of 10 curated prompts passes   # look here
Golden set: none
Slices: none
Out-of-scope tests: none`,
 opts:["The demo set was curated, so the long tail and severe cases were never tested","The model is too small, so it should be replaced with a much larger one right away","Production traffic is much higher, which lowers accuracy under load","The prompts changed slightly between the demo and the launch"],ans:0,
 exp:`A builder-chosen demo can only show what works. A golden set with slices (happy path, edge, adversarial) and severity would have exposed the cross-policy failures before launch.`},
{id:'aipdlc-d-02',title:`The margin inversion`,
 symptom:`Monthly P&L, flat $20 per seat:
  light users (55% of seats)    API cost  $3.41   margin $16.59
  typical users (35%)           API cost $15.33   margin  $4.67
  power agentic users (10%)     API cost $85.14   margin $-65.14
blended gross margin 21% (plan assumed 80%)`,
 file:`pricing-model.xlsx`,lang:`log`,code:`gross margin = 1 - (average queries/day * cost per query) / seat price   # look here
average queries/day = 9`,
 opts:["The seat price is too low and should simply be doubled for every single customer","Cost was modelled on the average user, but heavy users dominate the real cost","The model provider raised prices unexpectedly during the quarter","Caching is switched off, and that alone explains the whole gap"],ans:1,
 exp:`Averages hide a long tail of agentic users who run several rounds per query. Model cost by cohort, then use caching, routing, usage tiers or consumption pricing so cost tracks value.`},
{id:'aipdlc-d-03',title:`Trust collapse`,
 symptom:`Pilot telemetry after week 3:
  suggestions shown: 6,420     accepted: 31%     opened source: 4%
User research quote: "It gave a very sure answer with no clause. Twice it was wrong, so now I check everything myself."
Feature usage down 60% since week 1.`,
 file:`suggestion-card.json`,lang:`json`,code:`{
  "answer": "The claim is excluded.",
  "confidence": null,        // look here
  "citations": [],
  "actions": ["accept"]
}`,
 opts:["The answers are too slow, and users give up before reading them","Users need a training session to learn how to phrase their questions","Confident answers without evidence or override led to abandonment after errors","The model's accuracy is below the legal minimum for this regulated domain overall"],ans:2,
 exp:`Without citations, evidence strength or an easy way to edit, users cannot verify, so two confident errors destroy trust. Add clause chips, honest confidence, progressive disclosure and one-click override.`},
{id:'aipdlc-d-04',title:`Silent data drift`,
 symptom:`weeks 5 to 8:  HTTP errors 0   uptime 99.98%   p50 latency 580 ms
  retrieval hit rate on the golden set:  93%, 82%, 81%, 79%
  acceptance rate:  88%, 80%, 81%, 81%
Nobody was paged. The first signal was a customer complaint in week 7.`,
 file:`alerts.yaml`,lang:`yaml`,code:`alerts:
  - name: error-rate
    when: http_5xx_rate > 1%
  - name: latency
    when: p95_ms > 2000
  # no alert on retrieval quality or acceptance      # look here`,
 opts:["Users stopped using the feature, so the metrics are no longer reliable at all","The servers were overloaded in week 6, so answers arrived too late","The model provider deprecated the model and users saw errors","The upstream policy template changed and no alert watched retrieval quality"],ans:3,
 exp:`A template change broke chunking, so retrieval degraded without any error. Alert on golden-set retrieval hit rate and acceptance as well as errors and latency.`},
{id:'aipdlc-d-05',title:`Premature fine-tuning`,
 symptom:`Q1: team fine-tunes base model M1 on 14,000 historical claim notes (cost $180,000).
Q2: new base model M2, with plain RAG and a good prompt, beats the tuned M1 on the golden set:
  tuned M1: 84%   M2 + RAG: 91%
The tuned weights cannot be moved to M2; retraining needs a new labelled set.`,
 file:`roadmap-q1.md`,lang:`log`,code:`Q1 plan: fine-tune on all historical data before product-market fit   # look here
Evals: none defined
Baseline (prompt + RAG): not measured`,
 opts:["It skipped the ladder: with no baseline measured, it locked in an outdated model","The training set was too small to reach acceptable quality","The team picked the wrong learning rate during training","Fine-tuning never works for insurance, so it should be avoided entirely and always"],ans:0,
 exp:`Without a prompting and RAG baseline and an eval, there was no evidence that fine-tuning was needed, and it tied the product to an older base model. Climb the ladder only when evals show a gap.`},
{id:'aipdlc-d-06',title:`Offline up, acceptance down`,
 symptom:`Release 12 results:
  offline golden set:  86% -> 91%
  production acceptance:  81% -> 74%
  edits per suggestion:   0.31 -> 0.42
Golden set last updated 5 months ago.`,
 file:`eval-config.json`,lang:`json`,code:`{
  "golden_set": "v1",
  "last_updated": "5 months ago",      // look here
  "source": "launch-week curated cases",
  "weekly_additions": 0
}`,
 opts:["The acceptance metric is unreliable and should be ignored in all releases","The golden set is stale and no longer represents what adjusters ask now","The offline evaluation uses a different programming language","Adjusters are resisting change, which will fade within a quarter"],ans:1,
 exp:`A frozen golden set stops reflecting real traffic. Feed adjuster edits into new cases every week and confirm offline wins with online metrics before declaring a release better.`},
{id:'aipdlc-d-07',title:`Users ignore the suggestions`,
 symptom:`Telemetry: time to first token p50 1.9 s, p95 3.4 s; full answer p95 6.8 s
  suggestions opened before the adjuster started typing: 12%
  median adjuster wait before giving up on a suggestion: 2.1 s
Interviews: "By the time it answers, I've already written my own."`,
 file:`latency-budget.md`,lang:`log`,code:`TTFT target: none stated      # look here
Streaming: off (answer is shown when complete)
Prefix caching: off`,
 opts:["The suggestions are inaccurate, which is why users stopped reading them at all","Users do not like AI assistance and would reject any suggestion","The product has no latency budget or streaming, so help arrives too late","The screen layout hides the suggestion panel below the fold"],ans:2,
 exp:`A suggestion that arrives after the user has moved on has no value. Set a TTFT budget (for example p95 under 800 ms), stream the first sentence, and cache the stable prompt prefix.`},
{id:'aipdlc-d-08',title:`Personal data in the training set`,
 symptom:`Privacy review before a fine-tuning run:
  sample of 1,000 claim notes: 62 contain SSNs, bank details or licence numbers
  export bucket: readable by 140 engineers
  retention policy for notes: 24 months; training copy: no expiry
Launch blocked by privacy officer.`,
 file:`export_notes.py`,lang:`py`,code:`notes = db.query("SELECT text FROM claim_notes")      # look here
upload_to_training_bucket(notes)                       # no redaction, no purpose check`,
 opts:["The privacy officer misunderstood how model training handles personal text","The training run used the wrong tokenizer for the note text","The notes are too long to be used for model training in practice","Data was exported without redaction, a purpose check or access limits"],ans:3,
 exp:`Personal data must be redacted or excluded, covered by a lawful purpose and retention rule, and kept behind least-privilege access before it reaches training or indexing. The data audit (step 3) should have found it.`},
{id:'aipdlc-d-09',title:`Misclassified under the EU AI Act`,
 symptom:`Two weeks before launch, legal asks which risk class the feature falls in.
  Product answer: "It's a chatbot, so limited risk."
  Feature list: suggests accept/deny for individual health-claim eligibility; adjusters usually accept.
Compliance: classification must be re-done; launch slips 8 weeks.`,
 file:`risk-classification.md`,lang:`log`,code:`Class: limited risk (transparency only)      # look here
Basis: "it uses a chat interface"
Reviewed by: product only`,
 opts:["The class depends on what the system decides, not on its chat interface","Chatbots are always classified as high risk under the AI Act","The AI Act applies only to models that were trained inside the European Union","Classification is only needed once the product has a million users"],ans:0,
 exp:`Risk class follows the use: systems that influence eligibility or similar decisions about individuals can be high-risk whatever the interface. Classify at the start with legal and confirm current obligations with counsel.`},
{id:'aipdlc-d-10',title:`Rollback took three days`,
 symptom:`Incident: the suggestion service began recommending denials without citations after a prompt change.
  detected: 4 h after release   decision to stop: 2 h   disabled: 3 days later (a release train was needed)
  wrongful-denial recommendations in that period: 212, of which adjusters caught 190.
Postmortem: "There was no way to turn it off."`,
 file:`release-plan.md`,lang:`log`,code:`Rollback: redeploy previous container version   # look here
Kill switch: none
Canary stages: none, released to all 1,200 adjusters`,
 opts:["The prompt change was approved by too few reviewers on the team","There was no tested kill switch or canary, so a fast rollback was impossible","The adjusters should have been trained to ignore faulty suggestions","The monitoring tool alerted too late because its interval was set far too long"],ans:1,
 exp:`A feature flag that disables suggestions in minutes, staged canary exposure and automatic rollback gates limit the blast radius. Test the kill switch before the first stage, not during an incident.`}
];
