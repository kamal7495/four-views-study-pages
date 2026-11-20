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
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Build the corpus and cut it into chunks`,
 what:`Build a financial and regulatory document pipeline. The documents are synthetic (fictional firms, regulators and fines, generated with a fixed seed by [[rag/corpus.py]]): 75 short documents with filings, supplier contracts, enforcement notices and commentary, plus questions that need one document, an exact fact, or a chain of two. The project is in [[src/labs/rag]] and uses only the Python standard library (3.10+).`,
 files:[{name:`setup.sh`,lang:`py`,code:`cd src/labs/rag
python lab.py chunking      # no packages to install`},
  {name:`rag/corpus.py (chunking, abridged)`,lang:`py`,code:`def chunks(docs, size=2, overlap=1, ctx=False):
    """Sentence-window chunks: \`size\` sentences, stepping by size - overlap. Each chunk remembers its document."""
    out = []
    for d in docs:
        sents = [s.strip() + "." for s in d["text"].replace("..", ".").split(".") if s.strip()]
        step = max(1, size - overlap)
        for i in range(0, len(sents), step):
            piece = " ".join(sents[i:i + size])
            if ctx: piece = f"[{d['companies'][0]}] " + piece        # contextual retrieval: name the subject in every chunk
            out.append({"id": f"{d['id']}#{i // step}", "doc": d["id"], "text": piece})
            if i + size >= len(sents):
                break
    return out`}],
 hood:`Look at the last line of the output. In a two-sentence chunk the regulator sentence begins "Its principal regulator is...", so the chunk no longer says which firm it describes. That is why dense recall is 10% for one- and two-sentence chunks, 95% for whole documents and 100% once each chunk is prefixed with its subject (contextual retrieval). Every later step uses the contextual chunks.`,
 run:{cmd:`$ python lab.py chunking
75 documents, 1975 words; 20 single-hop, 5 exact-lookup and 16 multi-hop questions
chunking               chunks  dense recall (single)  dense recall (multi)
1 sentence               170                   10%                    0%
2 sentences              115                   10%                    0%
whole doc (4)             75                   95%                    0%
2 sentences + context    115                  100%                    0%

why: in the plain 2-sentence chunks the regulator sentence starts with 'Its principal regulator is...':
   It is the parent company of its group. Its principal regulator is the`}},

{title:`Dense vs BM25, and how an HNSW index behaves`,
 what:`Compare a dense retriever (a hashed bag-of-words embedding standing in for a bi-encoder) with BM25. Then look inside an approximate nearest-neighbour index: an HNSW graph built from scratch over 6,000 vectors, measured against exact search at several [[efSearch]] settings, with a filter and with deletes.`,
 files:[{name:`rag/retrieve.py (BM25 and HNSW search, abridged)`,lang:`py`,code:`class BM25:
    def __init__(self, chunks, k1=1.2, b=0.75):
        self.chunks, self.k1, self.b = chunks, k1, b
        self.tf = [Counter(toks(c["text"])) for c in chunks]
        self.len = [sum(t.values()) for t in self.tf]; self.avg = sum(self.len) / len(self.len)
        df = Counter(w for t in self.tf for w in t); n = len(chunks)
        self.idf = {w: math.log(1 + (n - d + .5) / (d + .5)) for w, d in df.items()}
        self.inv = defaultdict(list)
        for i, t in enumerate(self.tf):
            for w in t: self.inv[w].append(i)
    def search(self, q, k=5):
        scores = defaultdict(float)
        for w in toks(q):
            for i in self.inv.get(w, ()):
                f = self.tf[i][w]
                scores[i] += self.idf[w] * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * self.len[i] / self.avg))
        return heapq.nlargest(k, ((s, i) for i, s in scores.items()))

    def search(self, q, k=10, ef=40):
        ep = [self.entry]
        for l in range(self.maxl, 0, -1): ep = [self._search_layer(q, ep, 1, l)[0][1]]
        return [e for _, e in self._search_layer(q, ep, max(ef, k), 0)[:k]]`}],
 hood:`Raising efSearch buys recall with latency: 82% at 10, 96% at 40, 100% at 160, from 0.27 to 1.72 ms, against 6.16 ms for exact search over the same vectors. The graph does not like filters or deletes: a filter that keeps 2% of vectors, applied to the top 10, left 0.2 results per query, and asking the graph for 1,200 candidates first restored recall to 100%. After tombstoning half of the vectors only about half of the 10 slots filled. Times are plain Python on one core, so only the ratios transfer to a real engine.`,
 run:{cmd:`$ python lab.py hnsw
6,000 vectors, 32 dimensions, M=12, efConstruction=64: built in 8.2 s, 4 layers
efSearch  recall@10   ms/query
      10        82%       0.28
      20        91%       0.38
      40        96%       0.57
      80        99%       0.98
     160       100%       1.71
brute force exact: 100% recall, 6.06 ms/query

$ python lab.py hnswfilter
filter selectivity  results returned (of 10)  recall of the true filtered top 10   [top 10 from the graph, then filter]
              50%                     5.1                                 51%
              10%                     1.1                                 11%
               2%                     0.2                                  2%
asking the graph for 1,200 candidates (efSearch 1200) before filtering to the 2% subset: recall 100% (filtered search has to widen the candidate list or filter during traversal)
after tombstoning 50% of the vectors (marked deleted, graph unchanged): 5.2 results per query, recall 52%; rebuild or repair the graph`}},

