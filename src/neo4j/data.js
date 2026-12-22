/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'lpg',short:'Graph model',title:`Labeled Property Graph and index-free adjacency`,
 body:[
  `Neo4j stores data as a Labeled Property Graph: [[Node]] records carry zero or more [[Labels]] (such as [[:Account]] or [[:HighRisk]]) and key-value properties, while [[Relationships]] connect two nodes with a mandatory direction, a single type (such as [[:TRANSFERRED]]), and their own properties (amount, timestamp, txId). Unlike relational foreign keys, relationships are first-class physical structures stored alongside the nodes they connect.`,
  `The storage engine implements index-free adjacency: every node record stores a direct pointer to its first relationship record, and each relationship points to the next relationship on both its start and end nodes. After one index seek to find a starting node, each hop chases direct memory/page-cache pointers in [[O(degree)]] time, so a 4-hop traversal stays fast whether the database holds 100,000 or 100,000,000 nodes—whereas relational self-joins grow with table index size at every hop.`],
 analogy:`Instead of looking up every friend in a city-wide phonebook at each step (SQL JOINs), every person hands you the direct street address of their friends (pointer chasing).`,
 codes:[
  {file:'Instead of: storing foreign keys as node properties',lang:'java',code:`// Loses index-free adjacency: requires scanning or joining by property
CREATE (:Transfer {id: 'T1', fromAccountId: 'A1', toAccountId: 'A2', amount: 500});`},
  {file:'Try: first-class typed directed relationships with properties',lang:'java',code:`// Direct pointer chain between Account nodes with relationship properties
MATCH (a:Account {id: 'A1'}), (b:Account {id: 'A2'})
CREATE (a)-[:TRANSFERRED {txId: 'T1', amount: 500, ts: datetime()}]->(b);`}],
 say:`Neo4j models domain entities as labeled nodes and connections as directed typed relationships, giving O(degree) local pointer traversal via index-free adjacency once you anchor the start node.`},

{id:'reading',short:'MATCH, paths',title:`Reading patterns: MATCH, OPTIONAL MATCH and variable-length paths`,
 body:[
  `Cypher describes graph shapes visually with ASCII art: [[(a:Account)-[:TRANSFERRED]->(b:Account)]]. [[MATCH]] behaves like an inner join (dropping rows if the pattern fails), while [[OPTIONAL MATCH]] behaves like a left outer join, preserving upstream rows and binding unmatched variables to [[null]]. A subtle trap is filtering an optional variable in a later [[WHERE]] clause: unless you keep the predicate inside [[OPTIONAL MATCH ... WHERE]], the filter discards [[null]] rows and silently turns the left join back into an inner join.`,
  `For multi-hop queries, variable-length patterns like [[[:TRANSFERRED*1..4]]] or Cypher 5 quantified path patterns like [[(()-[:TRANSFERRED]->()){1,4}]] traverse bounded depths, and [[shortestPath()]] uses breadth-first search to find minimal hops. Always set a sensible upper bound (such as [[*1..5]]) because unbounded [[*]] traversal on dense graphs explodes combinatorially. Within a single [[MATCH]] pattern, Cypher also enforces relationship uniqueness: the same relationship cannot be traversed twice in one matched path.`],
 analogy:`MATCH is a strict checklist where every item must exist; OPTIONAL MATCH is a checklist with optional add-ons—provided you check add-on conditions inside the optional block.`,
 codes:[
  {file:'Instead of: unbounded hops and post-OPTIONAL filtering',lang:'java',code:`MATCH (a:Account {id: $id})-[:TRANSFERRED*]->(b:Account)
OPTIONAL MATCH (b)-[:USED_DEVICE]->(d:Device)
WHERE d.flagged = true          // drops rows where d is null!
RETURN a.id, b.id, d.id;`},
  {file:'Try: bounded paths and predicates attached to OPTIONAL MATCH',lang:'java',code:`MATCH p = shortestPath((a:Account {id: $id})-[:TRANSFERRED*1..4]->(b:Account))
WHERE b.riskTier = 'HIGH'
OPTIONAL MATCH (b)-[:USED_DEVICE]->(d:Device)
  WHERE d.flagged = true        // keeps b even when no flagged device exists
RETURN a.id, b.id, length(p) AS hops, d.id AS flaggedDevice;`}],
 say:`Always bound variable-length traversals, attach filters on optional nodes directly to OPTIONAL MATCH, and remember Cypher enforces relationship uniqueness per MATCH pattern.`},

{id:'merge',short:'CREATE vs MERGE',title:`Writing safely: CREATE, MERGE pitfalls and ON CREATE / ON MATCH`,
 body:[
  `[[CREATE]] unconditionally inserts every node and relationship in its pattern, which is fast for append-only events but creates duplicates on retries. [[MERGE]] acts like get-or-create—with one notorious semantic rule: it evaluates the entire pattern atomically. If you write [[MERGE (a:Account {id: $src})-[:SENT]->(b:Account {id: $dst})]] when [[a]] and [[b]] already exist without that edge, the whole pattern fails to match and Neo4j creates brand-new duplicate [[a]] and [[b]] nodes!`,
  `The safe rule is always to [[MERGE]] each endpoint node on its natural key in separate statements, then [[MERGE]] the relationship between those bound variables. Pair [[MERGE]] with [[ON CREATE SET]] (for initial timestamps or counters) and [[ON MATCH SET]] (for last-seen updates), and always back merged node keys with a [[UNIQUENESS]] or [[NODE KEY]] constraint so concurrent writers acquire an index-entry lock instead of racing to create duplicates.`],
 analogy:`Single-pattern MERGE is like ordering "a new house with a red mailbox" whenever your existing house has a blue mailbox—you end up building a second house.`,
 codes:[
  {file:'Instead of: merging nodes and relationship in one pattern',lang:'java',code:`// BUG: duplicates Account nodes whenever the :SENT edge is missing!
MERGE (a:Account {id: $src})-[r:SENT {txId: $txId}]->(b:Account {id: $dst})
SET r.amount = $amount;`},
  {file:'Try: MERGE endpoints separately, then MERGE the relationship',lang:'java',code:`MERGE (a:Account {id: $src})
  ON CREATE SET a.createdAt = datetime()
MERGE (b:Account {id: $dst})
  ON CREATE SET b.createdAt = datetime()
MERGE (a)-[r:SENT {txId: $txId}]->(b)
  ON CREATE SET r.amount = $amount, r.firstSeen = datetime()
  ON MATCH  SET r.lastSeen = datetime();`}],
 say:`MERGE matches or creates the entire pattern atomically, so I always MERGE nodes on constrained keys separately before MERGEing the relationship between them.`},

{id:'with-pipe',short:'WITH pipelines',title:`Chaining query stages with WITH`,
 body:[
  `[[WITH]] is Cypher's pipe operator: it defines which variables pass from one query stage to the next, drops everything not explicitly listed, and lets you aggregate, filter aggregated metrics, sort and paginate mid-query before performing deeper traversals. Just as SQL separates [[WHERE]] from [[HAVING]], Cypher filters aggregated values by placing [[WHERE]] immediately after a [[WITH]] clause that computes the aggregation.`,
  `Strategic [[WITH]] pipelines prevent row explosion. If you need the top 20 highest-risk accounts and their 3-hop device networks, compute scores and apply [[WITH a, score ORDER BY score DESC LIMIT 20]] before expanding [[(a)-[:USED_DEVICE*1..3]-(peer)]]. Expanding first and slicing at the end forces Neo4j to traverse millions of paths it will immediately throw away.`],
 analogy:`Like Unix pipes: filter and shrink the stream early with grep and head before feeding rows into the expensive next command.`,
 codes:[
  {file:'Instead of: expanding everything before filtering top suspects',lang:'java',code:`MATCH (a:Account)-[t:TRANSFERRED]->(:Account)
MATCH (a)-[:USED_DEVICE]->(d:Device)<-[:USED_DEVICE]-(peer:Account)
RETURN a.id, sum(t.amount) AS total, collect(DISTINCT peer.id) AS peers
ORDER BY total DESC LIMIT 20;`},
  {file:'Try: aggregate, filter and slice with WITH before expanding',lang:'java',code:`MATCH (a:Account)-[t:TRANSFERRED]->(:Account)
WITH a, sum(t.amount) AS total
WHERE total > 10000
ORDER BY total DESC
LIMIT 20
MATCH (a)-[:USED_DEVICE]->(d:Device)<-[:USED_DEVICE]-(peer:Account)
RETURN a.id, total, collect(DISTINCT peer.id) AS peers;`}],
 say:`I use WITH as a pipeline barrier to filter aggregations and narrow candidate sets with ORDER BY and LIMIT before triggering expensive multi-hop expansions.`},

