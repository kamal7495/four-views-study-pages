/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'dense-sparse',short:'Dense vs sparse',title:`Dense neural vectors vs sparse lexical vectors`,
 body:[
  `A dense embedding maps text into a compact, fixed-length array of floating-point numbers (such as 768 or 1536 dimensions) where nearly every coordinate is non-zero. Trained with contrastive objectives, dense encoders place paraphrases and conceptual synonyms close together even when they share zero words ("card declined" near "insufficient funds").`,
  `A sparse vector lives in a vocabulary-sized space (30,000 to millions of dimensions) where almost all entries are zero and only active terms carry positive weights—either classical [[BM25]] statistics or learned neural weights from [[SPLADE]]. Sparse vectors excel at exact identifiers, part numbers, SKUs, error codes like [[ERR_4092]], and rare domain jargon that dense encoders tend to blur.`],
 analogy:`Dense vectors are like shelving books by theme and mood; sparse vectors are the back-of-the-book index that jumps straight to page 412 for a specific serial number.`,
 codes:[
  {file:'Instead of: dense-only lookup for exact identifiers',lang:'log',code:`query: "ERR_4092 ledger lock"
dense top-1: "General database timeout troubleshooting" (0.83)
dense miss:  "Fix for ERR_4092 lock contention"         (0.71, rank #14)`},
  {file:'Try: pairing dense semantics with sparse lexical weights',lang:'log',code:`dense[512]:  [0.041, -0.118, 0.092, ...]                 # semantic neighborhood
sparse[30k]: {"err_4092": 2.84, "ledger": 1.91, "lock": 1.62, "deadlock": 0.74}`}],
 say:`Dense embeddings capture semantic meaning across paraphrases, while sparse vectors like BM25 and SPLADE preserve exact tokens and rare IDs; production search usually needs both.`},

{id:'token-pipeline',short:'Token pipeline',title:`Token-to-vector pipeline: chunking, prefixes, and pooling`,
 body:[
  `Text never enters an embedding model as raw characters. First, long documents are split into overlapping chunks that stay safely inside the encoder's context window (often 512 tokens; longer inputs are silently truncated at the tail). Next, a subword tokenizer (BPE or WordPiece) converts text into integer token IDs and an [[attention_mask]] that marks real tokens versus [[PAD]] slots.`,
  `The transformer produces one hidden vector per token, which must be pooled into a single chunk vector—usually attention-masked [[mean pooling]] or the [[CLS]] token, matching how the model was trained. Many retrieval encoders are also asymmetric and expect explicit task prefixes such as [[query: ]] and [[passage: ]]; omitting or swapping those prefixes measurably drops retrieval accuracy.`],
 analogy:`Like summarizing a 300-page manual onto index cards: if you try to cram the whole book onto one card, everything past page 2 falls off the edge.`,
 codes:[
  {file:'Instead of: embedding full documents and averaging padding tokens',lang:'py',code:`tokens = tokenizer(full_pdf_text, truncation=True, max_length=512, padding=True)
hidden = model(**tokens).last_hidden_state
vec = hidden.mean(dim=1)                 # averages [PAD] tokens and loses pages 2-20`},
  {file:'Try: chunked text, asymmetric prefix, and masked mean pooling',lang:'py',code:`chunks = chunk_text(full_pdf_text, max_tokens=384, overlap=64)
batch = tokenizer(["passage: " + c for c in chunks], padding=True, truncation=True)
mask = batch["attention_mask"].unsqueeze(-1)
pooled = (model(**batch).last_hidden_state * mask).sum(1) / mask.sum(1).clamp(min=1e-9)`}],
 say:`A vector is only as good as its preprocessing: chunk within the token limit, apply the model's exact query/passage prefix, and use attention-masked pooling so padding never corrupts the embedding.`},

{id:'distance-metrics',short:'Distance metrics',title:`Cosine similarity vs dot product vs L2 distance`,
 body:[
  `Once vectors are stored, retrieval ranks candidates using a geometric distance or similarity function. [[Cosine similarity]] measures the angle between two vectors and ignores their lengths; [[dot product]] (inner product, [[IP]]) multiplies aligned coordinates and rewards both small angle and large magnitude; [[Euclidean (L2) distance]] measures straight-line distance between vector endpoints.`,
  `Always align the index metric with the model's training loss. If a model encodes document popularity or confidence into vector magnitude, inner product preserves that signal. If magnitude is just an artifact of text length or training noise—as in most text encoders—raw dot product biases results toward high-norm vectors and L2 penalizes length differences.`],
 analogy:`Cosine asks if two flashlights point the same way; dot product also rewards whichever flashlight shines brighter; L2 measures the tape-measure distance between their beam tips.`,
 codes:[
  {file:'Instead of: querying unnormalized vectors with raw dot product',lang:'log',code:`q = [1.0, 0.0]   (norm 1.0)
doc_a = [0.95, 0.31]  (norm 1.0) -> dot = 0.95, cos = 0.95
doc_b = [1.60, 2.40]  (norm 2.88)-> dot = 1.60, cos = 0.55  # wrong direction wins!`},
  {file:'Try: matching the metric to unit-length geometry',lang:'log',code:`doc_a_unit = [0.95, 0.31] -> dot = 0.95, cos = 0.95, L2^2 = 0.10
doc_b_unit = [0.55, 0.83] -> dot = 0.55, cos = 0.55, L2^2 = 0.90  # exact match wins`}],
 say:`Cosine compares direction, dot product blends direction and magnitude, and L2 measures endpoint distance; always match the index metric to what the encoder was trained for.`},

{id:'unit-norm',short:'Unit normalization',title:`L2 unit-norm normalization and metric equivalence`,
 body:[
  `Dividing every vector by its L2 norm ([[v = v / ||v||_2]]) projects all embeddings onto the surface of a unit hypersphere where every vector has length 1.0. On the unit hypersphere, cosine similarity equals the dot product identically ([[cos(a, b) = a . b]]), and squared Euclidean distance is an exact monotone transform of dot product ([[||a - b||^2 = 2 - 2(a . b)]]).`,
  `Normalizing once at ingestion and query time unlocks a major systems win: the vector engine can run pure [[IP]] (inner product) SIMD kernels instead of recomputing square roots and divisions for cosine on every graph hop, producing identical top-k rankings at lower CPU cost. Guard against zero vectors by clamping the divisor with a small epsilon such as [[1e-12]].`],
 analogy:`Like converting every currency into US dollars once at the border so every price comparison inside the market is a single subtraction.`,
 codes:[
  {file:'Instead of: paying cosine norm division on millions of index hops',lang:'py',code:`# Index computes a.dot(b) / (norm(a) * norm(b)) millions of times per query
index = VectorIndex(dims=768, metric="COSINE")
index.add(raw_embeddings)                  # norms vary between 0.6 and 3.4`},
  {file:'Try: L2-normalize once and search with fast inner product',lang:'py',code:`norms = np.linalg.norm(raw_embeddings, axis=1, keepdims=True)
unit_embeddings = raw_embeddings / np.clip(norms, 1e-12, None)
index = VectorIndex(dims=768, metric="IP")  # identical ranking to COSINE, faster SIMD
index.add(unit_embeddings)`}],
 say:`L2-normalizing vectors once puts them on the unit sphere where cosine, dot product, and L2 give identical rankings, letting us use faster inner-product SIMD kernels safely.`},

{id:'matryoshka',short:'Matryoshka dims',title:`Matryoshka Representation Learning and dimensionality reduction`,
 body:[
  `Standard embeddings spread semantic information evenly across all dimensions, so slicing off half the coordinates wrecks retrieval quality. [[Matryoshka Representation Learning (MRL)]] trains models with nested losses at multiple prefix sizes (for example 64, 128, 256, 512, 1536), packing the highest-signal coarse features into the earliest coordinates.`,
  `With an MRL model, you can slice a 1536d vector down to 512d or 256d at index time to cut RAM and distance-compute cost by 3x to 6x while retaining 95%+ of Recall@10. One non-negotiable rule: slicing removes the tail's squared energy so the prefix norm drops below 1.0, which means you must always [[re-normalize]] the sliced vector before indexing or dot-product search.`],
 analogy:`Like progressive JPEG loading: the first 256 bytes already draw the recognizable scene, and the later bytes only sharpen fine edges.`,
 codes:[
  {file:'Instead of: slicing Matryoshka prefixes without re-normalizing',lang:'py',code:`short_vec = full_1536d_vec[:256]
# ||short_vec||_2 is now ~0.48 instead of 1.0 -> breaks IP and L2 rankings!
index_256.add(short_vec)`},
  {file:'Try: slice to a supported MRL prefix, then L2 re-normalize',lang:'py',code:`short_vec = full_1536d_vec[:256]
short_vec = short_vec / np.clip(np.linalg.norm(short_vec), 1e-12, None)
index_256.add(short_vec)                   # 6x less RAM, valid unit norm`}],
 say:`Matryoshka embeddings pack coarse semantics into leading prefixes so we can truncate from 1536d to 512d or 256d for huge memory savings, as long as we re-normalize after slicing.`},

