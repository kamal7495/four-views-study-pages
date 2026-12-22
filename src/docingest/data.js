/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'pipeline',short:'Ingestion stages',title:`End-to-end ingestion: separate deterministic parsing from embedding`,
 body:[
  `A production RAG ingestion pipeline is an eight-stage DAG, not a one-off script that loads PDFs into a vector database: [[discover]], [[extract]], [[clean]], [[chunk]], [[enrich]], [[embed]], [[upsert]], and [[sync]]. Treating these as explicit, persisted stages lets you inspect intermediate artifacts (extracted blocks, cleaned Markdown, chunk JSONL) instead of debugging black-box vectors when an answer goes wrong.`,
  `The sharpest architectural boundary sits between deterministic text preparation (discover through enrich) and model-dependent indexing (embed and upsert). If you switch embedding models or retune chunk sizes, caching the cleaned intermediate document representation avoids re-running slow OCR and connector crawls across tens of thousands of files.`],
 analogy:`Like a restaurant kitchen with a prep line and a cooking line: washing, peeling and chopping happen once into clean containers so changing the sauce does not force you to re-harvest the vegetables.`,
 codes:[
  {file:'Instead of: a monolith script mixing raw I/O, chunking and embedding',lang:'py',code:`for path in glob("docs/**/*.pdf"):
    text = extract_raw(path)
    for chunk in [text[i:i+1000] for i in range(0, len(text), 1000)]:
        vec = embed_api(chunk)        # no cache, no hash, no metadata, no delete path
        vector_db.insert(vec, chunk)`},
  {file:'Try: staged artifacts with a versioned manifest',lang:'py',code:`docs = discover_changes(source, manifest, pipeline_ver="v2.4")
blocks = [clean(extract_layout(d)) for d in docs.changed]
chunks = [enrich(c) for b in blocks for c in chunk_structured(b)]
safe_chunks = redact_pii(deduplicate(chunks))
sync_index(embed_batch(safe_chunks), docs.deleted, manifest)`}],
 say:`I split RAG ingestion into deterministic stages (discover, extract, clean, chunk, enrich, hygiene) cached separately from model-dependent embedding, upsert and tombstone sync.`},

{id:'pdf-ocr',short:'PDFs vs OCR',title:`Born-digital PDFs vs scanned OCR and multi-column reading order`,
 body:[
  `PDF is a page-description format that paints glyphs at [[(x, y)]] coordinates—it does not guarantee logical reading order, paragraphs, or even embedded text. Born-digital PDFs contain selectable text streams, but naive linear extractors read left-to-right across a two-column page and splice column 1 line 1 straight into column 2 line 1, destroying sentence semantics.`,
  `Scanned PDFs and mixed contracts (native cover pages plus scanned signed annexes) contain raster images with little or no text stream. Routing per page—not per file—lets you apply fast layout-aware column sorting (grouping bounding boxes by column cluster, then top-to-bottom [[y0]]) on native pages while sending only image-dominated pages to OCR or a vision-language model.`],
 analogy:`Reading a newspaper across the fold line by line turns two coherent articles into word salad; a layout parser reads the left column down before crossing to the right.`,
 codes:[
  {file:'Instead of: flat page text extraction with no OCR fallback',lang:'py',code:`text = ""
for page in pdf_reader.pages:
    text += page.extract_text() or ""   # interleaves 2-column text; returns "" on scans`},
  {file:'Try: per-page native vs OCR routing with column-aware sorting',lang:'py',code:`for page in doc:
    if len(page.text.strip()) < 50 and page.image_coverage > 0.70:
        blocks = run_ocr(page.render(dpi=300))
    else:
        blocks = sort_columns(page.layout_blocks(), gutter_x=page.width * 0.48)`}],
 say:`I route PDFs page by page: layout-aware column sorting for born-digital text streams, and OCR or a VLM only for image-heavy scanned pages.`},

{id:'formats',short:'DOCX, HTML, MD',title:`Parsing messy DOCX, HTML and Markdown without boilerplate noise`,
 body:[
  `Non-PDF enterprise sources—Confluence HTML, SharePoint DOCX, and Git Markdown—already carry explicit structure ([[<h1>..<h3>]], [[<nav>]], [[<table>]], Word heading styles, fenced code blocks), yet naive HTML-to-text dumps throw that structure away while keeping sidebars, cookie banners, breadcrumb bars, and repeating PDF running headers/footers.`,
  `Boilerplate tokens are worse than wasted storage: repeating "Confidential — Internal Use Only" or a 200-token navigation menu on every page shifts embeddings toward generic boilerplate and creates spurious BM25 matches. Parse into a unified Intermediate Representation (IR) of typed blocks ([[heading]], [[paragraph]], [[list]], [[table]], [[code]]) after stripping semantic chrome and recurring top/bottom edge bands.`],
 analogy:`Like trimming the shipping box, bubble wrap and packing slip off a textbook before shelving it—nobody wants to search the cardboard.`,
 codes:[
  {file:'Instead of: stripping tags blindly with get_text()',lang:'py',code:`soup = BeautifulSoup(html, "html.parser")
plain = soup.get_text(" ")     # keeps <nav>, <footer>, scripts and loses heading hierarchy`},
  {file:'Try: prune chrome tags and emit typed semantic blocks',lang:'py',code:`for tag in soup.select("nav, footer, aside, script, style, .cookie-banner"):
    tag.decompose()
blocks = extract_typed_blocks(soup.select_one("main, article") or soup.body)`}],
 say:`I strip navigation chrome and repeating page headers before chunking, and normalize HTML, DOCX and Markdown into a shared typed-block intermediate representation.`},

{id:'tables-figures',short:'Tables, figures',title:`Preserving tables and figures as self-describing units`,
 body:[
  `Standard text chunkers ruin tables: flattening cells into spaces erases row-column alignment, and slicing mid-table detaches rows 15-30 from their column headers so a chunk contains bare numbers like [[14.50 | 22.00]] with no units or labels. Serialize extracted tables into clean Markdown or HTML so column relationships survive tokenization, and treat small tables as atomic blocks.`,
  `When a large table exceeds your chunk token budget, split strictly on row boundaries and prepend the header row to every emitted row-group chunk. Pair each raw table (and any embedded chart or diagram) with a short natural-language summary or VLM caption linked via [[table_id]] / [[figure_id]]: dense search matches the summary cleanly while the LLM reads exact figures from the structured rows.`],
 analogy:`Cutting a spreadsheet across row 14 without copying row 1 is like handing someone a price list with the column names torn off.`,
 codes:[
  {file:'Instead of: splitting raw table text by character count',lang:'log',code:`Chunk 1: "| Region | Standard | Express |\n| US | 12.00 | 24.00 |\n| EU | 14."
Chunk 2: "50 | 28.00 |\n| APAC | 19.00 | 36.00 |"     # lost headers & split cell`},
  {file:'Try: header-preserving row groups paired with a table summary',lang:'log',code:`Summary chunk (table_id=t4): "Regional shipping rates (USD) for Standard and Express..."
Row-group 1:   "| Region | Standard | Express |\n|---|---:|---:|\n| US | 12.00 | 24.00 |"
Row-group 2:   "| Region | Standard | Express |\n|---|---:|---:|\n| APAC | 19.00 | 36.00 |"`}],
 say:`I keep tables in Markdown or HTML, repeat column headers across row-group splits, and index a natural-language summary alongside the raw table or figure caption.`},

{id:'fixed-recursive',short:'Fixed, recursive',title:`Fixed-token vs recursive splitting and real tokenizer budgets`,
 body:[
  `Fixed-length chunking slices text every N tokens with an overlap window. It is fast and predictable, but blind to boundaries—cutting sentences, clauses, and numbers in half. Recursive character/token splitting tries natural separators in order ([[\\n\\n]], [[\\n]], sentence ends, spaces) and falls back to finer splits only when a single block still exceeds the budget.`,
  `Always measure chunk size with the actual embedding model tokenizer ([[tiktoken]] or the model's HuggingFace tokenizer), never raw character counts. Code, Markdown tables, URLs and non-English scripts average far fewer characters per token than English prose; a 2,000-character chunk can silently blow past a 512-token embedding limit, causing the model to truncate the tail with zero error.`],
 analogy:`Packing fragile dishes by splitting every 10 centimeters saws plates in half; recursive packing wraps whole stacks first and only subdivides when a stack will not fit the box.`,
 codes:[
  {file:'Instead of: character-count slicing blind to model token limits',lang:'py',code:`chunks = [text[i:i+2000] for i in range(0, len(text), 1800)]
# 2,000 chars of dense JSON/code can be 800+ tokens -> silently truncated at 512`},
  {file:'Try: recursive splitting budgeted by the real embedding tokenizer',lang:'py',code:`def split_recursive(text, max_tok=380, overlap_tok=50, seps=("\\n\\n", "\\n", ". ", " ")):
    if count_tokens(text) <= max_tok:
        return [text]
    return pack_segments(split_on_first_sep(text, seps), max_tok, overlap_tok)`}],
 say:`I budget chunks using the embedding model's real tokenizer and split recursively along paragraph and sentence boundaries so models never silently truncate the tail.`},

