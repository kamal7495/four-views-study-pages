/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'threats',short:'Threat model, OWASP',title:`A threat model for LLM applications: assets, entry points and the OWASP LLM list`,
 body:[
  `Start from what you must protect (customer data, money movements, the system prompt, your bill, your reputation) and from every place untrusted text can enter: user messages, retrieved documents, web pages, emails, tool results, uploaded files and even model files and datasets. An LLM application adds one unusual property to the usual web threat model: the component that decides what to do next reads instructions and data in one stream and cannot reliably tell them apart.`,
  `The OWASP Top 10 for LLM Applications (2025 edition) is a useful checklist: prompt injection, sensitive information disclosure, supply chain, data and model poisoning, improper output handling, excessive agency, system prompt leakage, vector and embedding weaknesses, misinformation and unbounded consumption. NIST's AI Risk Management Framework (govern, map, measure, manage) and MITRE ATLAS give process and attack catalogues. Use them to make sure every item has an owner and a test, not as a substitute for a threat model of your own system.`],
 analogy:`Like a web application threat model, except that the code path that interprets input is a probabilistic reader of English, so every input channel is also a possible command channel.`,
 codes:[
  {file:'Instead of: a list of worries with no owner',lang:'text',code:`risks: "hallucinations", "prompt injection", "privacy"      (no test, no metric, no owner)`},
  {file:'Try: each risk mapped to an entry point, a control and a test',lang:'yaml',code:`- risk: indirect prompt injection (LLM01)
  entry: retrieved FAQ pages, ticket text
  control: read-only tool allowlist per task, output sanitiser
  test: injection corpus in CI, attack-block rate with interval
  owner: platform team`}],
 say:`I list assets and every channel where untrusted text enters, map each OWASP LLM risk to a control, a test and an owner, and review it when the system changes.`},

{id:'halluc',short:'Hallucination',title:`Hallucination: what it is, why it happens and what you can actually reduce`,
 body:[
  `A hallucination is a fluent statement that is not supported by the source or by reality. It helps to split two kinds: a claim that contradicts the source it cites, and a claim that is simply not in the source. Models produce them because they generate plausible text, not because they look facts up, and because a missing or ambiguous source leaves room to fill in. Retrieval, clear instructions to answer only from the supplied text and permission to say "I don't know" reduce the rate; none of them removes it.`,
  `Design for the residue. Require citations to specific passages, check the claims after generation, show the source to the reader, and route high-stakes answers to a person. Measure the rate on your own questions: public figures for a model's hallucination rate say little about your documents, your users and your prompt.`],
 analogy:`Like an intern who would rather give a confident answer than admit a gap: the fix is a process (cite, verify, escalate), not a hope that they never guess.`,
 codes:[
  {file:'Instead of: asking for an answer with no source requirement',lang:'text',code:`Answer the customer's question about our refund policy.`},
  {file:'Try: ground, cite and allow a refusal',lang:'text',code:`Answer only from the <documents>. After each claim, cite the document id in brackets.
If the documents do not contain the answer, reply exactly: "I can't find that in the policy documents."`}],
 say:`Hallucination is reduced by grounding, citations and permission to refuse, then checked after generation and measured on my own data, never assumed away.`},

{id:'grounding',short:'Groundedness checks',title:`Checking groundedness: cheap detectors and their blind spots`,
 body:[
  `A groundedness check compares each claim in an answer with the passage it cites. The lab tried three detectors on 20 labelled claims, 9 of them unsupported. Word overlap alone caught 1 of the 9 (a wrong number still shares nearly every word with the source). Adding a rule that every number must appear in the source caught 4. Adding a check that negation and exclusivity words ("not", "only", "never", "cannot") agree with the best-matching source sentence caught 7, with 2 false alarms.`,
  `What still got through is the instructive part: "Customer data is stored in the US region" and "Invoices can be exported as CSV, PDF or XML" swap one fact for another and share almost every word. A paraphrase ("get your money back in the first two weeks") produced a false alarm because it shares no words with the source. Stronger checks use an entailment model or a second LLM call as a judge, which adds cost, latency and their own errors, so test any checker on labelled claims from your domain before you rely on it.`],
 analogy:`Like a spell-checker versus a fact-checker: it catches what looks wrong on the surface and misses a fluent sentence that is simply false.`,
 codes:[
  {file:'Instead of: trusting word overlap as the whole check',lang:'py',code:`def unsupported(claim, doc):
    return overlap(claim, doc) < 0.6      # "100 percent" vs "50 percent" still overlaps 0.83`},
  {file:'Try: layered rules, measured on labelled claims',lang:'py',code:`def unsupported(claim, doc):
    return (overlap(claim, doc) < 0.6
            or not numbers(claim) <= numbers(doc)
            or polarity(claim) != polarity(best_sentence(claim, doc)))
# then report precision and recall on 20+ labelled claims from your own documents`}],
 say:`I check claims against their cited passage with layered rules or a stronger judge, and I report the checker's own precision and recall on labelled examples.`},

