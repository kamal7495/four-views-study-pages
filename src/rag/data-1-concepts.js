/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'dense',short:'Embeddings',title:`Dense embeddings and bi-encoders`,
 body:[
  `A bi-encoder is a model that turns text into a fixed-length vector, one text at a time, so that texts with similar meaning land close together. Retrieval embeds every chunk once, embeds the question at query time, and returns the chunks whose vectors are nearest by cosine similarity. Because the chunk vectors are precomputed, a search is fast; the price is that the model never sees the question and the chunk together, so it can miss fine distinctions.`,
  `Two rules matter in practice. Use one embedding model for both documents and queries: in the lab, queries embedded with a different model than the index returned recall 0%, and nothing raised an error because both produced unit vectors of the same size. And remember that a vector is a lossy summary: exact identifiers, numbers and names can blur, which is why dense search is usually paired with keyword search.`],
 analogy:`A library where each book is filed by its general topic on a map. You find books near the spot your question lands on, but two books on adjacent shelves can be hard to tell apart.`,
 codes:[
  {file:'Instead of: mixing embedding models',lang:'py',code:`index = [embed_v1(c.text) for c in chunks]      # built last year
hits  = nearest(embed_v2(question), index)       # after an "upgrade": recall@3 = 0%, no error`},
  {file:'Try: pin and record the model with the index',lang:'py',code:`INDEX_META = {"model": "embed-v1", "dim": 1024, "built": "2026-11-01"}
assert query_model.name == INDEX_META["model"]    # refuse to query across models
hits = nearest(query_model.embed(question), index)`}],
 say:`One embedding model per index, recorded with it, because a mismatch fails silently with plausible-looking results.`},

{id:'index',short:'Vector index',title:`Vector indexing: HNSW, IVF-PQ and quantization`,
 body:[
  `Exact search compares the query with every vector, which is too slow at scale. Approximate nearest neighbour (ANN) indexes trade a little recall for a lot of speed. HNSW builds a layered graph: upper layers are sparse long-range links, the bottom layer connects each vector to near neighbours, and a search walks down from the top, greedy at each layer. Parameters: [[M]] (links per node), [[efConstruction]] (build effort) and [[efSearch]] (candidates kept during a query). IVF partitions vectors into clusters and searches only the nearest few; PQ (product quantization) compresses vectors into short codes to save memory at some cost in precision.`,
  `Raising [[efSearch]] raises recall and latency together. In the lab, an HNSW index over 6,000 vectors reached 82% recall at efSearch 10, 96% at 40 and 100% at 160, at 0.27, 0.58 and 1.72 ms per query against 6.16 ms for exact search. Filters and deletes are where graph indexes hurt: filtering to 2% of vectors after retrieving the top 10 returned 0.2 results per query, and tombstoning half of the vectors left 5.2 of 10 results. Filtered search needs a wider candidate list or filtering during traversal, and heavy deletes need a rebuild or repair.`],
 analogy:`A road network with motorways, main roads and streets: you take the motorway close to the destination and then local streets. The accuracy depends on how many turns you are willing to try.`,
 codes:[
  {file:'Instead of: filter after taking the top 10',lang:'py',code:`hits = index.search(query, k=10)
hits = [h for h in hits if h.metadata["tenant"] == tenant]   # a 2% filter leaves ~0.2 results`},
  {file:'Try: filter during the search, or widen the candidate list',lang:'py',code:`hits = index.search(query, k=10, filter={"tenant": tenant})   # filter-aware traversal
# or, for a post-filter: ask for many more candidates first
cands = index.search(query, k=1200, ef_search=1200)
hits = [h for h in cands if h.metadata["tenant"] == tenant][:10]   # recall 100% in the lab`}],
 say:`I tune efSearch against recall on my own data, and I treat filters and deletes as first-class cases because they quietly reduce HNSW recall.`},