{id:'structure-chunk',short:'Structure-aware',title:`Structure-aware chunking: respect headings, lists and code blocks`,
 body:[
  `Generic recursive splitters treat a heading like just another line of prose, so a section title frequently ends up as the last line of chunk N while its body starts chunk N+1. Structure-aware chunking walks the document's AST or typed-block tree, starting a new chunk group on heading transitions and maintaining an active heading stack ([[H1 > H2 > H3]]).`,
  `Atomic blocks—fenced code blocks, tables, callout boxes, and short bullet lists—are kept intact whenever they fit inside the token budget rather than split mid-block. Overlap is applied only when a single prose section must be subdivided across multiple chunks, never bleeding the end of Section 2 into the beginning of Section 3.`],
 analogy:`Like indexing a reference manual by chapter and subsection instead of tearing out arbitrary 300-word strips across chapter boundaries.`,
 codes:[
  {file:'Instead of: allowing overlap to bleed across section boundaries',lang:'log',code:`Chunk 4: "...reimbursed up to $75/day.\n\n## 4. Parental Leave\nFull-time staff..."
Chunk 5: "...eligible for 16 weeks of paid leave..."   # heading stranded in Chunk 4`},
  {file:'Try: flush on heading boundaries and carry the heading stack forward',lang:'log',code:`Chunk 4 [Travel > Meals]: "...reimbursed up to $75/day."
Chunk 5 [Parental Leave]: "## 4. Parental Leave\nFull-time staff are eligible for 16 weeks..."`}],
 say:`I chunk on document structure—flushing at headings, keeping code and tables atomic, and applying overlap only within long prose under the same heading.`},

{id:'parent-child',short:'Parent-child, late',title:`Parent-child (small-to-big) and late chunking`,
 body:[
  `RAG faces an inherent granularity tension: short chunks (150-300 tokens) produce focused embeddings that match specific questions accurately, while the LLM needs 800-1,500 tokens of surrounding context (definitions, exceptions, caveats) to answer faithfully. [[Parent-child]] (small-to-big) chunking resolves this by indexing small child chunks linked via [[parent_id]] to intact parent sections stored in a document store; retrieval matches children, deduplicates by [[parent_id]], and returns the parent.`,
  `[[Late chunking]] tackles the same context-loss problem inside the encoder itself: when using a long-context embedding model (e.g., 8,192 tokens), you pass the entire document through the transformer first so every token attends to surrounding pronouns and headings, and only then mean-pool token vectors across each chunk span. Both patterns beat naive isolated chunking on cross-referential prose.`],
 analogy:`Parent-child is like a book's back-of-book index: you search sharp one-line entries (children) to jump straight to the full page (parent) you actually read.`,
 codes:[
  {file:'Instead of: embedding and returning the exact same giant or tiny window',lang:'py',code:`# 150-tok chunks: sharp recall, but LLM misses the exception paragraph below
# 1200-tok chunks: full context, but averaged vector dilutes the specific clause
vec = embed(chunk_text)
index.upsert(id=chunk_id, vector=vec, payload={"text": chunk_text})`},
  {file:'Try: index small child chunks pointing to the full parent section',lang:'py',code:`doc_store.put(parent_id, {"text": parent_text, "path": section_path})
for idx, child in enumerate(split_children(parent_text, max_tok=220)):
    vec = embed(f"[{doc_title} | {section_path}]\\n{child}")
    vector_db.upsert(id=f"{parent_id}:c{idx}", vector=vec, payload={"parent_id": parent_id})`}],
 say:`I decouple retrieval from generation using parent-child chunking—embedding focused child chunks while returning deduplicated parent sections—and consider late chunking when a long-context encoder fits the corpus.`},

{id:'enrichment',short:'Contextual headers',title:`Contextual enrichment: making standalone chunks self-contained`,
 body:[
  `Even well-bounded chunks fail when read out of order: a paragraph saying "It increases by 2% annually after year three" cannot be retrieved for "Acme enterprise SLA fee escalation" because neither "Acme" nor "SLA" appears inside those 180 tokens. Prepending a deterministic contextual header—[[[Document Title | Section Path | Effective Date]]]—before both dense embedding and BM25 indexing anchors every chunk cheaply and deterministically.`,
  `For high-value or pronoun-heavy corpora (financial filings, legal contracts, codebases), you can go one step further with LLM-generated contextual retrieval: pass the full document (cached via prompt caching) and each chunk to a fast model to generate a 1-2 sentence situating blurb prepended before embedding and lexical indexing. Keep the raw original text separately for clean user citations.`],
 analogy:`Writing the folder name, client and date on the top corner of every loose photocopy so a single dropped page still tells you where it came from.`,
 codes:[
  {file:'Instead of: embedding an isolated chunk full of unresolved pronouns',lang:'log',code:`"It must be approved by a VP within 10 business days if the total exceeds $5,000.
Exceptions require written sign-off from Finance."`},
  {file:'Try: prepend deterministic breadcrumb context before embedding and BM25',lang:'log',code:`"[Procurement Policy v3 | Software Spend > Approval Thresholds | Effective: 2026-01-01]
It must be approved by a VP within 10 business days if the total exceeds $5,000.
Exceptions require written sign-off from Finance."`}],
 say:`I make every chunk self-contained before embedding and BM25 indexing by prepending its document title, heading breadcrumb and effective date—and adding short contextual summaries for high-value corpora.`},

{id:'metadata-acl',short:'Metadata, ACLs',title:`Authoritative metadata, temporal freshness and pre-retrieval ACLs`,
 body:[
  `Retrieval quality and enterprise security both depend on structured metadata stamped at ingestion time: [[doc_id]], [[source_uri]], [[tenant_id]], [[allowed_groups]], [[effective_from]], [[expires_at]], [[doc_type]], and [[is_latest]]. Temporal metadata lets queries filter out superseded 2024 policies without relying on embedding similarity to guess which version is newer.`,
  `Access control lists (ACLs) must be enforced as a [[pre-filter]] inside the vector and lexical search—never post-filtered after fetching top-k and never delegated to an LLM system prompt. Post-filtering top-10 results can discard all 10 restricted hits and leave the user with zero context even when authorized public documents existed at rank 11; and when source permissions change, ACL metadata must sync without re-embedding unchanged text.`],
 analogy:`Checking ID badges at the vault door before pulling files from the shelf (pre-filtering), rather than grabbing five restricted folders and throwing them all in the shredder at the counter (post-filtering).`,
 codes:[
  {file:'Instead of: post-filtering ACLs in application code after vector search',lang:'py',code:`hits = vector_db.search(query_vec, top_k=5)
allowed = [h for h in hits if user_groups & set(h.meta["groups"])]
# If all 5 hits are HR-only, allowed == [] even when public docs ranked 6..10`},
  {file:'Try: stamp ACLs and freshness at ingest and enforce them as pre-filters',lang:'py',code:`flt = {"tenant_id": user.tenant, "allowed_groups": {"any": user.groups}, "is_latest": True}
hits = vector_db.search(query_vec, top_k=5, filter=flt)`}],
 say:`I stamp tenant, ACL principals and effective dates at ingest and enforce them as mandatory pre-filters inside retrieval, syncing ACL updates independently of vector re-embedding.`},