{id:'unwind-agg',short:'UNWIND, batching',title:`Aggregations, UNWIND and batched transactions`,
 body:[
  `Cypher has no [[GROUP BY]] keyword: every non-aggregated expression in a [[RETURN]] or [[WITH]] clause automatically becomes the grouping key for aggregations such as [[count()]], [[sum()]], and [[collect()]]. Be mindful of cardinality when combining multiple [[MATCH]] clauses before aggregating—two independent one-to-many matches multiply rows together, inflating [[sum()]] unless you aggregate one branch with [[WITH]] first or use [[count(DISTINCT ...)]].`,
  `[[UNWIND]] is the inverse of [[collect()]]: it turns a list parameter like [[$rows]] into individual rows inside a single Cypher execution. Sending batches of 500–5,000 maps via [[UNWIND $rows AS row]] over one Bolt round trip runs 20–100x faster than issuing one transaction per record. For very large backfills or imports, combine [[UNWIND]] with [[CALL (row) { ... } IN TRANSACTIONS OF 1000 ROWS]] so memory stays bounded.`],
 analogy:`collect() packs loose items into a shipping box; UNWIND unpacks a pallet of 1,000 items on the warehouse floor so one truck delivery replaces 1,000 separate van trips.`,
 codes:[
  {file:'Instead of: one network round trip per record in a loop',lang:'py',code:`# 50,000 separate transactions and Raft commits
for row in rows:
    session.execute_write(
        lambda tx, r=row: tx.run("MERGE (a:Account {id: $id}) SET a.tier = $tier", r)
    )`},
  {file:'Try: chunked parameterized UNWIND batches',lang:'py',code:`CYPHER = """
UNWIND $batch AS row
MERGE (a:Account {id: row.id})
SET a.tier = row.tier
"""
for i in range(0, len(rows), 1000):
    session.execute_write(lambda tx, b=rows[i:i+1000]: tx.run(CYPHER, batch=b))`}],
 say:`Grouping keys in Cypher are implicit from non-aggregated columns, and for high-throughput writes I pass chunks of ~1,000 maps into parameterized UNWIND batches.`},

{id:'indexes',short:'Indexes, keys',title:`Constraints and indexes: UNIQUENESS, NODE KEY, RANGE, TEXT, VECTOR`,
 body:[
  `Indexes anchor the entry point of a traversal; once you land on the starting node, index-free adjacency takes over. A [[UNIQUENESS]] constraint guarantees no two nodes with that label share a property value, automatically creates a backing [[RANGE]] index, and provides the index-entry locks that keep concurrent [[MERGE]] operations duplicate-free. In Enterprise Edition, a [[NODE KEY]] constraint enforces both composite uniqueness and existence across multiple properties (such as [[(tenantId, accountId)]]).`,
  `Choose the index structure to match your predicates: [[RANGE]] indexes accelerate [[=]], [[IN]], [[<]], [[>]], [[STARTS WITH]], and [[ORDER BY]]; [[COMPOSITE]] range indexes cover multi-property predicates; [[TEXT]] indexes accelerate substring predicates ([[CONTAINS]] and [[ENDS WITH]]) that [[RANGE]] indexes cannot use; and [[VECTOR]] indexes power approximate nearest-neighbor similarity search ([[db.index.vector.queryNodes]]) for semantic search and GraphRAG.`],
 analogy:`RANGE is an alphabetical book index (great for prefixes and ranges), TEXT is a concordance for words inside sentences, and VECTOR is a map placing similar ideas nearby.`,
 codes:[
  {file:'Instead of: expecting a RANGE index to accelerate CONTAINS',lang:'java',code:`CREATE INDEX account_email_range FOR (a:Account) ON (a.email);
// Falls back to NodeByLabelScan! RANGE cannot seek mid-string substrings:
MATCH (a:Account) WHERE a.email CONTAINS '@disposable.io' RETURN a.id;`},
  {file:'Try: constraints for identity plus specialized TEXT and VECTOR indexes',lang:'java',code:`CREATE CONSTRAINT account_id_uniq FOR (a:Account) REQUIRE a.id IS UNIQUE;
CREATE TEXT INDEX account_email_text FOR (a:Account) ON (a.email);
CREATE VECTOR INDEX incident_vec FOR (i:Incident) ON (i.embedding)
  OPTIONS {indexConfig: {\`vector.dimensions\`: 1536, \`vector.similarity_function\`: 'cosine'}};`}],
 say:`I back every MERGE key with a UNIQUENESS or NODE KEY constraint, use RANGE for equality/range/prefix, TEXT for CONTAINS/ENDS WITH, and VECTOR for embedding search.`},

{id:'profiling',short:'EXPLAIN, PROFILE',title:`Query tuning: db hits, Cartesian products and Eager operators`,
 body:[
  `Prefix any Cypher query with [[EXPLAIN]] to inspect the logical execution plan and estimated rows without running it, or with [[PROFILE]] to execute it and measure actual rows and [[db hits]] (abstract storage engine units of work) at every operator. A healthy OLTP query starts with [[NodeIndexSeek]] or [[NodeUniqueIndexSeek]] rather than [[NodeByLabelScan]] or [[AllNodesScan]], and keeps total db hits proportional to the subgraph returned.`,
  `Two plan operators deserve immediate scrutiny: [[CartesianProduct]] multiplies two disconnected [[MATCH]] branches together (1,000 x 1,000 = 1,000,000 intermediate rows), usually fixed by connecting the patterns or anchoring one side first. [[Eager]] forces Neo4j to buffer every incoming row in heap before executing the next operator—inserted to preserve read/write isolation when a query reads and mutates overlapping labels in one pass. Splitting reads and writes cleanly or using specific labels eliminates unnecessary [[Eager]] pauses.`],
 analogy:`EXPLAIN is reading a road map before driving; PROFILE is checking the trip odometer and fuel burn at every intersection to spot detours and traffic jams.`,
 codes:[
  {file:'Instead of: disconnected MATCH causing CartesianProduct',lang:'java',code:`PROFILE
MATCH (a:Account {country: 'US'}), (d:Device {flagged: true})
MATCH (a)-[:USED_DEVICE]->(d)
RETURN a.id, d.id;   // Plans CartesianProduct of US accounts x flagged devices`},
  {file:'Try: connected pattern anchored at the selective indexed side',lang:'java',code:`PROFILE
MATCH (d:Device {flagged: true})<-[:USED_DEVICE]-(a:Account)
WHERE a.country = 'US'
RETURN a.id, d.id;   // NodeIndexSeek(Device.flagged) -> Expand(All) -> Filter`}],
 say:`I tune Cypher with PROFILE db hits, replacing label scans with index seeks, connecting patterns to eliminate CartesianProduct, and avoiding Eager operators on large writes.`},

{id:'supernodes',short:'Supernodes',title:`Supernodes and graph modeling trade-offs`,
 body:[
  `Because index-free adjacency traverses local edges in [[O(degree)]] time, a node with millions of relationships—a supernode such as [[:Country {code: 'US'}]], a global payment processor, or a viral celebrity account—breaks traversal latency. An undirected 2-hop pattern passing through a 5-million-edge hub evaluates millions of irrelevant neighbors, stalling queries and thrashing the page cache.`,
  `Model around supernodes deliberately: move low-cardinality categorical attributes (like country or currency) onto node properties with an index when you never traverse across them; split dense relationships by specific type or time window (such as [[:TRANSFERRED_2026_12]] instead of one generic [[:TRANSFERRED]]); or fan out edges through intermediate daily/hourly bucket nodes ([[(:Merchant)-[:ON_DAY]->(:DayBucket {date})<-[:PAID]-(:Account)]]) so queries only touch the relevant slice.`],
 analogy:`Routing local neighborhood traffic through a single 100-lane central roundabout gridlocks every trip; splitting exits by day and lane keeps local trips fast.`,
 codes:[
  {file:'Instead of: attaching millions of edges to one hub node',lang:'java',code:`// Every US account points to one :Country node (10M+ edges!)
MATCH (a:Account {id: $id})-[:IN_COUNTRY]->(:Country)<-[:IN_COUNTRY]-(peer:Account)
RETURN count(peer);`},
  {file:'Try: date buckets for dense hubs and indexed properties for attributes',lang:'java',code:`// Keep country as an indexed property; bucket high-volume merchant traffic by day
MATCH (m:Merchant {id: $mid})-[:DAY_BUCKET]->(b:DayBucket {date: date('2026-12-22')})
MATCH (b)<-[:PAID_ON]-(a:Account)
RETURN a.id, b.date;`}],
 say:`Supernodes undermine O(degree) traversal; I keep low-cardinality facets as indexed properties and fan out dense hubs using intermediate time buckets or typed relationships.`},

{id:'drivers',short:'Drivers, routing',title:`Neo4j drivers: routing, managed transactions and bookmarks`,
 body:[
  `Create a single long-lived [[GraphDatabase.driver]] instance per application process—it owns the Bolt TCP connection pool and cluster routing table—and open cheap, short-lived [[Session]] objects per unit of work. Always use the [[neo4j://]] (or [[neo4j+s://]]) routing URI against clusters instead of [[bolt://]]: routing URIs automatically discover cluster topology, send writes to the Raft leader, and load-balance reads across followers.`,
  `Use managed transaction functions ([[session.execute_read]] / [[session.execute_write]]) rather than auto-commit [[session.run]] for application logic. Managed transactions declare read/write access mode for routing and automatically retry transient errors (leader elections, lock deadlocks) with exponential backoff. Across separate sessions in a cluster, share a [[BookmarkManager]] (causal bookmarks) so a follower serving a read waits until it has applied the preceding write transaction.`],
 analogy:`The driver is an airport hub (built once, manages all gates and routes); sessions are individual flights, and a bookmark is a boarding pass ensuring your luggage arrives before takeoff.`,
 codes:[
  {file:'Instead of: per-request bolt:// driver with unretried session.run',lang:'py',code:`def flag_account(aid):
    with GraphDatabase.driver("bolt://node1:7687", auth=AUTH) as drv:  # leaks pools, no routing
        with drv.session() as s:
            s.run("MATCH (a:Account {id: $id}) SET a.flagged = true", id=aid)`},
  {file:'Try: shared neo4j:// driver, managed tx functions and bookmarks',lang:'py',code:`# Created once at startup; bookmark_manager guarantees read-your-writes across followers
def flag_and_check(driver, bm, aid):
    with driver.session(database="fraud", bookmark_manager=bm) as s:
        s.execute_write(lambda tx: tx.run("MATCH (a:Account {id:$id}) SET a.flagged=true", id=aid))
    with driver.session(database="fraud", bookmark_manager=bm) as s:
        return s.execute_read(lambda tx: tx.run("MATCH (a:Account {id:$id}) RETURN a.flagged", id=aid).single())`}],
 say:`I instantiate one neo4j:// driver per app, run queries inside execute_read/execute_write for routing and retries, and propagate causal bookmarks across sessions for read-your-writes.`},