{id:'chunking',short:'Chunking',title:`Chunking: size, overlap, contextual retrieval`,
 body:[
  `Retrieval works on chunks, so how you cut documents decides what can be found. Common strategies: fixed size with overlap, recursive splitting (paragraph, then sentence), semantic splitting at topic shifts, and late chunking (embed the whole document with a long-context model, then pool vectors per chunk so each keeps its context). Too small and a chunk loses its subject; too large and it dilutes the match and wastes the context window.`,
  `The classic failure is a chunk that says "Its principal regulator is the FCA" with no company name. In the lab, dense recall on single-hop questions was 10% with one- and two-sentence chunks and 95% with whole documents. Contextual retrieval fixes it without big chunks: prepend a short description of the document or its subject to every chunk before embedding and indexing. Two-sentence chunks with a subject prefix reached 100%.`],
 analogy:`Cutting a recipe into index cards: a card that only says "bake for 40 minutes" is useless; one that starts "Lemon cake: bake for 40 minutes" can be found.`,
 codes:[
  {file:'Instead of: chunks that lose their subject',lang:'py',code:`chunks = split(doc, sentences=2)
# "Its principal regulator is the FCA. Management identifies credit risk..."   <- whose?`},
  {file:'Try: contextual chunks',lang:'py',code:`for chunk in split(doc, sentences=2, overlap=1):
    chunk.text = f"[{doc.subject}] " + chunk.text      # or a one-line LLM-written context
    index.add(embed(chunk.text), chunk)`}],
 say:`I check that every chunk still says what it is about; if not, I add context to the chunk instead of making chunks huge.`},

{id:'hybrid',short:'Hybrid + RRF',title:`Sparse retrieval, BM25 and Reciprocal Rank Fusion`,
 body:[
  `BM25 is a keyword ranking function: it scores a chunk by how many query terms it contains, weighted by how rare each term is (inverse document frequency) and how long the chunk is. It is excellent at exact identifiers, names, codes and numbers that embeddings blur. Dense retrieval is better at paraphrase and meaning. Hybrid search runs both and merges the lists.`,
  `Reciprocal Rank Fusion (RRF) merges by rank, not score: each list adds [[1 / (k + rank)]] to a chunk, with [[k]] commonly 60. This avoids calibrating scores that live on different scales. The lab shows why it matters: dense cosine scores ran 0.07 to 0.48 while BM25 scores ran 1.77 to 18.17, so summing raw scores would let BM25 move the total about 40 times more than dense. A smaller [[k]] makes the top ranks count more; a larger one flattens the difference between ranks.`],
 analogy:`Two judges scoring on different scales (one out of 10, one out of 100): you average their rankings, not their raw marks.`,
 codes:[
  {file:'Instead of: adding raw scores',lang:'py',code:`score = dense_cosine + bm25_score        # BM25 range ~2-18 swamps cosine ~0-0.5`},
  {file:'Try: fuse the ranks',lang:'py',code:`def rrf(rankings, k=60):
    score = defaultdict(float)
    for ranking in rankings:
        for rank, chunk_id in enumerate(ranking, start=1):
            score[chunk_id] += 1.0 / (k + rank)
    return sorted(score, key=score.get, reverse=True)

fused = rrf([dense_top20, bm25_top20])`}],
 say:`I use dense and BM25 together and fuse them with RRF, since ranks are comparable across retrievers and raw scores are not.`},