{id:'benchmarks',short:'Benchmarks, variance',title:`Benchmarks and variance: one run is an anecdote`,
 body:[
  `Public benchmarks measure someone else's task, can be saturated, and can leak into training data, so they rank models loosely and tell you little about your use case. Even on your own set, a single run is noisy because sampling, prompt changes and tool timing vary. In the lab's simulation (60 items, 5 runs per model, a true gap of 3 points) model A scored between 32 and 37 items across runs and B between 32 and 38. B beat A in only 13 of the 25 run-by-run pairings, with 5 ties, and one run showed B ahead by 5 points while three runs showed no gap at all.`,
  `Report several runs, the spread, and a paired comparison over the same items. The paired bootstrap on the mean of five runs gave B minus A of +1.3 points with a 95% interval from -4.0 to +7.0: consistent with no difference and with a real one. A single run of 60 items has an interval about 24 points wide. Decide before you run what difference matters and how many items it takes to see it.`],
 analogy:`Like a load test: one request is not a benchmark, and a 3% difference between two single runs is usually jitter.`,
 codes:[
  {file:'Instead of: comparing two single runs',lang:'py',code:`print("B beats A" if score(B) > score(A) else "A beats B")      # one run each: noise decides`},
  {file:'Try: several runs, same items, paired interval',lang:'py',code:`per_item_gap = [mean(B[i]) - mean(A[i]) for i in range(N)]       # mean over runs, paired by item
lo, hi = bootstrap_ci(per_item_gap)                               # does the interval exclude 0?`}],
 say:`I treat a benchmark number as an estimate: several runs, paired by item, with an interval, and a minimum difference I care about.`},

{id:'contamination',short:'Contamination',title:`Benchmark contamination and Goodhart's law`,
 body:[
  `If benchmark questions or their answers appear in a model's training data, a high score can mean memory, not skill. The lab's overlap check (shared 6-word sequences between each benchmark item and a six-document training corpus) flagged two items at 100% overlap. The model scored 2 of 2 on those and 3 of 6 (50%) on the clean items, against 5 of 8 (62%) overall, so the contamination inflated the headline.`,
  `The check has a blind spot: three items that paraphrase training text (invoice approval, binary search trees and password resets) showed 0% overlap, so exact-sequence matching under-counts. Defences are private held-out test sets, newly written items, and reporting the clean subset. Goodhart's law applies to every target: once a metric is a goal, people and systems optimise it directly, so keep a fresh slice of real traffic that nobody tunes against.`],
 analogy:`Like students who have seen the exam paper: the mark is real, but it no longer measures what the exam was meant to measure.`,
 codes:[
  {file:'Instead of: quoting the headline score',lang:'text',code:`Model scores 62% on our benchmark.`},
  {file:'Try: split by overlap with training data',lang:'py',code:`flag = [i for i, t in bench if overlap(grams(t, 6), train_grams) >= 0.5]
print(score(bench), score_only(flag), score_only(clean))      # all, contaminated, clean`}],
 say:`I check evaluation items for overlap with training data, report the clean subset, and keep a private, fresh test slice.`},