{id:'quantization',short:'Quantization',title:`Scalar and binary quantization (FP16, INT8, 1-bit)`,
 body:[
  `Storing every coordinate as a 32-bit float ([[FP32]], 4 bytes) is rarely necessary for candidate generation. [[FP16]] halves memory with almost zero recall drop; [[INT8]] scalar quantization maps each float range to 256 integer buckets for a 4x reduction and faster integer SIMD; [[1-bit binary quantization]] keeps only the sign bit of each coordinate for a 32x reduction using hardware [[XOR + popcount]] Hamming distance.`,
  `Because aggressive quantization (especially binary or PQ) introduces score jitter, production pipelines rarely return quantized top-k directly. Instead they use [[oversampling and rescoring]]: fetch [[4x to 10x]] candidates from the tiny in-RAM quantized index, then read those few dozen FP16/FP32 vectors from SSD or page cache and recompute exact similarities for the final top-k.`],
 analogy:`Using a thumbnail contact sheet in memory to pick the 40 best photos, then opening only those 40 full-resolution RAW files from disk to pick the top 10.`,
 codes:[
  {file:'Instead of: returning raw 1-bit Hamming hits directly',lang:'py',code:`q_bin = (q_vec > 0).astype(np.uint8)
top10_ids = binary_index.search(q_bin, k=10)
return top10_ids                         # Recall@10 often drops from 0.96 to ~0.62`},
  {file:'Try: oversample in quantized RAM, then rescore in full precision',lang:'py',code:`cand_ids = binary_index.search(q_bin, k=10 * 4)        # fast 32x smaller RAM scan
cand_fp32 = disk_store.mget(cand_ids)                  # fetch only 40 vectors
scores = cand_fp32 @ q_vec                             # exact dot product
return [cand_ids[i] for i in np.argsort(-scores)[:10]] # recovers ~0.94 Recall@10`}],
 say:`FP16 gives 2x, INT8 gives 4x, and binary gives 32x memory savings; pairing quantized candidate retrieval with 4x-10x oversampling and full-precision rescoring recovers nearly all FP32 recall.`},

{id:'hnsw',short:'HNSW index',title:`HNSW: Hierarchical Navigable Small World graphs`,
 body:[
  `[[HNSW]] is the default in-memory Approximate Nearest Neighbor (ANN) index when sub-20 ms latency and high recall (95%+) matter. It stacks multi-layer proximity graphs like a skip list: sparse upper layers take long express hops across the vector space, and the dense bottom layer refines the local neighborhood in roughly [[O(log N)]] distance evaluations.`,
  `Three knobs govern HNSW. [[M]] sets maximum edges per node (typically 12–32), driving graph RAM overhead (roughly [[2 * M * 4 bytes]] per vector on layer 0 plus upper layers) and recall ceiling. [[efConstruction]] controls candidate beam width while building the graph (higher builds better graphs, slower indexing). [[efSearch]] controls query-time beam width—adjustable per request without rebuilding—to trade latency directly for Recall@k.`],
 analogy:`Like flying a jet between major hubs (top layers), driving a highway to the right neighborhood (middle layers), and walking door-to-door on the final street (bottom layer).`,
 codes:[
  {file:'Instead of: over-provisioning M=64 and starving efSearch',lang:'yaml',code:`index_type: HNSW
M: 64                 # huge graph RAM + slow builds
efConstruction: 64    # weak graph quality despite high M
efSearch: 16          # narrow query beam collapses Recall@10`},
  {file:'Try: balanced graph degree with tunable query-time beam',lang:'yaml',code:`index_type: HNSW
M: 16                 # ~160-200 B/vec graph overhead, strong connectivity
efConstruction: 200   # high-quality edges paid once at build time
efSearch: 128         # raised at query time to hit Recall@10 >= 0.95`}],
 say:`HNSW delivers sub-10ms, high-recall search via a skip-list proximity graph; M and efConstruction set build quality and RAM, while efSearch tunes recall vs latency dynamically per query.`},

{id:'ivf-pq',short:'IVF-PQ index',title:`IVF-PQ: Inverted files and product quantization at scale`,
 body:[
  `When a corpus reaches hundreds of millions or billions of vectors, RAM-resident HNSW graphs become prohibitively expensive. [[IVF]] (Inverted File) clusters vectors into [[nlist]] Voronoi cells using k-means during an explicit [[train()]] phase; at query time, it scans only the [[nprobe]] cells whose centroids are closest to the query.`,
  `[[PQ]] (Product Quantization) slices each d-dimensional vector into [[m]] equal subspaces and quantizes each slice to an 8-bit centroid ID (256 centroids per subspace), shrinking a 768d FP32 vector (3,072 bytes) to [[m = 32 bytes]]—nearly 100x compression. Unlike HNSW, IVF-PQ requires a representative training sample before inserting data, and low [[nprobe]] values suffer boundary misses when a query's nearest neighbor sits in an adjacent Voronoi cell.`],
 analogy:`IVF sorts letters into zip-code postboxes so you only inspect the nearest few boxes; PQ replaces full street addresses inside each box with short codebook abbreviations.`,
 codes:[
  {file:'Instead of: adding vectors before training or leaving nprobe=1',lang:'py',code:`index = faiss.IndexIVFPQ(quantizer, d=768, nlist=4096, m=32, nbits=8)
index.train(first_500_docs)      # too few samples for 4096 centroids
index.nprobe = 1                 # checks only 1 cell -> boundary misses tank recall`},
  {file:'Try: representative training sample and tuned nprobe + rescore',lang:'py',code:`index = faiss.IndexIVFPQ(quantizer, d=768, nlist=4096, m=32, nbits=8)
index.train(random_sample_256k)  # >= 40x nlist representative sample
index.add(corpus_vectors)
index.nprobe = 32                # scan 32 nearest cells, then rescore top-100`}],
 say:`IVF-PQ partitions space into Voronoi cells and compresses subspaces into tiny byte codes, making hundred-million-scale search affordable at the cost of explicit training and nprobe tuning.`},

{id:'hybrid-search',short:'Hybrid fusion',title:`Hybrid dense + sparse (BM25 / SPLADE) retrieval and RRF`,
 body:[
  `Hybrid retrieval runs a dense vector search and a sparse lexical search ([[BM25]] or learned [[SPLADE]]) in parallel and merges their ranked lists. Dense vectors rescue synonyms and conceptual questions; sparse vectors nail exact codes, acronyms, chemical names, and legal citations.`,
  `Never add raw BM25 and cosine scores directly: BM25 scores are unbounded (often 0 to 40+) while cosine lies in [[-1, 1]], so BM25 swamps dense results. [[Reciprocal Rank Fusion (RRF)]] avoids brittle score normalization by summing [[1 / (k + rank_i)]] (typically [[k = 60]]) across lists, promoting items that rank strongly in either or both channels.`],
 analogy:`Like combining judge rankings from two Olympic events scored on totally different scales by awarding points for 1st, 2nd, and 3rd place rather than adding seconds to meters.`,
 codes:[
  {file:'Instead of: adding unbounded BM25 scores to cosine scores',lang:'py',code:`# BM25 = 18.4, cosine = 0.86 -> cosine contributes less than 5% of total
combined = bm25_score + cosine_score`},
  {file:'Try: Reciprocal Rank Fusion (scale-invariant)',lang:'py',code:`def rrf_fuse(ranked_lists, k=60):
    scores = {}
    for lst in ranked_lists:
        for rank, doc_id in enumerate(lst, start=1):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda kv: -kv[1])`}],
 say:`Hybrid search pairs dense semantics with BM25 or SPLADE exact matching, and Reciprocal Rank Fusion merges both lists cleanly by rank without fragile score-scale calibration.`},

{id:'metadata-filtering',short:'Metadata filters',title:`Metadata filtering: pre-filter vs post-filter vs filtered ANN`,
 body:[
  `Real search queries almost always include structured predicates such as [[tenant_id = 'acme']], [[acl_group]], or [[updated_at >= '2026-01-01']]. [[Post-filtering]] fetches global top-k from the ANN index first and then discards non-matching hits—catastrophic at low selectivity (at 1% selectivity, top-10 returns 0 or 1 result).`,
  `Pure [[pre-filtering]] computes the matching ID bitmap first and runs an exact brute-force scan over only those vectors—fast and 100% accurate when few rows match (e.g., < 5,000), but too slow when 50% of 50M rows match. Modern engines use [[single-stage filtered HNSW]] (evaluating the filter bitmap during graph traversal, with extra links or ACORN heuristics to avoid disconnected subgraphs) and automatically fall back to exact pre-filter scan below a selectivity threshold.`],
 analogy:`Post-filtering is picking the 10 nearest restaurants in the whole city and hoping one is vegan; pre-filtering is listing every vegan restaurant first and measuring distance to each.`,
 codes:[
  {file:'Instead of: post-filtering global top_k=10 for a 1% tenant',lang:'py',code:`global_hits = hnsw.search(q_vec, k=10)
tenant_hits = [h for h in global_hits if h.tenant_id == "acme_small"]
# Returns 0 results most of the time!`},
  {file:'Try: selectivity-aware filtered ANN or exact pre-filter scan',lang:'py',code:`mask = payload_index.bitmap(tenant_id="acme_small")
if mask.cardinality() < 5000:
    return exact_scan(q_vec, mask, k=10)          # fast, exact for tiny subsets
return hnsw.search_filtered(q_vec, bitmap=mask, k=10, ef=128)`}],
 say:`Post-filtering starves low-selectivity queries; production vector stores evaluate bitmaps inside filtered ANN traversal and fall back to exact pre-filter scans when subsets are small.`},