{id:'idempotent-sync',short:'Hashing, tombstones',title:`Content hashing, deterministic chunk IDs and tombstone deletes`,
 body:[
  `Re-embedding a 100,000-document corpus every night burns money and stalls freshness. Compute a deterministic fingerprint per document combining [[sha256(normalized_bytes)]] with [[pipeline_version]] (parser + chunker + embedding model version). Unchanged files with matching pipeline versions are skipped in milliseconds; edited files or upgraded parsers trigger targeted re-ingestion.`,
  `Two traps break incremental sync: random UUID chunk IDs (every retry duplicates the entire document in the index) and upsert-only updates (when an edited policy shrinks from 14 chunks to 9, old chunks 9..13 survive forever as zombie citations). Generate deterministic chunk IDs from [[(doc_id, chunk_index, content_hash)]], store the active ID list per [[doc_id]] in a sync manifest, and issue explicit [[tombstone]] deletes for removed files and stale chunk diffs.`],
 analogy:`Like updating a loose-leaf binder: you do not just slide 9 new pages in front of 14 old pages—you pull out every old page for that chapter and log removed chapters as retired.`,
 codes:[
  {file:'Instead of: random UUIDs and upsert-only sync with no delete diff',lang:'py',code:`for chunk in new_chunks:
    vector_db.upsert(id=str(uuid4()), vector=embed(chunk), payload={"doc_id": doc_id})
# Retries create duplicates; shrunk or deleted docs leave stale chunks forever`},
  {file:'Try: deterministic IDs plus manifest diff for tombstone cleanup',lang:'py',code:`new_ids = [make_chunk_id(doc_id, i, doc_hash) for i in range(len(chunks))]
vector_db.upsert_batch(zip(new_ids, vectors, payloads))
stale_ids = set(manifest.get_chunk_ids(doc_id)) - set(new_ids)
if stale_ids:
    vector_db.delete(list(stale_ids))
manifest.commit(doc_id, doc_hash, pipeline_ver, new_ids)`}],
 say:`I pair content-plus-pipeline hashing with deterministic chunk IDs and manifest-driven tombstone deletes so retries are idempotent and shrunk or removed documents leave zero zombie chunks.`},

{id:'dedup-pii',short:'Dedup, PII redaction',title:`Deduplication and PII redaction before the embedding boundary`,
 body:[
  `Enterprise drives are full of mirrored files ("Handbook.pdf", "Handbook_final_v2.pdf", team SharePoint copies). Without deduplication, five copies of the same paragraph consume all top-5 retrieval slots, crowding out diverse evidence and wasting embedding spend. Collapse exact copies by [[sha256]] and cluster near-duplicates via shingle [[MinHash]]/Jaccard similarity (keeping the canonical latest URI while merging ACLs if needed).`,
  `Personally identifiable information (emails, SSNs, credit cards, API keys) must be detected and redacted into typed placeholders ([[[REDACTED_SSN]]], [[[REDACTED_EMAIL]]]) before text is persisted to the chunk store OR sent to an embedding API. Redacting only the embedding input while storing raw text in the parent payload still leaks PII straight into retrieved LLM prompts.`],
 analogy:`Running mail through a shredder and duplicate-sorter at the mailroom entrance before anything is photocopied or filed in the archive.`,
 codes:[
  {file:'Instead of: redacting only embedding input and skipping near-dedup',lang:'py',code:`clean_for_embed = scrub_pii(chunk_text)
vec = embed(clean_for_embed)
vector_db.upsert(id=cid, vector=vec, payload={"text": chunk_text})  # raw PII leaked in payload!`},
  {file:'Try: deduplicate canonical docs and redact before both storage and embedding',lang:'py',code:`canonical_docs = collapse_near_duplicates(docs, jaccard_threshold=0.85)
for doc in canonical_docs:
    safe_text, audit = redact_pii(doc.text)     # redacts SSN, email, API keys
    store_parent_and_embed_children(doc.id, safe_text, audit)`}],
 say:`I collapse exact and near-duplicate mirrors and redact PII on canonical text before both storage and embedding so clones never crowd top-k and secrets never cross the trust boundary.`},

{id:'ingest-eval',short:'Ingestion eval',title:`Evaluating ingestion quality independently of the LLM`,
 body:[
  `Most RAG teams debug bad answers by tweaking prompts when the real culprit was a silent ingestion failure—a parser upgrade that dropped footnotes, an OCR regression that turned numbers into garbled glyphs, or a chunker change that created 40% micro-chunks. Parser regressions almost never raise Python exceptions; jobs exit 0 while retrieval silently degrades.`,
  `Treat ingestion like a tested build artifact with two layers of automated gates before promoting a new index alias: structural extraction metrics (empty-page rate, non-ASCII/garbled glyph ratio, OCR confidence p10, chunk token p50/p95, orphan-chunk count, zero-PII scan) and downstream golden-set retrieval checks ([[Recall@5]] / [[MRR]] on fixed query-to-doc_id pairs spanning tables, scans, and multi-column PDFs).`],
 analogy:`Checking flour purity and oven temperature before baking a wedding cake—waiting until guests taste the frosting is the slowest way to discover spoiled ingredients.`,
 codes:[
  {file:'Instead of: promoting the index whenever the batch job exits 0',lang:'py',code:`run_ingestion_job(corpus)
vector_db.swap_alias("prod", new_index)    # promotes silently empty OCR pages`},
  {file:'Try: block index promotion on structural metrics and golden Recall@5',lang:'py',code:`report = evaluate_ingestion(new_index, golden_queries)
assert report.empty_page_rate <= 0.03 and report.ocr_conf_p10 >= 0.80
assert report.pii_hits == 0 and report.golden_recall_at_5 >= 0.85
vector_db.swap_alias("prod", new_index)`}],
 say:`I evaluate ingestion separately from LLM generation—gating every parser or chunker release on empty-page rates, OCR confidence, token distributions, PII scans and golden-set Recall@k.`},
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Discover sources and compute content + pipeline fingerprints`,
 what:`Walk a mixed corpus directory, normalize line endings, hash each file together with the current pipeline version, and compare against the prior sync manifest to classify files into changed, skipped, and deleted. Predict how many files re-ingest when one file changes and one bumps pipeline_version.`,
 files:[{name:`docingest/crawler.py`,lang:`py`,code:`import hashlib, json
from pathlib import Path

def fingerprint(path: Path, pipeline_ver: str) -> str:
    raw = path.read_bytes().replace(b"\\r\\n", b"\\n")
    h = hashlib.sha256()
    h.update(pipeline_ver.encode("utf-8"))
    h.update(b"\\0")
    h.update(raw)
    return h.hexdigest()[:16]

def plan_sync(corpus_dir: Path, manifest: dict, pipeline_ver: str) -> dict:
    seen, changed, skipped = set(), [], []
    for p in sorted(corpus_dir.rglob("*")):
        if not p.is_file() or p.suffix not in {".pdf", ".md", ".html", ".docx"}:
            continue
        doc_id = str(p.relative_to(corpus_dir))
        seen.add(doc_id)
        fp = fingerprint(p, pipeline_ver)
        if manifest.get(doc_id, {}).get("fp") == fp:
            skipped.append(doc_id)
        else:
            changed.append((doc_id, fp))
    deleted = sorted(set(manifest) - seen)
    return {"changed": changed, "skipped": skipped, "deleted": deleted}`}],
 hood:`Combining normalized bytes with pipeline_ver inside the SHA-256 digest solves two problems at once: unchanged files are skipped in O(file_size) hashing time without touching OCR or embedding APIs, and bumping pipeline_ver after a parser or chunker change automatically invalidates stale digests without editing source files. Files present in the manifest but absent on disk flow directly into the tombstone delete list.`,
 run:{cmd:`$ python -m docingest.crawler --corpus ./samples --pipeline-ver v2.4
Discovered 5 files (manifest had 5 entries)
  SKIP     policies/security.pdf          fp=8f12c9a0e4b17d02 (unchanged)
  INGEST   guides/onboarding.md           fp=3a91e4f0b7c21855 (edited)
  INGEST   kb/billing_faq.html            fp=7c04d2a19e8831ab (new)
  INGEST   finance/q4_report.pdf          fp=d12e88b904a71c3f (pipeline_ver v2.3 -> v2.4)
  DELETE   archive/2023_travel.docx       (missing from source -> tombstone)
Summary: changed=3  skipped=1  deleted=1`}},

{title:`Route born-digital PDFs vs scanned OCR and fix multi-column order`,
 what:`Inspect each PDF page individually for text character count and raster image coverage. Sort multi-column native pages by column cluster then vertical coordinate, route image-heavy pages to OCR, and drop blank separator pages. Predict how each of the four sample pages is routed.`,
 files:[{name:`docingest/pdf_router.py`,lang:`py`,code:`from dataclasses import dataclass

@dataclass
class Box:
    x0: float; y0: float; x1: float; y1: float; text: str

def sort_two_column(boxes: list[Box], page_width: float) -> list[str]:
    mid = page_width * 0.48
    wide, left, right = [], [], []
    for b in boxes:
        if (b.x1 - b.x0) > page_width * 0.65:
            wide.append(b)
        elif b.x0 < mid:
            left.append(b)
        else:
            right.append(b)
    ordered = sorted(wide, key=lambda b: b.y0) + sorted(left, key=lambda b: b.y0) + sorted(right, key=lambda b: b.y0)
    return [b.text.strip() for b in ordered if b.text.strip()]