{title:`Hybrid search: dense, BM25, RRF and a reranker`,
 what:`Merge the two ranked lists with Reciprocal Rank Fusion, then rerank the 20 best candidates and keep three. The reranker scores the question and each chunk together; here it is a lexical stand-in (query coverage, shared word pairs and a subject match) rather than a neural cross-encoder.`,
 files:[{name:`rag/retrieve.py (RRF and rerank)`,lang:`py`,code:`# ---------- fusion ----------
def rrf(rankings, k=60, top=5):
    """Reciprocal Rank Fusion: score = sum over lists of 1 / (k + rank). Uses ranks only, so scores need no calibration."""
    s = defaultdict(float)
    for r in rankings:
        for rank, (_, i) in enumerate(r, 1): s[i] += 1.0 / (k + rank)
    return [(sc, i) for i, sc in sorted(s.items(), key=lambda x: -x[1])[:top]]

# ---------- reranker: scores the (query, chunk) pair together; a lexical stand-in for a cross-encoder ----------
def rerank(q, chunks, cands, top=3):
    qt = toks(q); qb = set(zip(qt, qt[1:])); out = []
    for _, i in cands:
        ct = toks(chunks[i]["text"]); cs = set(ct); cb = set(zip(ct, ct[1:]))
        cover = sum(1 for w in set(qt) if w in cs) / max(1, len(set(qt)))          # how much of the query this chunk covers
        phrase = len(qb & cb) / max(1, len(qb))                                    # shared word pairs, order-aware
        m = re.match(r"\\[(.+?)\\]", chunks[i]["text"])
        subject = 1.0 if m and m.group(1).lower() in q.lower() else 0.0          # does the chunk's subject appear in the question?
        out.append((0.45 * cover + 0.2 * phrase + 0.35 * subject, i))
    return sorted(out, reverse=True)[:top]`}],
 hood:`On exact-lookup questions (a firm fined a named amount for a named reason), dense search put the right chunk first only 80% of the time, BM25 100%, plain RRF 80%, and RRF plus rerank 100%: precision at the top is what the reranker buys. All of them score 0% on multi-hop questions, because no single retrieval can find a document that never mentions the firm in the question. The second command shows why RRF fuses ranks: raw BM25 scores spanned about 40 times the range of the cosine scores.`,
 run:{cmd:`$ python lab.py hybrid
system                          lookup recall@3   lookup precision@1   multi-hop recall@3
dense only (top 3)                         100%                  80%                   0%
BM25 only (top 3)                          100%                 100%                   0%
hybrid RRF k=60 (top 3)                    100%                  80%                   0%
hybrid RRF k=1 (top 3)                     100%                  80%                   0%
hybrid RRF + rerank (top 3)                100%                 100%                   0%

example: Who is the principal regulator of Northbridge Capital?
  dense: D001#1 (0.59), D013#1 (0.49), D001#2 (0.49)
  bm25: D001#1 (7.99), D013#1 (7.51), D001#2 (7.26)
  raw scores are not comparable (cosine 0-1 vs BM25 unbounded), which is why RRF fuses ranks, not scores

$ python lab.py fusion
dense cosine scores:  0.07 .. 0.48     BM25 scores: 1.77 .. 18.17
sum of raw scores lets BM25 move the total about 40 times more than dense does; RRF uses only the ranks (1/(60+rank)), so both lists count the same
example: Which firm was fined 20 million pounds for market conduct?
  rank  dense id (score)         bm25 id (score)
     1  D043#0     (0.40)        D041#0     (17.03)
     2  D044#0     (0.35)        D044#0     (13.50)
     3  D041#0     (0.31)        D043#0     (12.59)`}},