{id:'params',short:'Parameters',title:`Parameterization, plan caching and preventing Cypher injection`,
 body:[
  `Never build Cypher queries by interpolating user input with Python f-strings or Java string concatenation. Beyond the obvious Cypher injection vulnerability (where an attacker injects [[}) MATCH (n) DETACH DELETE n //]]), literal values defeat Neo4j's [[query plan cache]]: every distinct literal string forces the Cypher compiler to parse, plan, and optimize the query from scratch, spiking CPU and evicting hot plans.`,
  `Passing values through [[$param]] bindings compiles the query once and reuses the cached physical execution plan across millions of calls. Note that Cypher parameters bind values (properties, list elements, [[LIMIT]] counts), not structural identifiers like labels or relationship types—if a label must be selected dynamically, validate it strictly against an explicit server-side allowlist before interpolation or use Cypher 5 dynamic label expressions safely.`],
 analogy:`Concatenating literals is like reprinting an entire restaurant menu for every customer's order instead of writing the dish number on a reusable order ticket.`,
 codes:[
  {file:'Instead of: f-string interpolation that thrashes plan cache and invites injection',lang:'py',code:`# Every unique account_id recompiles a new Cypher plan AND allows injection
q = f"MATCH (a:Account {{id: '{account_id}'}}) RETURN a.riskScore"
tx.run(q)`},
  {file:'Try: parameterized Cypher with strict allowlisting for dynamic labels',lang:'py',code:`ALLOWED_LABELS = {"Account", "Merchant"}
assert label in ALLOWED_LABELS
q = f"MATCH (n:{label} {{id: $id}}) RETURN n.riskScore"
tx.run(q, id=account_id)`}],
 say:`Parameterizing Cypher values prevents injection and lets Neo4j reuse compiled execution plans from the plan cache instead of recompiling on every distinct ID.`},

{id:'use-cases',short:'Fraud, GraphRAG',title:`Production graph patterns: fraud rings, lineage and GraphRAG`,
 body:[
  `Neo4j shines wherever value hides in multi-hop structure rather than single-table aggregates. In financial fraud detection, bipartite graphs link [[:Account]], [[:Device]], [[:IP]], and [[:Phone]] nodes to uncover synthetic identity rings, while bounded cycle queries ([[(a)-[:TRANSFERRED]->(b)-[:TRANSFERRED]->(c)-[:TRANSFERRED]->(a)]]) catch circular money laundering in milliseconds. In data and microservice lineage, directed [[:DEPENDS_ON]] or [[:DERIVED_FROM]] graphs answer upstream root-cause and downstream blast-radius queries in one traversal.`,
  `In modern AI architectures, Neo4j powers [[GraphRAG]]: you first retrieve top-k semantically similar chunks or incident nodes via a [[VECTOR]] index ([[db.index.vector.queryNodes]]), then expand 1–3 structural hops to pull exact owning teams, affected services, and causal dependencies into the LLM prompt. Vector similarity alone misses multi-hop facts; combining vector seed search with exact graph traversal keeps answers grounded and verifiable.`],
 analogy:`Vector search finds the right chapter in a messy pile of notes; graph traversal follows the exact footnotes and citations linking every fact together.`,
 codes:[
  {file:'Instead of: vector-only retrieval with no structural context',lang:'java',code:`// Returns isolated text snippets without service dependencies or owners
CALL db.index.vector.queryNodes('incident_vec', 5, $queryEmbedding)
YIELD node, score
RETURN node.id, node.summary, score;`},
  {file:'Try: GraphRAG combining VECTOR seed lookup with lineage traversal',lang:'java',code:`CALL db.index.vector.queryNodes('incident_vec', 5, $queryEmbedding)
YIELD node AS inc, score
MATCH (inc)-[:AFFECTED]->(s:Service)-[:DEPENDS_ON*0..2]->(up:Service)
OPTIONAL MATCH (up)<-[:OWNS]-(t:Team)
RETURN inc.id, score, collect(DISTINCT up.name) AS impacted, collect(DISTINCT t.name) AS owners;`}],
 say:`Graphs excel at multi-hop problems—fraud rings, impact lineage, and GraphRAG where a VECTOR index finds seed nodes and Cypher traverses exact domain relationships.`},

{id:'ops-memory',short:'Memory, deletes',title:`Memory sizing (heap vs page cache) and safe bulk deletes`,
 body:[
  `Neo4j splits RAM into two distinct pools in [[neo4j.conf]]: off-heap [[page cache]] ([[server.memory.pagecache.size]]), which maps store files and indexes into memory to avoid disk I/O, and the [[JVM heap]] ([[server.memory.heap.initial_size]] / [[max_size]]), which holds query execution state, sorting buffers, and uncommitted transaction state. A common mistake is starving the page cache to oversize the heap, which slows every traversal while inducing long JVM GC pauses.`,
  `Because uncommitted changes live in JVM heap until commit, a naive bulk operation like [[MATCH (e:ExpiredEvent) DETACH DELETE e]] across millions of rows triggers [[MemoryPoolOutOfMemoryError]] and rolls back all work. Always batch large deletes and backfills with [[CALL (e) { DETACH DELETE e } IN TRANSACTIONS OF 5000 ROWS]] (executed as an auto-commit query) so Neo4j commits small chunks and frees heap continuously.`],
 analogy:`Page cache is the workbench holding your reference blueprints in reach; JVM heap is the clipboard for the current job—don't try to carry a million receipts on one clipboard.`,
 codes:[
  {file:'Instead of: unbounded single-transaction DETACH DELETE',lang:'java',code:`// Buffers all 1,000,000 deleted nodes and relationships in JVM heap -> OOM!
MATCH (e:ExpiredEvent)
WHERE e.createdAt < datetime('2025-01-01T00:00:00Z')
DETACH DELETE e;`},
  {file:'Try: bounded subquery commits with CALL IN TRANSACTIONS',lang:'java',code:`// Auto-commit query: commits every 5,000 rows, keeping heap flat
MATCH (e:ExpiredEvent)
WHERE e.createdAt < datetime('2025-01-01T00:00:00Z')
CALL (e) {
  DETACH DELETE e
} IN TRANSACTIONS OF 5000 ROWS;`}],
 say:`I size page cache to hold the hot graph store and indexes off-heap, keep JVM heap right-sized for transaction state, and batch bulk deletes with CALL IN TRANSACTIONS.`},
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Define constraints and indexes before loading data`,
 what:`Create the schema foundation for a payment-fraud and service-lineage graph: UNIQUENESS constraints on Account, Device, and Transfer IDs, a NODE KEY constraint for multi-tenant accounts, plus RANGE, TEXT, COMPOSITE, and VECTOR indexes. Predict how many indexes SHOW INDEXES lists once constraints are online.`,
 files:[{name:`schema.cypher`,lang:`java`,code:`CREATE CONSTRAINT account_id_uniq IF NOT EXISTS
  FOR (a:Account) REQUIRE a.id IS UNIQUE;
CREATE CONSTRAINT device_id_uniq IF NOT EXISTS
  FOR (d:Device) REQUIRE d.id IS UNIQUE;
CREATE CONSTRAINT transfer_tx_uniq IF NOT EXISTS
  FOR ()-[t:TRANSFERRED]-() REQUIRE t.txId IS UNIQUE;
CREATE INDEX account_risk_range IF NOT EXISTS
  FOR (a:Account) ON (a.riskTier, a.createdAt);
CREATE TEXT INDEX account_email_text IF NOT EXISTS
  FOR (a:Account) ON (a.email);
CREATE VECTOR INDEX incident_vec IF NOT EXISTS
  FOR (i:Incident) ON (i.embedding)
  OPTIONS {indexConfig: {\`vector.dimensions\`: 1536, \`vector.similarity_function\`: 'cosine'}};
SHOW CONSTRAINTS YIELD name, type, entityType, labelsOrTypes, properties;
SHOW INDEXES YIELD name, type, entityType, labelsOrTypes, properties, state;`}],
 hood:`Creating UNIQUENESS constraints automatically provisions backing RANGE indexes and enforces atomic index-entry locks during concurrent MERGE writes. Notice how each index serves a distinct query shape: COMPOSITE RANGE handles multi-property filters, TEXT handles CONTAINS email searches, and VECTOR indexes 1536-dimensional embeddings for GraphRAG.`,
 run:{cmd:`$ cypher-shell -u neo4j -p "$NEO4J_PASS" -f schema.cypher
+---------------------------------------------------------------------------------+
| name               | type       | entityType   | labelsOrTypes   | properties   |
+---------------------------------------------------------------------------------+
| "account_id_uniq"  | "UNIQUENESS" | "NODE"       | ["Account"]     | ["id"]       |
| "device_id_uniq"   | "UNIQUENESS" | "NODE"       | ["Device"]      | ["id"]       |
| "transfer_tx_uniq" | "UNIQUENESS" | "RELATIONSHIP"| ["TRANSFERRED"] | ["txId"]     |
+---------------------------------------------------------------------------------+
3 rows (illustrative output)

+-------------------------------------------------------------------------------------+
| name                 | type     | entityType   | labelsOrTypes | properties | state  |
+-------------------------------------------------------------------------------------+
| "account_id_uniq"    | "RANGE"  | "NODE"       | ["Account"]   | ["id"]     | ONLINE |
| "device_id_uniq"     | "RANGE"  | "NODE"       | ["Device"]    | ["id"]     | ONLINE |
| "transfer_tx_uniq"   | "RANGE"  | "RELATIONSHIP"|["TRANSFERRED"]| ["txId"]  | ONLINE |
| "account_risk_range" | "RANGE"  | "NODE"       | ["Account"]   | ["riskTier","createdAt"] | ONLINE |
| "account_email_text" | "TEXT"   | "NODE"       | ["Account"]   | ["email"]  | ONLINE |
| "incident_vec"       | "VECTOR" | "NODE"       | ["Incident"]  | ["embedding"] | ONLINE |
+-------------------------------------------------------------------------------------+
6 rows (illustrative output)`}},