def route_page(page_num: int, boxes: list[Box], page_w: float, img_cov: float) -> dict:
    char_count = sum(len(b.text.strip()) for b in boxes)
    if char_count == 0 and img_cov < 0.05:
        return {"page": page_num, "route": "drop_blank", "blocks": []}
    if char_count < 50 and img_cov > 0.70:
        return {"page": page_num, "route": "ocr", "blocks": [f"[OCR page {page_num}]"]}
    return {"page": page_num, "route": "native_layout", "blocks": sort_two_column(boxes, page_w)}`}],
 hood:`A PDF often mixes born-digital pages with scanned appendices inside the exact same file, so routing must happen per page. Separating full-width banners from left and right column clusters before sorting by y0 prevents column interleaving, while checking both low character count (<50) and high raster coverage (>70%) cleanly isolates scanned pages from genuinely blank divider pages.`,
 run:{cmd:`$ python -m docingest.pdf_router samples/finance/q4_report.pdf
page 1: chars=912  img_cov=0.08 -> native_layout (2 cols sorted, 14 blocks)
page 2: chars=884  img_cov=0.11 -> native_layout (2 cols sorted, 13 blocks)
page 3: chars=15   img_cov=0.94 -> ocr (dpi=300, mean_conf=0.94, 6 blocks)
page 4: chars=0    img_cov=0.00 -> drop_blank (skipped)
Routed 4 pages: native=2, ocr=1, dropped=1`}},

{title:`Strip HTML boilerplate and repeating PDF running headers/footers`,
 what:`Clean exported HTML by decomposing navigation chrome and mapping semantic tags into typed blocks, and remove repeating PDF edge lines that appear on more than 60% of pages. Predict how much boilerplate noise is stripped before chunking.`,
 files:[{name:`docingest/cleaners.py`,lang:`py`,code:`import re
from collections import Counter
from bs4 import BeautifulSoup

CHROME_SELECTORS = "nav, footer, aside, script, style, .cookie-banner, .sidebar"