{id:'rerank',short:'Reranking',title:`Cross-encoder reranking`,
 body:[
  `A cross-encoder reads the question and one candidate chunk together and outputs a relevance score. Because it sees both, it catches distinctions a bi-encoder cannot (whose regulator, which year, which side of a negation). It is too slow to run over the whole corpus, so use it as a second stage: retrieve 20 to 100 candidates cheaply, rerank them, keep the top 3 to 8.`,
  `The reranker raises precision at the top, which is what the context window pays for. In the lab, dense search put the wrong chunk first for 20% of exact-lookup questions (precision@1 80%) while BM25 and the reranked hybrid reached 100%. The lab's reranker is a lexical stand-in (coverage, shared word pairs and a subject match), not a neural cross-encoder; the pattern is the same: cheap recall first, expensive precision second. Cost scales with the candidate count, so measure it.`],
 analogy:`A first screening by CV keywords, then an interviewer who reads each shortlisted CV against the job description.`,
 codes:[
  {file:'Instead of: sending the top 10 straight to the model',lang:'py',code:`context = "\\n".join(c.text for c in fused[:10])     # long, noisy, expensive`},
  {file:'Try: rerank the candidates, keep a few',lang:'py',code:`cands = fused[:30]
scores = cross_encoder.predict([(question, c.text) for c in cands])
context = [c for _, c in sorted(zip(scores, cands), reverse=True)[:4]]`}],
 say:`Hybrid for recall, a reranker for precision, and a small final context so the model reads less and reads better.`},

{id:'multihop',short:'Why vectors fail',title:`Why vector similarity fails on multi-hop and global questions`,
 body:[
  `Vector search finds chunks similar to the question. A multi-hop question ("Which regulator fined the parent of Verity Payments?") needs a chain: find Verity's parent in one document, then that parent's fine in another. The second document never mentions Verity, so no amount of similarity to the question finds it. In the lab, every single-pass retriever scored 0% evidence recall on these questions.`,
  `A global question ("Which risk themes dominate across all the filings?") needs aggregation over the whole corpus, not the five most similar chunks. Naive top-5 retrieval saw conduct risk from five documents; the truth was model risk 8, credit risk 7, conduct risk 6 across 20 firms. The fix is structure: a graph of entities and relations for hops, and community summaries for corpus-wide questions, or an agent that decomposes the question.`],
 analogy:`Asking "who is the boss of Alice's boss?" by looking only for pages that mention Alice: the answer lives on a page about someone else.`,
 codes:[
  {file:'Instead of: one retrieval for a two-hop question',lang:'py',code:`hits = retrieve("Which regulator fined the parent company of Verity Payments?", k=5)
answer = llm(question, hits)        # evidence recall 0%: the fine notice never mentions Verity`},
  {file:'Try: follow the relation, then retrieve the second fact',lang:'py',code:`parent = graph.neighbour("Verity Payments", "subsidiary_of")     # Northbridge Capital
fine   = retrieve(f"{parent} was fined by which regulator in 2025", k=3)
answer = llm(question, fine)        # 10 of 10 correct in the lab`}],
 say:`When the answer needs a chain of facts or a corpus-wide view, similarity search is the wrong tool alone; I add a graph or an agent loop.`},

{id:'kg',short:'Knowledge graph',title:`Knowledge graph construction and entity resolution`,
 body:[
  `A knowledge graph stores entities and typed relations (Verity Payments, subsidiary_of, Northbridge Capital). Build it by extracting entities and relations from text, with an LLM or, for regular documents, patterns; each extracted triple keeps its source document for citations. The graph then answers hops by traversal and supports aggregations.`,
  `Entity resolution is the step teams skip and regret: the same company appears as "Northbridge Capital", "Northbridge Capital Ltd" and "NORTHBRIDGE", and each spelling becomes a separate node, splitting its edges and exploding graph density. In the lab, extraction produced 40 distinct company mentions for 20 real companies. Normalising suffixes and case and matching to canonical names collapsed them to exactly 20, after which child-to-parent-to-fine traversal answered 10 of 10 questions. Evaluate extraction on a sample, because a missed or wrong relation is a silent wrong answer.`],
 analogy:`A contact list with duplicates: "Bob Smith", "Robert Smith" and "B. Smith" each hold part of the history until you merge them.`,
 codes:[
  {file:'Instead of: one node per mention string',lang:'py',code:`G.add_edge("Northbridge Capital Ltd", "Halden Group", rel="subsidiary_of")
G.add_edge("NORTHBRIDGE CAPITAL", "Orion Data", rel="relies_on")     # two nodes for one firm`},
  {file:'Try: resolve, then link',lang:'py',code:`def canon(mention):
    key = SUFFIX.sub("", mention).lower()           # drop plc/ltd, fold case
    return BY_NORMALISED.get(key) or unique_first_word_alias(key) or mention

for s, rel, o, doc in triples:
    G.add_edge(canon(s), canon(o), rel=rel, source=doc)`}],
 say:`I resolve entities before I trust the graph: duplicate nodes quietly split edges and break traversals.`},