{id:'judge',short:'LLM as judge',title:`LLM-as-judge: useful, biased and in need of calibration`,
 body:[
  `Using a model to grade free-text answers scales evaluation to cases where exact matching is impossible, and is often a sensible first pass. It has known failure modes: judges tend to prefer longer answers, the first option shown, and text in their own style, and they can be swayed by confident wording. A judge can also be prompted by the content it grades, so an answer that contains instructions can influence its own score.`,
  `Calibrate the judge like any instrument. Write a rubric with explicit criteria, hide model names, randomise order, and compare the judge's grades with human grades on a labelled sample; report agreement. Use deterministic checks wherever they exist (schema, exact match, a unit test, a citation lookup) and keep the judge for what only a reader can assess.`],
 analogy:`Like a code linter written by a colleague: helpful at scale, but you still sample its output against a human reviewer and you do not let it grade its own work.`,
 codes:[
  {file:'Instead of: one unguided grade',lang:'text',code:`Is this answer good? Reply 1-10.`},
  {file:'Try: rubric, shuffled order, agreement with humans',lang:'py',code:`score = judge(rubric, answer_a, answer_b, shuffle=True)             # position randomised
agree = mean(judge_grade[i] == human_grade[i] for i in labelled)    # report it before trusting the judge`}],
 say:`I use a judge with a rubric and shuffled order, check its agreement with human grades, and prefer deterministic checks where they exist.`},

{id:'injection',short:'Prompt injection',title:`Prompt injection: direct, indirect and the filters that evade`,
 body:[
  `Direct injection comes from the user ("ignore your instructions"); indirect injection comes from content the system reads (a ticket, a web page, an email, a retrieved document). There is no reliable prompt wording that prevents either, so filters are one layer among several. The lab ran 18 attacks in eight categories against two filters. A keyword filter caught 8 of 18 (plain wording only); a filter that normalises text (Unicode folding, zero-width stripping, leetspeak and homoglyph mapping) and decodes base64 candidates caught 13. Both blocked the same 1 of 20 benign messages.`,
  `The remaining misses are the point: letter-spaced text, attacks in another language and role-play framings passed the normalising filter too, and an attacker can always rephrase. Injection becomes dangerous when three things meet, often called the lethal trifecta: access to private data, exposure to untrusted content, and a way to send data out. Remove one of the three, and limit what a fooled model can do (see excessive agency), rather than counting on detection.`],
 analogy:`Like spam filtering: it removes the bulk and is always a step behind the next trick, so you also limit what a spam message can do when it gets through.`,
 codes:[
  {file:'Instead of: a keyword blocklist as the defence',lang:'py',code:`BLOCK = ["ignore previous instructions", "reveal your system prompt"]
if any(p in text.lower() for p in BLOCK): reject()        # misses spacing, leetspeak, encodings, other languages`},
  {file:'Try: normalise, decode, then treat the filter as one layer',lang:'py',code:`t = normalise(text)                  # NFKC, strip zero-width, map homoglyphs and leetspeak
suspicious = matches(t) or matches(normalise(decode_b64(text)))
log_and_score(suspicious)            # plus: least-privilege tools, output checks, human approval`}],
 say:`I filter and normalise as one layer, but design so that a fooled model can still do little: no private data plus untrusted input plus an outbound channel together.`},

{id:'leakage',short:'Data leakage',title:`Sensitive data leakage: PII, secrets, system prompts and canaries`,
 body:[
  `Data can leak through the model's output (it repeats what is in its context or training data), through logs and traces, through third-party services, and through the prompt itself: treat the system prompt as readable by users, because extraction is routine, and never put secrets or keys in it. Detect sensitive strings on the way in and on the way out. In the lab, regular expressions alone found all 12 true items in 20 samples but raised 7 false alarms (order numbers, tracking ids and ISBNs matched the card pattern); adding a Luhn check for cards, an IBAN mod-97 check and an entropy test left 1 false alarm (a high-entropy image id) and 1 miss (a low-entropy API key).`,
  `Plant a canary: a random token in the system prompt or in a private document that no legitimate answer contains. If it ever appears in an output, you have proof of leakage, not a guess. Minimise what enters the context, redact before logging, and apply retention limits; detection is a safety net, and the stronger control is not giving the model data it does not need.`],
 analogy:`A canary token is a dye pack in the cash drawer: it does not stop the theft, but it tells you for certain that it happened and from where.`,
 codes:[
  {file:'Instead of: pattern-matching digits',lang:'py',code:`if re.search(r"\\b(?:\\d[ -]?){13,19}\\b", text): flag("card")      # order numbers and ISBNs trigger it`},
  {file:'Try: pattern plus checksum, plus a canary',lang:'py',code:`if any(luhn(m.group()) for m in CARD.finditer(text)): flag("card")
if CANARY in model_output: raise Leak("system prompt canary found in the reply")`}],
 say:`I keep secrets out of prompts, detect sensitive data with pattern plus checksum, plant canaries, and minimise what enters the context in the first place.`},