def clean_html_blocks(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    for el in soup.select(CHROME_SELECTORS):
        el.decompose()
    root = soup.select_one("main, article") or soup.body or soup
    blocks = []
    for tag in root.find_all(["h1", "h2", "h3", "p", "li", "pre"]):
        text = re.sub(r"\\s+", " ", tag.get_text(" ", strip=True))
        if not text:
            continue
        kind = "heading" if tag.name.startswith("h") else ("code" if tag.name == "pre" else "text")
        blocks.append({"kind": kind, "level": int(tag.name[1]) if kind == "heading" else 0, "text": text})
    return blocks

def strip_running_headers(pages: list[list[str]], min_ratio: float = 0.6) -> list[list[str]]:
    norm = lambda s: re.sub(r"\\d+", "<N>", s.strip())
    edges = Counter(norm(p[i]) for p in pages if p for i in (0, -1))
    banned = {line for line, c in edges.items() if c / max(len(pages), 1) >= min_ratio}
    return [[line for line in p if norm(line) not in banned] for p in pages]`}],
 hood:`Normalizing digits to <N> when counting top and bottom page lines catches dynamic running footers like "Confidential — Page 3 of 12" and "Page 4 of 12" as a single recurring pattern. Decomposing HTML chrome before traversing main/article removes navigation links and cookie notices while retaining heading levels needed by downstream structure-aware chunking.`,
 run:{cmd:`$ python -m docingest.cleaners --html samples/kb/billing_faq.html --pdf-pages 12
HTML cleanup: removed 6 chrome nodes (248 boilerplate tokens -> 29% reduction)
  Emitted 11 typed blocks: headings=3, text=7, code=1
PDF running-edge filter (12 pages, threshold>=60%):
  Removed recurring pattern: "Confidential — Page <N> of 12" (seen on 12/12 pages)
  Removed recurring pattern: "Acme Finance Internal" (seen on 11/12 pages)`}},

{title:`Preserve tables with repeated headers and natural-language summaries`,
 what:`Serialize a 22-row SLA pricing table to Markdown, split oversized tables strictly on row boundaries while repeating the column header row on every chunk, and emit a linked table summary for dense search. Predict how many total indexed units are produced.`,
 files:[{name:`docingest/tables.py`,lang:`py`,code:`def render_md_table(headers: list[str], rows: list[list[str]]) -> str:
    head = "| " + " | ".join(headers) + " |"
    sep = "| " + " | ".join(["---"] * len(headers)) + " |"
    body = ["| " + " | ".join(r) + " |" for r in rows]
    return "\\n".join([head, sep] + body)

def split_table_with_headers(table_id: str, title: str, headers: list[str], rows: list[list[str]], max_rows: int = 8) -> list[dict]:
    units = [{
        "unit_id": f"{table_id}:summary",
        "kind": "table_summary",
        "table_id": table_id,
        "text": f"Table '{title}' ({len(rows)} rows) covering columns: {', '.join(headers)}."
    }]
    for idx in range(0, len(rows), max_rows):
        group = rows[idx:idx + max_rows]
        units.append({
            "unit_id": f"{table_id}:g{idx // max_rows}",
            "kind": "table_rows",
            "table_id": table_id,
            "text": f"### {title}\\n" + render_md_table(headers, group)
        })
    return units`}],
 hood:`Splitting by whole rows and prepending the header and separator lines to every emitted group guarantees that no numeric cell is ever separated from its column name or unit. The companion table_summary unit bridges the lexical gap between natural-language questions ("regional express shipping fees") and terse numeric cells, while sharing table_id so retrieval can pull the full table rows when matched.`,
 run:{cmd:`$ python -m docingest.tables --rows 22 --max-rows 8
Input: table_id=sla-rates  title="Regional Shipping Rates (USD)"  rows=22
Emitted 4 indexed units:
  1. sla-rates:summary  [table_summary]  "Table 'Regional Shipping Rates (USD)' (22 rows)..."
  2. sla-rates:g0       [table_rows]     rows 1..8   + repeated header (10 lines)
  3. sla-rates:g1       [table_rows]     rows 9..16  + repeated header (10 lines)
  4. sla-rates:g2       [table_rows]     rows 17..22 + repeated header (8 lines)`}},

{title:`Chunk with heading-aware recursive token budgeting`,
 what:`Walk typed document blocks, track the active heading breadcrumb stack, keep code and table blocks atomic, and split only oversized prose blocks using a token counter with bounded overlap. Predict how many chunks a 1,100-token section with a 180-token code block produces.`,
 files:[{name:`docingest/chunker.py`,lang:`py`,code:`def est_tokens(text: str) -> int:
    return max(1, int(len(text.split()) * 1.33))

def split_prose(text: str, max_tok: int, overlap_tok: int) -> list[str]:
    words = text.split()
    step_w = max(1, int((max_tok - overlap_tok) / 1.33))
    win_w = max(1, int(max_tok / 1.33))
    out, i = [], 0
    while i < len(words):
        out.append(" ".join(words[i:i + win_w]))
        if i + win_w >= len(words):
            break
        i += step_w
    return out

def chunk_blocks(blocks: list[dict], max_tok: int = 350, overlap_tok: int = 50) -> list[dict]:
    path, chunks = [], []
    for b in blocks:
        if b["kind"] == "heading":
            path = path[:b["level"] - 1] + [b["text"]]
            continue
        crumb = " > ".join(path) or "Root"
        if b["kind"] in {"code", "table_rows"} or est_tokens(b["text"]) <= max_tok:
            chunks.append({"path": crumb, "kind": b["kind"], "text": b["text"]})
        else:
            for part in split_prose(b["text"], max_tok, overlap_tok):
                chunks.append({"path": crumb, "kind": "prose", "text": part})
    return chunks`}],
 hood:`Flushing on heading changes prevents overlap from mixing two unrelated sections together, while keeping code and table blocks atomic avoids syntax-breaking cuts. In production, swap the 1.33x word estimator for your embedding model's exact tokenizer (such as tiktoken or AutoTokenizer) so dense code or non-English tokens never exceed the model's context ceiling.`,
 run:{cmd:`$ python -m docingest.chunker --max-tok 350 --overlap 50
Section "API Auth > Rotating Keys" (1,100 tok total: 1 code block + 900 tok prose)
Emitted 4 chunks (code intact, overlap prose-only):
  chunk[0]  kind=code   tok=180  path="API Auth > Rotating Keys"
  chunk[1]  kind=prose  tok=344  path="API Auth > Rotating Keys"
  chunk[2]  kind=prose  tok=348  path="API Auth > Rotating Keys"  (50-tok overlap)
  chunk[3]  kind=prose  tok=308  path="API Auth > Rotating Keys"  (50-tok overlap)`}},

{title:`Build parent-child chunks and prepend contextual headers`,
 what:`Split a 900-token parent section into ~225-token child chunks, store the intact parent once in the document store, and prepend a deterministic '[Doc | Section Path | Effective Date]' header to every child before embedding. Predict the vector count and deduplicated prompt token count when two sibling children match.`,
 files:[{name:`docingest/parent_child.py`,lang:`py`,code:`from docingest.chunker import split_prose

def build_parent_child(doc_id: str, doc_title: str, effective: str, section_path: str, parent_text: str, p_idx: int) -> tuple[dict, list[dict]]:
    parent_id = f"{doc_id}#p{p_idx}"
    parent_rec = {
        "parent_id": parent_id,
        "doc_id": doc_id,
        "section_path": section_path,
        "effective_from": effective,
        "text": parent_text,
    }
    header = f"[{doc_title} | {section_path} | Effective: {effective}]"
    children = []
    for c_idx, body in enumerate(split_prose(parent_text, max_tok=225, overlap_tok=30)):
        children.append({
            "parent_id": parent_id,
            "child_index": c_idx,
            "embed_text": f"{header}\\n{body}",
            "raw_child": body,
        })
    return parent_rec, children`}],
 hood:`Prepending the document title, section path, and effective date to embed_text anchors vague pronouns ("It", "the threshold") inside both dense vectors and BM25 lexical tokens. At query time, retrieving two sibling child chunks that share parent_id collapses to a single lookup in the parent store, delivering complete policy exceptions without duplicating tokens in the LLM prompt.`,
 run:{cmd:`$ python -m docingest.parent_child --doc handbook-2026 --section "Leave Policy > Parental"
Parent stored: handbook-2026#p4 (900 tok)
Child vectors generated: 4 (245-252 tok each incl. 25-tok contextual header)
  c0: "[Employee Handbook | Leave Policy > Parental | Effective: 2026-01-01]\\nFull-time..."
Simulated query hit: [handbook-2026#p4:c1, handbook-2026#p4:c2]
  Deduplicated by parent_id -> returned 1 parent (900 tok to LLM instead of 2 fragmented hits)`}},

{title:`Deduplicate near-identical mirrors and redact PII before embedding`,
 what:`Drop exact SHA-256 duplicates, collapse near-duplicate SharePoint mirrors above 0.85 5-shingle Jaccard similarity (keeping the latest canonical file), and redact emails, SSNs and bearer keys before storage or embedding. Predict how many docs survive and whether raw PII reaches any downstream store.`,
 files:[{name:`docingest/hygiene.py`,lang:`py`,code:`import hashlib, re

PII_PATTERNS = [
    ("SSN", re.compile(r"\\b\\d{3}-\\d{2}-\\d{4}\\b")),
    ("EMAIL", re.compile(r"\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b")),
    ("API_KEY", re.compile(r"\\bsk-[A-Za-z0-9]{20,}\\b")),
]

def shingles(text: str, k: int = 5) -> set[tuple[str, ...]]:
    toks = re.findall(r"[a-z0-9]+", text.lower())
    return {tuple(toks[i:i+k]) for i in range(max(1, len(toks) - k + 1))}

def jaccard(a: set, b: set) -> float:
    return len(a & b) / max(1, len(a | b))

def deduplicate(docs: list[dict], threshold: float = 0.85) -> tuple[list[dict], int, int]:
    kept, seen_sha, exact, near = [], set(), 0, 0
    for d in sorted(docs, key=lambda x: x["updated_at"], reverse=True):
        sha = hashlib.sha256(d["text"].encode()).hexdigest()
        if sha in seen_sha:
            exact += 1; continue
        sh = shingles(d["text"])
        if any(jaccard(sh, k["shingles"]) >= threshold for k in kept):
            near += 1; continue
        seen_sha.add(sha)
        kept.append({**d, "shingles": sh})
    return kept, exact, near

def redact_pii(text: str) -> tuple[str, dict]:
    counts = {}
    for label, pat in PII_PATTERNS:
        text, n = pat.subn(f"[REDACTED_{label}]", text)
        if n:
            counts[label] = n
    return text, counts`}],
 hood:`Sorting by updated_at descending before deduplicating ensures the canonical copy is always the freshest version rather than an obsolete mirror. Running redact_pii on the canonical text before constructing either parent_rec or child embed_text guarantees raw secrets never enter third-party embedding APIs, vector payloads, or LLM prompts.`,
 run:{cmd:`$ python -m docingest.hygiene --input-docs 100 --jaccard 0.85
Deduplication: input=100  exact_dropped=12  near_dropped=8  canonical=80
PII redaction across 80 canonical docs (14 docs contained PII):
  REDACTED_EMAIL=29  REDACTED_SSN=6  REDACTED_API_KEY=2
Audit check: raw PII in parent payloads=0, raw PII in embed inputs=0`}},

{title:`Stamp ACL metadata, effective dates and deterministic chunk IDs`,
 what:`Attach tenant_id, allowed_groups, effective_from, is_latest, and pipeline_version to every child chunk, and derive deterministic chunk IDs from doc_id, chunk index and document fingerprint. Predict why ACL filtering must execute inside vector search rather than after top-k retrieval.`,
 files:[{name:`docingest/enrich_acl.py`,lang:`py`,code:`import hashlib

def make_chunk_id(doc_id: str, chunk_idx: int, doc_fp: str) -> str:
    raw = f"{doc_id}|{chunk_idx}|{doc_fp}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:24]

def stamp_chunks(doc_meta: dict, doc_fp: str, pipeline_ver: str, children: list[dict]) -> list[dict]:
    stamped = []
    for idx, c in enumerate(children):
        stamped.append({
            "chunk_id": make_chunk_id(doc_meta["doc_id"], idx, doc_fp),
            "embed_text": c["embed_text"],
            "metadata": {
                "doc_id": doc_meta["doc_id"],
                "parent_id": c["parent_id"],
                "source_uri": doc_meta["source_uri"],
                "tenant_id": doc_meta["tenant_id"],
                "allowed_groups": sorted(set(doc_meta["allowed_groups"])),
                "effective_from": doc_meta["effective_from"],
                "is_latest": True,
                "pipeline_ver": pipeline_ver,
            },
        })
    return stamped`}],
 hood:`Deterministic chunk IDs make batch retries idempotent: if a worker crashes halfway through upserting 500 chunks and restarts, identical IDs overwrite cleanly instead of multiplying rows. Indexing allowed_groups and tenant_id as filterable metadata fields lets the vector engine pre-filter candidates inside HNSW/IVF search, preventing both data leakage and post-filter zero-result collapse.`,
 run:{cmd:`$ python -m docingest.enrich_acl --doc hr/severance_2026.pdf
Stamped 6 chunks (tenant=acme, allowed_groups=['exec', 'hr-fulltime'], is_latest=True)
  sample chunk_id: 4b9e7a10d3f8c219a05e6b44 (deterministic on doc_id|idx|fp)
Simulated pre-filter query as user groups=['contractors']:
  restricted HR hits skipped inside index; returned 5 public contractor policy chunks`}},

{title:`Run idempotent upserts and tombstone-delete stale chunks`,
 what:`Upsert new vectors and parent records for a shortened document (14 chunks down to 9) and delete both the 5 orphaned chunk IDs and all chunks belonging to a deleted source document. Predict how many zombie chunks would survive without manifest diffing.`,
 files:[{name:`docingest/sync_store.py`,lang:`py`,code:`class SyncStore:
    def __init__(self, vectors: dict, manifest: dict):
        self.vectors = vectors
        self.manifest = manifest

    def upsert_doc(self, doc_id: str, doc_fp: str, records: list[dict]) -> dict:
        new_ids = [r["chunk_id"] for r in records]
        for r in records:
            self.vectors[r["chunk_id"]] = r
        prev_ids = set(self.manifest.get(doc_id, {}).get("chunk_ids", []))
        stale_ids = sorted(prev_ids - set(new_ids))
        for sid in stale_ids:
            self.vectors.pop(sid, None)
        self.manifest[doc_id] = {"fp": doc_fp, "chunk_ids": new_ids}
        return {"upserted": len(new_ids), "deleted_orphans": len(stale_ids)}

    def tombstone_doc(self, doc_id: str) -> int:
        old_ids = self.manifest.pop(doc_id, {}).get("chunk_ids", [])
        for cid in old_ids:
            self.vectors.pop(cid, None)
        return len(old_ids)`}],
 hood:`Upserting new records first and then deleting prev_ids - new_ids avoids a brief visibility gap where a document disappears mid-update, while guaranteeing that shrunk documents leave zero orphaned chunks behind. Updating the manifest only after both upsert and orphan deletion succeed makes the sync step crash-safe and safely re-runnable.`,
 run:{cmd:`$ python -m docingest.sync_store --update policy-42 (14 -> 9 chunks) --delete 2023_travel.docx (11 chunks)
UPSERT  policy-42          upserted=9   deleted_orphans=5  (prev=14, active=9)
DELETE  2023_travel.docx   tombstoned=11 chunks
Re-running same batch (idempotency check):
UPSERT  policy-42          upserted=9   deleted_orphans=0  (total live vectors unchanged)`}},

{title:`Gate index promotion with ingestion quality evaluation`,
 what:`Evaluate an ingested batch on empty-page rate, OCR confidence p10, chunk token bounds, PII scan hits, orphan counts, and golden-set retrieval Recall@5 before promoting the production alias. Predict whether the simulated parser regression passes the gate.`,
 files:[{name:`docingest/eval_ingest.py`,lang:`py`,code:`def percentile(vals: list[float], p: float) -> float:
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, int(len(s) * p)))
    return s[idx]