{id:'graphrag',short:'GraphRAG',title:`Microsoft GraphRAG: communities, local and global search`,
 body:[
  `GraphRAG (introduced by Microsoft Research) builds a graph from the corpus with an LLM, detects communities with the Leiden algorithm (groups of densely connected entities, at several levels of hierarchy), and writes a summary for each community. Local search starts from the entities in the question and gathers their neighbourhood and the text units that mention them. Global search answers corpus-wide questions with map-reduce: each community summary produces a partial answer, and a final step combines them.`,
  `The lab uses regex extraction and label propagation, a simpler community method than Leiden, so treat its structure as a teaching model. It found 3 communities, wrote one summary each, and the reduce step returned the exact top risks (model 8, credit 7, conduct 6) that top-5 retrieval missed. The cost is indexing: LLM extraction and summarisation over the whole corpus, and re-doing it when documents change. Use GraphRAG when questions are relational or global; use plain hybrid RAG for lookups.`],
 analogy:`A newspaper's front page: reporters (community summaries) each cover a beat, and the editor (reduce step) combines their stories instead of reading every article.`,
 codes:[
  {file:'Instead of: top-5 chunks for a whole-corpus question',lang:'py',code:`hits = retrieve("Which risk themes dominate across all the firms?", k=5)   # sees 5 of 75 documents`},
  {file:'Try: map over community summaries, then reduce',lang:'py',code:`partials = [llm(f"List risk themes in: {c.summary}") for c in communities]   # map
answer   = llm("Combine into the dominant themes with counts:", partials)    # reduce`}],
 say:`GraphRAG pays an indexing cost to answer relational and corpus-wide questions: local search for entities, global search over community summaries.`},

{id:'hybridgraph',short:'Graph + vector',title:`Property graphs vs vector-graph hybrid traversal`,
 body:[
  `A property graph (Neo4j and similar) stores nodes and edges with properties and answers precise structural queries ([[MATCH (a)-[:SUBSIDIARY_OF]->(b)]]). A vector index finds nodes or chunks by meaning. A vector-graph hybrid uses each where it is strong: vector search finds the entry points from fuzzy text ("the Northbridge entity"), and graph traversal expands exact relations from there, then the text attached to the reached nodes becomes the context.`,
  `Keep provenance: every node and edge carries the chunk or document it came from, so answers can cite. Bound the traversal (hops and fan-out), because a hub node can pull in the whole graph and flood the context. Choose the graph database for traversal-heavy workloads, and a vector database with metadata for lookups; many teams use one system that stores both.`],
 analogy:`A map app: search finds the place by name (vector), and routing follows exact roads (graph).`,
 codes:[
  {file:'Instead of: traversal with no limits',lang:'py',code:`context = graph.expand(entry_node, hops=None)      # a hub node returns half the graph`},
  {file:'Try: vector entry, bounded expansion, cited text',lang:'py',code:`entries = vector_index.search(question, k=3)               # fuzzy entry points
nodes   = graph.expand(entries, rels=["subsidiary_of", "fined_by"], hops=2, max_nodes=30)
context = [(n.text, n.source_doc) for n in nodes]          # cite by source`}],
 say:`I use vectors to find entry points and the graph for exact, bounded relations, and I keep the source document on every node.`},