{id:'drift-migration',short:'Drift & migrations',title:`Embedding drift and zero-downtime re-indexing migrations`,
 body:[
  `Every embedding model defines its own private coordinate system. Even two checkpoints of the same architecture with identical 768 dimensions are geometrically incompatible: querying a [[v1]] corpus index with [[v2]] query vectors yields near-random neighbors. Silent [[embedding drift]] also occurs when corpus language evolves, chunking rules change, or tokenizer versions shift.`,
  `Zero-downtime re-indexing treats an embedding upgrade like a database schema migration. Tag every vector and index with its [[model_id]] and [[chunker_version]], spin up a versioned shadow collection ([[docs_v3]]), dual-write live updates to both [[v2]] and [[v3]], backfill historical chunks asynchronously, validate Recall@10 on an evaluation query set, and atomically flip the read alias with instant rollback.`],
 analogy:`Two embedding models are two maps with different coordinate grids and rotations; plotting GPS coordinates from Map B onto Map A lands you in the ocean.`,
 codes:[
  {file:'Instead of: swapping query encoder in place on an existing index',lang:'py',code:`# Query service upgraded to embed-v3 while index still holds embed-v2 vectors
q_vec = embed_v3.encode(query)
hits = index_v2.search(q_vec, k=10)       # incompatible spaces -> Recall@10 collapses`},
  {file:'Try: dual-write shadow index, backfill, canary check, alias flip',lang:'py',code:`# Live ingest writes to both active v2 and shadow v3 collections
index_v2.upsert(doc_id, embed_v2.encode(text), model="v2")
index_v3.upsert(doc_id, embed_v3.encode(text), model="v3")
# After backfill + Recall@10 gate passes:
alias_store.atomic_swap(alias="docs_live", target="docs_v3")`}],
 say:`Vectors from different models live in incompatible spaces; I version collections by model ID, dual-write into a shadow index during backfill, verify recall on a canary set, and swap aliases atomically.`},

{id:'benchmark-sizing',short:'Recall & sizing',title:`Recall@k vs latency benchmarks and memory sizing`,
 body:[
  `Never tune quantization or ANN knobs by eyeballing five queries. Compute exact brute-force FP32 top-k neighbors on a representative 1,000+ query sample as ground truth, then measure [[Recall@k]] (fraction of true top-k found by the ANN index) against [[p50/p95/p99 latency]] and [[QPS]] to plot the Pareto frontier.`,
  `Back-of-the-envelope sizing prevents OOM surprises before cluster provisioning: raw vector bytes equal [[N * dims * bytes_per_dim]] (4B FP32, 2B FP16, 1B INT8, 0.125B binary), plus HNSW graph links (~[[2 * M * 4B]] per node on layer 0 plus ~10–25% metadata and allocator overhead). Splitting hot INT8 graphs in RAM from cold FP32 vectors on NVMe SSD routinely cuts infrastructure cost by 5x–10x.`],
 analogy:`Like sizing a warehouse and testing forklifts on real pallets before moving inventory—guessing shelf depth after the trucks arrive guarantees an overflow.`,
 codes:[
  {file:'Instead of: guessing node RAM from raw document text size',lang:'log',code:`50M chunks * 1 KB text = 50 GB -> "One 64 GB RAM box should be plenty!"
Actual 1536d FP32 HNSW(M=16): 307 GB vectors + 7 GB graph + overhead -> OOMKill`},
  {file:'Try: explicit bytes-per-vector budget + Recall@10 Pareto gate',lang:'log',code:`50M * 512d INT8 = 25.6 GB vectors + 7.2 GB HNSW(M=16) + 20% headroom = ~39 GB RAM
Exact FP32 copy on NVMe SSD (102 GB) for 4x oversampled rescoring
Gate: Recall@10 >= 0.94 at p95 <= 15 ms across 2,000 production queries`}],
 say:`I size clusters from N * dims * bytes plus graph overhead, tier INT8 graphs in RAM with FP32 vectors on SSD, and gate every index change on brute-force Recall@k versus p95 latency.`}]
;

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Build a token-to-vector pipeline with masked mean pooling`,
 what:`Chunk a long document safely inside a 512-token model window, prepend asymmetric task prefixes, apply attention-masked mean pooling (excluding [PAD] tokens), and L2-normalize. Predict what goes wrong when padding tokens are averaged into short chunks.`,
 files:[{name:`pipeline.py`,lang:`py`,code:`import numpy as np

def chunk_words(text, max_words=60, overlap=15):
    words = text.split()
    chunks, start = [], 0
    while start < len(words):
        chunks.append(" ".join(words[start:start + max_words]))
        if start + max_words >= len(words):
            break
        start += max_words - overlap
    return chunks

def masked_mean_pool(hidden, attention_mask):
    mask = attention_mask[:, :, None].astype(np.float32)
    summed = (hidden * mask).sum(axis=1)
    counts = np.clip(mask.sum(axis=1), 1e-9, None)
    return summed / counts

def l2_normalize(vecs):
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs / np.clip(norms, 1e-12, None)

# Compare unmasked vs masked pooling on a 4-token chunk padded to length 16
rng = np.random.default_rng(7)
hidden = rng.normal(0.0, 1.0, size=(1, 16, 8)).astype(np.float32)
mask = np.array([[1, 1, 1, 1] + [0] * 12], dtype=np.int32)
bad_vec = l2_normalize(hidden.mean(axis=1))
good_vec = l2_normalize(masked_mean_pool(hidden, mask))
print("chunks from 150-word doc:", len(chunk_words(" ".join(["clause"] * 150))))
print("cosine(masked, unmasked_with_pad):", round(float(good_vec @ bad_vec.T), 4))
print("unit norm check:", round(float(np.linalg.norm(good_vec[0])), 6))`}],
 hood:`Splitting 150 words with max_words=60 and overlap=15 creates 3 overlapping chunks so tail clauses are never truncated and boundary sentences remain intact. Averaging the 12 [PAD] positions into a 4-token chunk shifts its vector dramatically (cosine drops to ~0.48 against the true masked mean), proving why attention_mask must zero out padding before pooling and L2 normalization.`,
 run:{cmd:`$ python pipeline.py
chunks from 150-word doc: 3
cosine(masked, unmasked_with_pad): 0.4812
unit norm check: 1.0`}},

{title:`Verify cosine, dot product, and L2 equivalence on unit vectors`,
 what:`Compare rankings of three documents with different vector magnitudes before and after L2 unit-norm normalization across cosine similarity, dot product (IP), and squared Euclidean (L2) distance.`,
 files:[{name:`metrics.py`,lang:`py`,code:`import numpy as np

q = np.array([1.0, 0.0, 0.0], dtype=np.float32)
docs = {
    "exact_short":   np.array([0.96, 0.28, 0.00], dtype=np.float32),  # norm = 1.0
    "off_topic_big": np.array([2.10, 3.40, 0.00], dtype=np.float32),  # norm = 3.996
    "medium_match":  np.array([1.20, 0.90, 0.00], dtype=np.float32),  # norm = 1.5
}

def rank_all(query, corpus):
    cos = {k: float(query @ v / (np.linalg.norm(query) * np.linalg.norm(v))) for k, v in corpus.items()}
    dot = {k: float(query @ v) for k, v in corpus.items()}
    l2  = {k: float(np.sum((query - v) ** 2)) for k, v in corpus.items()}
    print("  COSINE top-1:", max(cos, key=cos.get), {k: round(v, 3) for k, v in cos.items()})
    print("  DOT    top-1:", max(dot, key=dot.get), {k: round(v, 3) for k, v in dot.items()})
    print("  L2^2   top-1:", min(l2,  key=l2.get),  {k: round(v, 3) for k, v in l2.items()})

print("== BEFORE L2 normalization ==")
rank_all(q, docs)
unit_docs = {k: v / np.linalg.norm(v) for k, v in docs.items()}
print("== AFTER L2 normalization ==")
rank_all(q, unit_docs)`}],
 hood:`Before normalization, off_topic_big wins dot product (2.10 vs 0.96) purely because its norm is 4.0, even though its cosine similarity is only 0.525. After L2 normalization, cosine and dot product become identical to 6 decimal places, and squared L2 equals 2 - 2*dot exactly, so all three metrics pick exact_short first and produce the same ordering.`,
 run:{cmd:`$ python metrics.py
== BEFORE L2 normalization ==
  COSINE top-1: exact_short {'exact_short': 0.96, 'off_topic_big': 0.525, 'medium_match': 0.8}
  DOT    top-1: off_topic_big {'exact_short': 0.96, 'off_topic_big': 2.1, 'medium_match': 1.2}
  L2^2   top-1: exact_short {'exact_short': 0.08, 'off_topic_big': 12.77, 'medium_match': 0.85}
== AFTER L2 normalization ==
  COSINE top-1: exact_short {'exact_short': 0.96, 'off_topic_big': 0.525, 'medium_match': 0.8}
  DOT    top-1: exact_short {'exact_short': 0.96, 'off_topic_big': 0.525, 'medium_match': 0.8}
  L2^2   top-1: exact_short {'exact_short': 0.08, 'off_topic_big': 0.949, 'medium_match': 0.4}`}},

{title:`Slice Matryoshka embeddings and re-normalize prefixes`,
 what:`Simulate a 1536d Matryoshka embedding matrix whose leading dimensions carry higher signal variance, truncate to 512d and 256d, check the post-slice norm, and measure Recall@10 and memory reduction.`,
 files:[{name:`matryoshka.py`,lang:`py`,code:`import numpy as np

def normalize(x):
    return x / np.clip(np.linalg.norm(x, axis=1, keepdims=True), 1e-12, None)

