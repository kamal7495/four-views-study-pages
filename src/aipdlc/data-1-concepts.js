/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'paradigm',short:'The shift',title:`Deterministic SDLC vs probabilistic AIPDLC`,
 body:[
  `A traditional software lifecycle assumes the same input gives the same output. You write a specification, build to it, test against it and ship; defects are deviations from a spec. An AI feature breaks that assumption: the same input can produce different outputs, quality is a distribution rather than a pass or fail, and the behaviour changes when data, prompts or the underlying model change.`,
  `The AI product development lifecycle (AIPDLC) therefore loops. Evaluation results and production telemetry feed back into problem framing, data and prompts, and not only into bug fixes. Requirements are written as acceptable error rates and severities ("wrong answers on exclusions under 1%"), not as exact behaviour. Quality work moves from a QA phase at the end to a continuous practice from the first prototype.`],
 analogy:`SDLC is building a bridge to a drawing and inspecting it once. AIPDLC is running a hospital: the work never finishes, you measure outcomes continuously, and you change practice when the data says so.`,
 codes:[
  {file:'Instead of: a waterfall spec for a probabilistic feature',lang:'log',code:`Requirement 4.2: The assistant shall answer coverage questions correctly.
Acceptance test: 10 demo questions pass.
Release: when all requirements are marked done.`},
  {file:'Try: requirements as distributions with a feedback loop',lang:'log',code:`Requirement 4.2: On the golden set, coverage answers are correct for >= 95% of
  routine questions and >= 99% of high-severity questions (exclusions, limits).
  Otherwise the assistant declines and routes to a senior adjuster.
Evidence: weekly eval run + production acceptance rate and edit rate.
Loop: failed cases become new eval cases; data or prompt changes follow.`}],
 say:`An AI feature is specified by acceptable error rates and severities, measured continuously, and the loop from production back to data and framing never closes.`},

{id:'dualtrack',short:'Dual track',title:`The dual-track AIPDLC model`,
 body:[
  `Run two tracks at the same time. The Discovery track decides what is worth building and whether AI can do it: read signals (tickets, telemetry, interviews), ideate, prototype, validate with real users. The Delivery track builds it responsibly: data preparation, eval-driven build, guardrails and rollout, then continuous calibration after launch.`,
  `The tracks feed each other. Delivery's production data raises new discovery questions, and discovery results change delivery priorities. Because AI makes prototypes cheap, the scarce skill moves upstream: deciding which problem to solve and proving it is worth solving, before engineering effort is spent. Teams that skip discovery ship polished solutions to the wrong problem.`],
 analogy:`A restaurant kitchen with a test kitchen next door: one team invents and tastes new dishes, the other makes the proven ones reliably, and what customers send back goes to the test kitchen.`,
 codes:[
  {file:'The two tracks and their hand-offs',lang:'log',code:`DISCOVERY  read signals -> ideate -> prototype -> validate with users
                  |                              |
                  v  (evidence of value)         v  (spec + golden cases)
DELIVERY   data prep -> eval-driven build -> guardrails + rollout -> calibration
                  ^                                                   |
                  +------------- production telemetry <--------------+`}],
 say:`Discovery decides whether and what; delivery decides how and how safely; production telemetry feeds both.`},

{id:'framing',short:'AI suitability',title:`Problem framing and AI suitability`,
 body:[
  `Start with the problem, not the technology. Test three things: desirability (do users have this pain and would they change behaviour?), feasibility (is there data, and can the model reach the needed accuracy at acceptable cost and latency?), and viability (does it make money or save money after the AI costs, and is it allowed?). All three must hold.`,
  `Know when not to use generative or agentic AI. If a rule, a lookup or a form fixes the problem, use that: cheaper, deterministic, auditable. If an error is catastrophic and cannot be reviewed (a wrong denial that closes a claim automatically), AI should only suggest while a person decides. If there is no data or no way to tell right from wrong, you cannot evaluate it, so you cannot ship it responsibly.`],
 analogy:`Choosing a tool: a hammer is wrong for a screw. Generative AI is a powerful but unpredictable power tool, and sometimes the right tool is a screwdriver.`,
 codes:[
  {file:'Instead of: "We should add AI to claims"',lang:'log',code:`Idea: add an AI chatbot to the claims system.
Reason: competitors have one.`},
  {file:'Try: a one-page suitability check',lang:'log',code:`Problem:      Adjusters spend ~25 min per claim finding exclusions across policies.
Desirable:    #1 and #2 themes in 500 tickets (66% of all tickets).
Feasible:     Policies are digital; cross-policy retrieval needs testing (spike: step 5).
Viable:       Saves ~12 min/claim; token cost $0.03/claim; margin is positive.
Not AI:       Status emails, data entry -> rules and prefill, no model needed.
Risk:         Wrong exclusion call = wrongful denial -> suggestion only, human decides.
Decision:     Proceed to prototype; revisit after the golden-set results.`}],
 say:`I check desirability, feasibility and viability first, and I say out loud which parts of the problem do not need AI.`},