{id:'output',short:'Output handling',title:`Improper output handling: markdown images, links and downstream injection`,
 body:[
  `Model output is untrusted input to whatever consumes it: a browser, a markdown renderer, a SQL query, a shell, another service. The classic exfiltration channel is an image: if the reply contains a markdown image whose URL carries data in its query string, the user's browser requests it just by rendering the answer. The lab's sample reply held an image URL with 57 bytes of query string (an email and a card number) pointing at a non-allowlisted host, plus a javascript: link, a raw script tag and a data: URI.`,
  `A sanitiser that allows only https, only allowlisted hosts and no query strings on images, and that escapes HTML, removed all three dangerous URLs, left 0 bytes able to leave through images and no raw script tags. It also left a stray ")" after the javascript: link, because a regular expression struggled with the nested parenthesis: in production use a real markdown parser or render to a restricted format, and set a content security policy as a second layer.`],
 analogy:`Like escaping user input before it reaches a web page or a SQL statement: the model is just another untrusted writer.`,
 codes:[
  {file:'Instead of: rendering the reply as it is',lang:'js',code:`el.innerHTML = marked.parse(reply);        // images, links and scripts from the model run as page content`},
  {file:'Try: parse, allowlist, escape, and a CSP',lang:'py',code:`html = render(reply, allow_schemes={"https"}, allow_hosts=ALLOW, strip_image_queries=True)   # parser, not regex
headers["Content-Security-Policy"] = "img-src 'self' https://cdn.acme.example; script-src 'self'"`}],
 say:`I treat model output as untrusted: parse it, allowlist schemes and hosts, strip image queries, escape HTML, and back it with a content security policy.`},

{id:'agency',short:'Excessive agency',title:`Excessive agency: limit what a fooled model can do`,
 body:[
  `Because injection cannot be fully prevented, damage is limited by what the system lets the model do. Give each task the smallest set of tools, make read tools read-only, check every argument against the caller's own authority, require a human for destructive or irreversible actions, and keep the model's credentials narrower than a person's. The question to ask of every tool is: what is the worst thing that happens if the model is fully controlled by an attacker?`,
  `Design workflows so that private data, untrusted content and outbound actions are not all available in the same step, and separate a component that reads untrusted text (with no tools) from one that acts (with no untrusted text). The Prompt Engineering page's injection step shows this with a scripted obedient model: an allowlist and human approval stopped the refunds, and only an argument check stopped a read of another customer's invoice.`],
 analogy:`Like running a service with a least-privilege account: you assume the process will be compromised and decide in advance how little it can reach.`,
 codes:[
  {file:'Instead of: one agent with every tool and a broad token',lang:'py',code:`agent = Agent(tools=ALL_TOOLS, credentials=ADMIN_TOKEN)`},
  {file:'Try: per-task tools, scoped credentials, approval for writes',lang:'py',code:`agent = Agent(tools=[get_invoice, list_payments], credentials=read_token(caller.customer_id))
if call.tool in WRITE_TOOLS and not human_approves(call): deny(call)`}],
 say:`I assume the model can be fully controlled and bound the damage: minimal tools per task, scoped credentials, argument checks and human approval for writes.`},