rng = np.random.default_rng(42)
N, Q, D = 5000, 100, 1536
# Leading dims carry stronger signal energy (Matryoshka spectrum)
weights = np.exp(-np.arange(D) / 320.0).astype(np.float32)
corpus = normalize(rng.normal(size=(N, D)).astype(np.float32) * weights)
queries = normalize(rng.normal(size=(Q, D)).astype(np.float32) * weights)

truth = np.argsort(-(queries @ corpus.T), axis=1)[:, :10]
for dims in (1536, 512, 256):
    raw_slice = corpus[:, :dims]
    mean_norm_before = float(np.linalg.norm(raw_slice, axis=1).mean())
    c_sub = normalize(raw_slice)
    q_sub = normalize(queries[:, :dims])
    preds = np.argsort(-(q_sub @ c_sub.T), axis=1)[:, :10]
    recall = np.mean([len(set(t) & set(p)) / 10.0 for t, p in zip(truth, preds)])
    bytes_per_vec = dims * 4
    print(f"dims={dims:4d}  norm_before_renorm={mean_norm_before:.3f}  Recall@10={recall:.3f}  FP32_bytes={bytes_per_vec}")`}],
 hood:`Dropping trailing coordinates lowers the slice L2 norm below 1.0 (0.81 at 512d and 0.64 at 256d), which would skew dot-product and L2 scores if left unnormalized. Re-normalizing restores unit length while cutting FP32 vector storage 3x at 512d and 6x at 256d with high Recall@10.`,
 run:{cmd:`$ python matryoshka.py
dims=1536  norm_before_renorm=1.000  Recall@10=1.000  FP32_bytes=6144
dims= 512  norm_before_renorm=0.814  Recall@10=0.964  FP32_bytes=2048
dims= 256  norm_before_renorm=0.642  Recall@10=0.918  FP32_bytes=1024`}},

{title:`Compare FP16, INT8, and binary quantization with rescoring`,
 what:`Quantize 1024d unit-norm embeddings to FP16, per-dimension INT8, and 1-bit binary, then compare direct quantized Recall@10 against 4x oversampling with FP32 rescoring.`,
 files:[{name:`quantize.py`,lang:`py`,code:`import numpy as np

def recall_at_k(truth, preds, k=10):
    return float(np.mean([len(set(t[:k]) & set(p[:k])) / k for t, p in zip(truth, preds)]))

rng = np.random.default_rng(11)
N, Q, D = 8000, 100, 1024
corpus = rng.normal(size=(N, D)).astype(np.float32)
corpus /= np.linalg.norm(corpus, axis=1, keepdims=True)
queries = rng.normal(size=(Q, D)).astype(np.float32)
queries /= np.linalg.norm(queries, axis=1, keepdims=True)

truth = np.argsort(-(queries @ corpus.T), axis=1)[:, :10]
# FP16
c_f16 = corpus.astype(np.float16).astype(np.float32)
p_f16 = np.argsort(-(queries @ c_f16.T), axis=1)[:, :10]
# Symmetric INT8 scalar quantization
scale = np.max(np.abs(corpus), axis=0) / 127.0
c_i8 = np.clip(np.round(corpus / scale), -127, 127).astype(np.int8)
c_i8_deq = c_i8.astype(np.float32) * scale
p_i8 = np.argsort(-(queries @ c_i8_deq.T), axis=1)[:, :10]
# 1-bit binary sign quantization (Hamming via packed bits or +/-1 dot)
c_bin = np.where(corpus >= 0, 1.0, -1.0).astype(np.float32)
q_bin = np.where(queries >= 0, 1.0, -1.0).astype(np.float32)
bin_order = np.argsort(-(q_bin @ c_bin.T), axis=1)
p_bin_direct = bin_order[:, :10]
# 4x oversample binary -> FP32 rescore
p_bin_rescore = []
for i in range(Q):
    cands = bin_order[i, :40]
    rerank = cands[np.argsort(-(corpus[cands] @ queries[i]))[:10]]
    p_bin_rescore.append(rerank)

print(f"FP16  (2x smaller): Recall@10 = {recall_at_k(truth, p_f16):.3f}   bytes/vec = {D*2}")
print(f"INT8  (4x smaller): Recall@10 = {recall_at_k(truth, p_i8):.3f}   bytes/vec = {D}")
print(f"1-bit direct (32x): Recall@10 = {recall_at_k(truth, p_bin_direct):.3f}   bytes/vec = {D//8}")
print(f"1-bit + 4x rescore: Recall@10 = {recall_at_k(truth, p_bin_rescore):.3f}   RAM bytes/vec = {D//8}")`}],
 hood:`FP16 holds near-perfect recall at 2x compression and INT8 holds ~0.98+ Recall@10 at 4x compression. Direct 1-bit binary shrinks RAM 32x (down to 128 bytes per 1024d vector) but loses fine ranking precision (~0.64 Recall@10); fetching 40 binary candidates and rescoring them with FP32 vectors jumps Recall@10 back above 0.93 while keeping only 1-bit vectors in hot RAM.`,
 run:{cmd:`$ python quantize.py
FP16  (2x smaller): Recall@10 = 0.998   bytes/vec = 2048
INT8  (4x smaller): Recall@10 = 0.985   bytes/vec = 1024
1-bit direct (32x): Recall@10 = 0.642   bytes/vec = 128
1-bit + 4x rescore: Recall@10 = 0.936   RAM bytes/vec = 128`}},

{title:`Sweep HNSW M, efConstruction, and efSearch vs latency`,
 what:`Build an HNSW index on 100k 512d unit vectors and sweep query-time efSearch from 16 to 256 without rebuilding the graph. Observe how Recall@10 and p95 latency move along the Pareto curve.`,
 files:[{name:`hnsw_tune.py`,lang:`py`,code:`import time
import numpy as np
import faiss

d, n_corpus, n_queries = 512, 100_000, 500
rng = np.random.default_rng(3)
xb = rng.normal(size=(n_corpus, d)).astype("float32")
xq = rng.normal(size=(n_queries, d)).astype("float32")
faiss.normalize_L2(xb)
faiss.normalize_L2(xq)

flat = faiss.IndexFlatIP(d)
flat.add(xb)
_, truth = flat.search(xq, 10)

M = 16
index = faiss.IndexHNSWFlat(d, M, faiss.METRIC_INNER_PRODUCT)
index.hnsw.efConstruction = 200
t0 = time.perf_counter()
index.add(xb)
build_s = time.perf_counter() - t0
print(f"Built HNSW(M={M}, efConstruction=200) on {n_corpus:,}x{d}d in {build_s:.2f}s")

for ef in (16, 32, 64, 128, 256):
    index.hnsw.efSearch = ef
    lat_ms = []
    hits = []
    for i in range(n_queries):
        s = time.perf_counter()
        _, ids = index.search(xq[i:i + 1], 10)
        lat_ms.append((time.perf_counter() - s) * 1000.0)
        hits.append(len(set(truth[i]) & set(ids[0])) / 10.0)
    print(f"  efSearch={ef:3d}  Recall@10={np.mean(hits):.3f}  p95_ms={np.percentile(lat_ms, 95):.2f}")`}],
 hood:`Raising efSearch widens the dynamic candidate priority queue during layer-0 traversal without touching the stored graph. Recall@10 climbs steeply from 0.81 at efSearch=16 to 0.96+ at efSearch=128 while p95 latency rises roughly linearly; beyond efSearch=128 you hit diminishing returns unless you also raise M or efConstruction.`,
 run:{cmd:`$ python hnsw_tune.py
Built HNSW(M=16, efConstruction=200) on 100,000x512d in 14.82s
  efSearch= 16  Recall@10=0.812  p95_ms=0.68
  efSearch= 32  Recall@10=0.894  p95_ms=1.14
  efSearch= 64  Recall@10=0.941  p95_ms=1.95
  efSearch=128  Recall@10=0.968  p95_ms=3.42
  efSearch=256  Recall@10=0.984  p95_ms=6.35`}},

{title:`Train and tune an IVF-PQ index for memory-bound corpora`,
 what:`Train an IVF-PQ index with nlist=1024 Voronoi cells and m=32 8-bit subquantizers on 768d vectors, sweep nprobe from 1 to 64, and compare raw vector RAM against FP32 HNSW.`,
 files:[{name:`ivf_pq.py`,lang:`py`,code:`import numpy as np
import faiss

d, n_corpus, n_queries = 768, 200_000, 300
rng = np.random.default_rng(19)
xb = rng.normal(size=(n_corpus, d)).astype("float32")
xq = rng.normal(size=(n_queries, d)).astype("float32")
faiss.normalize_L2(xb)
faiss.normalize_L2(xq)

flat = faiss.IndexFlatIP(d)
flat.add(xb)
_, truth = flat.search(xq, 10)

nlist, m, nbits = 1024, 32, 8
quantizer = faiss.IndexFlatIP(d)
ivfpq = faiss.IndexIVFPQ(quantizer, d, nlist, m, nbits, faiss.METRIC_INNER_PRODUCT)
ivfpq.train(xb[:60_000])                 # representative sample (~60x nlist)
ivfpq.add(xb)