{title:`Ingest accounts, devices and transfers safely with UNWIND and MERGE`,
 what:`Load a batch of payment transfers using parameterized UNWIND. Merge each Account and Device separately on its constrained ID before merging the :TRANSFERRED and :USED_DEVICE relationships, using ON CREATE SET and ON MATCH SET to track firstSeen/lastSeen timestamps idempotently.`,
 files:[{name:`ingest.cypher`,lang:`java`,code:`UNWIND $rows AS row
MERGE (src:Account {id: row.srcId})
  ON CREATE SET src.email = row.srcEmail, src.riskTier = 'LOW', src.createdAt = datetime()
  ON MATCH  SET src.lastActive = datetime()
MERGE (dst:Account {id: row.dstId})
  ON CREATE SET dst.email = row.dstEmail, dst.riskTier = 'LOW', dst.createdAt = datetime()
  ON MATCH  SET dst.lastActive = datetime()
MERGE (dev:Device {id: row.deviceId})
  ON CREATE SET dev.flagged = false, dev.firstSeen = datetime()
MERGE (src)-[:USED_DEVICE]->(dev)
MERGE (src)-[t:TRANSFERRED {txId: row.txId}]->(dst)
  ON CREATE SET t.amount = row.amount, t.ts = datetime(row.ts), t.replayed = false
  ON MATCH  SET t.replayed = true
RETURN count(t) AS processedRows, sum(CASE WHEN t.replayed THEN 1 ELSE 0 END) AS replays;`}],
 hood:`Because src, dst, and dev are merged individually before the relationships are merged, re-running the exact same batch produces zero duplicate nodes or edges and simply flips t.replayed = true via ON MATCH SET. Passing 1,000 rows in $rows amortizes Bolt parsing and Raft commit latency across the entire batch.`,
 run:{cmd:`$ cypher-shell -u neo4j -p "$NEO4J_PASS" --param 'rows => [{txId:"T-101",srcId:"A1",srcEmail:"a1@mail.io",dstId:"A2",dstEmail:"a2@mail.io",deviceId:"D9",amount:9400,ts:"2026-12-22T10:00:00Z"}, {txId:"T-102",srcId:"A2",srcEmail:"a2@mail.io",dstId:"A3",dstEmail:"a3@mail.io",deviceId:"D9",amount:9100,ts:"2026-12-22T10:04:00Z"}, {txId:"T-103",srcId:"A3",srcEmail:"a3@mail.io",dstId:"A1",dstEmail:"a1@mail.io",deviceId:"D9",amount:8900,ts:"2026-12-22T10:09:00Z"}]' -f ingest.cypher
+-------------------------+
| processedRows | replays |
+-------------------------+
| 3             | 0       |
+-------------------------+
Nodes created: 4, Relationships created: 6 (first run - illustrative output)

# Re-running the identical batch verifies idempotency:
+-------------------------+
| processedRows | replays |
+-------------------------+
| 3             | 3       |
+-------------------------+
Nodes created: 0, Relationships created: 0 (second run - illustrative output)`}},

{title:`Query multi-hop paths and optional signals with MATCH and OPTIONAL MATCH`,
 what:`Find the shortest transfer path (up to 4 hops) from a starting account to any high-risk account, enrich each target with any flagged device via OPTIONAL MATCH (keeping the predicate inside OPTIONAL MATCH), and filter using an EXISTS subquery.`,
 files:[{name:`read_patterns.cypher`,lang:`java`,code:`MATCH (start:Account {id: $startId})
MATCH p = shortestPath((start)-[:TRANSFERRED*1..4]->(target:Account))
WHERE target <> start
  AND EXISTS {
    MATCH (target)-[tx:TRANSFERRED]->(:Account)
    WHERE tx.amount >= $minAmount
  }
OPTIONAL MATCH (target)-[:USED_DEVICE]->(d:Device)
  WHERE d.flagged = true
RETURN
  start.id AS origin,
  target.id AS reachableAccount,
  length(p) AS hops,
  [n IN nodes(p) | n.id] AS pathIds,
  d.id AS flaggedDevice
ORDER BY hops ASC, target.id ASC;`}],
 hood:`shortestPath() runs breadth-first traversal bounded at 4 hops so it stops at the minimum hop distance without exploring deeper paths. Placing WHERE d.flagged = true directly on OPTIONAL MATCH preserves accounts that have no flagged device (returning null), whereas placing it after a WITH or outer WHERE would silently drop those rows.`,
 run:{cmd:`$ cypher-shell --param 'startId => "A1"' --param 'minAmount => 8000' -f read_patterns.cypher
+-----------------------------------------------------------------------------+
| origin | reachableAccount | hops | pathIds            | flaggedDevice       |
+-----------------------------------------------------------------------------+
| "A1"   | "A2"             | 1    | ["A1", "A2"]       | null                |
| "A1"   | "A3"             | 2    | ["A1", "A2", "A3"] | "D9"                |
+-----------------------------------------------------------------------------+
2 rows available after 4 ms (illustrative output)`}},

{title:`Detect circular money-laundering rings using WITH pipelines`,
 what:`Chain multiple query stages with WITH to spot 3-hop circular transfer rings where funds return to the starting account within a 30-minute window and share a device, deduplicating symmetric rotations of the same ring.`,
 files:[{name:`fraud_ring.cypher`,lang:`java`,code:`MATCH (a:Account)-[t1:TRANSFERRED]->(b:Account)-[t2:TRANSFERRED]->(c:Account)-[t3:TRANSFERRED]->(a)
WHERE a.id < b.id AND a.id < c.id
  AND t1.amount >= $minAmt AND t2.amount >= $minAmt AND t3.amount >= $minAmt
  AND t1.ts <= t2.ts AND t2.ts <= t3.ts
  AND duration.between(t1.ts, t3.ts).minutes <= 30
WITH a, b, c, t1.amount + t2.amount + t3.amount AS cycleVolume,
     duration.between(t1.ts, t3.ts).minutes AS elapsedMin
WHERE cycleVolume >= $minVolume
OPTIONAL MATCH (a)-[:USED_DEVICE]->(d:Device)<-[:USED_DEVICE]-(b)
WITH a, b, c, cycleVolume, elapsedMin, collect(DISTINCT d.id) AS sharedDevices
RETURN [a.id, b.id, c.id, a.id] AS ring,
       cycleVolume,
       elapsedMin,
       size(sharedDevices) > 0 AS sharesDevice
ORDER BY cycleVolume DESC
LIMIT 25;`}],
 hood:`Without a.id < b.id AND a.id < c.id, the ring A1->A2->A3->A1 would be reported three times (anchored at A1, A2, and A3). Computing cycleVolume in the first WITH lets us filter on the aggregated sum before doing the optional device-sharing lookup, avoiding unnecessary traversals on low-volume cycles.`,
 run:{cmd:`$ cypher-shell --param 'minAmt => 5000' --param 'minVolume => 20000' -f fraud_ring.cypher
+--------------------------------------------------------------------+
| ring                     | cycleVolume | elapsedMin | sharesDevice |
+--------------------------------------------------------------------+
| ["A1", "A2", "A3", "A1"] | 27400       | 9          | true         |
+--------------------------------------------------------------------+
1 row available after 6 ms (illustrative output)`}},

{title:`Inspect and fix a slow query with EXPLAIN and PROFILE`,
 what:`Compare a slow query that disconnects two MATCH clauses (triggering a CartesianProduct and label scan) against a connected, indexed rewrite using PROFILE to inspect db hits at each operator.`,
 files:[{name:`tune_before_after.cypher`,lang:`java`,code:`// BEFORE: disconnected MATCH multiplies high-risk accounts x flagged devices
PROFILE
MATCH (a:Account {riskTier: 'HIGH'}), (d:Device {flagged: true})
MATCH (a)-[:USED_DEVICE]->(d)
RETURN a.id, d.id;

// AFTER: add index on Device(flagged) and connect the pattern from the selective side
CREATE INDEX device_flagged_range IF NOT EXISTS FOR (d:Device) ON (d.flagged);
PROFILE
MATCH (d:Device {flagged: true})<-[:USED_DEVICE]-(a:Account)
WHERE a.riskTier = 'HIGH'
RETURN a.id, d.id;`}],
 hood:`In the BEFORE plan, Cypher performs two separate scans and feeds them into a CartesianProduct (400 x 200 = 80,000 rows) before checking whether a :USED_DEVICE edge connects them. Anchoring on the selective indexed Device(flagged=true) nodes and traversing direct incoming pointers reduces total work from ~84,200 db hits down to ~340 db hits.`,
 run:{cmd:`$ cypher-shell -f tune_before_after.cypher
-- BEFORE (illustrative PROFILE summary) --
+-------------------+-------+---------+----------------------------------+
| Operator          | Rows  | DB Hits | Details                          |
+-------------------+-------+---------+----------------------------------+
| ProduceResults    | 28    | 0       | a.id, d.id                       |
| Expand(Into)      | 28    | 80000   | (a)-[:USED_DEVICE]->(d)          |
| CartesianProduct  | 80000 | 0       |                                  |
| NodeByLabelScan   | 200   | 201     | d:Device (Filter: d.flagged)     |
| NodeIndexSeek     | 400   | 401     | a:Account(riskTier='HIGH')       |
+-------------------+-------+---------+----------------------------------+
Total database accesses: 84210 (142 ms)

-- AFTER (illustrative PROFILE summary) --
+-------------------+-------+---------+----------------------------------+
| Operator          | Rows  | DB Hits | Details                          |
+-------------------+-------+---------+----------------------------------+
| ProduceResults    | 28    | 0       | a.id, d.id                       |
| Filter            | 28    | 112     | a.riskTier = 'HIGH'              |
| Expand(All)       | 112   | 132     | (d)<-[:USED_DEVICE]-(a:Account)  |
| NodeIndexSeek     | 20    | 21      | d:Device(flagged=true)           |
+-------------------+-------+---------+----------------------------------+
Total database accesses: 342 (2 ms)`}},