def check_quality_gate(metrics: dict, golden_recall: float) -> tuple[bool, list[str]]:
    failures = []
    if metrics["empty_page_rate"] > 0.03:
        failures.append(f"empty_page_rate {metrics['empty_page_rate']:.2%} > 3.00%")
    if percentile(metrics["ocr_confs"], 0.10) < 0.80:
        failures.append(f"ocr_conf_p10 {percentile(metrics['ocr_confs'], 0.10):.2f} < 0.80")
    if percentile(metrics["chunk_tokens"], 0.95) > 512:
        failures.append(f"chunk_tok_p95 {percentile(metrics['chunk_tokens'], 0.95)} > 512")
    if metrics["pii_hits"] > 0:
        failures.append(f"pii_hits {metrics['pii_hits']} != 0")
    if golden_recall < 0.85:
        failures.append(f"golden_recall@5 {golden_recall:.2f} < 0.85")
    return len(failures) == 0, failures`}],
 hood:`Measuring ingestion metrics alongside a fixed golden retrieval suite isolates extraction bugs from prompt or LLM variance. Running this gate against a staging index before swapping the production alias blocks silent regressions—like a parser upgrade that exits 0 while dropping footnotes or scrambling OCR—before users ever notice degraded answers.`,
 run:{cmd:`$ python -m docingest.eval_ingest --staging-index idx_2026_05_14
[Baseline parser v2.4]
  empty_page_rate=1.10%  ocr_conf_p10=0.91  chunk_tok_p95=368  pii_hits=0  golden_recall@5=0.89
  GATE: PASS -> promoted alias 'prod' to idx_2026_05_14