{title:`Build a GraphRAG index: extract relations and resolve entities`,
 what:`Extract relations from the documents with patterns (an LLM would do this on messy text), keeping the source document on every triple, then resolve the entity mentions so each company becomes one node.`,
 files:[{name:`rag/graphrag.py (extraction and resolution)`,lang:`py`,code:`SUFFIX = re.compile(r"\\s+(plc|ltd|limited|inc|corp)\\.?$", re.I)
def normalise(m): return SUFFIX.sub("", m.strip()).lower()

def extract(docs):
    """Returns relation triples with the raw mention strings exactly as the documents wrote them."""
    rels = []
    for d in docs:
        t = d["text"]
        m = re.match(r"(.+?) is a financial services firm", t)
        subj = m.group(1) if m else None
        if subj:
            p = re.search(r"wholly owned subsidiary of (.+?)\\.", t)
            if p: rels.append((subj, "subsidiary_of", p.group(1), d["id"]))
            r = re.search(r"principal regulator is the (.+?)\\. Management identifies (.+?) and (.+?) as principal risks", t)
            if r:
                rels.append((subj, "regulated_by", r.group(1), d["id"]))
                rels.append((subj, "has_risk", r.group(2), d["id"])); rels.append((subj, "has_risk", r.group(3), d["id"]))
        s = re.match(r"(.+?) relies on (.+?) for settlement", t)
        if s: rels.append((s.group(1), "relies_on", s.group(2), d["id"]))
        f = re.match(r"In 2025 the (\\w+) fined (.+?) (\\d+) million pounds for (.+?)\\.", t)
        if f: rels.append((f.group(2), "fined_by", f.group(1), d["id"]))
    return rels

def resolve(rels, canon_names):
    """Entity resolution: strip legal suffixes and case, then match to a canonical name or a unique first-word alias."""
    by_norm = {normalise(n): n for n in canon_names}
    by_first = defaultdict(set)
    for n in canon_names: by_first[n.split()[0].lower()].add(n)
    def canon(m):
        k = normalise(m)
        if k in by_norm: return by_norm[k]
        cands = by_first.get(k, set())
        return next(iter(cands)) if len(cands) == 1 else m
    return [(canon(s), r, canon(o) if r in ("subsidiary_of", "relies_on") else o, d) for s, r, o, d in rels]`}],
 hood:`Extraction found 99 relations, but the documents spell the same firm several ways (plc, Ltd, upper case, first word only), giving 40 company nodes for 20 firms. Each spelling holds only part of the firm's edges, so a traversal from "Verity Payments" to its parent can end on a node that has no fine edge. After resolution there are exactly 20 nodes, and the two-hop traversal (child, parent, fined_by) answers 10 of 10 questions that single-pass retrieval could not.`,
 run:{cmd:`$ python lab.py graph
relations extracted: 99  (Counter({'has_risk': 40, 'regulated_by': 20, 'relies_on': 20, 'subsidiary_of': 14, 'fined_by': 5}))
distinct company mentions before resolution: 40
distinct company nodes after resolution:    20  (true companies: 20)
example mentions of one entity: ['Northbridge Capital', 'Northbridge Capital Ltd']
without resolution the graph would hold 40 company nodes for 20 real companies: each firm appears under about 2.0 names, so its edges are split across duplicates
graph traversal (child -> parent -> fined_by) answers 10 of 10 parent-fine questions correctly`}},