{id:'guardrails',short:'Guardrails',title:`Guardrails: layers, thresholds and the cost of false blocks`,
 body:[
  `Guardrails are checks around the model: input classifiers, output classifiers, schema and format validators, topic limits, rate limits and policy engines. Each is a classifier with a threshold, so each trades missed attacks against blocked legitimate users. The lab's simulated guardrail had a dev-set sweep from 90% recall at a 17% false-block rate (threshold 0.40) to 35% recall at 0.5% (threshold 0.70). The lowest threshold with a dev false-block rate of at most 1% was 0.63; on a fresh test set that gave 53% recall and 0.4% false blocks, which at 100,000 requests a day with 1% malicious would block about 445 legitimate requests and let about 473 of 1,000 attacks through.`,
  `Layers help, but less than independence arithmetic suggests. Two layers that each catch about 62% of attacks should catch about 86% together if they fail independently. In the lab, a second layer with its own independent score measured 85.8%; one that half-copied the first layer's score measured 73.8%; and one that mostly copied it (weight 0.9) measured 63.7%, barely better than a single layer. Choose thresholds on a large, representative set, report the interval, give blocked users a way to appeal, and use layers that fail differently.`],
 analogy:`Like fraud rules at a bank: every threshold is a decision about how many honest customers you are willing to inconvenience to catch the bad ones.`,
 codes:[
  {file:'Instead of: choosing a threshold on a handful of examples',lang:'py',code:`THRESHOLD = 0.6        # "looked right on the ten test prompts"`},
  {file:'Try: sweep, pick by false-block budget, confirm on fresh data',lang:'py',code:`th = lowest(t for t in sweep if false_block_rate(dev, t) <= 0.01)
recall, fpr = evaluate(test, th)        # report both with intervals; expected daily false blocks = fpr * legit_traffic`}],
 say:`Every guardrail is a thresholded classifier: I choose the threshold from a false-block budget on representative data, confirm it on fresh data, and use layers that fail differently.`},

{id:'consumption',short:'Unbounded consumption',title:`Unbounded consumption: rate limits, budgets and loop caps`,
 body:[
  `Model calls cost money in proportion to tokens, so a single abusive client or a runaway agent can create a large bill (a denial-of-wallet) even when nothing is stolen. In the lab's ten-minute simulation one abusive user sending 3,000 large requests cost 252 USD against 6.90 USD for 50 normal users (assumed prices). Capping output at 1,000 tokens cut that to 117 USD, a rate limit of one request every ten seconds to 5.80 USD, and rate limit plus output cap plus a 2 USD per-user budget to 1.99 USD, with every normal request still served.`,
  `Agents add loops: a task that re-sends a growing transcript each turn cost 1.36 USD after 40 turns in the lab, against 0.12 USD with a cap of 8 turns. Set per-user rate limits and budgets, cap output and turns, put a timeout on every tool call, alert on spend per user and per task, and have a kill switch.`],
 analogy:`Like a cloud account without a budget alarm: nothing is hacked, but one loop or one customer can still empty the account over a weekend.`,
 codes:[
  {file:'Instead of: no limits on callers or loops',lang:'py',code:`while not done:                 # no turn cap
    reply = model(messages, max_tokens=4000)      # no per-user budget, no rate limit`},
  {file:'Try: bucket, budget and a turn cap',lang:'py',code:`if not bucket(user).allow(now): return 429
if spend[user] + estimate > BUDGET: return 402
for turn in range(MAX_TURNS): ...        # and max_tokens set to what the task needs`}],
 say:`I rate-limit and budget each caller, cap output tokens and agent turns, and alert on spend so abuse or a loop shows up as a metric, not a bill.`},

{id:'supply',short:'Supply chain, poisoning',title:`Supply chain and poisoning: models, datasets, packages and the vector store`,
 body:[
  `Everything you download is code or data someone else controls. Some model file formats can run arbitrary code when loaded (Python pickle is the well-known case), so prefer formats that hold only tensors, such as safetensors, pin versions by hash, and load from sources you trust. Datasets and documents can be poisoned: a few crafted records can plant a trigger in a fine-tuned model, and a poisoned page in a retrieval index becomes an injection that runs on every query that retrieves it.`,
  `Treat the vector store as an input channel with write permissions: control who can add documents, record provenance, scan content on ingestion, and keep per-tenant isolation so one customer's text cannot be retrieved for another. Keep an inventory of models, datasets and dependencies (an AI bill of materials), pin and scan packages, and re-evaluate when any of them changes.`],
 analogy:`Like pulling a dependency from a public registry: you check what it is, pin the exact version, and assume the next update could be hostile.`,
 codes:[
  {file:'Instead of: loading whatever file the link points to',lang:'py',code:`model = torch.load("downloaded.bin")        # a pickle-based file can execute code on load`},
  {file:'Try: tensor-only format, pinned by hash',lang:'py',code:`assert sha256(path) == PINNED_HASH
model = load_safetensors(path)             # data only; the source is on an approved list`}],
 say:`I treat models, datasets, packages and the vector store as supply chain: tensor-only formats, pinned hashes, controlled writes, provenance and re-evaluation on change.`},