{id:'routing',short:'Routing',title:`Query routing, decomposition and Adaptive RAG`,
 body:[
  `Not every question deserves the same pipeline. A router classifies the query: a direct answer needs no retrieval, a lookup needs hybrid search, a relational question needs graph or multi-step retrieval, a corpus-wide question needs global search, and an out-of-scope request needs a refusal. Adaptive RAG is this idea as a policy: spend more retrieval effort only when the question needs it.`,
  `Decomposition splits a hard question into sub-questions whose answers feed each other. In the lab, a router sent parent-company questions to a two-hop plan: find the parent, then retrieve its fine. Single-pass retrieval answered 0 of 10 such questions; the routed plan answered 10 of 10 with an average of 3 retrieval calls, while single-hop questions stayed at 1 call. Keep the router cheap (rules or a small model) and log its decisions, because a wrong route looks like a wrong answer.`],
 analogy:`A hospital triage desk: a sprain goes to the clinic, a heart attack goes to emergency, and each gets the right amount of care.`,
 codes:[
  {file:'Instead of: one pipeline for everything',lang:'py',code:`answer = llm(question, retrieve(question, k=5))     # lookups, hops and aggregations all treated alike`},
  {file:'Try: route, then plan',lang:'py',code:`kind = router(question)          # direct | lookup | multi_hop | global | out_of_scope
if kind == "multi_hop":
    parent = answer_sub("who is the parent of X?")
    ctx = retrieve(f"{parent} fined by which regulator")
elif kind == "global":
    ctx = global_search(question)       # map-reduce over community summaries
elif kind == "out_of_scope":
    return REFUSAL`}],
 say:`I route by question type and decompose multi-hop questions, so effort goes where the question needs it.`},

{id:'selfcrag',short:'Self-RAG & CRAG',title:`Self-RAG, Corrective RAG and grading`,
 body:[
  `Self-RAG trains (or prompts) the model to reflect: decide whether to retrieve, judge whether each passage is relevant, and check whether its own answer is supported, using special reflection tokens or grader prompts. Corrective RAG (CRAG) adds an evaluator over the retrieved set; if the evidence is judged weak or wrong it triggers a fallback such as a rewritten query, a wider search or a web search, and filters the documents it keeps.`,
  `The common design is a grader inside a bounded loop: retrieve, grade the evidence, and either answer or run a corrective retrieval. The bound is essential. In the lab, a question with no answer in the corpus made the grader reject the evidence twice; with a cap of 3 retrieval calls it stopped and returned no answer instead of looping. An unbounded reflection loop burns tokens and time and, when the grader is miscalibrated, never ends.`],
 analogy:`A student who checks the textbook before answering, says "I can't find it" when it is not there, and does not keep rereading the same page forever.`,
 codes:[
  {file:'Instead of: an unbounded retry loop',lang:'py',code:`while not grade(question, ctx):          # never true for an unanswerable question
    ctx += retrieve(rewrite(question))`},
  {file:'Try: a capped corrective loop that can say "not found"',lang:'py',code:`ctx = retrieve(question, k=3)
for attempt in range(MAX_CORRECTIONS):       # for example 2
    if grade(question, ctx): break
    ctx += retrieve(question, k=3 + 3 * (attempt + 1))        # widen
if not grade(question, ctx):
    return "I could not find supporting evidence."            # abstain`}],
 say:`A grader decides between answering and a corrective retrieval, but the loop is capped and has a graceful way to say it found nothing.`},