{title:`Communities and global search`,
 what:`Group the entities into communities, summarise each community, and answer a corpus-wide question by map-reduce: each community returns its risk counts, and a final step combines them. Compare with plain top-5 retrieval.`,
 files:[{name:`rag/graphrag.py (communities)`,lang:`py`,code:`def label_propagation(nodes, edges, rounds=10):
    """Communities by label propagation: each node repeatedly adopts the most common label among its neighbours (a simple stand-in for Leiden)."""
    nbr = defaultdict(list)
    for a, b in edges: nbr[a].append(b); nbr[b].append(a)
    label = {n: n for n in nodes}
    for _ in range(rounds):
        changed = False
        for n in sorted(nodes):
            if not nbr[n]: continue
            c = Counter(label[x] for x in nbr[n]); best = max(sorted(c), key=lambda k: (c[k], k))
            if c[best] > c[label[n]] or (c[best] == c[label[n]] and best < label[n]): label[n] = best; changed = True
        if not changed: break
    comms = defaultdict(list)
    for n, l in label.items(): comms[l].append(n)
    return sorted(comms.values(), key=lambda c: -len(c))`},
  {name:`lab.py (global search, abridged)`,lang:`py`,code:`elif cmd == "global":
    rels = graphrag.resolve(graphrag.extract(docs), corpus.COMPANIES)
    edges = [(s, o) for s, r, o, _ in rels if r in ("subsidiary_of", "relies_on")]
    comps = graphrag.label_propagation(set(corpus.COMPANIES), edges)
    risks = defaultdict(list)
    for s, r, o, _ in rels:
        if r == "has_risk": risks[s].append(o)
    print(f"communities: {len(comps)}  sizes {[len(c) for c in comps]}")
    true = Counter(x for v in facts["risks"].values() for x in v)
    print("question: Which risk themes dominate across the firms?   truth:", true.most_common(3))
    # naive RAG: the top 5 chunks for the question
    ch, dn, bm = setup(2, 1); q = "Which risk themes dominate across all the firms in the filings?"
    hits = rt.rrf([dn.search(q, 20), bm.search(q, 20)], 60, 5)
    naive = Counter(r for _, i in hits for r in rt.RISK_RE.findall(ch[i]["text"])) if hasattr(rt, "RISK_RE") else None
    cnt = Counter()
    for _, i in hits:
        for r in corpus.RISKS:
            if r in ch[i]["text"]: cnt[r] += 1
    print("naive RAG (top 5 chunks) sees only:", cnt.most_common(3), f"from {len(set(ch[i]['doc'] for _, i in hits))} documents")
    # global search: map over communities (a summary per community), then reduce
    summaries = []
    for c in comps:
        cr = Counter(x for n in c for x in risks.get(n, [])); summaries.append((c, cr))
    reduce = Counter()
    for c, cr in summaries: reduce.update(cr)
    print("GraphRAG global search: map step wrote", len(summaries), "community summaries; reduce step ->", reduce.most_common(3))
    print("local question (one entity) uses entity neighbourhoods instead; global questions use community summaries")`}],
 hood:`Top-5 retrieval answers a whole-corpus question from five documents and sees only conduct risk. The map step produced one summary per community (3 communities), and the reduce step returned model risk 8, credit risk 7, conduct risk 6, which is exactly the truth. Microsoft's GraphRAG uses the Leiden algorithm for communities and an LLM for the summaries; label propagation is a simpler stand-in with the same role. The price is indexing: extraction and summarisation over everything, repeated when documents change.`,
 run:{cmd:`$ python lab.py global
communities: 3  sizes [14, 4, 2]
question: Which risk themes dominate across the firms?   truth: [('model risk', 8), ('credit risk', 7), ('conduct risk', 6)]
naive RAG (top 5 chunks) sees only: [('conduct risk', 4), ('climate risk', 1)] from 5 documents
GraphRAG global search: map step wrote 3 community summaries; reduce step -> [('model risk', 8), ('credit risk', 7), ('operational risk', 6)]
local question (one entity) uses entity neighbourhoods instead; global questions use community summaries`}},