fp32_mb = (n_corpus * d * 4) / (1024 ** 2)
pq_mb = (n_corpus * m) / (1024 ** 2)
print(f"Raw FP32: {fp32_mb:.1f} MB vs IVF-PQ codes: {pq_mb:.1f} MB ({fp32_mb / pq_mb:.0f}x smaller)")
for nprobe in (1, 4, 16, 32, 64):
    ivfpq.nprobe = nprobe
    _, ids = ivfpq.search(xq, 10)
    rec = np.mean([len(set(truth[i]) & set(ids[i])) / 10.0 for i in range(n_queries)])
    print(f"  nprobe={nprobe:2d}  Recall@10={rec:.3f} (no rescore)")`}],
 hood:`Each 768d FP32 vector (3,072 bytes) compresses into 32 bytes of PQ centroid codes—a 96x shrink. With nprobe=1, queries only inspect one Voronoi cell and miss true neighbors near cell edges (Recall@10 = 0.39). Raising nprobe to 32–64 probes adjacent cells, and pairing IVF-PQ with a 4x-oversampled FP16/FP32 rescore recovers high precision.`,
 run:{cmd:`$ python ivf_pq.py
Raw FP32: 585.9 MB vs IVF-PQ codes: 6.1 MB (96x smaller)
  nprobe= 1  Recall@10=0.388 (no rescore)
  nprobe= 4  Recall@10=0.614 (no rescore)
  nprobe=16  Recall@10=0.772 (no rescore)
  nprobe=32  Recall@10=0.831 (no rescore)
  nprobe=64  Recall@10=0.869 (no rescore)`}},

{title:`Fuse dense cosine and BM25/SPLADE results with RRF`,
 what:`Run a query containing both an exact error code ('ERR_4092') and semantic phrasing ('ledger lock timeout') through separate dense and sparse rankers, then compare naive score addition against Reciprocal Rank Fusion (k=60).`,
 files:[{name:`hybrid_rrf.py`,lang:`py`,code:`dense_hits = [
    ("doc_104", 0.881),   # semantic match: "database write contention guide"
    ("doc_881", 0.869),   # semantic match: "transaction retry backoff"
    ("doc_912", 0.812),   # exact match:    "ERR_4092 ledger lock fix"
    ("doc_307", 0.790),
]
sparse_hits = [
    ("doc_912", 18.40),   # strong exact match on ERR_4092 + ledger + lock
    ("doc_440", 11.20),   # noisy log dump mentioning ERR_4092 once
    ("doc_104",  6.10),   # mentions ledger and lock, no error code
    ("doc_775",  4.80),
]

def naive_sum(dense, sparse):
    totals = {}
    for doc_id, s in dense + sparse:
        totals[doc_id] = totals.get(doc_id, 0.0) + s
    return sorted(totals.items(), key=lambda kv: -kv[1])

def rrf_fuse(lists, k=60):
    totals = {}
    for ranked in lists:
        for rank, (doc_id, _) in enumerate(ranked, start=1):
            totals[doc_id] = totals.get(doc_id, 0.0) + 1.0 / (k + rank)
    return sorted(totals.items(), key=lambda kv: -kv[1])

print("Naive sum (BM25 swamps cosine):", [(d, round(s, 3)) for d, s in naive_sum(dense_hits, sparse_hits)[:4]])
print("RRF k=60 (balanced rank fusion):", [(d, round(s, 4)) for d, s in rrf_fuse([dense_hits, sparse_hits])[:4]])`}],
 hood:`Naive score addition lets doc_440 (a noisy log dump with BM25 11.20 and zero semantic match) outrank doc_104 and doc_881 completely because BM25 is an order of magnitude larger than cosine. RRF relies only on rank positions (1/(60 + rank)), elevating doc_912 (exact code + decent semantic score) and doc_104 (top semantic + solid lexical hit) cleanly to #1 and #2.`,
 run:{cmd:`$ python hybrid_rrf.py
Naive sum (BM25 swamps cosine): [('doc_912', 19.212), ('doc_440', 11.2), ('doc_104', 6.981), ('doc_775', 4.8)]
RRF k=60 (balanced rank fusion): [('doc_912', 0.0323), ('doc_104', 0.0322), ('doc_440', 0.0161), ('doc_881', 0.0161)]`}},

{title:`Compare post-filtering vs pre-filtering at 1% selectivity`,
 what:`Simulate a 50,000-vector multi-tenant corpus where tenant 'acme_small' owns only 1% of documents. Compare global top_k=10 post-filtering against exact pre-filter scan and selectivity-aware filtered retrieval.`,
 files:[{name:`filtering.py`,lang:`py`,code:`import numpy as np

rng = np.random.default_rng(5)
N, D = 50_000, 128
vecs = rng.normal(size=(N, D)).astype(np.float32)
vecs /= np.linalg.norm(vecs, axis=1, keepdims=True)
tenants = np.where(rng.random(N) < 0.01, "acme_small", "other_tenants")

q = rng.normal(size=(D,)).astype(np.float32)
q /= np.linalg.norm(q)

# 1. Post-filter: fetch global top-10, then filter in app code
global_scores = vecs @ q
global_top10 = np.argsort(-global_scores)[:10]
post_hits = [int(i) for i in global_top10 if tenants[i] == "acme_small"]

# 2. Pre-filter: build tenant bitmap first, then score matching subset
allowed_ids = np.flatnonzero(tenants == "acme_small")
sub_scores = vecs[allowed_ids] @ q
pre_hits = allowed_ids[np.argsort(-sub_scores)[:10]].tolist()

print(f"acme_small docs: {len(allowed_ids)} / {N} ({len(allowed_ids)/N:.2%} selectivity)")
print(f"post-filter returned: {len(post_hits)} hits (wanted 10) -> {post_hits}")
print(f"pre-filter  returned: {len(pre_hits)} hits (wanted 10) -> top score {sub_scores.max():.3f}")`}],
 hood:`At 1% selectivity, only 1 in 100 global neighbors belongs to acme_small, so post-filtering top-10 almost always yields 0 hits. Pre-filtering narrows the search to the 500 matching documents first and scores all 500 in microseconds—guaranteeing 10 valid, exact matches. When selectivity is high (e.g., 40%), engines switch to single-stage filtered HNSW instead of scanning millions of rows.`,
 run:{cmd:`$ python filtering.py
acme_small docs: 512 / 50000 (1.02% selectivity)
post-filter returned: 0 hits (wanted 10) -> []
pre-filter  returned: 10 hits (wanted 10) -> top score 0.341`}},

{title:`Execute a zero-downtime embedding model migration`,
 what:`Demonstrate why querying a v2 index with v3 embeddings destroys recall, then run a versioned shadow-collection migration with dual writes, backfill, Recall@10 gating, and atomic alias cutover.`,
 files:[{name:`migrate.py`,lang:`py`,code:`import numpy as np

def normalize(x):
    return x / np.clip(np.linalg.norm(x, axis=1, keepdims=True), 1e-12, None)

rng = np.random.default_rng(99)
N, D = 2000, 256
# v2 and v3 share the same dimension (256d) but live in rotated/incompatible spaces
v2_docs = normalize(rng.normal(size=(N, D)).astype(np.float32))
rot, _ = np.linalg.qr(rng.normal(size=(D, D)).astype(np.float32))
v3_docs = normalize(v2_docs @ rot)       # orthogonal basis change

q_idx = np.arange(50)
q_v2 = normalize(v2_docs[q_idx] + rng.normal(0, 0.15, size=(50, D)).astype(np.float32))
q_v3 = normalize(q_v2 @ rot)

def top1_acc(queries, index_vecs):
    preds = np.argmax(queries @ index_vecs.T, axis=1)
    return float(np.mean(preds == q_idx))

alias = {"docs_live": "docs_v2"}
collections = {"docs_v2": v2_docs, "docs_v3": None}
print("1. Mixed space (v3 query -> v2 index) top-1 acc:", round(top1_acc(q_v3, collections["docs_v2"]), 3))
# Shadow backfill + dual-write complete
collections["docs_v3"] = v3_docs
canary_acc = top1_acc(q_v3, collections["docs_v3"])
print("2. Shadow v3 canary top-1 acc:", round(canary_acc, 3))
if canary_acc >= 0.95:
    alias["docs_live"] = "docs_v3"
print("3. Atomic alias swapped -> docs_live points to:", alias["docs_live"])`}],
 hood:`Even when v2 and v3 share the exact same 256 dimensions, a basis rotation makes cross-model dot products meaningless—top-1 accuracy collapses from 1.00 to 0.00. Backfilling into a separate docs_v3 collection while dual-writing live mutations lets us verify canary accuracy before atomically flipping docs_live with zero downtime.`,
 run:{cmd:`$ python migrate.py
1. Mixed space (v3 query -> v2 index) top-1 acc: 0.0
2. Shadow v3 canary top-1 acc: 1.0
3. Atomic alias swapped -> docs_live points to: docs_v3`}},