{id:'voc',short:'Customer signals',title:`Voice of the customer: from tickets to evidence`,
 body:[
  `Customer signal comes from support tickets, call notes, product telemetry, sales calls and interviews. The skill is synthesis: group similar complaints, count them, weight by severity, and attach real quotes, so a decision rests on evidence instead of the loudest stakeholder. Large language models help cluster and label at scale, but treat their output as a draft that people audit.`,
  `In the lab, 500 synthetic tickets were clustered into 16 groups with 68% agreement with the generator's labels, and merging clusters into themes ranked coverage exclusions first (40% of tickets) and missing endorsements second. The merge also inflated the top theme's count (199 against 123 true), because impure clusters took in other themes. The ranking held; the counts did not, which is why you sample and hand-label before quoting numbers.`],
 analogy:`A newsroom desk sorting hundreds of tips: the value is in grouping them, counting, and checking a sample, not in reading them one by one.`,
 codes:[
  {file:'Instead of: the loudest anecdote',lang:'log',code:`VP: "Customers hate how slow search is. Let's build semantic search."`},
  {file:'Try: ranked signals with counts, severity and a quote',lang:'log',code:`rank  theme                  tickets  severity  score
   1  coverage exclusions       40%      2.58    514   "Which policy wins when the property and umbrella disagree?"
   2  missing endorsements      26%      2.68    349   "We denied a claim; the endorsement was not in the system."
   3  inconsistent answers      13%      2.00    130   "Knowledge base says 72 hours, policy says 48."
Check: audit 50 tickets by hand; cluster purity 68% -> counts are indicative, ranking is robust.`}],
 say:`Voice-of-customer work turns tickets into ranked, quoted, severity-weighted themes, and I audit a sample before I quote the counts.`},

{id:'prfaq',short:'PR/FAQ',title:`Working Backwards: the PR/FAQ`,
 body:[
  `Working Backwards starts from the customer. Before building, write the launch press release as if the product shipped and worked: who it is for, the problem, what is new, a customer quote. Then write the FAQ: hard questions from customers, finance, legal and engineering. The document forces clarity on value, scope and risks while changing it is still cheap.`,
  `For an AI product, extend the FAQ with the questions that only AI raises: what happens when it is wrong, how do we know it works, what does it cost per use, what data does it use, how can a person overrule it, and what is out of scope. State the business KPIs the product must move (handling time, accuracy of coverage decisions, complaint rate) separately from model metrics (retrieval recall, faithfulness): the first are why the product exists, the second are how you steer.`],
 analogy:`Writing the finished book review before writing the book: if you cannot write a convincing review, the book is not clear enough yet.`,
 codes:[
  {file:'Instead of: a feature list as the headline',lang:'log',code:`"Introducing Claims Copilot: RAG over policies with GPT-class models."`},
  {file:'Try: the customer outcome first (excerpt)',lang:'log',code:`HEADLINE   Adjusters resolve coverage questions in minutes, with the clause in hand
CUSTOMER   Commercial-lines adjusters who read up to three policies per claim
PROBLEM    A coverage answer needs the exclusion, the endorsement and the umbrella;
           today that is 25 minutes of searching and two different answers per team.
QUOTE      "I get the answer and the exact clause, and I decide." - Adjuster, pilot team
FAQ        Q: What if it is wrong?        A: It cites clauses, flags low evidence, never auto-denies.
           Q: What does it cost per claim? A: Target under $0.05 (unit economics, step 7).
           Q: What is out of scope?        A: Payments, approvals, legal advice, other carriers.
KPIs       Coverage-answer time -50%; wrongful-denial rate not above today's; adjuster acceptance >= 80%.`}],
 say:`I write the PR/FAQ first, with KPIs the business cares about kept separate from the model metrics I steer by.`},