{title:`Wrap it in an agentic loop: router, grader, corrective fallback`,
 what:`Add a router that classifies the question, a two-hop plan for parent-company questions, a grader that checks whether the context supports an answer, and a corrective retrieval that widens the search. The loop is capped, and it can abstain.`,
 files:[{name:`lab.py (agent, abridged)`,lang:`py`,code:`    def route(q): return "multi" if re.search(r"parent company of|supplier of", q) else "single"
    def grade(q, ctx): return reader(q, ctx) is not None          # does the context contain what is needed to answer?
    def agentic_answer(q, max_loops=3):
        ctx, calls, kind = texts(hybrid(q)), 1, route(q)
        steps = [f"route={kind}"]
        if kind == "multi" and "parent company of" in q:
            ent = re.search(r"parent company of (.+?)\\?", q).group(1)
            par = re.search(r"wholly owned subsidiary of ([A-Za-z ]+?)\\.", texts(hybrid(f"{ent} subsidiary of which parent company")))
            calls += 1; steps.append(f"hop 1: parent of {ent} = {par.group(1) if par else '?'}")
            if par: ctx += " " + texts(hybrid(f"{par.group(1)} was fined by which regulator in 2025", 3)); calls += 1; steps.append(f"hop 2: fine of {par.group(1)}")
        loops = 0
        while not grade(q, ctx) and loops < max_loops - 1:                  # corrective step: widen retrieval, then stop
            loops += 1; calls += 1; steps.append(f"grader: unsupported -> corrective retrieval (top {3 + 3 * loops})")
            ctx += " " + texts(hybrid(q, 3 + 3 * loops))
        ans = reader(q, ctx)
        return ans if grade(q, ctx) else None, ctx, calls, steps`}],
 hood:`Single-hop questions stay at one retrieval call. Multi-hop questions go from 0 of 10 correct to 10 of 10, at an average of 3 retrieval calls. The last line is the safety case: a question about a firm that is not in the corpus makes the grader reject the evidence twice, and the cap stops the loop after 3 calls with no answer. Without the cap, a grader that is never satisfied would loop forever.`,
 run:{cmd:`$ python lab.py agent
single  questions (20): naive single-pass 20/20 correct, agentic 20/20 correct, avg retrieval calls 1.0
multi   questions (10): naive single-pass 0/10 correct, agentic 10/10 correct, avg retrieval calls 3.0

trace for: Which regulator fined the parent company of Verity Payments?
   route=multi
   hop 1: parent of Verity Payments = Northbridge Capital
   hop 2: fine of Northbridge Capital
   answer: ECB (expected ECB), 3 retrieval calls

unanswerable question: route=single; grader: unsupported -> corrective retrieval (top 6); grader: unsupported -> corrective retrieval (top 9) -> answer None, stopped after 3 calls (cap 3)`}},