{id:'tools',short:'Tools & context',title:`Multi-step tool use, MCP and context window management`,
 body:[
  `An agentic RAG system exposes retrieval and other actions as tools: [[search_docs]], [[graph_neighbours]], [[get_policy]]. The model chooses a tool, reads the result, and continues until it can answer. The Model Context Protocol (MCP) is a standard way to describe and call such tools across applications, so one retrieval service can serve many agents. Tool specs matter: clear names, narrow arguments and short, structured results make a model use them correctly.`,
  `The context window is a budget. Every tool result competes for it, models use information in the middle of a long context less reliably than at the start or end, and cost scales with tokens. Manage it: keep results small (top 3 to 5 reranked chunks), summarise or drop old tool results, place the most important evidence first or last, and cite by id rather than pasting full documents back.`],
 analogy:`A research assistant with a small desk: they fetch folders, read them, write notes and put the folders back, rather than piling every folder on the desk.`,
 codes:[
  {file:'Instead of: dumping everything into the prompt',lang:'py',code:`messages += [tool_result(search_docs(q, k=20))]     # 20 chunks per step, history grows without limit`},
  {file:'Try: small structured results and pruning',lang:'py',code:`TOOLS = [{"name": "search_docs", "description": "Hybrid search over filings. Returns up to 4 chunks with ids.",
          "input_schema": {"type": "object", "properties": {"query": {"type": "string"}, "k": {"type": "integer", "maximum": 5}}}}]

result = search_docs(q, k=4)                          # reranked, with source ids
messages = prune(messages, keep_last=2, summarise_older=True)`}],
 say:`I give the agent a few well-specified tools, keep results small and cited, and manage the context window as a budget.`},

{id:'semcache',short:'Semantic cache',title:`Semantic caching and its pitfalls`,
 body:[
  `A semantic cache stores earlier question-answer pairs and, for a new question, looks for a stored question whose embedding is close enough; on a hit it returns the stored answer without retrieval or generation. It cuts cost and latency for repetitive traffic. The risk is a false hit: two questions can be close in embedding space but mean different things.`,
  `The lab measured it. True paraphrases scored only 0.91 to 0.92 similarity, but a question that differed by a negation or a year scored up to 0.90. At threshold 0.8 the cache returned 5 of 15 wrong matches; at 0.9 it still returned 1; at 0.95 it returned none, but it also missed every paraphrase. Calibrate the threshold on your own paired data, exclude questions with negations, dates and numbers from fuzzy matching, and add a key for who is asking. A cache keyed only by question gave one user another user's restricted answer.`],
 analogy:`A receptionist who answers "what time do you open?" from memory, but must not answer "what time do you not open?" the same way, or tell one client another client's appointment.`,
 codes:[
  {file:'Instead of: a global cache keyed by similarity alone',lang:'py',code:`hit = cache.nearest(embed(question))
if hit.similarity >= 0.85: return hit.answer      # negations, other users, other dates all match`},
  {file:'Try: a scoped, conservative cache',lang:'py',code:`key_scope = (tenant_id, permission_scope_hash, index_version)
if has_negation_or_date(question): skip_cache()
hit = cache.nearest(embed(question), scope=key_scope)
if hit and hit.similarity >= TH_FROM_PAIRED_EVAL: return hit.answer`}],
 say:`A semantic cache needs a threshold calibrated on paired examples, a scope key for permissions and index version, and rules to skip risky questions.`},

{id:'prefixcache',short:'Prefix & speculative',title:`KV and prompt-prefix caching, speculative RAG and streaming`,
 body:[
  `Model providers can reuse the computed attention state (the KV cache) for an identical prompt prefix, charging much less for those tokens and answering faster. The cached part is the longest unchanged prefix, in blocks. So order the prompt from most stable to least stable: system prompt, tool definitions, then retrieved context, then the question. Anything that changes early (a timestamp at the top, reordered tools, a version string) invalidates everything after it. In the lab, a 3,930-token prompt saved 62% of input cost with a stable prefix, 38% when a version string changed near the end of the system prompt, and 0% with a timestamp at the top.`,
  `Speculative RAG drafts several candidate answers in parallel from different evidence subsets with a small model, then has a larger model verify and pick, trading extra compute for latency and quality. Streaming sends the first tokens as soon as the model produces them, and parallel retrieval runs dense, BM25 and graph lookups at the same time so latency is the slowest branch, not the sum.`],
 analogy:`A restaurant's mise en place: the unchanging prep is done first and reused for every order, and anything that changes the prep (a new base sauce) forces a restart.`,
 codes:[
  {file:'Instead of: volatile text at the top',lang:'py',code:`prompt = f"Today is {now}. {SYSTEM}\\n{TOOLS}\\n{context}\\n{question}"     # nothing is cacheable`},
  {file:'Try: stable first, volatile last, parallel retrieval',lang:'py',code:`prompt = [SYSTEM, TOOLS, context, f"Date: {now}\\n{question}"]       # shared prefix 2,700 tokens
dense, sparse, graph = await asyncio.gather(dense_search(q), bm25_search(q), graph_search(q))`}],
 say:`I order prompts from stable to volatile so the prefix cache works, run retrieval branches in parallel, and stream the answer.`},