[Simulated parser upgrade v2.5]
  empty_page_rate=14.20% ocr_conf_p10=0.71  chunk_tok_p95=372  pii_hits=0  golden_recall@5=0.64
  GATE: FAIL (3 checks failed: empty_page_rate, ocr_conf_p10, golden_recall@5)
  Action: alias 'prod' kept on idx_2026_05_14`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'docingest-q-01',short:`Stage separation`,q:`Why separate deterministic parsing and cleaning from embedding in a RAG ingestion pipeline?`,
 opts:["So you can swap embedding models or retune chunks without re-running OCR",
       "Because vector databases reject text that has already been cleaned into Markdown format",
       "To guarantee that every document produces the exact same number of vectors per page",
       "Because OCR engines require pre-computed vector embeddings before reading image pixels"],ans:0,
 exp:`Persisting the cleaned intermediate representation lets you re-chunk or migrate embedding models cheaply without re-crawling connectors or re-running expensive OCR.`},
{id:'docingest-q-02',short:`PDF routing`,q:`A contract PDF has six born-digital pages and two scanned signature pages. What is the best extraction strategy?`,
 opts:["Send every single page through a cloud vision model to avoid branching code",
       "Route per page: layout extraction on native pages, OCR on image-heavy pages",
       "Run native text extraction across the whole file and ignore any blank pages returned",
       "Convert the six native pages to low-resolution JPEGs so all eight pages match"],ans:1,
 exp:`Per-page routing preserves crisp native text with column sorting on born-digital pages while spending OCR compute only on the two scanned pages.`},
{id:'docingest-q-03',short:`Column layout`,q:`What typically happens when a naive linear PDF text extractor reads a two-column research paper?`,
 opts:["It automatically skips the second column and indexes only the left half of every page",
       "It fails with a syntax exception whenever two bounding boxes share the same vertical offset",
       "It reads left-to-right across the gutter, interleaving unrelated column sentences",
       "It converts both columns into a properly formatted Markdown table with column headers"],ans:2,
 exp:`PDFs place glyphs by (x, y) coordinates rather than logical paragraphs; without column clustering, left and right lines at similar y-positions get merged together.`},
{id:'docingest-q-04',short:`Boilerplate noise`,q:`Why strip HTML navigation sidebars and repeating PDF footers ("Confidential — Page N of 12") before chunking?`,
 opts:["Because embedding APIs return HTTP 400 if any chunk contains page numbers or copyright text",
       "Because vector stores cannot index strings that repeat across more than ten documents",
       "Because removing navigation menus automatically encrypts sensitive user data in storage",
       "They waste token budget, skew embeddings and create false lexical hits"],ans:3,
 exp:`Repeating boilerplate inflates token counts, dilutes semantic vectors across every chunk, and causes BM25 to match generic header words instead of real content.`},
{id:'docingest-q-05',short:`Large tables`,q:`A 30-row pricing table exceeds your chunk token limit. How should you split it for retrieval?`,
 opts:["Split on row boundaries, repeat the column header on each group, add a summary",
       "Slice strictly every 1,000 characters and double the overlap so numbers repeat often enough",
       "Remove all column headers and join every numeric cell into a single comma-separated line",
       "Drop rows 11 through 30 because users rarely ask about entries near the bottom of a table"],ans:0,
 exp:`Splitting by complete rows with repeated Markdown/HTML headers keeps every cell self-describing, and pairing a natural-language summary boosts dense recall.`},
{id:'docingest-q-06',short:`Token budgeting`,q:`Why size chunks with the embedding model's tokenizer instead of raw character counts?`,
 opts:["Character lengths vary across operating systems depending on UTF-8 or UTF-16 disk storage",
       "Dense code or tables pack more tokens per character and risk silent truncation",
       "Tokenizers automatically remove HTML tags and duplicate whitespace during chunk splitting",
       "Embedding models bill strictly by character count but reject chunks with fewer than 500 chars"],ans:1,
 exp:`Code, JSON, tables and non-English scripts use far fewer characters per token than English prose; exceeding the model's max token limit silently drops the chunk tail.`},
{id:'docingest-q-07',short:`Structure chunking`,q:`What is the main advantage of structure-aware chunking over plain fixed-window chunking?`,
 opts:["It guarantees every chunk across the corpus has the exact same token count down to zero variance",
       "It eliminates the need for any vector index because headings act as exact primary database keys",
       "It avoids stranding headings or cutting mid-table and prevents cross-section bleed",
       "It compresses every 10-page document into a single 128-token embedding without losing detail"],ans:2,
 exp:`Structure-aware chunkers flush at heading transitions, preserve atomic code/table blocks, and restrict overlap to prose within the same section.`},
{id:'docingest-q-08',short:`Parent-child`,q:`How does parent-child (small-to-big) chunking resolve the retrieval-vs-context trade-off?`,
 opts:["It embeds full 50-page documents and trims them down to single sentences before calling the LLM",
       "It trains a separate embedding model for every parent folder in the enterprise file system",
       "It discards parent sections at ingest time and asks the LLM to reconstruct missing clauses",
       "It embeds small child chunks for sharp recall and returns their parent section"],ans:3,
 exp:`Small child chunks give high-precision vector matching, while resolving matched parent_ids supplies the LLM with intact surrounding definitions and exceptions.`},
{id:'docingest-q-09',short:`Late chunking`,q:`What distinguishes late chunking from standard pre-chunking?`,
 opts:["A long-context encoder embeds the full document before pooling vectors per chunk",
       "Chunks are generated only after the user submits a query at inference time inside the LLM",
       "Embeddings are computed twice and averaged across two different third-party vector databases",
       "Documents are split into fixed 50-character windows and concatenated after cosine similarity"],ans:0,
 exp:`In late chunking, self-attention runs across the entire document first so token representations capture distant antecedents before mean-pooling into chunk vectors.`},
{id:'docingest-q-10',short:`Context headers`,q:`A retrieved chunk reads "It expires after 30 days." What is the cleanest ingestion-time fix?`,
 opts:["Increase top-k from 5 to 50 on every query so the title probably shows up somewhere nearby",
       "Prepend document title, section breadcrumb and effective date before embedding",
       "Replace every occurrence of the word 'It' with the filename using a regex replacement rule",
       "Store the document title only in a separate SQL table that the search index never reads"],ans:1,
 exp:`Prepending a contextual breadcrumb header anchors pronouns and domain nouns directly inside both dense embeddings and BM25 lexical tokens.`},
{id:'docingest-q-11',short:`ACL filtering`,q:`Why must document ACLs be enforced as a pre-filter inside vector search rather than post-filtering top-k results?`,
 opts:["Post-filtering is illegal under HTTP specifications whenever bearer tokens carry group claims",
       "Vector databases automatically delete any document that fails an application-level ACL check",
       "Post-filtering can drop all top-k restricted hits and return empty context",
       "Pre-filtering allows the LLM to read restricted documents safely without showing them to users"],ans:2,
 exp:`If all top-k nearest neighbors are restricted to another group, post-filtering yields zero results even when authorized documents existed just below rank k.`},
{id:'docingest-q-12',short:`Pipeline version`,q:`Why include pipeline_version alongside file bytes in the incremental sync content hash?`,
 opts:["So vector search queries can sort results alphabetically by the semantic version string",
       "Because SHA-256 hashes collide frequently on PDF files larger than ten megabytes in size",
       "To prevent users from downloading source documents that were uploaded before the upgrade",
       "So parser or chunker upgrades trigger re-ingestion of unchanged source files"],ans:3,
 exp:`If the fingerprint hashes only raw file bytes, upgrading OCR, table extraction, or chunk sizes silently skips every unchanged file in the corpus.`},
{id:'docingest-q-13',short:`Tombstone deletes`,q:`An edited policy shrinks from 14 chunks to 9 chunks. What goes wrong if the sync job only runs upsert?`,
 opts:["Old chunks 9 through 13 survive as zombie citations for deleted policy clauses",
       "The vector store automatically truncates the entire index and forces a full corpus rebuild",
       "Chunks 0 through 8 fail to upsert because the previous document had a different chunk count",
       "The embedding model rejects the batch until the old vectors expire from the CDN cache"],ans:0,
 exp:`Upsert updates only the IDs supplied in the new batch; without manifest diffing and explicit tombstone deletes, obsolete tail chunks remain searchable forever.`},
{id:'docingest-q-14',short:`Deterministic IDs`,q:`Why use deterministic chunk IDs derived from (doc_id, chunk_index, content_hash) instead of random UUIDs?`,
 opts:["Random UUIDs are too long for standard vector databases to store as primary key strings",
       "Retries overwrite cleanly instead of appending duplicate copies of every chunk",
       "Deterministic IDs compress the floating-point embedding vector by roughly fifty percent",
       "Random UUIDs cannot be filtered by tenant_id or effective_from date during hybrid search"],ans:1,
 exp:`When an ingestion worker crashes mid-batch and retries, deterministic IDs make upserts idempotent instead of inserting a second copy of every chunk.`},
{id:'docingest-q-15',short:`Deduplication`,q:`Five SharePoint folders hold near-identical copies of the same handbook. What is the main retrieval failure if you skip deduplication?`,
 opts:["Cosine similarity scores drop to zero whenever two vectors point in nearly the same direction",
       "The ingestion pipeline runs out of deterministic UUIDs after indexing the third folder mirror",
       "Cloned chunks crowd out top-k slots, starving the LLM of diverse evidence",
       "BM25 lexical search refuses to rank any document that appears in more than one folder path"],ans:2,
 exp:`Near-duplicate copies score identically against a query and occupy multiple top-k slots, pushing complementary sections out of the prompt context.`},
{id:'docingest-q-16',short:`PII redaction`,q:`A pipeline redacts SSNs before calling the embedding API, but stores the unredacted text in the chunk payload. What is the flaw?`,
 opts:["The embedding model loses cosine accuracy because it needs real SSNs to understand finance",
       "Deterministic chunk IDs will collide because redacted strings are shorter than raw SSNs",
       "The vector index cannot execute ACL pre-filters on documents that contain numeric digits",
       "Raw SSNs still sit in the index and get pulled straight into LLM prompts"],ans:3,
 exp:`PII redaction must happen on the canonical text before both persistent chunk/parent storage and embedding, keeping secrets out of external APIs and retrieved context.`},
{id:'docingest-q-17',short:`Metadata sync`,q:`A SharePoint group gains read access to 5,000 existing PDFs whose text did not change. What is the cheapest safe update?`,
 opts:["Patch only the ACL metadata field in the index without re-embedding text",
       "Re-run OCR and re-embed all 5,000 PDFs so the new group name is baked into the vectors",
       "Remove ACL filtering for that folder so every authenticated employee can query those PDFs",
       "Wait until the next quarterly full corpus rebuild before reflecting the permission change"],ans:0,
 exp:`Access control lives in filterable metadata, not in vector geometry—updating metadata in place syncs permissions fast without paying to re-parse or re-embed.`},
{id:'docingest-q-18',short:`Temporal metadata`,q:`Both the 2024 and 2026 travel policies mention meal per-diems and score almost identically in vector search. How do you ensure answers use the current policy?`,
 opts:["Delete all historical PDFs from the source archive permanently before running ingestion",
       "Stamp effective_from and is_latest metadata and filter or boost at retrieval",
       "Append the year 2026 twenty times to the end of every chunk so cosine similarity rises",
       "Ask the LLM to guess which retrieved paragraph sounds more modern based on writing style"],ans:1,
 exp:`Semantic similarity cannot reliably separate superseded versions of the same policy; structured temporal metadata (effective_from, expires_at, is_latest) enables deterministic filtering.`},
{id:'docingest-q-19',short:`Silent regressions`,q:`After upgrading a PDF parser, the nightly job exits 0 with zero errors, yet answers stop citing contract footnotes. Why did crash monitoring miss it?`,
 opts:["Because exit code 0 in Python only tracks memory usage and ignores uncaught exceptions",
       "Because footnotes are always ignored by transformer embedding models regardless of extraction",
       "Parser quality drops rarely crash; they silently emit empty or truncated text",
       "Because vector databases automatically hide footnotes to keep chunk token lengths uniform"],ans:2,
 exp:`Extraction failures are usually silent data-quality regressions—only ingestion health metrics (empty pages, OCR confidence, token percentiles) and golden Recall@k catch them.`},
{id:'docingest-q-20',short:`Eval gate`,q:`Which metric combination best gates promoting a new staging ingestion index to production?`,
 opts:["Total CPU utilization of the worker pool and raw uncompressed byte size of the PDF archive",
       "Exit code 0 from the ingestion script plus the total number of HTTP 200 calls to the embedder",
       "Average LLM answer word count and user thumbs-up count collected two weeks after deployment",
       "Empty-page rate, OCR confidence, token p95, zero PII hits and golden Recall@5"],ans:3,
 exp:`Combining structural extraction checks with zero-PII verification and fixed golden-set retrieval Recall@5 catches both parsing degradation and retrieval drift before cutover.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'docingest-d-01',title:`Two-column financial PDF answers mix unrelated numbers`,
 symptom:`Retrieved chunk from q4_report.pdf:
"Revenue grew 18% YoY in EMEA. Operating margin for APAC fell to 11.2%
driven by enterprise renewals while hardware costs rose $4.1M."
(In the PDF, EMEA revenue is in column 1 and APAC margin is in column 2.)`,
 file:`extract.py`,lang:`py`,code:`def extract_pdf(reader):
    return "\\n".join(p.extract_text() for p in reader.pages)  # look here: ignores column x-coordinates`,
 opts:["Flat text extraction read across both columns, interleaving unrelated lines",
       "The embedding model swapped EMEA and APAC because regional names have similar vectors",
       "The PDF file was encrypted with AES-256, causing every odd sentence to shuffle randomly",
       "Chunk overlap was set too low, so column two lost its link to the preceding page header"],ans:0,
 exp:`Multi-column PDFs require layout-aware bounding-box extraction that groups left and right columns before sorting top-to-bottom within each column.`},
{id:'docingest-d-02',title:`Signed vendor addenda never show up in search results`,
 symptom:`Ingest log: 142 PDFs processed, 0 errors.
Retrieval eval on 15 signed vendor addenda: Recall@5 = 0.00.
Inspecting extracted JSONL: {"doc_id": "addendum_09.pdf", "text": "", "chunks": 0}`,
 file:`pdf_loader.py`,lang:`py`,code:`text = "".join(page.get_text("text") for page in doc)
if not text.strip():
    return []        # look here: scanned image pages have no embedded text stream`,
 opts:["The vector store dropped all PDFs whose filenames started with the prefix 'addendum'",
       "Scanned PDFs have no text stream and were silently skipped instead of OCR",
       "The embedding API timed out on vendor files and returned empty arrays without logging",
       "The ACL filter blocked every scanned contract because OCR pages lack a modified_at date"],ans:1,
 exp:`Scanned PDFs store page content as raster images. Check per-page character density and image coverage so image-heavy pages route to OCR (or a VLM) instead of returning empty text.`},
{id:'docingest-d-03',title:`Shipping rate lookups return wrong tiers from pricing tables`,
 symptom:`User asks: "What is the Express shipping rate for APAC?"
Retrieved chunk: "| APAC | 19.00 | 36.00 | 54.00 |"
LLM guesses $19.00 (actually Standard) because column headers are missing.`,
 file:`chunker.py`,lang:`py`,code:`def split_doc(text):
    return [text[i:i+800] for i in range(0, len(text), 700)]  # look here: slices straight through tables`,
 opts:["The LLM cannot parse pipe characters and always picks the first floating-point number it sees",
       "Markdown tables require base64 encoding before they can be embedded by dense vector models",
       "Naive slicing cut mid-table, detaching rows from their column headers",
       "The pricing table used USD values without currency symbols, breaking cosine similarity search"],ans:2,
 exp:`Keep tables as structured blocks, split oversized tables only on row boundaries, and prepend the header row to every emitted row-group chunk.`},
{id:'docingest-d-04',title:`Assistant keeps citing an abolished 2024 per-diem rule`,
 symptom:`travel_policy.pdf was updated (shrank from 14 chunks to 9 chunks).
Sync log: "Upserted 9 chunks for travel_policy.pdf (status=OK)".
Vector DB query for doc_id=travel_policy.pdf returns 14 live chunks (indices 0..13).`,
 file:`sync.py`,lang:`py`,code:`for idx, chunk in enumerate(new_chunks):
    vec_db.upsert(id=f"{doc_id}:{idx}", vector=embed(chunk), meta={"doc_id": doc_id})
# look here: never deletes previous chunk IDs beyond len(new_chunks) - 1`,
 opts:["The vector index cached the 2024 embeddings in GPU memory and needs a full cluster reboot",
       "The embedding model ignored the 2026 edit because the document filename stayed the exact same",
       "Chunks 9 through 13 were marked as read-only by the PDF parser because they came from a footer",
       "Upsert overwrote chunks 0..8 but left stale tail chunks 9..13 orphaned"],ans:3,
 exp:`Upsert never removes extra IDs from an earlier longer revision. Diff the new chunk IDs against the manifest's previous chunk IDs and issue tombstone deletes for the orphans.`},
{id:'docingest-d-05',title:`Top-5 retrieved chunks are five identical copies of one paragraph`,
 symptom:`Query: "How do I request a hardware refresh?"
Top-5 hits:
  1. /eng/IT_Handbook.pdf (score 0.91)   2. /sales/IT_Handbook_copy.pdf (0.91)
  3. /ops/IT_Handbook_v2.pdf (0.91)      4. /hr/Onboarding/IT_Handbook.pdf (0.91)
  5. /shared/IT_Handbook_final.pdf (0.91)`,
 file:`ingest.py`,lang:`py`,code:`for path in crawl_sharepoint():
    chunks = chunk_doc(extract(path))    # look here: no content-hash or near-duplicate collapse
    upsert_chunks(path, chunks)`,
 opts:["Mirrored copies were indexed without deduplication, crowding out diverse hits",
       "The vector index has a corrupted HNSW graph that loops back to the same node five times",
       "BM25 hybrid scoring multiplied the relevance score by the total number of folders in SharePoint",
       "The chunk size was too large, causing one paragraph to be returned five times per query"],ans:0,
 exp:`Without exact SHA-256 and near-duplicate (MinHash/Jaccard) deduplication, mirrored enterprise files occupy every top-k retrieval slot and hide complementary answers.`},
{id:'docingest-d-06',title:`Contractor gets empty answers on public questions and once saw HR text`,
 symptom:`Case A: contractor asks "office wifi" -> 5 hits fetched, 5 dropped -> 0 context!
Case B: earlier bug without app filter returned exec_comp_2026.pdf to contractor.`,
 file:`retrieve.py`,lang:`py`,code:`hits = vector_db.search(q_vec, top_k=5)
# look here: ACLs filtered after top-k retrieval instead of inside the index query
return [h for h in hits if set(user.groups) & set(h.meta.get("groups", []))]`,
 opts:["Contractors need a dedicated embedding model because their queries use different vocabulary",
       "Post-filtering top-k drops all results when top matches are restricted",
       "The HR memo had a higher effective_from date, which overrides group permissions in HNSW search",
       "Group arrays in JSON metadata cannot be intersected in Python unless sorted alphabetically first"],ans:1,
 exp:`Enforce tenant_id and allowed_groups as pre-filters inside vector and lexical search so unauthorized docs never enter top-k and authorized docs fill all k slots.`},
{id:'docingest-d-07',title:`Pronoun-heavy policy chunks fail to retrieve for product queries`,
 symptom:`Chunk stored in index:
"It requires dual-control sign-off and rotates automatically every 90 days."
Query "How often do production KMS keys rotate?" misses this chunk completely.`,
 file:`chunker.py`,lang:`py`,code:`for block in section.paragraphs:
    # look here: section heading and document title were discarded before embedding
    embed_and_store(block.text)`,
 opts:["90-day numeric intervals cannot be represented accurately by 1536-dimensional embedding models",
       "Cosine similarity penalizes sentences that begin with short two-letter English pronouns",
       "Chunks lack document and section headers, so 'It' cannot match KMS keys",
       "The embedding batch size was too small, preventing the model from remembering earlier chunks"],ans:2,
 exp:`Prepend a contextual header—such as [Security Standard | Production KMS Keys > Rotation | 2026-01]—to each chunk before embedding and BM25 indexing.`},
{id:'docingest-d-08',title:`Re-indexing after cutting chunk size from 800 to 300 tokens skipped all docs`,
 symptom:`Engineer lowered CHUNK_MAX_TOKENS from 800 to 300 and ran nightly sync.
Log: "Discovered 12,400 docs | skipped=12,400 | ingested=0 | elapsed=18s"
Production chunks are still 800 tokens long.`,
 file:`crawler.py`,lang:`py`,code:`def content_hash(raw_bytes: bytes) -> str:
    return hashlib.sha256(raw_bytes).hexdigest()    # look here: ignores chunker/parser version`,
 opts:["The sync manifest was opened in read-only mode, preventing new chunk sizes from writing to disk",
       "SHA-256 digests automatically round to the nearest kilobyte when files are stored on S3 buckets",
       "The vector store rejected smaller 300-token chunks because existing vectors came from 800 tokens",
       "The hash excluded pipeline_version, so unchanged files were all skipped"],ans:3,
 exp:`Include parser, chunker, and embedding model version inside the change-detection fingerprint so configuration or code upgrades force re-ingestion of unchanged source bytes.`},
{id:'docingest-d-09',title:`Customer SSNs appear in RAG answers despite PII redaction step`,
 symptom:`Audit check: embedding API logs show "[REDACTED_SSN]" cleanly.
Yet chat response for ticket #4812 quotes: "Caller verified SSN 123-45-6789."`,
 file:`pipeline.py`,lang:`py`,code:`safe_for_embed = redact_pii(child_text)
vec = embed_api(safe_for_embed)
# look here: unredacted parent_text was persisted and returned to the LLM
doc_store.put(parent_id, {"text": raw_parent_text})`,
 opts:["PII redaction ran only on embedding input, leaving raw SSNs in parent text",
       "The embedding vector mathematically reversed the placeholder back into the original nine digits",
       "The LLM hallucinated the exact customer SSN by guessing from the support ticket timestamp",
       "Regular expressions cannot match hyphenated numbers when running inside an async Python worker"],ans:0,
 exp:`Redact PII on the canonical document text before writing parent/child payloads AND before calling the embedding model, and add a zero-PII scan to your ingestion quality gate.`},
{id:'docingest-d-10',title:`Queries about the bottom half of JSON API specs never match`,
 symptom:`Spec chunks average 1,900 characters (~740 tokens of dense JSON punctuation).
Embedding model limit: 512 tokens (truncation enabled silently by server).
Recall on fields in the second half of every chunk = 0.04.`,
 file:`chunker.py`,lang:`py`,code:`# look here: budgets chunks by raw characters instead of the model's tokenizer
chunks = split_by_chars(json_spec, max_chars=2000, overlap_chars=200)`,
 opts:["JSON curly braces are stripped by vector databases during HNSW index construction by default",
       "2,000 chars of dense JSON exceeded 512 tokens and was silently truncated",
       "The 200-character overlap caused the second half of every chunk to overwrite the first half",
       "Cosine similarity only compares the first 256 bytes of any UTF-8 string stored in metadata"],ans:1,
 exp:`Dense JSON, code, and tables tokenize at ~2-3 characters per token, not 4-5. Always budget chunks using the embedding model's real tokenizer and monitor chunk_tok_p95 against the model limit.`}
];