{title:`Add a semantic cache, and the permission scope it needs`,
 what:`Put a cache in front of the pipeline that matches new questions to earlier ones by embedding similarity. Measure how similar paraphrases and different-meaning questions really are, then check what happens when two users with different permissions ask the same question.`,
 files:[{name:`lab.py (cache, abridged)`,lang:`py`,code:`elif cmd == "cache":
    base = ["Halden Group", "Orion Data Services", "Marlowe Insurance", "Cobalt Bank", "Harlow Custody"]
    pairs = []
    for c in base:
        q = f"Who is the principal regulator of {c}?"
        pairs.append((q, f"Which regulator is the principal regulator for {c}?", "hit"))          # a true paraphrase
        pairs.append((q, f"Which firms is the principal regulator of {c} not responsible for?", "miss"))    # negation: different meaning
        other = [x for x in base if x != c][0]
        pairs.append((q, f"Who is the principal regulator of {other}?", "miss"))                   # different entity
        pairs.append((q, f"Who was the principal regulator of {c} in 2019?", "miss"))              # different time
    sims = [(rt.dot(rt.embed(a), rt.embed(b)), kind, b) for a, b, kind in pairs]
    print("pair type                         similarity (min .. max)")
    for kind, name in (("hit", "true paraphrase (should hit)"), ("miss", "different meaning (must miss)")):
        v = [x[0] for x in sims if x[1] == kind]; print(f"{name:<33} {min(v):.2f} .. {max(v):.2f}   n={len(v)}")
    print("\\nthreshold  hits on paraphrases  false hits on different meanings")
    for th in (0.5, 0.6, 0.7, 0.8, 0.9, 0.95):
        h = sum(1 for x in sims if x[1] == "hit" and x[0] >= th); f = sum(1 for x in sims if x[1] == "miss" and x[0] >= th)
        print(f"{th:>9.2f}  {h:>8} of {sum(1 for x in sims if x[1]=='hit')}  {f:>16} of {sum(1 for x in sims if x[1]=='miss')}")
    worst = max((x for x in sims if x[1] == "miss"), key=lambda x: x[0]); print(f"closest wrong match ({worst[0]:.2f}): {worst[2]}")
    # permission-aware cache
    print("\\npermission scope: two users ask the same question; one may read restricted documents")
    users = {"analyst-A": "restricted", "analyst-B": "public"}
    answers = {"restricted": "Fine of 35 million pounds (restricted enforcement file)", "public": "No public information on a fine"}
    cache_global, cache_scoped, leaks_g, leaks_s = {}, {}, 0, 0
    q = "Has Halden Group been fined?"
    for u, scope in users.items():
        a = answers[scope]
        if q in cache_global and cache_global[q] != a: leaks_g += 1
        cache_global.setdefault(q, a)
        key = (q, scope)
        if key in cache_scoped and cache_scoped[key] != a: leaks_s += 1
        cache_scoped.setdefault(key, a)
    print(f"cache keyed by question only: user B received analyst A's restricted answer: {'yes' if leaks_g else 'no'}; cache keyed by (question, permission scope): {'yes' if leaks_s else 'no'}")`}],
 hood:`True paraphrases scored 0.91 to 0.92, but a negation or a year changed the meaning and still scored up to 0.90, so no threshold separates them cleanly: 0.8 gave 5 wrong matches of 15, 0.9 still gave 1, and 0.95 gave none while missing every paraphrase. The closest wrong match was the same question about 2019. A real embedding model separates these better than this hashed one, but the lesson is the same: calibrate on paired examples. The permission test is not a threshold issue at all: a cache keyed only by question handed analyst A's restricted answer to user B.`,
 run:{cmd:`$ python lab.py cache
pair type                         similarity (min .. max)
true paraphrase (should hit)      0.91 .. 0.92   n=5
different meaning (must miss)     0.38 .. 0.90   n=15

threshold  hits on paraphrases  false hits on different meanings
     0.50         5 of 5                10 of 15
     0.60         5 of 5                10 of 15
     0.70         5 of 5                10 of 15
     0.80         5 of 5                 5 of 15
     0.90         5 of 5                 1 of 15
     0.95         0 of 5                 0 of 15
closest wrong match (0.90): Who was the principal regulator of Orion Data Services in 2019?

permission scope: two users ask the same question; one may read restricted documents
cache keyed by question only: user B received analyst A's restricted answer: yes; cache keyed by (question, permission scope): no`}},

{title:`Add prompt-prefix caching`,
 what:`Order the prompt so the unchanging parts come first and compute how much of the input cost a provider's prefix cache saves in five situations. The provider caches the longest identical prefix in blocks of 128 tokens, and cached tokens are billed at a tenth of the normal price.`,
 files:[{name:`lab.py (prefix cache, abridged)`,lang:`py`,code:`    # prefix caching
    print("\\nprefix cache (provider caches the longest identical prefix, in blocks of 128 tokens):")
    SYS, TOOLS, CTX, QN, BLOCK = 1800, 900, 1200, 30, 128
    def cached(prefix_len): return (prefix_len // BLOCK) * BLOCK
    total = SYS + TOOLS + CTX + QN; price_in, price_cached = 1.0, 0.1
    def saved(pl): c = cached(pl); return 1 - ((total - c) * price_in + c * price_cached) / (total * price_in)
    cases = [("system + tools first, context last", SYS + TOOLS), ("timestamp at the top of the system prompt", 0),
             ("version string edited at token 1,790", 1790), ("tools reordered between requests", SYS), ("same prompt, new retrieved context only", SYS + TOOLS)]
    print(f"prompt = {SYS} system + {TOOLS} tools + {CTX} context + {QN} question = {total} tokens")
    for name, pl in cases: print(f"  {name:<44} shared prefix {pl:>5} -> cached {cached(pl):>5} tokens, input cost saved {saved(pl) * 100:>3.0f}%")`}],
 hood:`The same 3,930-token prompt saved 62% of input cost when the system prompt and tool definitions came first and only the context and question varied. A version string edited near token 1,790 kept only the first 1,664 tokens (38% saved), reordered tools kept the system prompt (41%), and a timestamp at the top of the system prompt made the prefix zero (0%). Prefix caching rewards stable ordering, so treat the head of the prompt as code that needs review.`,
 run:{cmd:`$ python lab.py cache      # prefix section
prefix cache (provider caches the longest identical prefix, in blocks of 128 tokens):
prompt = 1800 system + 900 tools + 1200 context + 30 question = 3930 tokens
  system + tools first, context last           shared prefix  2700 -> cached  2688 tokens, input cost saved  62%
  timestamp at the top of the system prompt    shared prefix     0 -> cached     0 tokens, input cost saved   0%
  version string edited at token 1,790         shared prefix  1790 -> cached  1664 tokens, input cost saved  38%
  tools reordered between requests             shared prefix  1800 -> cached  1792 tokens, input cost saved  41%
  same prompt, new retrieved context only      shared prefix  2700 -> cached  2688 tokens, input cost saved  62%`}},