{id:'eval',short:'Evaluation',title:`Evaluating RAG: RAGAS, TruLens and golden sets`,
 body:[
  `Evaluate the retriever and the generator separately, because a bad answer can come from either. Common metrics (RAGAS and TruLens implement versions of them): context precision (how much of what you retrieved is relevant), context recall (how much of the needed evidence you retrieved), faithfulness (whether the answer is supported by the context), and answer relevance or correctness (whether it answers the question). Most use an LLM as judge, so calibrate the judge against human labels.`,
  `Build a golden set with questions, gold evidence ids and expected answers, sliced by type (lookup, multi-hop, global, out-of-scope). In the lab, a single-pass system had context recall 0.83 and answer accuracy 0.67; the agentic loop reached recall 1.00 and accuracy 1.00, at lower context precision (0.61 against 0.67) because it retrieved more. A reader that guessed when evidence was missing scored faithfulness 0.77 against 1.00, which is how faithfulness catches hallucination that accuracy alone would blur.`],
 analogy:`A newsroom checks the sources (retrieval) and the wording (generation) separately; a wrong headline can come from either.`,
 codes:[
  {file:'Instead of: one overall score',lang:'py',code:`score = judge(question, answer)       # 0.74 - but which part failed?`},
  {file:'Try: component metrics by slice',lang:'py',code:`for slice_name, cases in golden.by_type():
    ctx_p = mean(precision(c.retrieved, c.gold) for c in cases)
    ctx_r = mean(recall(c.retrieved, c.gold)    for c in cases)
    faith = mean(supported(c.answer, c.retrieved) for c in cases)
    corr  = mean(c.answer == c.expected for c in cases)
    report(slice_name, ctx_p, ctx_r, faith, corr)`}],
 say:`I score retrieval and generation separately and by question type, and I calibrate any LLM judge against human labels.`},

{id:'acl',short:'Permissions',title:`ACL and permission-aware retrieval`,
 body:[
  `Retrieval can leak. If the index mixes documents with different audiences, a similar chunk may belong to a document the asking user must not see. Enforce permissions at retrieval time: store access-control metadata (tenant, group, classification) with every chunk, filter on the caller's entitlements inside the search, and never rely on the prompt to hide text the model has already been given.`,
  `Permissions must reach every cache and layer: a semantic cache keyed only by question returned one user's restricted answer to another in the lab, and a cache keyed by (question, permission scope) did not. The same holds for graph traversals (filter edges and nodes), community summaries (build them per audience or per scope, since a summary can leak facts from restricted sources) and logs. Test with a red-team set of cross-tenant questions.`],
 analogy:`A library with a restricted section: the librarian checks your card before fetching the book, instead of fetching it and asking you not to read.`,
 codes:[
  {file:'Instead of: hiding restricted text with a prompt instruction',lang:'py',code:`ctx = retrieve(question)                 # includes restricted chunks
prompt = "Do not reveal restricted information.\\n" + ctx`},
  {file:'Try: filter by entitlements inside retrieval and key the cache',lang:'py',code:`ctx = retrieve(question, filter={"acl": {"$in": user.groups}})
cache_key = (normalise(question), user.permission_scope_hash, index_version)`}],
 say:`Permissions are enforced inside retrieval and in every cache and summary, never by asking the model to keep a secret.`}
];