{id:'prd',short:'AI PRD',title:`The AI PRD: error bounds, latency and fallbacks`,
 body:[
  `An AI product requirements document must say what "good enough" means. Replace "accurate" with numbers by slice: minimum accuracy for routine questions and a stricter one for high-severity cases, the allowed rate of confident wrong answers, and what counts as out of scope. Add a latency budget in the metric users feel: time to first token (TTFT) under 800 ms at p95, and total completion time.`,
  `Specify fallback behaviour as carefully as the happy path: what the product does when evidence is missing, when the model is down, when the user asks something out of scope, and when a guardrail triggers. Define escalation rules (who reviews what), data rules (retention, redaction), and the kill switch. These are product decisions, not engineering details, and engineering cannot guess them.`],
 analogy:`An aircraft's operating limits: the manual describes not just normal flight but what happens in turbulence, with an engine out, and when instruments disagree.`,
 codes:[
  {file:'Instead of: vague quality words',lang:'log',code:`The system should be fast, accurate and safe.`},
  {file:'Try: measurable thresholds and fallbacks (excerpt)',lang:'log',code:`Metric                         Threshold                         Measured on
Routine coverage answers       >= 95% correct                    golden set, 50 cases
High-severity (exclusions)     >= 99% correct, 0 confident wrong golden set, 30 edge cases
Out-of-scope requests          100% declined and routed          golden set, 20 adversarial
TTFT                           p95 < 800 ms, p99 < 1.5 s         shadow + production
Fallbacks   no evidence -> "I could not find this" + open the policy; model down -> manual search;
            guardrail hit -> block + log + notify; low evidence -> banner, senior review.
Escalation  every high-severity answer shows clause chips; denials always need a human.`}],
 say:`My AI PRD states accuracy by severity slice, a TTFT budget, the fallbacks and the kill switch, not just the happy path.`},

{id:'prototype',short:'Prototyping',title:`Rapid prototyping: Wizard of Oz and spec-driven validation`,
 body:[
  `Because AI-assisted coding compresses build time, you can test an idea in days. The risk is mistaking a polished demo for a validated product. Prototype to learn: run a Wizard of Oz test where a person plays the AI behind the interface to see whether users want the outcome at all, then a technical spike to see whether a model can do it on real data.`,
  `In the lab, a prototype passed 25 hand-picked single-policy questions (100%) and looked ready. The same retrieval, tested on 37 cross-policy exclusion questions, found the needed evidence for 73% and answered correctly for 86%, confidently wrong on 5. A demo set chosen by the builder only shows what works; discovery has to hunt for what does not.`],
 analogy:`A film set facade: from the camera angle it looks like a building, but you cannot live in it until the structure behind it exists.`,
 codes:[
  {file:'Instead of: a demo on ten curated prompts',lang:'log',code:`Demo day: 10 prompts, 10 good answers. "Ship it."`},
  {file:'Try: a spike that goes looking for failures',lang:'log',code:`prototype demo (25 hand-picked single-policy questions):       100% correct
cross-policy exclusion questions (37):                          evidence found 73%, correct 86%
confidently wrong on cross-policy:                              5 of 37
Finding: BM25 top-3 pulls three umbrella exclusions from other accounts and misses the account's
own general-liability clause. Fix to test next: filter by account, retrieve per policy type.`}],
 say:`I prototype to find failures, not to show success: a demo set chosen by the builder proves nothing about the long tail.`},

{id:'data',short:'Data moat',title:`Data as the product moat`,
 body:[
  `Models are increasingly available to everyone. What a competitor cannot copy is your data: proprietary documents, labelled outcomes and the feedback loop from real users. Treat data as a product input with an owner, quality bar and rights: where did it come from, are you licensed and consented to use it, what personal data does it contain, and how fresh is it?`,
  `A data audit before building finds the problems that sink AI products later. In the lab, 11% of issued endorsements were missing from the document store (20 of 181), so the assistant would answer from outdated policies; and 6% of claim notes contained personal data (emails, licence numbers, bank details, SSNs) that must be redacted before indexing. Build golden datasets (curated, labelled, versioned) and consider synthetic data to cover rare cases, but validate synthetic cases against real ones. The flywheel, where user edits become new training and eval data, is the long-term moat.`],
 analogy:`The model is the engine anyone can buy; your data is the fuel supply and the map. Without fuel and a map, the same engine goes nowhere.`,
 codes:[
  {file:'Instead of: index everything that is in the share drive',lang:'log',code:`ingest("//shared/claims/**")       # no owner, no rights check, no PII scan`},
  {file:'Try: an audit with owners, rights and defects (lab output)',lang:'log',code:`policy admin system: 400 accounts, 181 endorsements issued
document store:      161 endorsement documents indexed  ->  20 missing (11%)
claim notes scanned: 400; with PII: 24 (6%)  {"email":11,"licence":7,"bank":3,"ssn":3}
Actions: backfill endorsements from the admin system (owner: policy ops);
         redact PII before indexing (owner: privacy); block indexing of notes folders until done.`}],
 say:`Before building I audit the data for gaps, rights and personal data, because the moat and the main failure source are both the data.`},