{title:`Refactor a supernode hotspot with daily bucket nodes`,
 what:`Replace a naive mega-merchant supernode with 2,000,000 direct :PAID edges by fanning payments through per-day :DayBucket intermediate nodes, then query a single day's payers without touching the rest of the year.`,
 files:[{name:`supernode_model.cypher`,lang:`java`,code:`CREATE CONSTRAINT day_bucket_key IF NOT EXISTS
  FOR (b:DayBucket) REQUIRE b.key IS UNIQUE;

// Write path: attach payment to Merchant -> DayBucket(merchantId + date)
UNWIND $payments AS p
MERGE (a:Account {id: p.accountId})
MERGE (m:Merchant {id: p.merchantId})
MERGE (b:DayBucket {key: p.merchantId + ':' + p.day})
  ON CREATE SET b.merchantId = p.merchantId, b.day = date(p.day)
MERGE (m)-[:HAS_BUCKET {day: date(p.day)}]->(b)
MERGE (a)-[:PAID_ON {txId: p.txId, amount: p.amount}]->(b);

// Read path: scan only one day (~5,500 edges) instead of 2,000,000 edges
PROFILE
MATCH (b:DayBucket {key: $merchantId + ':' + $day})<-[r:PAID_ON]-(a:Account)
WHERE r.amount >= $minAmt
RETURN a.id, r.txId, r.amount
ORDER BY r.amount DESC
LIMIT 20;`}],
 hood:`A single supernode accumulates millions of relationships in one pointer chain, forcing every query touching that merchant to wade through years of history. Introducing a constrained DayBucket node slices the 2M-edge chain into ~365 manageable buckets of ~5,500 edges each, restoring predictable O(degree) traversal.`,
 run:{cmd:`$ cypher-shell --param 'merchantId => "MEGA_HUB"' --param 'day => "2026-12-22"' --param 'minAmt => 2500' -f supernode_model.cypher
+-----------------------------------+
| a.id     | r.txId    | r.amount   |
+-----------------------------------+
| "A-8812" | "TX-9941" | 9850.0     |
| "A-4109" | "TX-9872" | 6400.0     |
+-----------------------------------+
-- Illustrative comparison --
Flat supernode scan (all time):  2,000,410 db hits (3,820 ms)
DayBucket scan (2026-12-22):        11,240 db hits (14 ms)`}},

{title:`Combine vector search with graph traversal for GraphRAG lineage`,
 what:`Query a VECTOR index to find the top 3 past incidents semantically similar to an alert embedding, then traverse 1 to 2 hops across :AFFECTED and :DEPENDS_ON edges to assemble grounded service ownership and blast-radius context for an LLM.`,
 files:[{name:`graphrag_search.cypher`,lang:`java`,code:`CALL db.index.vector.queryNodes('incident_vec', 3, $queryVector)
YIELD node AS inc, score
WHERE score >= 0.80
MATCH (inc)-[:AFFECTED]->(svc:Service)
OPTIONAL MATCH path = (svc)-[:DEPENDS_ON*1..2]->(upstream:Service)
OPTIONAL MATCH (svc)<-[:OWNS]-(owner:Team)
WITH inc, score, svc, owner,
     collect(DISTINCT upstream.name) AS upstreamServices
RETURN
  inc.id AS incidentId,
  round(score, 3) AS similarity,
  inc.summary AS summary,
  svc.name AS primaryService,
  owner.name AS owningTeam,
  upstreamServices
ORDER BY similarity DESC;`}],
 hood:`db.index.vector.queryNodes performs approximate nearest-neighbor search in the HNSW vector index to locate relevant unstructured incidents, and the subsequent MATCH walks live topology pointers in the same read transaction. Aggregating upstreamServices with collect(DISTINCT ...) avoids duplicating shared dependencies in the prompt payload.`,
 run:{cmd:`$ cypher-shell --param 'queryVector => [0.014, -0.082, ...]' -f graphrag_search.cypher
+------------------------------------------------------------------------------------------------------+
| incidentId | similarity | summary                     | primaryService | owningTeam | upstreamServices |
+------------------------------------------------------------------------------------------------------+
| "INC-412"  | 0.914      | "Webhook callback timeout"  | "payout-api"   | "Payments" | ["ledger-db", "kyc-svc"] |
| "INC-389"  | 0.861      | "Settlement queue stall"    | "settle-worker"| "Clearing" | ["ledger-db"] |
+------------------------------------------------------------------------------------------------------+
2 rows available after 9 ms (illustrative output)`}},

{title:`Connect with the Python driver using managed read/write transactions`,
 what:`Build a reusable Neo4j repository module with a single long-lived neo4j:// driver instance, parameterized Cypher, and managed execute_write / execute_read callbacks so writes route to the cluster leader, reads scale across followers, and transient errors retry automatically.`,
 files:[{name:`neo4j_repo.py`,lang:`py`,code:`from neo4j import GraphDatabase

RECORD_TX_CYPHER = """
MERGE (a:Account {id: $src})
MERGE (b:Account {id: $dst})
MERGE (a)-[t:TRANSFERRED {txId: $tx_id}]->(b)
  ON CREATE SET t.amount = $amount, t.ts = datetime()
RETURN t.txId AS txId, a.id AS src, b.id AS dst
"""

RISK_SUMMARY_CYPHER = """
MATCH (a:Account {id: $aid})-[t:TRANSFERRED]->(peer:Account)
RETURN a.id AS account, count(t) AS outCount, sum(t.amount) AS outVolume
"""

class FraudGraphRepo:
    def __init__(self, uri: str, user: str, password: str, database: str = "fraud"):
        self.driver = GraphDatabase.driver(uri, auth=(user, password), max_connection_pool_size=50)
        self.database = database

    def close(self):
        self.driver.close()

    def record_transfer(self, tx_id: str, src: str, dst: str, amount: float):
        def _write(tx):
            rec = tx.run(RECORD_TX_CYPHER, tx_id=tx_id, src=src, dst=dst, amount=amount).single()
            return dict(rec)
        with self.driver.session(database=self.database) as session:
            return session.execute_write(_write)

    def account_summary(self, aid: str):
        def _read(tx):
            rec = tx.run(RISK_SUMMARY_CYPHER, aid=aid).single()
            return dict(rec) if rec else None
        with self.driver.session(database=self.database) as session:
            return session.execute_read(_read)`}],
 hood:`GraphDatabase.driver("neo4j://...") fetches the cluster routing table once and maintains a shared Bolt connection pool across threads. Because _write and _read callbacks are idempotent (using MERGE), Neo4j can safely retry them automatically if a leader election or lock deadlock raises a TransientError.`,
 run:{cmd:`$ python3 -c "from neo4j_repo import FraudGraphRepo; ..."
[driver] connected via neo4j://graph.internal:7687 (routing table: 1 leader, 2 followers)
[write]  routed -> leader-1:7687  result={'txId': 'T-901', 'src': 'A1', 'dst': 'A2'}
[read]   routed -> follower-2:7687 result={'account': 'A1', 'outCount': 1, 'outVolume': 9800.0}
(illustrative output)`}},

{title:`Guarantee read-your-writes across a cluster with causal bookmarks`,
 what:`Attach a shared BookmarkManager across a write session (which flags an account on the leader) and an immediate read session (which evaluates payout eligibility on a follower), verifying that the follower waits for the write's Raft transaction before answering.`,
 files:[{name:`causal_consistency.py`,lang:`py`,code:`from neo4j import GraphDatabase

def flag_and_verify_payout(driver, account_id: str, reason: str) -> bool:
    # BookmarkManager automatically captures bookmarks on write commit
    # and attaches them to subsequent read sessions.
    bm = GraphDatabase.bookmark_manager()

    with driver.session(database="fraud", bookmark_manager=bm) as write_sess:
        write_sess.execute_write(
            lambda tx: tx.run(
                "MATCH (a:Account {id: $id}) SET a.riskTier = 'HIGH', a.flagReason = $reason",
                id=account_id,
                reason=reason,
            ).consume()
        )

    with driver.session(database="fraud", bookmark_manager=bm) as read_sess:
        record = read_sess.execute_read(
            lambda tx: tx.run(
                "MATCH (a:Account {id: $id}) RETURN a.riskTier AS tier, a.flagReason AS reason",
                id=account_id,
            ).single()
        )
    return record is not None and record["tier"] == "HIGH"`}],
 hood:`Without a bookmark, a follower lagging behind the Raft leader by 30 ms could still return riskTier='LOW', letting a blocked payout slip through. Passing the BookmarkManager attaches the leader's commit bookmark (e.g., FB:kcwQ...4821) to the follower's BEGIN message, causing the follower to wait briefly for tx #4821 without shifting read load back onto the leader.`,
 run:{cmd:`$ python3 causal_consistency.py
[write]    leader-1 committed tx #4821 -> bookmark="FB:kcwQ...4821"
[read]     follower-2 received bookmark="FB:kcwQ...4821" (waited 3ms for Raft apply)
[decision] account=A1 tier=HIGH reason="3-hop cycle detected" -> payout_blocked=True
(illustrative output)`}},