{title:`Evaluate with RAGAS-style metrics`,
 what:`Score the pipeline on 30 questions with four metrics: context precision, context recall, faithfulness and answer correctness. The metrics here are deterministic implementations over the lab's gold evidence; RAGAS and TruLens compute versions of them with an LLM judge. Include a reader that guesses when evidence is missing to see which metric catches it.`,
 files:[{name:`lab.py (metrics, abridged)`,lang:`py`,code:`        def score(name, answer_fn):
            cp = cr = fa = ar = 0
            for q in typed:
                out = answer_fn(q["q"]); ans, ctx = out[0], out[1]
                got_docs = {c["doc"] for c in ch if c["text"] in ctx}
                rel = [c for c in ch if c["text"] in ctx]
                cp += sum(c["doc"] in q["gold"] for c in rel) / max(1, len(rel))                       # context precision: retrieved chunks that are relevant
                cr += sum(g in got_docs for g in q["gold"]) / len(q["gold"])                           # context recall: gold evidence that was retrieved
                fa += (ans is None) or (re.search(rf"\\b{ans}\\b|{corpus.REGULATORS[ans]}", ctx) is not None)  # faithfulness: the answer is supported by the context
                ar += ans == q["key"]                                                                  # answer correctness
            n = len(typed); print(f"{name:<22} {cp / n:>10.2f} {cr / n:>10.2f} {fa / n:>12.2f} {ar / n:>10.2f}")`}],
 hood:`The agentic loop raised context recall from 0.83 to 1.00 and answer accuracy from 0.67 to 1.00, with context precision slightly lower (0.61 against 0.67) because it retrieved more chunks. The guessing reader kept the same recall and accuracy as the naive pipeline but its faithfulness fell to 0.77: it gave answers the context did not support. Accuracy alone would have hidden that. The embedding mismatch check is in the same output: the same index queried with a different embedding model scored 0%.`,
 run:{cmd:`$ python lab.py ragas
30 questions: 20 single-hop, 10 multi-hop
pipeline               ctx prec.  ctx recall  faithfulness  answer ok
naive hybrid, 1 pass         0.67       0.83         1.00       0.67
agentic loop                 0.61       1.00         1.00       1.00
naive + guessing reader       0.67       0.83         0.77       0.67
faithfulness counts an answer as supported only if the regulator appears in the retrieved context; a reader that guesses when evidence is missing is caught by it

$ python lab.py mismatch
documents embedded with model A; queries embedded with model A: recall@3 100%
documents embedded with model A; queries embedded with model B: recall@3 0%
both models return unit vectors of the same dimension, so nothing raises an error`}},