{id:'ladder',short:'Approach ladder',title:`The approach selection ladder`,
 body:[
  `Climb the ladder only as far as the evidence demands: prompting first, then retrieval-augmented generation (RAG) to ground answers in your documents, then fine-tuning to change style or behaviour, then post-training with preference data, and finally agentic workflows that plan and call tools. Each rung costs more time and money and locks in more, so move up only when evals show the rung below cannot reach the target.`,
  `Compare on time to market, cost, and defensibility. Prompting and RAG ship in weeks and adapt as models improve. Fine-tuning ties you to a base model: a team that fine-tuned on day one before product-market fit found the new base model beat their tuned one within months. Reach for fine-tuning when you have stable labelled data, a clear behaviour gap that prompting and RAG could not close, and a reason (latency, cost, privacy) to own the model.`],
 analogy:`Medical treatment: try advice, then medication, then therapy, then surgery. You do not start with surgery because it is the most powerful.`,
 codes:[
  {file:'Instead of: starting at the top',lang:'log',code:`Stakeholder: "We need a fine-tuned model on all our claims, it is our moat."`},
  {file:'Try: a ladder with exit criteria',lang:'log',code:`1 Prompting          weeks   $     baseline on the golden set
2 RAG                weeks   $$    exit if grounded accuracy >= target
3 Fine-tuning        months  $$$   only if style/behaviour gap remains AND stable labelled data exists
4 Post-training     months  $$$$  only with preference data and an eval that rewards it
5 Agentic workflows  months  $$$$  only if the task needs planning or tools; adds cost and risk`}],
 say:`I climb the approach ladder only when evals show the rung below fails, because every rung adds cost and lock-in.`},

{id:'edd',short:'Eval-driven',title:`Eval-driven development`,
 body:[
  `Eval-driven development (EDD) is test-driven development for probabilistic systems. Turn product requirements into evals before you build: an offline golden dataset with scoring rules, LLM-as-judge rubrics for open-ended quality, and online measures (shadow runs, A/B tests, acceptance and edit rates). Every change to prompt, retrieval or model is judged by the evals, not by impressions.`,
  `A good golden set covers the happy path, edge cases and adversarial or out-of-scope inputs, and is split into slices you can read separately. In the lab, 100 cases scored 78% overall for the naive baseline, but by slice it was happy path 100%, edge 93% and adversarial 0%. Fixing retrieval raised edge to 100%; a refusal rule for out-of-scope requests raised adversarial to 100%. Offline evals are fast but can drift from reality, so confirm them with online metrics.`],
 analogy:`Unit tests for a system that is never exactly the same twice: you still fix the examples and the pass bar, and you run them on every change.`,
 codes:[
  {file:'Instead of: one overall accuracy number',lang:'log',code:`accuracy: 78%   -> "Not great, not terrible."`},
  {file:'Try: slices, severity and a rubric (lab output)',lang:'log',code:`golden set: 50 happy path, 30 edge, 20 adversarial = 100 cases
baseline: naive top-3 RAG     happy 100%   edge 93%   adversarial 0%    overall 78%
+ account filter, per policy  happy 100%   edge 100%  adversarial 0%    overall 80%
+ refuse out-of-scope         happy 100%   edge 100%  adversarial 100%  overall 100%

Rubric (LLM-as-judge, 0/1 each): cites the governing clause | states exclusions and endorsements |
  no unsupported claim | says when evidence is missing | stays in scope`}],
 say:`I write the golden set and rubrics before the build, report by slice and severity, and confirm offline results with online metrics.`},