{title:`Run safe bulk deletes and check memory configuration`,
 what:`Configure balanced JVM heap and off-heap page cache settings in neo4j.conf, and run a retention purge across 500,000 expired events using CALL IN TRANSACTIONS OF 5000 ROWS so transaction state never exhausts heap.`,
 files:[{name:`neo4j.conf (memory excerpt)`,lang:`props`,code:`# 32 GB host: balance JVM heap (tx state/queries) and page cache (store + indexes)
server.memory.heap.initial_size=8G
server.memory.heap.max_size=8G
server.memory.pagecache.size=18G
db.memory.transaction.total.max=4G
db.tx_log.rotation.retention_policy=7 days`},
  {name:`cleanup_batch.cypher`,lang:`java`,code:`// Auto-commit query: commits every 5,000 nodes to keep heap usage flat
MATCH (e:ExpiredEvent)
WHERE e.createdAt < datetime('2026-01-01T00:00:00Z')
CALL (e) {
  DETACH DELETE e
} IN TRANSACTIONS OF 5000 ROWS
  ON ERROR CONTINUE
  REPORT STATUS AS status
RETURN
  count(*) AS totalBatches,
  sum(CASE WHEN status.committed THEN 1 ELSE 0 END) AS committedBatches;`}],
 hood:`Setting initial and max heap to the same value avoids runtime heap resizing pauses while leaving 18 GB for the off-heap page cache that serves node and relationship records without disk hits. Batching DETACH DELETE into 5,000-row subquery transactions turns a single OOM-prone 500K-node transaction into 100 small, predictable commits.`,
 run:{cmd:`$ cypher-shell -u neo4j -p "$NEO4J_PASS" -f cleanup_batch.cypher
+-----------------------------------+
| totalBatches | committedBatches   |
+-----------------------------------+
| 100          | 100                |
+-----------------------------------+
Deleted 500,000 nodes and 1,240,000 relationships in 100 commits (peak tx heap: 42 MB)
(illustrative output)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'neo4j-q-01',short:`Index-free adjacency`,q:`Why does a 4-hop traversal from a known starting node stay fast in Neo4j even as total graph size grows from 1M to 100M nodes?`,
 opts:["Neo4j automatically replicates every 4-hop path into a materialized lookup table on every write","Each node holds direct pointers to its relationships, so traversal scales with local degree","The Cypher planner converts every multi-hop pattern into a parallel full-table hash join","All node properties are stored inside a single global B-tree sorted by hop distance"],ans:1,
 exp:`Index-free adjacency means each hop follows direct memory/page-cache pointers from node to relationship to neighbor. Once an index locates the starting node, traversal cost is O(local degree), not proportional to total graph size.`},

{id:'neo4j-q-02',short:`Relationship model`,q:`Which statement accurately describes relationships in Neo4j's Labeled Property Graph model?`,
 opts:["Relationships may have multiple types simultaneously, just like nodes can carry multiple labels","Relationships cannot store key-value properties because only nodes hold structured attributes","Relationships are optional pointers that can exist in storage without a start or end node","Each relationship has one type, a stored direction, start/end nodes, and optional properties"],ans:3,
 exp:`In Neo4j's LPG model, every relationship connects exactly one start node to one end node, has one type and a direction (though queries can traverse it in either direction), and can store key-value properties.`},

{id:'neo4j-q-03',short:`MERGE trap`,q:`Accounts A1 and A2 already exist, with no :SENT edge between them, and no uniqueness constraint exists. What happens if you run MERGE (a:Account {id: 'A1'})-[:SENT]->(b:Account {id: 'A2'})?`,
 opts:["Neo4j creates two new duplicate Account nodes along with the new :SENT edge","Neo4j matches the existing A1 and A2 nodes and creates only the missing :SENT edge","Neo4j raises a PatternNotFound error because partial matches are forbidden in MERGE","Neo4j silently skips the write and returns zero rows because the edge does not exist"],ans:0,
 exp:`MERGE matches or creates the entire pattern as a single unit. Because the full (a)-[:SENT]->(b) pattern does not exist yet, Neo4j creates brand-new a and b nodes plus the edge. Always MERGE nodes separately before MERGEing the relationship.`},

{id:'neo4j-q-04',short:`ON CREATE / MATCH`,q:`When using MERGE (a:Account {id: $id}), how do ON CREATE SET and ON MATCH SET behave?`,
 opts:["Both clauses execute together on every call so newly created nodes receive all properties","ON CREATE SET runs only on the first call, while ON MATCH SET runs on every call including creation","ON CREATE SET runs only if the node was inserted; ON MATCH SET runs only if it already existed","ON MATCH SET runs before the index lookup to normalize the key, while ON CREATE SET runs after commit"],ans:2,
 exp:`ON CREATE SET and ON MATCH SET are mutually exclusive branches: ON CREATE SET runs exclusively when MERGE inserts the pattern, and ON MATCH SET runs exclusively when MERGE matches an existing pattern.`},

{id:'neo4j-q-05',short:`OPTIONAL MATCH`,q:`A query runs MATCH (a:Account) OPTIONAL MATCH (a)-[:USED_DEVICE]->(d:Device) WHERE d.flagged = true RETURN a.id, d.id. Why are accounts without any device still returned?`,
 opts:["Because MATCH automatically converts every subsequent WHERE clause into a nullable predicate","Because Neo4j ignores WHERE predicates whenever a property evaluates to null on any node","Because WHERE immediately follows OPTIONAL MATCH, scoping the filter inside the optional match","Because RETURN always emits at least one null placeholder row per Account label in the database"],ans:2,
 exp:`A WHERE clause directly attached to OPTIONAL MATCH filters only the optional pattern, preserving left-hand Account rows with d = null. Moving WHERE d.flagged = true after a WITH clause would drop the null rows and turn it into an inner join.`},

{id:'neo4j-q-06',short:`Variable-length`,q:`Within a single MATCH clause like MATCH p = (a)-[:TRANSFERRED*1..4]->(b), which path uniqueness guarantee does Cypher enforce by default?`,
 opts:["Relationship uniqueness: the same relationship cannot be traversed twice in one matched path","Node uniqueness: no node may ever appear twice, so cycles like A->B->C->A are impossible","Global uniqueness: once a relationship matches one row, no other row in the result may use it","No uniqueness: Cypher will loop around the same relationship infinitely until heap runs out"],ans:0,
 exp:`Cypher's default match mode enforces relationship isomorphism (uniqueness) per MATCH pattern: an edge cannot be reused in the same path, while nodes can be revisited (allowing cycle detection like A->B->C->A).`},

{id:'neo4j-q-07',short:`WITH scoping`,q:`What happens to a variable bound before a WITH clause if you do not list it in WITH?`,
 opts:["It remains accessible in later clauses as long as it is referenced by its original node label","It is automatically aggregated into a list using collect() so no upstream context is ever lost","It stays pinned in JVM heap until the final RETURN clause converts it into a null column","It goes out of scope and cannot be referenced by subsequent clauses in the same query"],ans:3,
 exp:`WITH acts as an explicit scope boundary: only variables projected in WITH remain in scope for the next stage of the query pipeline.`},

{id:'neo4j-q-08',short:`Implicit grouping`,q:`In RETURN a.country, count(t) AS txCount, sum(t.amount) AS volume, how does Cypher determine the grouping key?`,
 opts:["You must append GROUP BY a.country or Cypher raises a syntax error during query planning","Every non-aggregated expression in RETURN implicitly forms the grouping key","Cypher groups automatically by the internal elementId of the first node listed in MATCH","Cypher groups by all properties on node a, even those not mentioned in the RETURN clause"],ans:1,
 exp:`Cypher has no GROUP BY clause. Any non-aggregated projection expression in WITH or RETURN automatically forms the grouping key for all aggregation functions in that clause.`},

{id:'neo4j-q-09',short:`UNWIND batching`,q:`Why is UNWIND $rows AS row preferred over sending 10,000 individual CREATE/MERGE queries in a client loop?`,
 opts:["One parameterized batch amortizes Bolt round trips, plan lookups and Raft commits","UNWIND bypasses ACID transactions and writes directly to store files without Raft consensus","UNWIND automatically disables all uniqueness constraints so inserts never check indexes","A client loop cannot pass parameters in Bolt, whereas UNWIND supports dictionary parameters"],ans:0,
 exp:`Batching ~500–5,000 rows via UNWIND $rows eliminates thousands of network round trips and Raft commit cycles while keeping full ACID guarantees and query plan reuse.`},

{id:'neo4j-q-10',short:`UNIQUENESS lock`,q:`Why do concurrent workers running MERGE (u:User {email: $email}) still need a UNIQUENESS constraint on User(email)?`,
 opts:["Without a constraint, Cypher disables the MERGE keyword and throws a runtime permission error","Without a constraint, MERGE cannot execute ON CREATE SET or ON MATCH SET sub-clauses","A UNIQUENESS constraint takes an index-entry lock during MERGE to block concurrent duplicates","A UNIQUENESS constraint forces all Bolt sessions to run single-threaded across the entire database"],ans:2,
 exp:`Without a uniqueness constraint, two concurrent transactions can both check for email='x', both see nothing, and both insert a node. A UNIQUENESS constraint acquires an index-entry lock on the key during MERGE, preventing duplicates.`},

{id:'neo4j-q-11',short:`TEXT vs RANGE`,q:`A query filters WHERE a.email CONTAINS '@example.com'. An existing RANGE index on Account(email) is ignored. What should you create?`,
 opts:["A COMPOSITE RANGE index on Account(email, id) so the B-tree covers mid-string matches","A TEXT index on Account(email), which specifically accelerates CONTAINS and ENDS WITH","A UNIQUENESS constraint on Account(email), because constraints scan substrings automatically","A VECTOR index on Account(email), because string substrings require cosine similarity"],ans:1,
 exp:`RANGE indexes support equality, range comparisons, and STARTS WITH prefixes, but cannot seek arbitrary substrings. TEXT indexes are designed specifically for CONTAINS and ENDS WITH string predicates.`},

{id:'neo4j-q-12',short:`NODE KEY`,q:`In Neo4j Enterprise Edition, how does a NODE KEY constraint on (a:Account) REQUIRE (a.tenantId, a.accountId) differ from a composite UNIQUENESS constraint?`,
 opts:["A NODE KEY constraint drops the backing index to save disk space during high-volume bulk loads","A NODE KEY constraint only applies to relationships, whereas UNIQUENESS only applies to nodes","A NODE KEY constraint allows null values in either property as long as the pair is unique","A NODE KEY constraint enforces both composite uniqueness AND that neither property may be null"],ans:3,
 exp:`A NODE KEY constraint combines composite uniqueness with property existence: every :Account node must have non-null tenantId and accountId properties, and the pair must be unique.`},

{id:'neo4j-q-13',short:`EXPLAIN vs PROFILE`,q:`What is the key operational difference between prefixing a write query with EXPLAIN versus PROFILE?`,
 opts:["EXPLAIN runs the query in a rolled-back sandbox, while PROFILE commits it to a follower node","PROFILE only shows estimated cardinalities, while EXPLAIN executes the query and counts db hits","EXPLAIN plans without running the query; PROFILE executes it and commits writes","Neither EXPLAIN nor PROFILE ever executes write clauses, so both are completely safe on DELETE queries"],ans:2,
 exp:`EXPLAIN plans without executing anything. PROFILE actually executes the query—including CREATE, SET, and DELETE mutations!—in order to measure actual rows and db hits.`},

{id:'neo4j-q-14',short:`Eager operator`,q:`Why does the Eager operator in a PROFILE plan become dangerous during large CSV or UNWIND data migrations?`,
 opts:["It switches the query from index-free adjacency to a slow disk-only relational join table","It buffers every incoming row in JVM heap before starting the next stage, risking OOM","It disables uniqueness constraints on the target label until the transaction commits","It forces the cluster leader to replicate every single row in a separate Raft round trip"],ans:1,
 exp:`An Eager operator materializes its entire input stream in memory before passing rows downstream to guarantee read/write isolation. On hundreds of thousands of rows, that buffering can exhaust JVM heap.`},

{id:'neo4j-q-15',short:`Supernode fix`,q:`A :Country {code: 'US'} node has 12 million incoming :LIVES_IN edges, causing any 2-hop query touching it to time out. What is the best modeling fix?`,
 opts:["Store country as an indexed property on :Account instead of using a 12M-edge hub","Add a second label :SuperCountry to the node so the Cypher planner skips half its edges","Increase the Bolt connection pool size so more threads can traverse the hub simultaneously","Duplicate the :Country node twice and randomly split the 12 million edges into 6M each"],ans:0,
 exp:`Low-cardinality categorical facets like country rarely represent meaningful 2-hop graph connections. Storing country as an indexed property eliminates the supernode entirely while keeping fast filtered lookups.`},

{id:'neo4j-q-16',short:`Driver routing`,q:`When connecting an application to a 3-node Neo4j cluster, why should you use neo4j:// instead of bolt://?`,
 opts:["neo4j:// uses the routing table to send writes to the leader and reads to followers","bolt:// only supports Cypher 3 syntax and cannot run modern VECTOR or TEXT index queries","neo4j:// opens a brand-new TCP connection per query so stale sessions are never reused","bolt:// bypasses authentication and is restricted strictly to local cypher-shell terminals"],ans:0,
 exp:`bolt:// is a direct single-server connection that breaks if that node steps down from leader. neo4j:// enables client-side routing so execute_write hits the leader and execute_read spreads across followers.`},

{id:'neo4j-q-17',short:`Causal bookmarks`,q:`In a clustered Neo4j deployment, what problem do causal bookmarks (BookmarkManager) solve?`,
 opts:["They pin every application read permanently to the cluster leader so followers stay idle","They compress large graph results over the Bolt protocol to reduce network egress","They record query plan hashes so followers never need to compile parameterized Cypher","They guarantee read-your-writes by making followers wait for a prior write commit"],ans:3,
 exp:`Because Raft followers apply committed transactions asynchronously, a read immediately after a write can hit a lagging follower. Bookmarks carry the write's transaction watermark so the follower waits briefly to catch up.`},

{id:'neo4j-q-18',short:`Plan caching`,q:`A Java service interpolates account IDs directly into Cypher strings ("...{id: '" + id + "'}"). Besides Cypher injection, what performance failure does this cause?`,
 opts:["Neo4j disables all RANGE indexes whenever a query contains literal string constants","Every distinct ID string misses the query plan cache and forces full query recompilation","The Bolt driver converts concatenated queries into auto-commit write transactions on the leader","The page cache evicts all node records each time a literal string changes length"],ans:1,
 exp:`Neo4j caches compiled query plans keyed by exact Cypher text. Literal values inside the query string create a unique key per ID, thrashing the plan cache and burning CPU on constant replanning.`},

{id:'neo4j-q-19',short:`GraphRAG`,q:`How does a Neo4j GraphRAG query typically combine a VECTOR index with Cypher graph traversal?`,
 opts:["It converts every graph relationship into a 1536-dim float vector and drops all labels","It scans the entire graph first and computes cosine similarity in Python after exporting JSON","It uses db.index.vector.queryNodes to find top-k seed nodes, then traverses multi-hop edges","It replaces MATCH clauses entirely because vector indexes already store upstream lineage paths"],ans:2,
 exp:`In GraphRAG, db.index.vector.queryNodes retrieves semantically relevant seed nodes from unstructured text embeddings, and Cypher immediately expands exact multi-hop relationships around those seeds for grounded LLM context.`},

{id:'neo4j-q-20',short:`Bulk deletes`,q:`A retention job deletes 1.2 million old :Event nodes with MATCH (e:Event) WHERE e.old = true DETACH DELETE e and crashes with MemoryPoolOutOfMemoryError. What is the standard fix?`,
 opts:["Wrap the deletion in CALL (e) { DETACH DELETE e } IN TRANSACTIONS OF 5000 ROWS","Replace DETACH DELETE with DELETE e so Neo4j skips loading adjacent relationships into heap","Add ORDER BY e.createdAt DESC before DETACH DELETE so old pages flush to disk first","Increase db.memory.transaction.total.max to 100% of host RAM and disable page cache"],ans:0,
 exp:`Unbounded deletes hold every deleted node, relationship, and lock in JVM heap until commit. Subquery batching with CALL ... IN TRANSACTIONS commits small chunks (e.g., 5,000 rows), keeping heap flat.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'neo4j-d-01',title:`Duplicate Account nodes multiplying on every transfer`,
 symptom:`MATCH (a:Account {id: 'A-1042'}) RETURN count(a) -> 47
Every transfer involving A-1042 created another copy of Account A-1042.
SHOW CONSTRAINTS shows no uniqueness constraint on Account.id.`,
 file:`ingest_transfer.cypher`,lang:`java`,code:`// look here: merging both nodes and relationship as one atomic pattern
MERGE (src:Account {id: $srcId})-[t:TRANSFERRED {txId: $txId}]->(dst:Account {id: $dstId})
SET t.amount = $amount;`,
 opts:["SET t.amount triggers a second write that clones both endpoint nodes automatically","The txId property cannot live on a relationship and must be moved to an Account node","Single-pattern MERGE duplicates nodes when the edge is missing; MERGE nodes separately","Cypher parameters ($srcId) are not compared for equality during MERGE unless wrapped in toString()"],ans:2,
 exp:`MERGE evaluates the entire pattern atomically: if the :TRANSFERRED edge doesn't exist yet, it creates brand-new src and dst nodes too. MERGE each node separately on a constrained key, then MERGE the relationship.`},

{id:'neo4j-d-02',title:`Simple fraud lookup pegged CPU at 100% for 40 seconds`,
 symptom:`PROFILE shows:
  Expand(Into)     | Rows: 14     | DB Hits: 640,000
  CartesianProduct | Rows: 640000 | DB Hits: 0
Only 14 accounts actually share a flagged device.`,
 file:`risk_check.cypher`,lang:`java`,code:`// look here: two disconnected patterns separated by a comma before linking them
MATCH (a:Account {riskTier: 'HIGH'}), (d:Device {flagged: true})
MATCH (a)-[:USED_DEVICE]->(d)
RETURN a.id, d.id;`,
 opts:["Disconnected MATCH patterns caused a CartesianProduct of all pairs before checking edges","Using RETURN without LIMIT 100 forces Neo4j to scan every relationship in the entire database","The :USED_DEVICE relationship is missing a direction arrow, which always triggers CartesianProduct","Filtering on a boolean property (d.flagged = true) disables index-free adjacency across all nodes"],ans:0,
 exp:`Listing two unconnected patterns in the first MATCH forces Neo4j to cross-join 3,200 high-risk accounts x 200 flagged devices (640,000 pairs). Combine them into one connected pattern anchored at the selective indexed side.`},

{id:'neo4j-d-03',title:`Nightly GDPR purge crashed with MemoryPoolOutOfMemoryError`,
 symptom:`Neo.TransientError.General.MemoryPoolOutOfMemoryError:
The allocation of an extra 16.0 MiB would use more than the limit 4.0 GiB.
Query rolled back after 4 minutes; 0 of 900,000 expired events deleted.`,
 file:`purge_events.cypher`,lang:`java`,code:`// look here: deleting 900k nodes inside a single uncommitted transaction
MATCH (e:AuditEvent)
WHERE e.ts < $cutoff
DETACH DELETE e;`,
 opts:["DETACH DELETE leaks off-heap page cache pointers whenever more than 100,000 edges exist","The $cutoff parameter was passed as a string instead of datetime, locking the entire label","The graph database needs an Eager operator before DELETE so rows flush to disk early","All 900K deletions buffer in JVM heap in one transaction; batch with CALL IN TRANSACTIONS"],ans:3,
 exp:`A single transaction holds all modified nodes, relationships, and lock metadata in JVM heap until commit. Wrap the delete in CALL (e) { DETACH DELETE e } IN TRANSACTIONS OF 5000 ROWS as an auto-commit query.`},

{id:'neo4j-d-04',title:`Accounts without devices vanished from the compliance report`,
 symptom:`Expected: all 500 high-risk accounts (with deviceId = null if none flagged).
Actual: only 31 rows returned—every account without a flagged device disappeared.`,
 file:`compliance_report.cypher`,lang:`java`,code:`MATCH (a:Account {riskTier: 'HIGH'})
OPTIONAL MATCH (a)-[:USED_DEVICE]->(d:Device)
WITH a, d
WHERE d.flagged = true    // look here: filtering optional variable after WITH
RETURN a.id, d.id AS flaggedDevice;`,
 opts:["OPTIONAL MATCH only preserves rows when a RETURN clause contains an aggregation function","Filtering d.flagged after WITH drops nulls, turning OPTIONAL MATCH into an inner join","Account nodes with riskTier = 'HIGH' cannot have outgoing :USED_DEVICE relationships","Passing d through WITH converts null values into empty maps that fail equality checks"],ans:1,
 exp:`When no device matches, d is null, so WHERE d.flagged = true after WITH evaluates to null (falsy) and discards the account row. Attach WHERE d.flagged = true directly to the OPTIONAL MATCH clause.`},

{id:'neo4j-d-05',title:`Email domain search scans 12M nodes despite an existing index`,
 symptom:`SHOW INDEXES -> account_email_range (RANGE, ONLINE) on Account(email)
PROFILE -> NodeByLabelScan(a:Account) | Rows: 12,000,000 | DB Hits: 24,000,000
Latency: 8.4 seconds per analyst search.`,
 file:`email_search.cypher`,lang:`java`,code:`// look here: CONTAINS predicate against a RANGE index
MATCH (a:Account)
WHERE a.email CONTAINS '@temp-mail.org'
RETURN a.id, a.email LIMIT 50;`,
 opts:["RANGE indexes cannot seek CONTAINS substrings; add a TEXT index on Account(email)","RANGE indexes only activate when the query removes LIMIT and returns every matching row","Cypher refuses to use any index on string properties that contain an @ punctuation character","The Account label exceeds 10 million nodes, which automatically disables all RANGE indexes"],ans:0,
 exp:`B-tree RANGE indexes accelerate exact matches, ranges, and STARTS WITH prefixes, not arbitrary substrings. Adding CREATE TEXT INDEX FOR (a:Account) ON (a.email) lets Neo4j seek CONTAINS predicates directly.`},

{id:'neo4j-d-06',title:`Blocked accounts occasionally slipped through payout checks`,
 symptom:`3-node Neo4j cluster (1 leader, 2 followers).
T+0 ms: Fraud API sets a.riskTier = 'BLOCKED' via execute_write().
T+4 ms: Payout API calls execute_read() -> sees a.riskTier = 'LOW' (8% of the time).`,
 file:`payout_check.py`,lang:`py`,code:`with driver.session(database="fraud") as s1:
    s1.execute_write(flag_account, aid=aid)
# look here: new read session carries no bookmark from the write session
with driver.session(database="fraud") as s2:
    tier = s2.execute_read(get_risk_tier, aid=aid)`,
 opts:["execute_write commits asynchronously without waiting for Raft quorum on the leader node","The Python driver caches query results in memory for 5 seconds unless cache=False is set","Follower read ran before Raft applied the write; share a BookmarkManager across sessions","Neo4j read followers only synchronize SET property updates during scheduled checkpoints"],ans:2,
 exp:`execute_read routes to a follower that may lag behind the leader by a few milliseconds. Sharing a BookmarkManager passes the write's causal bookmark so the follower waits for that transaction before reading.`},

{id:'neo4j-d-07',title:`Concurrent webhook workers created duplicate User nodes`,
 symptom:`16 Kafka consumers run the exact same single-node MERGE simultaneously.
After a burst of retries: MATCH (u:User {email: 'sam@acme.io'}) RETURN count(u) -> 3.
SHOW INDEXES shows a plain RANGE index on User(email), no constraints.`,
 file:`upsert_user.cypher`,lang:`java`,code:`// look here: backed only by a plain RANGE index, not a UNIQUENESS constraint
MERGE (u:User {email: $email})
  ON CREATE SET u.createdAt = datetime()
RETURN u.email;`,
 opts:["MERGE only checks uniqueness inside single-threaded cypher-shell scripts, never over Bolt","A plain RANGE index takes no MERGE locks; add a UNIQUENESS constraint on User(email)","ON CREATE SET releases the node lock before checking whether the email already exists","Kafka workers must use CREATE instead of MERGE whenever concurrency exceeds 4 threads"],ans:1,
 exp:`Without a UNIQUENESS (or NODE KEY) constraint, concurrent MERGE transactions do not acquire an exclusive index-entry lock on the key, so two threads can both see "not found" and both insert a node.`},

{id:'neo4j-d-08',title:`2-hop peer query stalls for 15 seconds on one specific customer`,
 symptom:`Normal accounts: 5 ms (140 db hits).
Account A-77: 15,200 ms (6,400,000 db hits).
A-77 paid :Merchant {id: 'GLOBAL_PAY_HUB'} which has 3.2M incoming :PAID edges.`,
 file:`peer_network.cypher`,lang:`java`,code:`// look here: undirected 2-hop traversal walks straight through a 3.2M-edge hub
MATCH (a:Account {id: $id})-[:PAID*1..2]-(peer:Account)
WHERE peer <> a
RETURN DISTINCT peer.id LIMIT 50;`,
 opts:["DISTINCT forces Neo4j to sort every node in the entire graph before returning 50 rows","The Account.id index was corrupted for A-77, forcing a full scan of all Account nodes","Variable-length paths like *1..2 cannot use index-free adjacency and fall back to disk scans","Crossing a 3.2M-edge supernode explodes degree; exclude hubs or bucket by day"],ans:3,
 exp:`Index-free adjacency is O(local degree), so crossing a supernode with 3.2M edges expands millions of unrelated peers. Exclude aggregator hubs from shared-peer hops or model dense merchants with intermediate time-bucket nodes.`},

{id:'neo4j-d-09',title:`API service hits connection timeouts and port exhaustion under load`,
 symptom:`500 req/s on FastAPI -> p99 latency climbs from 12 ms to 1,900 ms.
OS logs: "Too many open files" / ephemeral port exhaustion to :7687.
Neo4j logs show thousands of short-lived Bolt handshakes per second.`,
 file:`api_handler.py`,lang:`py`,code:`@app.get("/accounts/{aid}/risk")
def get_risk(aid: str):
    # look here: creating a brand-new Driver on every single HTTP request
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        with driver.session() as s:
            return s.execute_read(fetch_risk, aid=aid)`,
 opts:["Creating a driver per request loses pooling and repeats handshakes; share one driver","execute_read opens a separate TCP socket for every hop traversed in the Cypher query","FastAPI requires bolt:// instead of neo4j:// because neo4j:// never closes idle sockets","Sessions cannot be closed automatically by Python's with block and must be killed manually"],ans:0,
 exp:`GraphDatabase.driver manages the connection pool and cluster routing table and is designed to be created once at application startup. Opening a driver per request destroys pooling and exhausts sockets.`},

{id:'neo4j-d-10',title:`Cluster CPU spikes to 95% on trivial single-node lookups`,
 symptom:`Metrics: query_plan_cache_misses = 4,200/sec, compilation_time = 82% of CPU.
Queries are simple 1-node lookups by unique Account.id.
Security audit also flagged a Cypher injection finding on the same endpoint.`,
 file:`lookup.py`,lang:`py`,code:`def get_account(tx, account_id: str):
    # look here: interpolating values directly into Cypher text
    query = f"MATCH (a:Account {{id: '{account_id}'}}) RETURN a.riskTier"
    return tx.run(query).single()`,
 opts:["Returning a single property (a.riskTier) forces Neo4j to recompile the plan on every lookup","String interpolation thrashes the plan cache and enables injection; pass $id instead","The Account.id uniqueness index cannot match single-quoted strings in Cypher 5","tx.run().single() fetches all matching records into JVM heap before filtering by account_id"],ans:1,
 exp:`Concatenating values into the query string gives every account_id a distinct Cypher text, causing continuous plan-cache misses and recompilation while exposing the query to Cypher injection. Pass $id as a parameter.`}
];