{title:`Measure latency before and after reranking and caching`,
 what:`Scale the corpus to 4,075 documents (8,115 chunks) and measure p50 and p99 latency over 300 questions for each configuration, then put a cache in front using a stream where questions repeat.`,
 files:[{name:`lab.py (benchmark, abridged)`,lang:`py`,code:`elif cmd == "bench":
    import random as _r
    R = _r.Random(5)
    noise = [{"id": f"N{i:05d}", "kind": "commentary", "companies": [R.choice(corpus.COMPANIES)],
              "text": f"Analysts note that {R.choice(corpus.RISKS)} remains a sector wide concern for {R.choice(corpus.COMPANIES)} and peers. {R.choice(list(corpus.REGULATORS))} guidance on {R.choice(['capital buffers','reporting','outsourcing','stress testing'])} is expected this year. Filing {i} mentions {R.choice(corpus.RISKS)} and {R.choice(corpus.PEOPLE)}."} for i in range(4000)]
    big = docs + noise; ch = corpus.chunks(big, 2, 1, True); dn, bm = rt.Dense(ch), rt.BM25(ch)
    print(f"index: {len(big):,} documents, {len(ch):,} chunks, {rt.DIM}-dimension vectors (plain Python on one core, so absolute times are far slower than a production engine)")
    queries = [q["q"] for q in qs for _ in range(1)] * 10; R.shuffle(queries); queries = queries[:300]
    def p(v, x): v = sorted(v); return v[min(len(v) - 1, int(len(v) * x))]
    def timeit(fn, qs_):
        t = []
        for q in qs_:
            t0 = time.perf_counter(); fn(q); t.append((time.perf_counter() - t0) * 1000)
        return t
    hy = lambda q: rt.rrf([dn.search(q, 20), bm.search(q, 20)], 60, 20)
    rows = [("dense only", lambda q: dn.search(q, 3)), ("BM25 only", lambda q: bm.search(q, 3)), ("hybrid RRF (top 20)", hy), ("hybrid + rerank (top 3)", lambda q: rt.rerank(q, ch, hy(q), 3))]
    print("pipeline                         p50 ms    p99 ms")
    base = None
    for name, fn in rows:
        t = timeit(fn, queries); print(f"{name:<30} {p(t, .5):>8.1f}  {p(t, .99):>8.1f}")
        if name.startswith("hybrid + rerank"): base = t
    # semantic cache in front: exact-normalised lookup first, then embedding similarity over cached entries
    cache, cvec = {}, []
    def cached(q):
        key = re.sub(r"\\W+", " ", q.lower()).strip()
        if key in cache: return cache[key]
        qv = rt.embed(q)
        for v, k in cvec:
            if rt.dot(qv, v) >= 0.97: return cache[k]
        r = rt.rerank(q, ch, hy(q), 3); cache[key] = r; cvec.append((qv, key)); return r
    stream = [R.choice(queries[:60]) for _ in range(300)]                         # a skewed stream: many repeats
    t = timeit(cached, stream); hit_rate = 1 - len(cache) / len(stream)
    print(f"{'+ cache (threshold 0.97)':<30} {p(t, .5):>8.1f}  {p(t, .99):>8.1f}   hit rate {hit_rate * 100:.0f}% on a stream with 60 distinct questions out of 300")
    print("p99 stays high with a cache because a miss still pays the full path; the cache lowers the median and the cost, not the tail")`}],
 hood:`In this pure-Python lab the dense scan over 8,115 vectors dominates at about 49 ms, so BM25 (0.3 ms) is far cheaper, hybrid costs the dense scan plus almost nothing, and reranking 20 candidates adds only about 0.1 ms. The cache brought the median to roughly zero with an 88% hit rate, but p99 stayed at about 50 ms, because every miss pays the full path. Caches cut the median and the cost, not the tail; an ANN index (step 2) is what shrinks the dense scan. Absolute numbers will differ in a real stack.`,
 run:{cmd:`$ python lab.py bench
index: 4,075 documents, 8,115 chunks, 256-dimension vectors (plain Python on one core, so absolute times are far slower than a production engine)
pipeline                         p50 ms    p99 ms
dense only                         47.6      52.9
BM25 only                           0.3       0.8
hybrid RRF (top 20)                48.2      58.7
hybrid + rerank (top 3)            48.3      56.0
+ cache (threshold 0.97)            0.0      49.3   hit rate 88% on a stream with 60 distinct questions out of 300
p99 stays high with a cache because a miss still pays the full path; the cache lowers the median and the cost, not the tail`}}
];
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