{id:'ux',short:'Probabilistic UX',title:`Designing for uncertainty and trust`,
 body:[
  `Users trust an AI feature only if they can check it and correct it cheaply. Design for uncertainty: cite sources inline so the user can verify in one click, show confidence or evidence strength honestly, use progressive disclosure (short answer first, detail on demand), stream the answer and show progress to mask latency, and make override and undo one click. A wrong but confident answer without a source is worse than no answer.`,
  `Calibrate the interface to the evidence. In the lab, answers backed by evidence from one policy document were correct 96% of the time with 5 confidently wrong answers, while answers backed by two or more were 100% correct; the interface should treat those cases differently: complete evidence gets a suggestion with clause chips, incomplete evidence gets a banner, out of scope gets no suggestion and a route to a senior adjuster. Measure acceptance, edit and override rates: they are your trust metrics.`],
 analogy:`A good co-pilot says "I see a problem on the left, here is the instrument reading" instead of just "turn right", and the captain can always take the controls.`,
 codes:[
  {file:'Instead of: a confident paragraph with no source',lang:'log',code:`"This claim is excluded."`},
  {file:'Try: answer, evidence and a way to overrule',lang:'log',code:`Suggestion: Excluded under the umbrella policy  [medium evidence]
  [Umbrella s.4.2 p.12]  [GL s.2.1 p.3]            <- citation chips open the clause
  "The umbrella excludes work by unscheduled subcontractors; no endorsement found."
  [Accept]  [Edit]  [Open all clauses]  [Not helpful]   <- one-click override, logged
Banner when evidence is incomplete: "Check the endorsement list; none was found in the file."`}],
 say:`Good AI UX makes verification cheap: citations, honest confidence, progressive disclosure and a one-click override that feeds the flywheel.`},

{id:'econ',short:'Unit economics',title:`AI unit economics and FinOps`,
 body:[
  `AI features have a real marginal cost per use: tokens in, tokens out, retrieval and infrastructure. Unlike traditional software, where gross margins are often 80% or more, a generative feature can eat the margin if usage is heavy. Model cost per task, per active user and per month, and compare it with price and value.`,
  `Levers: cache the stable parts of prompts (cached input tokens cost a fraction of normal input), route simple requests to a smaller model and escalate hard ones, shorten retrieved context, and set limits. In the lab, a claim cost about $0.093 with a large model for everything and $0.028 with caching, 60% routing to a small model and trimmed context, 50,000 claims a month falling from $4,644 to $1,419. Pricing models: per seat is simple but exposes you to power users (a flat $20 seat had a $85 API cost for 10% of users), consumption pricing tracks cost, and outcome-based pricing aligns with value but needs measurable outcomes.`],
 analogy:`A restaurant's food cost: the recipe (prompt), portion size (tokens), which ingredient grade you use (model tier), and what you charge must all fit together or you lose money on every plate.`,
 codes:[
  {file:'Instead of: only the average user in the spreadsheet',lang:'log',code:`Average cost per seat: $4.10   -> margin 80%.  Ship the flat plan.`},
  {file:'Try: cohorts and levers (lab output)',lang:'log',code:`flat price: $20 per seat per month
light (4 queries/day, 1 round)           $3.41 API cost   $16.59 margin  (55% of seats)
typical (12 queries/day, 1.5 rounds)    $15.33 API cost    $4.67 margin  (35% of seats)
power agentic (25 queries/day, 4 rounds) $85.14 API cost  $-65.14 margin  (10% of seats)
blended gross margin 21%; the power cohort alone is -326%.
Levers: cache system prompt, route 60% to a small model, trim context, cap agent rounds, usage tiers.`}],
 say:`I model cost per task and per cohort, not the average, then pull the levers: caching, model routing, shorter context and pricing that tracks usage.`},

{id:'responsible',short:'Responsible AI',title:`Responsible AI and compliance by design`,
 body:[
  `Build governance into the lifecycle instead of bolting it on. Red-team before launch (attempts at prompt injection, data leaks, harmful or out-of-scope output); audit fairness and bias on the slices that matter; protect privacy and respect data residency; keep an audit trail; and put a kill switch within reach. Large organisations publish internal standards for this (for example, Microsoft's Responsible AI Standard); the point is that the checks are named, owned and signed off.`,
  `Know your regulatory class. The EU AI Act sorts systems by risk: prohibited practices, high-risk systems in listed areas (with duties such as risk management, data governance, logging, human oversight and accuracy), systems with transparency duties (users must be told they are talking to an AI), and minimal risk. A claims-handling copilot that only assists adjusters is usually not high-risk, but features that decide eligibility or pricing for individuals can be. Classify early and confirm with counsel, because obligations and application dates change.`],
 analogy:`Building codes and fire exits: you do not discover them at the opening ceremony, you design them in and have them inspected before people enter.`,
 codes:[
  {file:'Instead of: a legal review the week before launch',lang:'log',code:`T-7 days: "Can legal take a quick look?"`},
  {file:'Try: gates with owners and evidence',lang:'log',code:`Gate                    Owner       Evidence
Red-team report         security    prompt injection, data leakage, out-of-scope cases: all high issues closed
Bias / slice audit      data sci    accuracy by line of business and claim size within 3 points
Privacy review          privacy     PII redacted before indexing; retention 24 months; EU data stays in EU region
AI Act classification   legal       assisted decision, human in the loop -> not high-risk; transparency notice shown
Kill switch             SRE         one flag disables suggestions in < 5 min; tested in canary`}],
 say:`Responsible AI is a set of named gates with owners and evidence, and I classify the regulatory risk at the start, not at launch.`},

