// Builds data-2-steps.js from the lab code and its recorded output (src/labs/rag).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'rag');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
rd('out/all.txt').split(/^## /m).slice(1).forEach(b => { const i = b.indexOf('\n'); out[b.slice(0, i).trim()] = b.slice(i + 1).replace(/\s+$/, ''); });
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const retrieve = rd('rag/retrieve.py'), graphrag = rd('rag/graphrag.py'), lab = rd('lab.py'), corpus = rd('rag/corpus.py');
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const steps = [
 { title: 'Build the corpus and cut it into chunks',
   what: 'Build a financial and regulatory document pipeline. The documents are synthetic (fictional firms, regulators and fines, generated with a fixed seed by [[rag/corpus.py]]): 75 short documents with filings, supplier contracts, enforcement notices and commentary, plus questions that need one document, an exact fact, or a chain of two. The project is in [[src/labs/rag]] and uses only the Python standard library (3.10+).',
   files: [f('setup.sh', 'cd src/labs/rag\npython lab.py chunking      # no packages to install'), f('rag/corpus.py (chunking, abridged)', cut(corpus, 'def chunks(', 'if __name__'))],
   hood: 'Look at the last line of the output. In a two-sentence chunk the regulator sentence begins "Its principal regulator is...", so the chunk no longer says which firm it describes. That is why dense recall is 10% for one- and two-sentence chunks, 95% for whole documents and 100% once each chunk is prefixed with its subject (contextual retrieval). Every later step uses the contextual chunks.',
   run: { cmd: run('chunking') } },
 { title: 'Dense vs BM25, and how an HNSW index behaves',
   what: 'Compare a dense retriever (a hashed bag-of-words embedding standing in for a bi-encoder) with BM25. Then look inside an approximate nearest-neighbour index: an HNSW graph built from scratch over 6,000 vectors, measured against exact search at several [[efSearch]] settings, with a filter and with deletes.',
   files: [f('rag/retrieve.py (BM25 and HNSW search, abridged)', cut(retrieve, 'class BM25:', '# ---------- fusion') + '\n\n' + cut(retrieve, '    def search(self, q, k=10, ef=40):', undefined))],
   hood: 'Raising efSearch buys recall with latency: 82% at 10, 96% at 40, 100% at 160, from 0.27 to 1.72 ms, against 6.16 ms for exact search over the same vectors. The graph does not like filters or deletes: a filter that keeps 2% of vectors, applied to the top 10, left 0.2 results per query, and asking the graph for 1,200 candidates first restored recall to 100%. After tombstoning half of the vectors only about half of the 10 slots filled. Times are plain Python on one core, so only the ratios transfer to a real engine.',
   run: { cmd: run('hnsw') + '\n\n' + run('hnswfilter') } },
 { title: 'Hybrid search: dense, BM25, RRF and a reranker',
   what: 'Merge the two ranked lists with Reciprocal Rank Fusion, then rerank the 20 best candidates and keep three. The reranker scores the question and each chunk together; here it is a lexical stand-in (query coverage, shared word pairs and a subject match) rather than a neural cross-encoder.',
   files: [f('rag/retrieve.py (RRF and rerank)', cut(retrieve, '# ---------- fusion', '# ---------- HNSW'))],
   hood: 'On exact-lookup questions (a firm fined a named amount for a named reason), dense search put the right chunk first only 80% of the time, BM25 100%, plain RRF 80%, and RRF plus rerank 100%: precision at the top is what the reranker buys. All of them score 0% on multi-hop questions, because no single retrieval can find a document that never mentions the firm in the question. The second command shows why RRF fuses ranks: raw BM25 scores spanned about 40 times the range of the cosine scores.',
   run: { cmd: run('hybrid') + '\n\n' + run('fusion') } },
 { title: 'Build a GraphRAG index: extract relations and resolve entities',
   what: 'Extract relations from the documents with patterns (an LLM would do this on messy text), keeping the source document on every triple, then resolve the entity mentions so each company becomes one node.',
   files: [f('rag/graphrag.py (extraction and resolution)', cut(graphrag, 'SUFFIX = ', 'def label_propagation'))],
   hood: 'Extraction found 99 relations, but the documents spell the same firm several ways (plc, Ltd, upper case, first word only), giving 40 company nodes for 20 firms. Each spelling holds only part of the firm\'s edges, so a traversal from "Verity Payments" to its parent can end on a node that has no fine edge. After resolution there are exactly 20 nodes, and the two-hop traversal (child, parent, fined_by) answers 10 of 10 questions that single-pass retrieval could not.',
   run: { cmd: run('graph') } },
 { title: 'Communities and global search',
   what: 'Group the entities into communities, summarise each community, and answer a corpus-wide question by map-reduce: each community returns its risk counts, and a final step combines them. Compare with plain top-5 retrieval.',
   files: [f('rag/graphrag.py (communities)', cut(graphrag, 'def label_propagation', undefined)), f('lab.py (global search, abridged)', cut(lab, 'elif cmd == "global":', 'elif cmd in ("agent"'))],
   hood: 'Top-5 retrieval answers a whole-corpus question from five documents and sees only conduct risk. The map step produced one summary per community (3 communities), and the reduce step returned model risk 8, credit risk 7, conduct risk 6, which is exactly the truth. Microsoft\'s GraphRAG uses the Leiden algorithm for communities and an LLM for the summaries; label propagation is a simpler stand-in with the same role. The price is indexing: extraction and summarisation over everything, repeated when documents change.',
   run: { cmd: run('global') } },
 { title: 'Wrap it in an agentic loop: router, grader, corrective fallback',
   what: 'Add a router that classifies the question, a two-hop plan for parent-company questions, a grader that checks whether the context supports an answer, and a corrective retrieval that widens the search. The loop is capped, and it can abstain.',
   files: [f('lab.py (agent, abridged)', cut(lab, '    def route(q):', '    typed = '))],
   hood: 'Single-hop questions stay at one retrieval call. Multi-hop questions go from 0 of 10 correct to 10 of 10, at an average of 3 retrieval calls. The last line is the safety case: a question about a firm that is not in the corpus makes the grader reject the evidence twice, and the cap stops the loop after 3 calls with no answer. Without the cap, a grader that is never satisfied would loop forever.',
   run: { cmd: run('agent') } },
 { title: 'Add a semantic cache, and the permission scope it needs',
   what: 'Put a cache in front of the pipeline that matches new questions to earlier ones by embedding similarity. Measure how similar paraphrases and different-meaning questions really are, then check what happens when two users with different permissions ask the same question.',
   files: [f('lab.py (cache, abridged)', cut(lab, 'elif cmd == "cache":', '    # prefix caching'))],
   hood: 'True paraphrases scored 0.91 to 0.92, but a negation or a year changed the meaning and still scored up to 0.90, so no threshold separates them cleanly: 0.8 gave 5 wrong matches of 15, 0.9 still gave 1, and 0.95 gave none while missing every paraphrase. The closest wrong match was the same question about 2019. A real embedding model separates these better than this hashed one, but the lesson is the same: calibrate on paired examples. The permission test is not a threshold issue at all: a cache keyed only by question handed analyst A\'s restricted answer to user B.',
   run: { cmd: run('cache').split('prefix cache')[0].trim() } },
 { title: 'Add prompt-prefix caching',
   what: 'Order the prompt so the unchanging parts come first and compute how much of the input cost a provider\'s prefix cache saves in five situations. The provider caches the longest identical prefix in blocks of 128 tokens, and cached tokens are billed at a tenth of the normal price.',
   files: [f('lab.py (prefix cache, abridged)', cut(lab, '    # prefix caching', 'elif cmd == "bench":'))],
   hood: 'The same 3,930-token prompt saved 62% of input cost when the system prompt and tool definitions came first and only the context and question varied. A version string edited near token 1,790 kept only the first 1,664 tokens (38% saved), reordered tools kept the system prompt (41%), and a timestamp at the top of the system prompt made the prefix zero (0%). Prefix caching rewards stable ordering, so treat the head of the prompt as code that needs review.',
   run: { cmd: '$ python lab.py cache      # prefix section\n' + 'prefix cache' + run('cache').split('prefix cache')[1] } },
 { title: 'Evaluate with RAGAS-style metrics',
   what: 'Score the pipeline on 30 questions with four metrics: context precision, context recall, faithfulness and answer correctness. The metrics here are deterministic implementations over the lab\'s gold evidence; RAGAS and TruLens compute versions of them with an LLM judge. Include a reader that guesses when evidence is missing to see which metric catches it.',
   files: [f('lab.py (metrics, abridged)', cut(lab, '        def score(name, answer_fn):', '        print(f"{len(typed)} questions'))],
   hood: 'The agentic loop raised context recall from 0.83 to 1.00 and answer accuracy from 0.67 to 1.00, with context precision slightly lower (0.61 against 0.67) because it retrieved more chunks. The guessing reader kept the same recall and accuracy as the naive pipeline but its faithfulness fell to 0.77: it gave answers the context did not support. Accuracy alone would have hidden that. The embedding mismatch check is in the same output: the same index queried with a different embedding model scored 0%.',
   run: { cmd: run('ragas') + '\n\n' + run('mismatch') } },
 { title: 'Measure latency before and after reranking and caching',
   what: 'Scale the corpus to 4,075 documents (8,115 chunks) and measure p50 and p99 latency over 300 questions for each configuration, then put a cache in front using a stream where questions repeat.',
   files: [f('lab.py (benchmark, abridged)', cut(lab, 'elif cmd == "bench":', 'else:\n    print("usage'))],
   hood: 'In this pure-Python lab the dense scan over 8,115 vectors dominates at about 49 ms, so BM25 (0.3 ms) is far cheaper, hybrid costs the dense scan plus almost nothing, and reranking 20 candidates adds only about 0.1 ms. The cache brought the median to roughly zero with an 88% hit rate, but p99 stayed at about 50 ms, because every miss pays the full path. Caches cut the median and the cost, not the tail; an ANN index (step 2) is what shrinks the dense scan. Absolute numbers will differ in a real stack.',
   run: { cmd: run('bench') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