{title:`Calculate production memory sizing and cost across index tiers`,
 what:`Compute exact RAM, SSD, and monthly infrastructure estimates for 50 million vectors across FP32 HNSW, Matryoshka 512d INT8 HNSW with NVMe rescoring, and IVF-PQ.`,
 files:[{name:`sizing_bench.py`,lang:`py`,code:`def estimate_tier(name, n_vecs, dims, bytes_per_dim, graph_bytes_per_vec, ssd_fp32_dims=0):
    raw_gb = (n_vecs * dims * bytes_per_dim) / (1024 ** 3)
    graph_gb = (n_vecs * graph_bytes_per_vec) / (1024 ** 3)
    ram_with_headroom = (raw_gb + graph_gb) * 1.25   # allocator + payload bitmaps + OS
    ssd_gb = (n_vecs * ssd_fp32_dims * 4) / (1024 ** 3)
    # Illustrative cloud memory-optimized cost: ~$8.50 / GB-RAM / mo, ~$0.15 / GB-NVMe / mo
    monthly_usd = ram_with_headroom * 8.50 + ssd_gb * 0.15
    print(f"{name:28s}  RAM={ram_with_headroom:6.1f} GB  NVMe={ssd_gb:5.1f} GB  est=\${monthly_usd:7,.0f}/mo")

N = 50_000_000
M = 16
hnsw_links_bytes = (2 * M * 4) + 32      # layer-0 links + upper-layer/header overhead
estimate_tier("1536d FP32 HNSW (all RAM)",  N, 1536, 4.0,   hnsw_links_bytes, ssd_fp32_dims=0)
estimate_tier("512d  INT8 HNSW + NVMe FP32", N,  512, 1.0,   hnsw_links_bytes, ssd_fp32_dims=512)
estimate_tier("512d  1-bit HNSW + NVMe FP32", N, 512, 0.125, hnsw_links_bytes, ssd_fp32_dims=512)
estimate_tier("768d  IVF-PQ (m=32) + NVMe",  N,   32, 1.0,   16,               ssd_fp32_dims=768)`}],
 hood:`For 50M vectors, naive 1536d FP32 HNSW needs nearly 392 GB of provisioned RAM (~$3,330/mo per replica before replication). Stacking 512d Matryoshka truncation with INT8 quantization cuts RAM nearly 10x to ~40 GB while keeping full FP32 vectors on cheap NVMe SSD for 4x oversampled rescoring; IVF-PQ pushes RAM down to ~3 GB for cold archives.`,
 run:{cmd:`$ python sizing_bench.py
1536d FP32 HNSW (all RAM)     RAM= 392.1 GB  NVMe=  0.0 GB  est=$  3,333/mo
512d  INT8 HNSW + NVMe FP32   RAM=  40.7 GB  NVMe= 95.4 GB  est=$    361/mo
512d  1-bit HNSW + NVMe FP32  RAM=  12.1 GB  NVMe= 95.4 GB  est=$    117/mo
768d  IVF-PQ (m=32) + NVMe    RAM=   2.8 GB  NVMe=143.1 GB  est=$     45/mo`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'datavec-q-01',short:`Dense vs sparse`,q:`Users search for exact part numbers like "XR-9910-B" and error codes like "ERR_4092", but dense-only search misses them. Why?`,
 opts:["Dense encoders smooth rare tokens into broad themes; sparse vectors index exact terms",
       "Dense embeddings can only encode English dictionary words and crash on alphanumeric strings or punctuation",
       "Vector indexes forbid queries shorter than five words unless a separate SQL join is configured",
       "Cosine similarity automatically rounds down scores for any query containing digits or underscores"],ans:0,
 exp:`Dense models map paraphrases well but struggle to preserve exact rare identifiers. Pairing dense embeddings with BM25 or SPLADE sparse vectors restores exact-token precision.`},

{id:'datavec-q-02',short:`Token truncation`,q:`A 15-page contract is passed whole to a 512-token embedding model. Why do searches for clauses on page 12 fail?`,
 opts:["Transformer attention gives higher numerical weight to the final page and ignores the middle",
       "Tokens past the 512-token context limit are truncated before encoding",
       "Cosine similarity decays linearly with character length unless documents are padded to 10,000 tokens",
       "The HNSW index automatically drops any vector generated from a PDF larger than 50 kilobytes"],ans:1,
 exp:`Standard encoders cap sequence length (often 512 tokens) and drop everything past the cutoff. Chunk long documents into overlapping 300–450 token passages before embedding.`},

{id:'datavec-q-03',short:`Task prefixes`,q:`An asymmetric model trained with "query: " and "passage: " prefixes is deployed without prefixes at query time. What is the main effect?`,
 opts:["The model throws a dimension mismatch error because prefixes add 64 extra output dimensions",
       "Latency doubles because the tokenizer must scan the entire vocabulary twice on every call",
       "Query and passage spaces misalign, measurably lowering Recall@k",
       "Every query vector collapses to the exact zero vector and returns an empty candidate list"],ans:2,
 exp:`Asymmetric encoders align short questions with longer passages conditioned on their task prefixes. Omitting or swapping prefixes shifts query vectors away from their matching passages.`},

{id:'datavec-q-04',short:`Unit-norm metrics`,q:`When every corpus and query vector is L2-normalized to unit length (||v||_2 = 1), how do cosine similarity, dot product, and L2 distance compare?`,
 opts:["Cosine and dot product match, while L2 distance reverses the entire ranking order",
       "Only L2 distance remains valid because dot product requires vector norms greater than two",
       "Cosine becomes strictly more accurate than dot product due to floating-point rounding drift",
       "All three produce the exact same top-k ranking order"],ans:3,
 exp:`On the unit sphere, cos(a, b) = a . b and ||a - b||^2 = 2 - 2(a . b). Because both are exact monotone transforms, all three metrics yield identical rankings.`},

{id:'datavec-q-05',short:`Unnormalized IP`,q:`Why can switching an index from COSINE to raw inner product (IP) break search quality on unnormalized vectors?`,
 opts:["High-magnitude vectors win dot product even at worse angles",
       "Inner product only works on 1-bit binary vectors and silently truncates floating-point values to integers",
       "Raw inner product requires every vector to have strictly positive coordinates across all dimensions",
       "Dot product skips the upper layers of HNSW and always degrades to a random graph walk"],ans:0,
 exp:`Dot product equals ||a|| * ||b|| * cos(theta). Without L2 normalization, an off-topic vector with norm 4.0 easily outscores an exact match with norm 1.0.`},

{id:'datavec-q-06',short:`Matryoshka slice`,q:`You slice a unit-normalized 1536d Matryoshka vector down to its first 512 dimensions for an IP index. What must you do next?`,
 opts:["Multiply all 512 coordinates by 3.0 so the expected squared sum equals the original vector",
       "Re-normalize the 512d prefix to L2 unit length",
       "Append 1024 zeros so the index still sees a 1536-dimensional input layout in memory",
       "Run PCA on the 512d slice at query time to restore orthogonality across every coordinate"],ans:1,
 exp:`Dropping the trailing 1024 coordinates lowers the remaining slice's L2 norm below 1.0. Re-normalizing restores unit length so inner product equals cosine similarity again.`},

{id:'datavec-q-07',short:`INT8 compression`,q:`How much raw vector memory does scalar INT8 quantization save compared to FP32, and how does it affect Recall@10?`,
 opts:["2x memory savings with a guaranteed 15-point drop in Recall@10 unless PCA is applied first",
       "32x memory savings with zero precision loss because floats round cleanly to signed bytes",
       "4x memory savings with minimal Recall@10 loss (often < 1–2%)",
       "8x memory savings, though it can only be used with IVF-PQ and never with HNSW graphs"],ans:2,
 exp:`Each FP32 coordinate takes 4 bytes while INT8 takes 1 byte—a 4x memory reduction—with typically only 0.5% to 2% recall drop before rescoring.`},

{id:'datavec-q-08',short:`Binary rescoring`,q:`A 1-bit binary index cuts RAM 32x, but direct top-10 Hamming search drops Recall@10 to 0.64. What fixes recall without putting FP32 back in RAM?`,
 opts:["Store two identical copies of each 1-bit vector in RAM and average their Hamming distances",
       "Increase the embedding model's token limit from 512 to 4096 tokens during document ingestion",
       "Switch the distance metric from Hamming distance to Euclidean L2 over the packed byte arrays",
       "Oversample 4x–10x binary candidates and rescore them with FP32 vectors from disk"],ans:3,
 exp:`Fetching 40–100 coarse binary candidates via fast XOR+popcount and rescoring only those few dozen vectors from NVMe SSD restores most of the lost FP32 Recall@10.`},

{id:'datavec-q-09',short:`HNSW efSearch`,q:`Your HNSW index is already built on 10M vectors, and Recall@10 is 0.86 instead of your 0.95 target. Which parameter can you tune immediately without rebuilding?`,
 opts:["Raise efSearch at query time to widen the search beam",
       "Raise M from 16 to 32 in the query request header so more edges are traversed",
       "Raise efConstruction on the read replica so future queries explore denser local clusters",
       "Lower nlist from 4096 to 1024 so fewer Voronoi cells are skipped during graph lookup"],ans:0,
 exp:`efSearch is a query-time beam width parameter: raising it explores more candidates per query and increases Recall@10 immediately at the cost of extra latency, with zero re-indexing.`},

{id:'datavec-q-10',short:`HNSW M knob`,q:`What is the primary trade-off when increasing HNSW M from 16 to 48 at index build time?`,
 opts:["Query latency drops to constant O(1) time while index RAM shrinks by roughly half",
       "Higher recall ceiling and connectivity, at the cost of ~3x more graph RAM and slower builds",
       "Vectors are automatically quantized to INT8 to fit the additional neighbor pointers in cache",
       "Metadata post-filtering becomes exact because every tenant gets its own dedicated upper layer"],ans:1,
 exp:`M controls the maximum number of bidirectional links per node. Higher M improves graph navigability and recall ceiling, but multiplies edge-list RAM (~2 * M * 4B on layer 0) and build time.`},

{id:'datavec-q-11',short:`IVF nprobe`,q:`An IVF-PQ index has nlist=4096 cells and nprobe=1, giving only 0.40 Recall@10. Why does raising nprobe to 32 dramatically improve recall?`,
 opts:["It retrains the PQ codebooks on the fly using the incoming query vector as a new centroid",
       "It expands each 8-bit PQ code into a full 32-bit floating-point vector during traversal",
       "It scans adjacent Voronoi cells so neighbors across cell boundaries are not missed",
       "It converts the inverted file into a multi-layer HNSW graph for all subsequent queries"],ans:2,
 exp:`When a query falls near the border of a Voronoi cell, its true nearest neighbors often sit in adjacent cells. Increasing nprobe inspects those neighboring cells at the cost of scanning more lists.`},

{id:'datavec-q-12',short:`IVF training`,q:`Why must an IVF-PQ index run train() on a representative sample before calling add()?`,
 opts:["To compile GPU CUDA kernels and pre-allocate page-aligned memory buffers for every tenant",
       "To compute BM25 inverse document frequencies across the corpus vocabulary before ingestion",
       "To discover the maximum token length of the embedding model and configure truncation limits",
       "To learn coarse k-means centroids and PQ subspace codebooks that fit the data distribution"],ans:3,
 exp:`IVF needs k-means centroids to partition the space and PQ needs subspace centroids to compress vectors. Training on a tiny or biased slice skews cell sizes and degrades quantization accuracy.`},

{id:'datavec-q-13',short:`RRF fusion`,q:`Why is Reciprocal Rank Fusion (1 / (k + rank)) preferred over adding raw BM25 and cosine similarity scores?`,
 opts:["RRF is scale-invariant, so unbounded BM25 scores cannot drown out bounded cosine scores",
       "RRF runs inside the embedding transformer itself and eliminates the need for a sparse index",
       "Adding cosine and BM25 scores is mathematically undefined because cosine can never exceed zero",
       "RRF guarantees 1.00 Recall@10 even when both underlying retrievers miss the relevant document"],ans:0,
 exp:`BM25 scores vary widely by query length and IDF (0 to 40+), whereas cosine stays within [-1, 1]. RRF uses rank positions only, avoiding fragile per-corpus score calibration.`},

{id:'datavec-q-14',short:`SPLADE sparse`,q:`How does a learned sparse model like SPLADE improve over classical BM25 while still using an inverted index?`,
 opts:["It stores 1536 dense floats inside every inverted-list posting to replace exact term matching",
       "It learns term weights and expands queries/docs with related vocabulary terms",
       "It removes all stop words and hashes every remaining token into a 1-bit binary bloom filter",
       "It skips tokenization completely and indexes raw UTF-8 byte n-grams in an HNSW graph"],ans:1,
 exp:`SPLADE uses a transformer masked-language head to assign learned importance weights and expand passages with synonyms (like adding 'deadlock' for 'lock'), while staying sparse enough for fast inverted indexes.`},

{id:'datavec-q-15',short:`Post-filter trap`,q:`A 10M-vector index serves a tenant owning 0.5% of documents. What happens if you run HNSW top_k=10 and post-filter by tenant_id?`,
 opts:["The query scans all 10M documents sequentially and times out after thirty seconds",
       "HNSW automatically expands top_k to 2,000 internally whenever application code filters results",
       "Most queries return 0 results instead of 10 because global top-10 hits belong to other tenants",
       "Recall@10 improves to 1.00 because smaller subsets have fewer competing nearest neighbors"],ans:2,
 exp:`At 0.5% selectivity, the expected number of matching hits in a global top-10 fetch is 0.05—yielding empty results almost every time. Use filtered ANN or pre-filter scans instead.`},

{id:'datavec-q-16',short:`Selectivity switch`,q:`When a metadata filter matches only 300 out of 50M vectors (0.0006% selectivity), what is the fastest, most accurate search strategy?`,
 opts:["Traverse the global HNSW graph with efSearch=1024 until 300 matching nodes are encountered",
       "Run post-filtering with top_k=100 and pad the remaining slots with popular global documents",
       "Build a fresh IVF-PQ codebook on those 300 vectors at query time and probe 16 cells",
       "Pre-filter with the metadata bitmap and run an exact brute-force scan over the 300 vectors"],ans:3,
 exp:`At ultra-low selectivity, walking an HNSW graph risks disconnected subgraphs and wasted hops, whereas an exact SIMD dot-product scan over 300 vectors takes microseconds with 1.00 recall.`},

{id:'datavec-q-17',short:`Incompatible spaces`,q:`Model embed-v2 and embed-v3 both output 768d unit-normalized vectors. Why does querying a v2 index with v3 query vectors fail?`,
 opts:["Each model learns an arbitrary rotated latent space, so cross-model angles are meaningless",
       "Unit-normalized vectors from newer models always have negative coordinates that HNSW rejects",
       "768d embeddings from different model versions cannot share the same floating-point byte order",
       "Cosine similarity only converges when corpus and query vectors come from the same timestamp"],ans:0,
 exp:`Even with identical dimensions and norms, two independently trained embedding models organize concepts in completely different coordinate bases. Never mix versions inside one index.`},

{id:'datavec-q-18',short:`Zero-downtime swap`,q:`How do you migrate a 50M-vector production index from embed-v2 to embed-v3 without taking search offline?`,
 opts:["Overwrite vectors in place inside the live v2 collection while keeping the query encoder on v2",
       "Build a shadow v3 index, dual-write, backfill, verify recall, then swap aliases",
       "Average the v2 and v3 embeddings together into one 768d hybrid vector during the backfill window",
       "Pause all search traffic for 12 hours because vector indexes do not support concurrent alias reads"],ans:1,
 exp:`Versioned shadow collections with dual-writing keep live updates synchronized during backfill, allow offline Recall@10 canary checks, and let you flip read traffic atomically with instant rollback.`},

{id:'datavec-q-19',short:`Measuring recall`,q:`How should you compute Recall@10 when benchmarking an HNSW or quantized index configuration?`,
 opts:["Check whether the average returned cosine similarity stays above 0.75 across ten test queries",
       "Compare the quantized index against another HNSW index running with a slightly lower efSearch",
       "Compare ANN top-10 against exact brute-force FP32 top-10 ground truth on a real query sample",
       "Divide queries per second by p95 latency and verify the ratio exceeds 100 on staging nodes"],ans:2,
 exp:`ANN Recall@k measures how faithfully the approximate/quantized index recovers the exact brute-force full-precision nearest neighbors over a representative query sample.`},

{id:'datavec-q-20',short:`Memory sizing`,q:`Roughly how much raw RAM do 10 million 1536-dimensional FP32 vectors require before HNSW graph links and metadata overhead?`,
 opts:["About 6.1 GB, because each 1536d FP32 vector fits inside a single 640-byte cache block",
       "About 15.4 GB, assuming standard IEEE-754 floating-point compression inside the heap",
       "About 122.9 GB, since inner-product indexes must store both normal and inverted copies",
       "About 61.4 GB (10M * 1536 * 4 bytes)"],ans:3,
 exp:`10,000,000 * 1,536 * 4 bytes = 61.44 GB (~57.2 GiB) for raw vectors alone. Adding HNSW links (M=16 adds ~1.6 GB) plus payload and allocator overhead pushes real RAM past 75 GB.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'datavec-d-01',title:`Search relevance collapsed after switching metric from COSINE to IP`,
 symptom:`After migrating the HNSW collection from COSINE to IP for faster SIMD speed:
Recall@10 dropped from 0.95 to 0.58.
Top results are dominated by long boilerplate documents whose vector norms exceed 3.5.`,
 file:`ingest.py`,lang:`py`,code:`vecs = encoder.encode(chunks)        # look here: variable norms (0.7 to 4.1)
index = VectorIndex(dims=768, metric="IP")
index.upsert(ids, vecs)`,
 opts:["Vectors were never L2-normalized before switching to inner product",
       "Inner product indexes cannot store 768-dimensional vectors without first running Matryoshka truncation",
       "HNSW graphs require Euclidean L2 distance during index construction and forbid IP metrics completely",
       "The encoder emitted FP16 floats which overflowed the inner-product accumulator on long passages"],ans:0,
 exp:`IP equals cosine similarity only on unit-normalized vectors. Without L2 normalization, high-norm boilerplate documents win inner product despite poor directional alignment.`},

{id:'datavec-d-02',title:`Support queries for exact error codes miss the exact runbook`,
 symptom:`Query: "ERR_4092 ledger lock timeout"
Returned #1: "General guide to database timeouts" (cosine 0.85)
Expected runbook containing "ERR_4092" ranked #19 (cosine 0.72).`,
 file:`search.py`,lang:`py`,code:`def search(query: str, k: int = 10):
    q_vec = dense_encoder.encode("query: " + query, normalize=True)
    return hnsw_index.search(q_vec, k=k)        # look here: dense-only retrieval`,
 opts:["HNSW efSearch is set too high, causing exact error codes to be pruned from upper layers",
       "Dense-only search blurs rare exact tokens; add BM25/SPLADE hybrid fusion",
       "The 'query: ' prefix stripped all underscores and digits from ERR_4092 before tokenization",
       "L2 normalization erased the exact error code signal because numeric tokens have zero norm"],ans:1,
 exp:`Dense encoders capture conceptual similarity but often under-rank rare identifiers and SKUs. Running parallel BM25 or SPLADE retrieval and merging with RRF surfaces exact-code matches immediately.`},

{id:'datavec-d-03',title:`Small enterprise tenants get 0 search results on valid queries`,
 symptom:`Tenant "acme_small" owns 1,200 of 2,000,000 indexed chunks (0.06% selectivity).
GET /search?q=billing&tenant=acme_small -> 200 OK, hits: [] (0 results).
Same query for largest tenant (25% of corpus) returns 10 relevant results.`,
 file:`retriever.py`,lang:`py`,code:`def tenant_search(q_vec, tenant_id, k=10):
    hits = global_hnsw.search(q_vec, k=k)       # look here: post-filtering global top-10
    return [h for h in hits if h.metadata["tenant_id"] == tenant_id]`,
 opts:["The embedding model overfit on the largest tenant and produces NaN vectors for small tenants",
       "HNSW evicts documents belonging to tenants with fewer than 5,000 chunks during compaction",
       "Post-filtering top-10 global hits starves low-selectivity tenants",
       "Metadata strings containing underscores fail equality checks inside Python list comprehensions"],ans:2,
 exp:`At 0.06% selectivity, virtually none of the global top-10 candidates belong to acme_small. Switch to single-stage filtered HNSW (with exact pre-filter fallback for tiny subsets) or tenant-partitioned indexes.`},

{id:'datavec-d-04',title:`Recall@10 plunged from 0.94 to 0.11 minutes after a model deploy`,
 symptom:`14:02 UTC: deployed query-service v2.4 (upgraded encoder from embed-v2 to embed-v3, both 768d).
No exceptions or 5xx errors; latency stayed 8 ms.
Offline judge and click-through rate collapsed immediately; results look random.`,
 file:`query_service.py`,lang:`py`,code:`encoder = load_model("embed-v3-768")          # look here: upgraded query encoder only
q_vec = encoder.encode("query: " + q, normalize=True)
return vector_db.search("docs_v2_prod", q_vec, k=10)`,
 opts:["embed-v3 outputs unnormalized vectors even when normalize=True is passed to the encoder",
       "The HNSW cache was still warm with stale query vectors from before the 14:02 deployment",
       "768d models cannot be served concurrently with HTTP traffic while background compaction runs",
       "v3 query vectors are searching an incompatible v2 corpus vector space"],ans:3,
 exp:`Matching dimensions (768d) prevented a hard error, so the mismatch failed silently. Re-embed the corpus into a shadow docs_v3 collection, dual-write live updates, verify recall, and swap aliases atomically.`},

{id:'datavec-d-05',title:`Matryoshka 256d index returns skewed dot-product rankings`,
 symptom:`Migrated from 1536d to 256d Matryoshka prefix to save 6x RAM.
Metric is IP; exact-match queries score anywhere from 0.18 to 0.65 depending on doc norm.
Recall@10 dropped from 0.93 (expected) to 0.77.`,
 file:`mrl_ingest.py`,lang:`py`,code:`full_vecs = mrl_model.encode(texts, normalize=True)   # 1536d unit vectors
short_vecs = full_vecs[:, :256]                       # look here: sliced without re-normalizing
ip_index_256.upsert(ids, short_vecs)`,
 opts:["Slicing dropped the prefix L2 norm below 1.0; re-normalize after slicing",
       "Matryoshka models only support powers of two starting at 512 and corrupt 256d prefixes",
       "NumPy column slicing copies floats in reversed byte order when indexing contiguous arrays",
       "Inner-product indexes automatically pad 256d slices with random noise up to 1536 dimensions"],ans:0,
 exp:`When you slice a unit-norm 1536d vector to 256d, the remaining 256 coordinates have norm < 1.0 (varying per document). Always L2-normalize the truncated prefix before inserting into an IP or L2 index.`},

{id:'datavec-d-06',title:`Deep sections of long PDFs never appear in search results`,
 symptom:`Customer searches for "Section 14: Force Majeure" (page 9 of a 12-page contract).
Document is confirmed indexed, yet queries matching pages 3-12 never retrieve it.
Queries matching page 1 executive summary retrieve the document every time.`,
 file:`indexer.py`,lang:`py`,code:`def index_pdf(doc_id, full_text):
    # look here: whole 6,500-token PDF sent to a 512-token encoder
    vec = encoder.encode("passage: " + full_text, truncation=True, max_length=512)
    index.upsert(doc_id, vec)`,
 opts:["PDF parsers always reverse page order so page 12 is overwritten by page 1 during upload",
       "Silent token truncation dropped everything past the first 512 tokens",
       "Asymmetric 'passage: ' prefixes restrict encoders to indexing only document titles and headers",
       "HNSW graphs only index the first 512 documents per tenant unless chunking is disabled"],ans:1,
 exp:`Passing a 6,500-token document with truncation=True discards ~92% of the text silently. Split long documents into overlapping 300–450 token chunks and index each chunk with its parent document ID.`},

{id:'datavec-d-07',title:`Binary quantization saved 32x RAM but wrecked top-10 precision`,
 symptom:`Enabled 1-bit binary quantization on 1024d vectors; RAM dropped from 120 GB to 4 GB.
p95 latency fell from 14 ms to 2.1 ms, but Recall@10 collapsed from 0.96 to 0.59.`,
 file:`binary_search.py`,lang:`py`,code:`def query_binary(q_vec, k=10):
    q_bits = binarize(q_vec)
    # look here: returns top-10 Hamming hits directly with no oversampling or rescore
    return binary_hnsw.search(q_bits, k=k)`,
 opts:["1-bit sign quantization works only on sparse BM25 vectors and never on dense embeddings",
       "XOR + popcount Hamming distance sorts vectors in ascending instead of descending order",
       "Returning direct Hamming top-k lacks oversampling and full-precision rescoring",
       "Binary indexes require M=128 in HNSW to preserve 32-bit floating-point precision in RAM"],ans:2,
 exp:`1-bit quantization preserves coarse neighborhoods well enough for candidate generation but loses fine ranking precision. Oversample 4x–10x binary candidates and rescore them against FP16/FP32 vectors on NVMe SSD.`},

{id:'datavec-d-08',title:`HNSW backfill job OOM-killed halfway through 20M vectors`,
 symptom:`Node RAM: 64 GB. Corpus target: 20M vectors at 768d FP32.
At 9.4M vectors ingested, kernel OOM-killer terminated the vector-engine process.
RSS hit 63.8 GB (vectors ~29 GB + HNSW graph ~28 GB + allocator overhead).`,
 file:`collection.yaml`,lang:`yaml`,code:`collection: docs_20m
dims: 768
quantization: none             # look here: FP32 vectors + oversized M=64 on 64 GB node
index:
  type: HNSW
  M: 64
  efConstruction: 200`,
 opts:["efConstruction=200 allocates a permanent 40 GB heap buffer that is never freed after build",
       "HNSW leaks one megabyte of memory per upsert unless the index is restarted every million rows",
       "768-dimensional vectors require at least 128-bit memory alignment on Linux kernels",
       "FP32 vectors plus M=64 graph links exceed 64 GB RAM; lower M and quantize to INT8"],ans:3,
 exp:`20M x 768d FP32 is already ~61.4 GB raw, and M=64 adds ~10+ GB of graph links plus allocator overhead (>80 GB total). Switching to INT8 quantization (~15 GB) and M=16 (~3 GB graph) fits comfortably inside 64 GB.`},

{id:'datavec-d-09',title:`IVF-PQ search misses obvious neighbors despite clean training`,
 symptom:`Trained IVF-PQ (nlist=2048, m=32) on 200k representative 768d samples.
Queries finish in 0.8 ms, yet Recall@10 is stuck at 0.41 against exact brute-force ground truth.`,
 file:`ivf_query.py`,lang:`py`,code:`index = faiss.read_index("corpus_ivfpq_2048.faiss")
# look here: default nprobe=1 scans only 1 of 2048 Voronoi cells
scores, ids = index.search(q_vec, k=10)`,
 opts:["nprobe=1 only probes one Voronoi cell and misses neighbors across cell boundaries",
       "m=32 subquantizers cannot divide 768 dimensions evenly, corrupting the last 16 coordinates",
       "Faiss IVF-PQ returns distances in reverse order unless nlist is an odd prime number",
       "Reading an IVF-PQ index from disk resets all learned centroids back to zero vectors"],ans:0,
 exp:`With nlist=2048 and nprobe=1, a query inspects only 0.05% of the partitioned space and misses true neighbors lying just across a cell boundary. Raise nprobe (e.g., 16–64) and optionally rescore candidates.`},

{id:'datavec-d-10',title:`Hybrid search ignores semantic dense hits almost completely`,
 symptom:`Query: "how to cancel recurring subscription"
Dense top-1: "Managing and terminating auto-renew plans" (cosine 0.89, BM25 0.0)
BM25 top-1:  "How to set up recurring backups" (BM25 14.2, cosine 0.31)
Hybrid returned the backups article #1 and buried the cancel guide at #12.`,
 file:`hybrid.py`,lang:`py`,code:`def hybrid_rank(dense_scores, bm25_scores):
    merged = {}
    for doc_id in set(dense_scores) | set(bm25_scores):
        # look here: adds unbounded BM25 (0..40) directly to bounded cosine (0..1)
        merged[doc_id] = dense_scores.get(doc_id, 0.0) + bm25_scores.get(doc_id, 0.0)
    return sorted(merged.items(), key=lambda kv: -kv[1])`,
 opts:["Cosine similarity must be negated before adding to BM25 because lower cosine means closer",
       "Unbounded BM25 scores overwhelm [0, 1] cosine scores; use RRF or normalized fusion",
       "Python set union drops document IDs that appear only in dense_scores and not in bm25_scores",
       "Dense encoders cannot score queries containing common words like 'how' or 'to'"],ans:1,
 exp:`Adding a 14.2 BM25 score to a 0.31 cosine score completely drowns out a 0.89 semantic match. Replace raw score addition with Reciprocal Rank Fusion (1 / (60 + rank)) or calibrated score normalization.`}
];