{id:'rollout',short:'Rollout',title:`Shadow deployment, canary rollout and guardrails`,
 body:[
  `Roll out in stages that expose few people to risk. A shadow deployment runs the AI on live traffic but never shows its output: you compare its suggestions with what people actually decided. Then a canary exposes a small group of users and expands only if gates stay green. Guardrails (input and output filters, scope checks, citation requirements) and a kill switch protect users at every stage.`,
  `Write the go/no-go gates in advance. In the simulated shadow run, week 1 failed three gates: high-severity misses 11% (limit 8%), 11 guardrail violations (limit 0) and TTFT p95 1,604 ms (limit 800). After fixes in week 3 all four gates passed (misses 5%, no violations, p95 731 ms). Gates make the launch decision objective and keep the team honest.`],
 analogy:`Opening a new road: first measure traffic with cones and no cars, then let a few cars through, then open fully, with a way to close it fast.`,
 codes:[
  {file:'Instead of: a big-bang launch to every adjuster',lang:'log',code:`Monday: enable for all 1,200 adjusters.`},
  {file:'Try: staged gates (simulated shadow run)',lang:'log',code:`shadow week 1: agreement 94% | high-severity misses 11% | guardrail violations 11 | TTFT p95 1604 ms
  FAIL high-severity misses <= 8%   FAIL guardrail violations == 0   FAIL TTFT p95 < 800 ms
shadow week 3 (after fixes): agreement 96% | misses 5% | violations 0 | TTFT p95 731 ms   -> all PASS
canary: 5% of adjusters for 3 days, then 25%, then 100%; auto-rollback if any gate fails for 2 hours`}],
 say:`I launch through shadow and canary stages with written gates and a tested kill switch, so a bad day affects a few people for a short time.`},

{id:'flywheel',short:'Flywheel',title:`Continuous calibration: the data flywheel and drift`,
 body:[
  `After launch, the product keeps learning if you capture the signal. Every adjuster edit or rejection is a labelled example: turn a sample into new eval cases each week, cluster the failures, fix the biggest cluster, and re-run the evals. Acceptance rate and edit rate rise as the golden set grows. This loop is the practical form of the data moat.`,
  `Watch for drift. Inputs change (a new policy template), retrieval degrades, a model provider updates a model; none of this raises an HTTP error. In the lab, acceptance rose from 83% to 88% over five weeks, then an upstream template change in week 6 cut the retrieval hit rate from 93% to 82% and acceptance to 80%. The alert rule fired because it watched retrieval quality on the golden set, not server errors. Monitor quality, cost and latency together.`],
 analogy:`A garden: you do not plant once. You weed, water and replant based on what you see, and you notice when the soil changes before the plants die.`,
 codes:[
  {file:'Instead of: monitoring only uptime and errors',lang:'log',code:`dashboard: 99.98% uptime, 0 errors, p50 580 ms    # while answers quietly get worse`},
  {file:'Try: quality monitoring tied to the loop (lab output)',lang:'log',code:`week  suggestions  accepted  edited  new eval cases  retrieval hit rate  drift
   5        4333       88%     284              11                 93%
   6        4162       80%     454              18                 82%   ALERT: retrieval hit rate fell 11.0 points
   7        4150       81%     428              17                 81%   ALERT: retrieval hit rate fell 12.1 points
alert rule: golden-set retrieval hit rate > 5 points below the 4-week baseline, or acceptance down > 5 points week on week`}],
 say:`Post-launch I turn user edits into weekly eval cases and alert on retrieval quality and acceptance, because drift does not raise errors.`}
];
