/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'rag-q-01',short:`efSearch`,q:`In an HNSW index, what does raising [[efSearch]] do?`,
 opts:["Keeps more candidates per query, raising recall and latency together","Adds more links per node when the index is built, using more memory","Compresses stored vectors, lowering memory use with a small recall loss","Reduces the number of layers so that searches skip the upper levels"],ans:0,
 exp:`[[efSearch]] is the candidate list size during a query. In the lab, recall rose from 82% at 10 to 96% at 40 and 100% at 160, while time per query rose from 0.27 to 1.72 ms. Links per node is [[M]]; build effort is [[efConstruction]].`},
{id:'rag-q-02',short:`RRF`,q:`Why does Reciprocal Rank Fusion use ranks rather than raw scores?`,
 opts:["Ranks are cheaper to store than floating-point scores in a result list","Dense and BM25 scores sit on different scales; ranks are comparable","Scores from a cross-encoder cannot be turned into a ranked list","Rank-based fusion is the only method that supports more than two lists"],ans:1,
 exp:`Cosine scores spanned 0.07 to 0.48 in the lab while BM25 spanned 1.77 to 18.17, so a raw sum would be dominated by BM25. RRF adds [[1 / (k + rank)]] per list, so each list counts equally.`},
{id:'rag-q-03',short:`RRF constant`,q:`What does a larger constant [[k]] in RRF (say 60 against 1) do?`,
 opts:["Gives the top ranks much more weight than the lower ranks do","Removes the lowest-ranked results from every list before the fusion step","Flattens the difference between ranks, so lower places count more","Normalises the raw scores so that they can be summed after all"],ans:2,
 exp:`The contribution is [[1/(k+rank)]]. With k=1 rank 1 is 0.5 and rank 10 is 0.09; with k=60 they are 0.0164 and 0.0143, nearly equal. Large k smooths, small k favours the very top.`},
{id:'rag-q-04',short:`Reranker role`,q:`Why is a cross-encoder reranker used on 20 to 100 candidates rather than on the whole corpus?`,
 opts:["It only understands short documents, so it has to run on a small set","Cross-encoders cannot score text that was not first embedded by a bi-encoder model","Reranking the whole corpus would change the order of the final answers","It reads question and chunk together: accurate, but too slow for everything"],ans:3,
 exp:`A cross-encoder must run once per (question, chunk) pair, so it is expensive. A cheap first stage gives recall, and the reranker gives precision at the top, which is what the context window pays for.`},
{id:'rag-q-05',short:`Chunk context`,q:`Two-sentence chunks gave 10% recall in the lab, because a chunk read "Its principal regulator is the FCA". What fixed it without large chunks?`,
 opts:["Prepending the document's subject to each chunk before indexing","Increasing efSearch so that more candidate chunks are examined","Using a larger embedding dimension for every vector in the index","Lowering the BM25 term-frequency saturation parameter for short chunks"],ans:0,
 exp:`The chunk had lost its subject. Contextual retrieval prepends a short description of the document to each chunk, which restored recall to 100% with the same small chunks.`},
{id:'rag-q-06',short:`BM25 vs dense`,q:`Which question is BM25 most likely to answer better than a dense retriever?`,
 opts:["\"Which firms struggle with money problems?\", with no exact wording","\"Which firm was fined 20 million pounds for market conduct?\" (exact terms)","\"Why do people worry about the sector-wide concerns?\", asked in general terms","\"What does the guidance say about outsourcing?\", asked quite loosely"],ans:1,
 exp:`BM25 matches exact terms, numbers and names weighted by rarity. Dense search handles paraphrase and meaning but can blur exact identifiers. Hybrid search covers both.`},
{id:'rag-q-07',short:`Multi-hop`,q:`"Which regulator fined the parent of Verity Payments?" scored 0% evidence recall with single-pass retrieval. Why?`,
 opts:["The chunks were too long, so the fine was ranked below the parent in the list","The embedding model cannot represent the word regulator reliably enough to match","The fine notice never mentions Verity, so similarity cannot find it","The index lacked enough vectors to store both documents at once"],ans:2,
 exp:`The answer needs the parent from one document and the fine from another, and the second never mentions Verity. A graph traversal or a two-step plan finds it: 10 of 10 in the lab.`},
{id:'rag-q-08',short:`Local vs global`,q:`In GraphRAG, which question suits global search over community summaries?`,
 opts:["\"What is the principal regulator of Northbridge Capital?\"","\"Which firm is the parent of Verity Payments?\"","\"What was the fine amount in the March notice?\"","\"Which risk themes dominate across all the filings?\""],ans:3,
 exp:`Global search answers corpus-wide questions by map-reduce over community summaries. Questions about one entity or a few facts use local search over the entity's neighbourhood.`},
{id:'rag-q-09',short:`Entity resolution`,q:`The graph held 40 company nodes for 20 real companies. What is the most likely cause?`,
 opts:["Different spellings of one company were not merged into a single node","The community detection step created two nodes for each community","The relation extractor added each relation twice to the graph during the build","The vector index duplicated each entity during the build"],ans:0,
 exp:`"Northbridge Capital", "Northbridge Capital Ltd" and "NORTHBRIDGE" each became a node and split the edges. Normalising suffixes and case and matching canonical names collapsed them to 20.`},
{id:'rag-q-10',short:`Leiden`,q:`What does community detection (such as Leiden) provide in GraphRAG?`,
 opts:["A ranking of every entity by how often the corpus mentions it","Groups of densely connected entities that can each be summarised","A smaller vector index obtained by merging similar chunks together","A grader that tells whether a retrieved passage supports the answer"],ans:1,
 exp:`Communities are clusters of tightly linked entities, at several levels. Each gets a summary, and global search maps over those summaries and reduces the partial answers.`},
{id:'rag-q-11',short:`Self-RAG vs CRAG`,q:`How does Corrective RAG (CRAG) differ from Self-RAG?`,
 opts:["CRAG removes retrieval entirely when the question is judged to be a simple one","CRAG fine-tunes the generator, while Self-RAG leaves its weights unchanged entirely","CRAG evaluates the retrieved set and falls back, for example to web search, if weak","CRAG relies on reflection tokens that the model itself emits while it generates"],ans:2,
 exp:`CRAG puts a retrieval evaluator in front of generation and falls back (rewrite, wider search, web) when evidence is poor. Self-RAG trains or prompts the model to reflect on retrieval need, passage relevance and support using reflection tokens.`},
{id:'rag-q-12',short:`Loop bound`,q:`A grader never accepts the evidence for an unanswerable question. What protects the agent loop?`,
 opts:["A higher temperature, which makes the grader accept more answers","A second grader that reviews the first grader's decision in turn","A larger context window, so that every attempt can keep all the earlier results","A cap on corrective attempts, with a path to abstain if none succeed"],ans:3,
 exp:`Without a bound the loop never ends. In the lab the cap stopped an unanswerable question after 3 retrieval calls with no answer. Add an explicit "I could not find supporting evidence" outcome.`},
{id:'rag-q-13',short:`Routing`,q:`What is the purpose of a query router in Adaptive RAG?`,
 opts:["To choose how much retrieval effort a question needs, including none or a refusal","To send every question to the largest available model for the best possible accuracy","To store each answer so repeated questions skip the retriever","To translate questions into the language used by the documents"],ans:0,
 exp:`Questions differ: some need no retrieval, some a lookup, some a multi-step plan or a global search, and some should be refused. Routing spends effort only where it helps and keeps lookups cheap.`},
{id:'rag-q-14',short:`Semantic cache`,q:`Why is a semantic cache with a similarity threshold of 0.85 risky?`,
 opts:["Embedding vectors cannot be compared with each other once stored in a cache","Different-meaning questions, like negations, can still score above it","The threshold makes the cache refuse paraphrases of the very same question","Cached answers expire after exactly 85 seconds on most providers"],ans:1,
 exp:`The lab found a different-year question at 0.90 similarity and, at 0.8, 5 of 15 different-meaning questions matched. Calibrate the threshold on paired examples and skip fuzzy matching for negations, dates and numbers.`},
{id:'rag-q-15',short:`Cache permissions`,q:`A semantic cache keyed only by question embedding returned one user's restricted answer to another. What is the fix?`,
 opts:["Raise the similarity threshold until the two questions no longer match each other","Switch the cache to an exact-match lookup on the lower-cased question text","Include the user's permission scope and the index version in the key","Delete the cache every hour to limit how long an answer is stored"],ans:2,
 exp:`The questions were identical, so no threshold helps. Scope the key by tenant or permission group and index version, and keep restricted answers out of shared caches.`},
{id:'rag-q-16',short:`Prefix caching`,q:`Which prompt change would most reduce the benefit of prefix caching?`,
 opts:["Using a longer system prompt than before, kept identical each time","Changing the retrieved context placed after the tool definitions","Changing the user question at the end of the prompt","Adding a timestamp at the very start of the system prompt"],ans:3,
 exp:`A cache reuses the longest identical prefix. A timestamp at the top changes every request, so nothing after it is cached (0% saved in the lab). Put stable text first and volatile text last.`},
{id:'rag-q-17',short:`Evaluation`,q:`Which RAGAS-style metric would catch a reader that guesses when the context lacks the answer?`,
 opts:["Faithfulness, which checks that the answer is supported by the context","Context recall, which checks the retrieved evidence against the gold set","Context precision, which checks how many chunks are relevant","Answer length, which checks how much the model wrote in reply"],ans:0,
 exp:`A guess unsupported by the context lowers faithfulness (0.77 against 1.00 in the lab) even when recall is unchanged. Accuracy alone can hide it when guesses are sometimes right.`},
{id:'rag-q-18',short:`Filtered ANN`,q:`A filter keeps 2% of vectors. Taking the HNSW top 10 and then filtering returns almost nothing. What should you do?`,
 opts:["Reduce M so that each node keeps fewer links in the index","Filter during the traversal, or widen the candidate list before filtering","Lower efSearch to make the traversal visit fewer nodes","Switch to a smaller embedding dimension to shorten each distance computation"],ans:1,
 exp:`Post-filtering the top 10 leaves about 0.2 results. Asking the graph for 1,200 candidates first restored recall to 100% in the lab; filter-aware traversal avoids the waste.`},
{id:'rag-q-19',short:`Context placement`,q:`Why does the order of chunks in a long context matter?`,
 opts:["Chunks are always read strictly from the first to the last token","The model ignores every chunk after the first thousand tokens by design","Models often use evidence in the middle of a long context less reliably","Chunk order sets the access permissions the model applies later on"],ans:2,
 exp:`Studies report weaker use of information in the middle of long contexts than at the start or end. Keep context short with a reranker and place the strongest evidence first or last.`},
{id:'rag-q-20',short:`ACL retrieval`,q:`Where should document permissions be enforced in a RAG system?`,
 opts:["In the system prompt, by telling the model exactly what it may not reveal","In the answer, by deleting any sentence that looks sensitive","In the user interface, by hiding the citations from some of the users","Inside retrieval, by filtering the chunks on the caller's entitlements"],ans:3,
 exp:`Text the model has seen can leak despite instructions. Filter by entitlements in the search itself, and carry the scope into caches, graph traversals and summaries.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'rag-d-01',title:`A private answer shown to another user`,
 symptom:`Support ticket: analyst B (public access) sees "Fine of 35 million pounds (restricted enforcement file)".
Cache log:  hit key="has halden group been fined" similarity=1.00 stored_by=analyst-A
Lab check:  cache keyed by question only: user B received analyst A's restricted answer: yes`,
 file:`semantic_cache.py`,lang:`py`,code:`def lookup(question):
    hit = cache.nearest(embed(question))      # look here: no user, tenant or scope in the key
    if hit and hit.similarity >= 0.9:
        return hit.answer`,
 opts:["The cache is shared across permission scopes, so it replays A's answer","The embedding model is shared by users, so it leaked the answer","The similarity threshold is too low, so unrelated questions matched on the cache","The cache entry did not expire, so it stayed valid beyond the allowed time limit"],ans:0,
 exp:`Both users asked the identical question, so no threshold prevents the hit. The key must include the permission scope (and index version); restricted answers should not enter a shared cache.`},
{id:'rag-d-02',title:`Negated question, same cached answer`,
 symptom:`Eval: "Which firms is the principal regulator of Orion Data Services not responsible for?"
returned the cached answer to "Who is the principal regulator of Orion Data Services?"
similarity 0.90 against threshold 0.85; paraphrases scored only 0.91 to 0.92`,
 file:`cache_config.yaml`,lang:`yaml`,code:`semantic_cache:
  similarity_threshold: 0.85     # look here: chosen by feel, not measured on paired examples
  skip_rules: []`,
 opts:["The cache stores answers for too long, so negations return stale text","The fuzzy threshold was never calibrated, and negations score near paraphrases","The cache must be disabled entirely, since semantic matching can never work out","The embedding model is too small to represent any negation at all"],ans:1,
 exp:`Questions that differ by a negation, year or number can sit close in embedding space. Calibrate the threshold on paired same-meaning and different-meaning examples, skip fuzzy matching for negations and dates, and prefer exact matching for risky intents.`},
{id:'rag-d-03',title:`Filtered search returns almost nothing`,
 symptom:`Search for tenant "acme" (2% of the index): 0.2 results per query, recall 2%
unfiltered search: recall@10 96% at efSearch 40
after 50% of vectors were deleted: 5.2 of 10 results returned, recall 52%`,
 file:`search.py`,lang:`py`,code:`hits = index.search(vector, k=10, ef_search=40)
hits = [h for h in hits if h.tenant == tenant]     # look here: filter applied after the top 10
return hits`,
 opts:["The ef_search value must be lower than k for filters to work correctly at all","The vector dimension is too high for HNSW to handle filtered queries","The filter runs after the graph search, so few of the top 10 match it","The tenant field is stored as a string, so comparisons always fail"],ans:2,
 exp:`Only about 2% of the top 10 survive the filter. Filter during traversal, or ask for far more candidates before filtering (1,200 candidates restored recall to 100% in the lab). Tombstoned deletes similarly leave holes: rebuild or repair the graph.`},
{id:'rag-d-04',title:`The graph has twice as many companies`,
 symptom:`Graph audit: 40 company nodes, 20 real companies
  "Northbridge Capital", "Northbridge Capital Ltd" are separate nodes
Query "parent of Verity Payments -> fined by": 0 results for 4 of 10 questions
average edges per node halved after the last ingest`,
 file:`ingest.py`,lang:`py`,code:`for s, rel, o, doc in triples:
    G.add_edge(s, o, rel=rel)       # look here: raw mention strings become node ids`,
 opts:["The community detection step splits companies across several groups","The graph database is too small and creates duplicate nodes under heavy load","The vector index returns duplicates and the ingest copies them","Entity mentions were never resolved, so each spelling became its own node"],ans:3,
 exp:`Each spelling got its own node and a share of the edges, so traversals ended on nodes without the next hop. Resolve mentions (strip suffixes, fold case, match canonical names) before linking, and audit node counts against a known entity list.`},
{id:'rag-d-05',title:`The agent never stops reflecting`,
 symptom:`trace: question="Who is the principal regulator of Zenith Mutual?" (no such firm in the corpus)
retrieve -> grade: unsupported -> rewrite -> retrieve -> grade: unsupported -> rewrite ... (47 iterations)
cost for this request: $2.10; request timed out after 90 s`,
 file:`agent.py`,lang:`py`,code:`while not grade(question, ctx):             # look here: no iteration cap, no abstain path
    ctx += retrieve(rewrite(question))
return answer(question, ctx)`,
 opts:["The loop has no cap or abstain path, so an unanswerable question spins","The grader is too strict and should be replaced by a looser one","The retriever is too slow, so each iteration times out quietly","The rewrite step is producing duplicate queries, which is the sole cause"],ans:0,
 exp:`When the evidence does not exist, the grader will never be satisfied. Cap corrective attempts (the lab stopped after 3 calls) and return "I could not find supporting evidence". Also log grader decisions to spot miscalibration.`},
{id:'rag-d-06',title:`Recall fell to zero after an upgrade`,
 symptom:`Monday: recall@3 on the golden set 100%
Tuesday, after the embedding service upgrade: recall@3 0%, no errors, latency unchanged
queries now return plausible but unrelated chunks`,
 file:`pipeline.py`,lang:`py`,code:`index = load_index("filings-2026-10")                 # built with embedding model v1
qvec  = embedder.embed(question)                      # look here: the service now serves model v2
hits  = index.search(qvec, k=3)`,
 opts:["The index is too large for the new service to search within the deadline","Documents were embedded with one model and queries with another","The new model uses a different tokenizer, which breaks BM25 as well","Cosine similarity no longer works on vectors produced by model v2"],ans:1,
 exp:`Both models return unit vectors of the same size, so nothing errors, but the spaces differ. Record the model with the index, assert on it at query time, and re-embed the corpus when the model changes. The lab reproduced 100% to 0%.`},
{id:'rag-d-07',title:`The answer is in the context but ignored`,
 symptom:`Illustrative eval log (not reproduced in the lab): 20 chunks in context, gold chunk position varied
  gold at position 1:   answer correct 91%
  gold at position 10:  answer correct 58%
  gold at position 20:  answer correct 84%
context precision 0.35; retrieval recall 1.00`,
 file:`prompt_builder.py`,lang:`py`,code:`context = fused[:20]                        # look here: 20 chunks, in retrieval order
prompt = SYSTEM + "\\n".join(c.text for c in context) + question`,
 opts:["The model cannot read more than ten chunks at a time in any prompt","The gold chunk is too short and gets dropped by the tokenizer","The relevant chunk sits in the middle of a long, noisy context","The retriever returns the gold chunk in the wrong language for the query"],ans:2,
 exp:`Recall is perfect, so retrieval is not the problem: use of evidence in the middle of a long context is weaker. Rerank, keep 3 to 5 chunks, and put the strongest evidence first or last. The position effect is reported in published studies; this log is illustrative, so measure it on your own model.`},
{id:'rag-d-08',title:`Hybrid search ignores the dense results`,
 symptom:`fused ranking top 5 == BM25 top 5 in 98% of queries; dense-only wins on paraphrase questions are lost
score ranges in the lab: dense cosine 0.07 to 0.48, BM25 1.77 to 18.17
adding the dense retriever changed answer accuracy by 0.1 points`,
 file:`hybrid.py`,lang:`py`,code:`def fuse(dense, bm25):
    score = defaultdict(float)
    for s, i in dense + bm25:
        score[i] += s              # look here: raw scores on different scales are added
    return sorted(score, key=score.get, reverse=True)`,
 opts:["BM25 is always better than dense retrieval, so the fusion is quite correct","The dense retriever returns fewer candidates than BM25 does","Reciprocal Rank Fusion is slower than adding scores, which hides the dense effect","Uncalibrated scores are summed, so the larger BM25 scale drowns dense"],ans:3,
 exp:`BM25 moved the total about 40 times more than cosine in the lab. Fuse ranks with RRF (or normalise scores carefully) so each retriever contributes comparably.`},
{id:'rag-d-09',title:`The right document exists but is never retrieved`,
 symptom:`golden set: 20 single-hop regulator questions
  dense recall@3 with 2-sentence chunks: 10%     with whole documents: 95%
sample failing chunk: "Its principal regulator is the FCA. Management identifies credit risk and model risk as principal risks."`,
 file:`chunker.py`,lang:`py`,code:`chunks = split(doc.text, sentences=2, overlap=1)     # look here: nothing in the chunk names the company
index.add_all(embed(c) for c in chunks)`,
 opts:["The chunker loses the subject, so the chunk cannot match a firm question","The embedding dimension is too small for documents of this length at all now","The index needs a higher efSearch before small chunks become findable at all","The documents are too long for any single retrieval pass to cover"],ans:0,
 exp:`The chunk says "Its" without naming the firm. Contextual retrieval (prefix each chunk with the document subject) restored recall to 100% with the same small chunks.`},
{id:'rag-d-10',title:`The prompt cache never hits`,
 symptom:`input cost per request: flat, no cached-token discount on the bill
cache hit rate reported by the provider: 0%
prompt length 3,930 tokens; shared prefix between two consecutive requests: 0 tokens`,
 file:`prompt.py`,lang:`py`,code:`prompt = f"Current time: {now}\\n{SYSTEM}\\n{TOOLS}\\n{context}\\n{question}"    # look here`,
 opts:["The prompt is longer than the provider's maximum cacheable length","A timestamp at the start changes every request, so no prefix is shared","The provider only caches prompts that contain a system message at all","The retrieved context is different for every request, so nothing can be cached"],ans:1,
 exp:`Caching reuses the longest identical prefix. Volatile text at the top invalidates everything after it. Put system prompt and tools first, then context, and the timestamp near the end (62% of input cost saved in the lab with a stable prefix; 0% with a timestamp first).`}
];