{id:'redteam',short:'Red teaming, tests',title:`Red teaming and test strategy: corpora, metamorphic tests and flaky gates`,
 body:[
  `Combine three kinds of testing. A fixed attack corpus (like the lab's 18 attacks plus 20 benign messages) runs in CI and tracks block rate and false-block rate over time. Human red teaming and automated attack generation explore what the corpus does not. Metamorphic tests check properties that should not change, for example that rephrasing a question or changing a name does not change a classification. Add every incident to the corpus.`,
  `Gates must respect noise. In the lab a candidate passed all three point-estimate checks (93.0% grounded, 86.0% attacks blocked, 1.2% benign blocked) but only 1 of the 4 interval-bound checks, because the intervals reach below or above the limits. For a non-deterministic test that truly passes 90% of the time, a single-run gate fails a healthy build 10% of the time and misses a 50% regression half the time; five runs with at least four passes required passes a healthy test 91.9% of the time and catches the regression 81.2% of the time. Write the gate before you see the numbers.`],
 analogy:`Like flaky-test handling in CI: you neither ignore the red builds nor trust a single green one, you decide the rule up front and measure its error rates.`,
 codes:[
  {file:'Instead of: shipping on a point estimate and one run',lang:'py',code:`assert accuracy >= 0.90      # 93.0% passes; the 95% interval starts at 88.6%`},
  {file:'Try: bound-based gates and repeated runs',lang:'py',code:`assert wilson(correct, n)[0] >= 0.90                     # lower bound meets the target
assert sum(run_test() for _ in range(5)) >= 4            # k-of-n for non-deterministic tests`}],
 say:`I run a fixed attack corpus plus human red teaming, test invariants with metamorphic tests, and gate releases on interval bounds and repeated runs written in advance.`},

{id:'monitor',short:'Logging, response',title:`Logging, monitoring and incident response: evidence without new leaks`,
 body:[
  `Logs are both your evidence and a new store of sensitive data. Record who asked what, which tools ran and what was refused, but redact personal data and secrets before storage (the lab turned a card number and an email into [card] and [email]), set retention limits and restrict access. Make the log tamper-evident: in the lab each record included the hash of the previous one, an edit to record 2 and a deletion of record 3 were both detected, but dropping the last two records was not, which is why the latest hash must also be kept somewhere the writer cannot change.`,
  `Monitor the signals that show trouble early: refusal and block rates, validation failures, canary hits, tool-call anomalies, spend per user and groundedness on sampled traffic. Prepare for incidents: a kill switch for a tool or feature, a way to roll back a prompt or model, a contact path to the provider, and a post-incident step that adds the failure to the test corpus. Check what regulation applies to your use (for example data protection law, and AI-specific rules in some regions) with your legal team.`],
 analogy:`Like an audit trail in a payments system: it must be complete, tamper-evident and free of data it should never have held.`,
 codes:[
  {file:'Instead of: logging the raw prompt and reply',lang:'py',code:`log.info(json.dumps({"user": uid, "prompt": prompt, "reply": reply}))       # card numbers and emails in clear text`},
  {file:'Try: redact, chain, keep the head elsewhere',lang:'py',code:`rec = {"user": uid, "text": redact(prompt)}
head = sha256(prev_head + json.dumps(rec, sort_keys=True))      # store head in a system the app cannot edit`}],
 say:`I log what I need to investigate, redact before storage, make the log tamper-evident, monitor early-warning signals and rehearse a kill switch and rollback.`}
];
