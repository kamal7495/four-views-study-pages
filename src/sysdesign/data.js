/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'framework',short:'The method',title:`How to approach any design`,
 body:[
  `A system design discussion is judged on the path more than the final picture. Use the same steps every time: clarify [[functional requirements]] (what it does) and [[non-functional requirements]] (scale, latency, availability, consistency, cost, compliance); estimate the load; define the API; sketch the data model; draw the high-level design; then go deep on the two or three parts that are hardest, and state the trade-offs you made.`,
  `Ask before you draw. "Must a margin call never be sent twice?" and "Is a 15-minute exposure delay acceptable?" change the design far more than the choice of database. Write the answers down as targets, such as an [[SLO]]: 99.9% of margin-call API requests under 300 ms.`],
 analogy:`It is the same discipline as a good pull request: state the problem and the acceptance criteria first, then the design, then the risks. Reviewers trust a design whose trade-offs are written down.`,
 codes:[{file:'The seven steps, with time boxes for a 45-minute interview',lang:'log',code:`1. Requirements: functional + non-functional        5 min
2. Estimates: requests/s, storage, bandwidth          5 min
3. API: the 3-5 calls that matter                     5 min
4. Data model: entities, keys, access patterns        5 min
5. High-level design: boxes and arrows                10 min
6. Deep dives: the 2-3 hardest parts                  10 min
7. Trade-offs, failure modes, what you would do next  5 min`}],
 say:`I start with requirements and numbers, design the API and data model, then go deep on the hardest parts and say what I traded away.`},

{id:'estimates',short:'Estimates',title:`Back-of-envelope estimates`,
 body:[
  `Estimates decide whether one database is enough or you need partitioning, whether a cache is optional or essential. Round hard and use powers of ten: one day is about 10^5 seconds (86,400), a million requests a day is about 12 per second on average, and peak is often 2 to 10 times the average.`,
  `Learn rough latencies (orders of magnitude, they vary by hardware): a main-memory read is about 100 ns, a Redis call in the same data centre about 0.2 to 1 ms, an SSD random read about 0.1 ms, a simple indexed database query a few milliseconds, a cross-region round trip 50 to 150 ms. Network calls dominate; count them.`,
  `Availability multiplies. A target such as 99.9% allows about 8 h 46 m of downtime a year (43.8 minutes a month); 99.99% allows about 53 minutes a year (4.4 minutes a month). Components that must all work multiply: two 99.9% components in sequence give 99.8% (0.999 x 0.999 = 0.998001), and a request that crosses three of them gives about 99.7%. Redundant components in parallel improve it: two 99.9% copies give 99.9999% (1 - 0.001 x 0.001), but only if their failures are independent, which a shared database, network or deployment is not. The figures are arithmetic, not measurements.`],
 analogy:`An estimate is a unit test for the architecture: if the numbers do not fit on one machine, the design must say how they are split, before anyone writes code.`,
 codes:[{file:'Margin-call service: the numbers',lang:'log',code:`Agreements (CSAs)             20,000
Exposure runs                  every 15 min, 08:00-18:00  -> 40 runs/day
Price updates (peak)           20,000 instruments x 1/s   -> 20,000 msg/s
Margin calls issued            ~5,000/day, half at 09:00  -> peak ~10/s writes
Dashboard and API reads        ~200 req/s at peak
Storage, margin calls          5,000/day x 2 KB x 365     -> ~3.7 GB/year
Storage, audit events          ~50 events per call        -> ~180 GB/year`}],
 say:`I convert per-day numbers to per-second, add a peak factor, and size storage per year, so the design is driven by numbers, not by fashion.`},

{id:'scaling',short:'Scaling out',title:`Scaling out: stateless services and load balancing`,
 body:[
  `[[Vertical scaling]] buys a bigger machine; it is simple and has a ceiling. [[Horizontal scaling]] adds machines; it needs services to be [[stateless]], with session data, caches and files kept in shared stores so any instance can serve any request.`,
  `A [[load balancer]] spreads traffic. Layer 4 balancers route TCP connections; layer 7 balancers understand HTTP and can route by path, terminate TLS and retry. Common algorithms are round robin, least connections and consistent hashing (when the same key should reach the same instance). Health checks remove failed instances; autoscaling adds instances on CPU, latency or queue depth. Three pieces sit around it. [[DNS]] maps names to addresses and is cached by clients and resolvers for the record's TTL, so a long TTL slows a failover and a short one adds lookups. A [[reverse proxy]] fronts one or several servers to terminate TLS, cache, compress and hide the backends; a load balancer is the case of a reverse proxy that spreads load over many servers. With many instances that start and stop, [[service discovery]] (a registry such as Consul or the platform's own DNS) tells callers where healthy instances are. Between services, REST over HTTP suits public, cacheable resource APIs, while RPC (for example gRPC) suits internal, performance-sensitive calls that expose actions; underneath, TCP gives reliable ordered delivery at the cost of overhead and UDP gives lower latency with no delivery guarantee, which suits live audio and video.`],
 analogy:`A stateless service is a pure function behind a load balancer: any copy gives the same answer, so copies can be added and removed freely.`,
 codes:[{file:'What makes a service hard to scale out',lang:'log',code:`In-memory sessions           -> move to Redis or signed tokens
Local file uploads           -> object storage (S3)
Scheduled jobs on every node -> leader election or a single scheduler
In-process cache             -> fine for reference data, shared cache for the rest
Sticky connections (WebSocket) -> a connection registry so others can reach the user`}],
 say:`I keep services stateless so I can scale them horizontally behind a layer 7 load balancer with health checks and autoscaling.`},

{id:'caching',short:'Caching',title:`Caching, invalidation and stampedes`,
 body:[
  `[[Cache-aside]] is the common pattern: read the cache, on a miss read the database and store the result with a TTL. [[Write-through]] updates the cache on every write; [[write-behind]] writes to the cache and flushes to the database later (faster, but data can be lost). Refresh-ahead reloads a hot entry shortly before its TTL ends so readers never wait for a rebuild; it only pays off when you can predict which keys will be read again. A CDN is a cache for static and public content near the user.`,
  `Caching is easy; invalidation is hard. Prefer short TTLs plus deleting the key after a write (not updating it, which races with concurrent readers). Watch for a [[cache stampede]]: when a hot key expires, every concurrent request misses and hits the database at once. Fix it with a rebuild lock (one request rebuilds, others wait briefly), request coalescing, or refreshing popular keys before they expire.`],
 analogy:`A cache is memoisation across processes. The hard parts are the same as for memoisation: deciding when a remembered answer is no longer true, and not computing the same answer two hundred times at once.`,
 codes:[{file:'Lab result: 200 concurrent requests on an expired hot key',lang:'log',code:`plain cache-aside    concurrent requests=200  db queries=200  time=2050 ms
with a rebuild lock  concurrent requests=200  db queries=1    time=240 ms`}],
 say:`I use cache-aside with TTLs, delete keys on write, and protect hot keys from stampedes with a rebuild lock or early refresh.`},

{id:'databases',short:'Databases',title:`Choosing and using databases`,
 body:[
  `Start from the [[access patterns]], not the product. Relational databases (Postgres, Oracle) give transactions, constraints and flexible queries, and are the default for money. Key-value stores (DynamoDB, Redis) give predictable fast lookups by key. Document stores suit self-contained records; wide-column stores (Cassandra) suit huge write volumes with known queries; search engines (OpenSearch) suit text search; time-series stores suit metrics.`,
  `An [[index]] trades write cost and space for read speed. B-tree indexes (most relational databases) are good for reads and ranges; LSM trees (Cassandra, RocksDB) are good for heavy writes. Know your [[isolation level]]: Read Committed is the Postgres default, and some anomalies (lost updates, write skew) need Repeatable Read, Serializable or explicit locking.`],
 analogy:`Choosing a database is choosing a data structure for the whole company: pick the one whose fast operations are the ones you call most.`,
 codes:[{file:'A lost update and two fixes',lang:'sql',code:`-- Two requests read balance 100 and both write 100 - 30 = 70: one deduction is lost.
-- Fix 1: let the database do the arithmetic atomically
UPDATE collateral_balances SET balance = balance - 30 WHERE counterparty = 'CP-7';
-- Fix 2: optimistic locking with a version column
UPDATE accounts SET balance = 70, version = 8 WHERE id = 42 AND version = 7;  -- 0 rows -> retry`}],
 say:`I choose storage by access pattern, keep money in a relational database with constraints, and I know which anomalies my isolation level allows.`},

{id:'replication',short:'Replication',title:`Replication and read replicas`,
 body:[
  `[[Leader-follower]] replication sends all writes to one leader that streams changes to followers; reads can go to followers. Replication is usually asynchronous, so followers lag: a user who writes and then reads from a follower may not see their own write. Route a user's reads to the leader for a short time after they write ([[read-your-writes]]), or read critical data from the leader.`,
  `[[Leaderless]] systems (Cassandra, DynamoDB-style) write to N replicas and wait for W acknowledgements, and read from R replicas. If R + W > N, every read overlaps the latest write. [[Multi-leader]] setups accept writes in several regions and must resolve conflicts.`],
 analogy:`An async read replica is an eventually consistent cache of the leader with a lag you do not control: fine for reports, risky for "show me the call I just created".`,
 codes:[{file:'Quorum arithmetic',lang:'log',code:`N = 3 replicas
W = 2, R = 2  -> R + W = 4 > 3 : reads see the latest write; tolerates 1 replica down
W = 1, R = 1  -> R + W = 2 <= 3: fast, but a read can miss the latest write
W = 3, R = 1  -> strongly consistent reads, but any replica down blocks writes`}],
 say:`Async replicas lag, so I send read-your-writes traffic to the leader and use replicas for reporting; in quorum systems I keep R plus W above N.`},

{id:'partitioning',short:'Partitioning',title:`Partitioning, hot keys and rebalancing`,
 body:[
  `When data or traffic outgrows one node, split it by a [[partition key]]. [[Hash partitioning]] spreads keys evenly but loses range queries; [[range partitioning]] keeps ranges together but can create hot spots (all today's writes on one partition). [[Consistent hashing]] lets nodes join and leave while moving only a small share of the keys.`,
  `The key decides everything. A key with skew, such as one counterparty producing 70% of the traffic, makes one partition hot however many you add. Options: split the hot key with a salt suffix (losing per-key ordering), use a finer key such as the trade id, or give the big tenant its own partition. Hashing a handful of salted keys is still lumpy, as the lab shows.`],
 analogy:`A partition key is a hash-map key at data-centre scale: a bad hash function gives a few overloaded buckets, and no amount of extra buckets fixes a skewed key.`,
 codes:[{file:'Lab result: 12,000 messages, one counterparty is 70% of them, 6 partitions',lang:'log',code:`exposures-by-cp      messages per partition: [561, 8989, 611, 608, 575, 656]
exposures-salted-6   messages per partition: [3373, 3421, 3375, 561, 638, 632]
exposures-salted-24  messages per partition: [3397, 1999, 1991, 1281, 1291, 2041]`}],
 say:`I pick partition keys for even load and the queries I need, watch for skewed keys, and split hot keys knowing it costs per-key ordering.`},

{id:'consistency',short:'Consistency',title:`Consistency models, CAP and PACELC`,
 body:[
  `[[Linearizability]] (strong consistency) means every read sees the latest completed write, as if there were one copy. [[Eventual consistency]] means replicas converge if writes stop. In between are useful guarantees such as read-your-writes and monotonic reads.`,
  `[[CAP]]: during a network partition a replicated system must choose between consistency (refuse some requests) and availability (answer, possibly with stale data). [[PACELC]] adds the everyday case: else, when there is no partition, you trade latency against consistency. Consensus protocols such as [[Raft]] (etcd, Kafka's KRaft, CockroachDB) give strong consistency with a majority of nodes, at the cost of extra round trips.`],
 analogy:`Strong consistency is a lock around shared state; eventual consistency is a message queue with no ordering promise. The first is simpler to reason about, the second scales and stays up.`,
 codes:[{file:'Choosing per feature, not per system',lang:'log',code:`Collateral balance, margin call status   -> strong (one leader, transactions)
Exposure dashboard                       -> eventual, seconds of lag are fine
Price cache                              -> eventual, with a timestamp shown
Idempotency keys                         -> strong (unique constraint)`}],
 say:`I choose consistency per feature: strong for money and state transitions, eventual for views and analytics, and I can explain the CAP and PACELC trade-off.`},

{id:'messaging',short:'Queues and streams',title:`Queues, logs and Kafka`,
 body:[
  `Asynchronous messaging decouples producers from consumers, absorbs bursts and lets work be retried. A [[queue]] (SQS, RabbitMQ) hands each message to one consumer and deletes it. A [[log]] (Kafka, Redpanda) appends messages to partitions and keeps them; consumers track their own offsets, so several groups can read the same stream and replay it.`,
  `Kafka guarantees order only within a partition, so key messages by the entity whose order matters (the counterparty or the agreement). Within a consumer group, each partition is read by one consumer, so partitions cap parallelism. Delivery is at-least-once in practice: a consumer can crash after processing and before committing its offset, and the message comes again. Use a [[dead-letter queue]] for messages that keep failing, and alert on [[consumer lag]].`],
 analogy:`A Kafka topic is an append-only commit log with readers that each keep their own cursor, like several services tailing the same file at their own pace.`,
 codes:[{file:'Kafka producer settings that matter for money',lang:'props',code:`acks=all                      # leader waits for in-sync replicas
enable.idempotence=true       # no duplicates from producer retries
max.in.flight.requests.per.connection=5   # ordering kept with idempotence on`}],
 say:`I use a log like Kafka when several consumers need the same events, key by the entity whose order matters, and design consumers for at-least-once delivery.`},

{id:'idempotency',short:'Idempotency',title:`Idempotency and the transactional outbox`,
 body:[
  `Networks lose responses, so clients retry, and a retried "create margin call" must not create two. Make writes [[idempotent]]: the client sends an [[Idempotency-Key]], the server stores it with a unique constraint, and a repeat returns the original result. Exactly-once delivery is not available across a network; exactly-once [[effect]] is: at-least-once delivery plus deduplication.`,
  `Writing to the database and then publishing to Kafka is a [[dual write]]: a crash between the two loses or duplicates the event. The [[transactional outbox]] writes the business row and an outbox row in one local transaction; a relay publishes outbox rows afterwards. The relay can still publish twice, so the consumer keeps a table of processed message ids and applies each message once, in the same transaction as its effect.`],
 analogy:`An idempotency key is a primary key for an intention. The outbox is a write-ahead log for events: commit locally first, then ship.`,
 codes:[
  {file:'Idempotent insert (Postgres)',lang:'sql',code:`INSERT INTO margin_calls (idempotency_key, counterparty, amount)
VALUES (?, ?, ?)
ON CONFLICT (idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
RETURNING id;      -- a retry returns the same id instead of creating a second call`},
  {file:'Lab result: the relay crashed after publishing, then published again',lang:'log',code:`relay run 1: published outbox row 2 to margin-calls-2 @ offset 2
relay crashed before marking the row published; restarting
relay run 2: published outbox row 2 to margin-calls-2 @ offset 3
consumer: delivered=2 applied=1  CP-7 balance=2500000.00`}],
 say:`Every write that can be retried takes an idempotency key; events go through a transactional outbox, and consumers dedupe by message id, giving exactly-once effect on at-least-once delivery.`},

{id:'transactions',short:'Distributed transactions',title:`Two-phase commit and sagas`,
 body:[
  `When one business action spans several services or databases, you cannot use one local transaction. [[Two-phase commit]] (2PC) asks every participant to prepare and then commit; it gives atomicity but blocks if the coordinator fails at the wrong moment, and it couples availability of all participants.`,
  `A [[saga]] splits the action into local transactions, each with a [[compensating]] action that undoes it semantically (cancel the call, release the collateral). Sagas can be orchestrated by a coordinator service or choreographed through events. They give availability and loose coupling, but intermediate states are visible, so design them explicitly (a call can be PENDING_COLLATERAL).`],
 analogy:`2PC is a global lock across services; a saga is a series of commits with undo steps, like a database migration that ships with its rollback script.`,
 codes:[{file:'Margin call settlement as an orchestrated saga',lang:'log',code:`1. Margin service: create call (ISSUED)            compensate: cancel call
2. Collateral service: reserve eligible bonds      compensate: release reservation
3. Settlement: instruct custodian                  compensate: send cancel instruction
4. Margin service: mark call SETTLED
A failure at step 3 runs the compensations of steps 2 and 1, in reverse order.`}],
 say:`Across services I prefer sagas with explicit states and compensations over 2PC, and I make every step idempotent so retries are safe.`},

{id:'resilience',short:'Resilience',title:`Timeouts, retries, backpressure and rate limits`,
 body:[
  `Every remote call needs a [[timeout]]. Retry only idempotent operations, with [[exponential backoff and jitter]], and cap the total: retries at several layers multiply (3 layers with 3 retries each can turn one request into 64). A [[circuit breaker]] stops calling a dependency that keeps failing; a [[bulkhead]] limits how much of a resource one caller can use.`,
  `[[Backpressure]] makes a slow component push back instead of queueing without limit. Protect shared pools: holding a database connection while waiting for a remote call starves everyone else, as the lab shows. [[Rate limiting]] (token bucket, sliding window) caps each client, and [[load shedding]] rejects low-priority work first when the system is overloaded.`],
 analogy:`Retries without jitter are a thundering-herd bug; an unbounded queue is a memory leak with a delay. Both are fixed by limits you choose on purpose.`,
 codes:[{file:'Lab result: pool of 5 connections, 50 concurrent requests, 300 ms remote call',lang:'log',code:`hold connection during remote call   pool=5 requests=50  ok=16  timed out=34  time=1306 ms
remote call first, short transaction pool=5 requests=50  ok=50  timed out=0   time=314 ms`}],
 say:`Timeouts everywhere, retries only when idempotent and with jittered backoff, circuit breakers and bulkheads around dependencies, and rate limits at the edge.`},

{id:'security',short:'Auth and security',title:`Authentication, authorization and encryption`,
 body:[
  `[[Authentication]] answers who you are; [[authorization]] answers what you may do. Keep them apart: a valid login says nothing about permission. Web apps use a server-side session (an opaque id in a cookie, the state in a shared store) or a signed token such as a JWT that any service can verify without a lookup. The trade-off is revocation: a session can be deleted at once, a token stays valid until it expires, so keep tokens short-lived and pair them with a refresh token. Passwords are stored only as slow, salted hashes (bcrypt or Argon2), never in plain text or with a fast hash.`,
  `OAuth 2.0 delegates authorization (an app acts on your behalf with a limited scope) and OpenID Connect adds identity on top. Authorize on the server for every request and in every service that owns data, never only in the client or only at the gateway; common models are roles (RBAC) and rules over attributes (ABAC). Encrypt in transit with TLS and at rest with managed keys, keep secrets in a secrets manager and not in code or images, and give each service the least privilege it needs.`],
 analogy:`A building: the badge reader at the door proves who you are, but each room still checks whether that badge is allowed in.`,
 codes:[{file:'Where each check belongs',lang:'log',code:`Login              -> verify a salted slow hash, issue a short-lived token (minutes) plus a refresh token
Every request      -> verify the token signature and expiry, then check permission for THIS resource
Service to service -> mutual TLS or signed service tokens, not network location
Secrets            -> secrets manager, rotated; never in the repository or the image
Revocation         -> short expiry, a denylist for emergencies, delete server-side sessions`}],
 say:`I separate authentication from authorization, keep tokens short-lived, check permissions on the server for every resource, and encrypt in transit and at rest with secrets in a manager.`},

{id:'delivery',short:'Shipping and observing',title:`CI/CD, deployment strategies and observability`,
 body:[
  `A pipeline builds once, tests, and promotes the same artifact through environments. Deployment strategies trade speed for risk: a rolling update replaces instances gradually, blue-green switches traffic between two full environments (instant rollback, double capacity), and a canary sends a small share of traffic to the new version and widens it only while the error rate and latency stay healthy. Feature flags separate deploying code from releasing it. Database changes need the expand and contract pattern (add the new column, write both, migrate, then remove the old one) so old and new code can run together.`,
  `You cannot fix what you cannot see. Observability has three signals: logs (events, structured with a request id), metrics (numbers over time, such as request rate, errors and duration per service) and traces (one request followed across services). Alert on symptoms users feel, tied to an SLO and its error budget, not on every CPU spike, and make sure each alert says what to do. Propagate one correlation id through every call so a single request can be followed.`],
 analogy:`Releasing is like opening a new road: first a few cars (canary), watch the traffic cameras (observability), and keep the old road open until you trust the new one.`,
 codes:[{file:'A canary release, in numbers you decide up front',lang:'log',code:`step 1   1% of traffic   hold 10 min   continue if error rate <= baseline + 0.1% and p99 <= baseline + 20%
step 2   10% of traffic  hold 30 min   same checks
step 3   50%, then 100%
any check fails          -> shift traffic back to the old version (seconds), then investigate`}],
 say:`I ship small, gradual changes with a fast rollback, separate deploy from release with flags, and watch logs, metrics and traces tied to an SLO.`},

{id:'dataflow',short:'Batch, streams, APIs',title:`Batch and stream processing, and choosing REST, RPC or GraphQL`,
 body:[
  `[[Batch processing]] works on a bounded set of data on a schedule: high throughput, simple retries, but results arrive late (a nightly report). [[Stream processing]] handles an unbounded flow of events as they arrive: low latency, but it must deal with windows (count per minute), late and out-of-order events, state, and at-least-once delivery, so handlers need to be idempotent. Many systems combine them: a stream for fresh numbers and a batch job that recomputes the exact figures later.`,
  `For the API style, REST suits public resource-oriented APIs and caches well; RPC (for example gRPC) suits internal calls that expose actions with a strict schema and low overhead; GraphQL lets the client ask for exactly the fields it needs in one request, which cures over-fetching and many round trips for varied clients, but it makes HTTP caching harder, can trigger N+1 queries behind the resolvers, and needs limits on query depth and cost.`],
 analogy:`Batch is the monthly statement; a stream is the live balance on your phone. GraphQL is ordering a la carte instead of a set menu.`,
 codes:[{file:'Choosing between them',lang:'log',code:`Nightly totals, the exact figure matters     -> batch
Fraud alert within seconds                   -> stream, idempotent handlers, a late-event window
Fresh dashboard plus exact end-of-day number -> stream now, batch recompute later
Public API, cacheable resources              -> REST
Internal service calls, strict schema        -> gRPC
Many client types needing different fields   -> GraphQL with depth and cost limits`}],
 say:`I pick batch or streaming from the latency the business needs, make stream handlers idempotent, and choose REST, RPC or GraphQL from the clients and caching needs.`},

{id:'fintech',short:'Money systems',title:`Designing systems that move money`,
 body:[
  `Money systems add rules that most interview designs skip. Store amounts as [[decimal]] (BigDecimal, NUMERIC), never floating point, with an explicit currency and rounding rule. Record movements in a [[double-entry ledger]]: every transfer is a debit and a credit that sum to zero, rows are append-only, and corrections are new entries, never updates.`,
  `Keep an [[audit trail]] of who did what and when, make every instruction idempotent, and [[reconcile]] with external systems (custodians, counterparties, a Calypso or Murex instance) every day, because two systems that should agree eventually will not. Respect cut-off times and business calendars, and design for regulatory reporting from the start.`],
 analogy:`A ledger is an event-sourced account: the balance is a fold over immutable entries, so it can always be recomputed and explained.`,
 codes:[{file:'Double-entry for 2.5m of collateral received',lang:'log',code:`entry 9812  2026-11-10T09:14Z  margin call MC-77 settled
  debit   collateral_held:CP-7      2,500,000.00 EUR
  credit  counterparty_due:CP-7    -2,500,000.00 EUR
  sum                                         0.00   <- every entry balances`}],
 say:`For money I use decimals, an append-only double-entry ledger, idempotent instructions, a full audit trail and daily reconciliation.`},

{id:'classics',short:'Classic problems',title:`Classic interview problems in brief`,
 body:[
  `Interviewers reuse a small set of problems. Know the deciding idea of each:`],
 items:[
  `[[URL shortener]]: base62 ids (7 characters give 62^7, about 3.5 trillion), id generation without collisions (a counter range per server or a Snowflake-style id), a read-heavy cache, 301 versus 302 redirects.`,
  `[[Rate limiter]]: token bucket or sliding window, counters in Redis with an atomic script, limits per client and per endpoint, 429 with Retry-After.`,
  `[[News feed]]: fan-out on write (push posts into followers' feeds) for normal users, fan-out on read for celebrities with millions of followers; a hybrid of both.`,
  `[[Chat]]: WebSocket connections, a registry of which server holds which user, per-conversation ordering, offline storage and delivery receipts.`,
  `[[Notification system]]: a queue per channel (email, SMS, push), user preferences, retries with idempotency, rate limits per user.`,
  `[[Web crawler]]: a frontier queue of URLs, politeness (a delay per host and robots.txt), de-duplication of URLs and content, and re-crawl priorities. For 1 billion pages a month the average is about 386 pages a second, and at 500 KB a page about 500 TB of raw content a month, so the numbers force distributed workers and compressed storage.`,
  `[[LRU cache]]: a hash map for O(1) lookup plus a doubly linked list ordered by use, so a get moves the entry to the front and an insert past capacity evicts the tail.`,
  `[[Payment system]]: idempotency keys, a ledger, a state machine per payment, reconciliation with the payment provider, and the outbox for events.`],
 analogy:`These problems are design patterns in disguise: each one is mainly about one hard idea (id generation, rate limiting, fan-out, connection routing, delivery guarantees, correctness).`,
 codes:[{file:'URL shortener: the numbers',lang:'log',code:`100 M new URLs/day         -> ~1,200 writes/s
10:1 read/write            -> ~12,000 redirects/s, mostly from cache
5 years of URLs            -> 100 M x 365 x 5 = ~183 billion ids
base62, 7 chars            -> 62^7 = ~3.5 trillion ids: enough`}],
 say:`For each classic problem I name the deciding idea first, then size it, then design around that idea.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Requirements and estimates`,
 what:`Design a [[margin-call service]] for a bank's collateral desk. Agree the requirements before drawing anything, then size the load.`,
 files:[{name:'Requirements',lang:'log',code:`Functional
  - recompute exposure per agreement (CSA) every 15 minutes during the day
  - issue a margin call when exposure exceeds threshold + minimum transfer amount
  - record collateral received and update balances
  - publish events for settlement, reporting and the front office
Non-functional
  - a call must never be issued twice (idempotent), money exact (decimal)
  - API: 99.9% of requests under 300 ms; exposure at most 15 min stale
  - full audit trail; daily reconciliation with the custodian
  - survive the loss of one node or one availability zone`},
  {name:'Estimates',lang:'log',code:`20,000 agreements; 2 M trades valued per run; 40 runs a day
peak price updates ~20,000/s (stream, not database writes)
margin calls ~5,000/day, peak ~10 writes/s at 09:00
reads ~200 req/s; storage ~4 GB/year of calls, ~180 GB/year of audit events
=> one Postgres primary is enough for writes; Kafka for price and event streams;
   a cache for agreement terms read on every exposure run`}],
 hood:`The estimates say the hard part is not request volume, which is small, but correctness under retries and the fan-in of price updates. That tells you where to spend the deep dives: idempotency, event delivery and the exposure pipeline, not database sharding.`},

{title:`API, data model and high-level design`,
 what:`Define the few calls that matter, the core tables, and the boxes and arrows.`,
 files:[
  {name:'API',lang:'log',code:`POST /margin-calls            Idempotency-Key: mc-2026-11-10-CP-8
     {"agreementId": 812, "amount": "2500000.00", "currency": "EUR"}  -> 201 {id, status: ISSUED}
GET  /agreements/{id}/exposure                         -> 200 {exposure, threshold, asOf}
POST /collateral-movements    Idempotency-Key: ...     -> 201`},
  {name:'Data model',lang:'sql',code:`agreements(id PK, counterparty, threshold NUMERIC(18,2), mta, currency)
margin_calls(id PK, idempotency_key UNIQUE, agreement_id, amount NUMERIC(18,2), status, created_at)
outbox(id PK, message_id, msg_key, payload, published)
processed_messages(message_id PK)            -- consumer-side dedupe
ledger_entries(id PK, entry_id, account, amount NUMERIC(18,2), created_at)   -- append-only`},
  {name:'High-level design',lang:'log',code:`prices (Kafka, keyed by instrument) -> Exposure engine (stateless workers) -> exposures
                                                         |
Agreements (Postgres) <- Redis cache <-------------------+
                                                         v
Margin API (stateless, behind L7 LB) -> Postgres (margin_calls + outbox, one transaction)
                                          -> Outbox relay -> Kafka "margin-calls" (keyed by counterparty)
                                                               -> Collateral service (dedupe, ledger)
                                                               -> Settlement, Reporting`}],
 hood:`Postgres holds everything that must be exact and transactional; Kafka carries high-volume or fan-out streams; Redis absorbs repeated reads of agreement terms. Keying events by counterparty keeps each counterparty's events in order. The next steps run each of these ideas for real.`},

{title:`Start the lab stack`,
 what:`Run Postgres, Redis and Redpanda (Kafka-compatible) locally, then seed 10,000 agreements. The project is in [[src/labs/sysdesign]]; it needs Docker and Java 21.`,
 files:[{name:'start.sh',lang:'sh',code:`docker run -d --name sdlab-postgres --network sdlab -p 127.0.0.1:55432:5432 \\
  -e POSTGRES_DB=margin -e POSTGRES_USER=margin -e POSTGRES_PASSWORD=localdev postgres:17-alpine
docker run -d --name sdlab-redis --network sdlab -p 127.0.0.1:56379:6379 redis:7.4-alpine
docker run -d --name sdlab-redpanda --network sdlab -p 127.0.0.1:59092:9092 redpandadata/redpanda:v26.2.4 \\
  redpanda start --mode dev-container --smp 1 --kafka-addr 0.0.0.0:9092 --advertise-kafka-addr localhost:59092

./mvnw -q exec:java -Dexec.args=seed`}],
 hood:`Each experiment is one method in [[lab.Main]], run with [[./mvnw -q exec:java -Dexec.args=<name>]]. Ports are bound to 127.0.0.1 only. The outputs in the following steps are copied from one run on a laptop; your timings will differ, the shape will not.`,
 run:{cmd:`NAMES            IMAGE                           STATUS
sdlab-redpanda   redpandadata/redpanda:v26.2.4   Up
sdlab-redis      redis:7.4-alpine                Up
sdlab-postgres   postgres:17-alpine              Up
seeded 10000 agreements for 500 counterparties`}},

{title:`Cache-aside for agreement terms`,
 what:`Read 2,000 agreements, 90% of them from 100 hot ones (each load costs a query plus 5 ms of work), with and without a Redis cache.`,
 files:[{name:'Main.java (cache-aside)',code:`String key = "agreement:" + id;
String v = redis.get(key);
if (v == null) {
    v = loadAgreement(connection, id, dbReads);   // query + 5 ms
    redis.setex(key, 60, v);                      // TTL 60 s
}`}],
 hood:`85% of reads came from Redis, database queries fell from 2,000 to 302, and median latency fell from 6.5 ms to 0.27 ms. The p99 barely moved, because the slowest requests are still the misses: a cache improves the typical case, so watch the tail separately.`,
 run:{cmd:`$ ./mvnw -q exec:java -Dexec.args=cache
no cache     reads=2000  db queries=2000  hit ratio=0%   p50=6.51 ms  p99=9.24 ms  total=13220 ms
cache-aside  reads=2000  db queries=302   hit ratio=85%  p50=0.27 ms  p99=8.67 ms  total=2663 ms`}},

{title:`Cause and fix a cache stampede`,
 what:`Expire a hot key while 200 requests arrive together, with a 200 ms rebuild. Then add a rebuild lock with Redis [[SET NX PX]].`,
 files:[{name:'Main.java (rebuild lock)',code:`String v = redis.get("agreement:1");
if (v != null) return v;
if ("OK".equals(redis.set("lock:agreement:1", "1", SetParams.setParams().nx().px(2000)))) {
    v = redis.get("agreement:1");                  // double-check after taking the lock
    if (v != null) { redis.del("lock:agreement:1"); return v; }
    v = loadAgreement(connection, 1, dbReads, 0.2);
    redis.setex("agreement:1", 60, v);
    redis.del("lock:agreement:1");
    return v;
}
Thread.sleep(5);                                    // others wait briefly, then read the cache`}],
 hood:`Without the lock all 200 requests missed and queried the database. With the lock, one rebuilt and the rest waited for the cache. The first version of the lock still did 2 rebuilds: a request read an empty cache, the winner then filled it and released the lock, and the late request won the lock and rebuilt again. Re-reading the cache after taking the lock fixed it. The lock has an expiry, so a crashed rebuilder cannot block the key for ever.`,
 run:{cmd:`$ ./mvnw -q exec:java -Dexec.args=stampede
plain cache-aside    concurrent requests=200  db queries=200  time=2050 ms
with a rebuild lock  concurrent requests=200  db queries=1    time=240 ms`}},

{title:`Make margin calls idempotent`,
 what:`Simulate a client whose first two responses are lost, so it sends the same call three times. Then add an idempotency key, and finally fire 20 concurrent retries with one key.`,
 files:[{name:'Main.java (idempotent insert)',lang:'sql',code:`INSERT INTO margin_calls (idempotency_key, counterparty, amount) VALUES (?, ?, ?)
ON CONFLICT (idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
RETURNING id`}],
 hood:`Without a key the counterparty would receive three margin calls for one shortfall. With the key, the unique constraint makes the database the referee: every retry, even 20 concurrent ones, gets the same id. [[DO UPDATE ... RETURNING]] is used instead of [[DO NOTHING]] so a retry still receives the original id in one statement.`,
 run:{cmd:`$ ./mvnw -q exec:java -Dexec.args=idempotency
without a key, 3 attempts           -> margin calls stored: 3
with Idempotency-Key, 3 attempts    -> stored: 1, ids returned: [31]
with Idempotency-Key, 20 concurrent -> stored: 1, distinct ids returned: 1`}},

{title:`Transactional outbox and a duplicate delivery`,
 what:`Write the call and its event in one transaction. Let the relay publish, crash before marking the row published, restart and publish again. The consumer dedupes by message id.`,
 files:[{name:'Main.java (consumer)',code:`c.setAutoCommit(false);
int fresh = insert("INSERT INTO processed_messages VALUES (?) ON CONFLICT DO NOTHING", messageId);
if (fresh == 1) {
    update("UPDATE collateral_balances SET balance = balance + 2500000.00 WHERE counterparty = 'CP-7'");
}
c.commit();                // dedupe record and effect commit together
consumer.commitSync();     // offsets after the database commit`}],
 hood:`The same event reached Kafka twice, at offsets 2 and 3, exactly the duplicate an outbox relay can produce. Because the dedupe row and the balance update commit in one transaction, the second copy changed nothing and the balance is exactly 2.5 million. Committing Kafka offsets after the database commit means a crash replays a message rather than losing it.`,
 run:{cmd:`$ ./mvnw -q exec:java -Dexec.args=outbox
relay run 1: published outbox row 2 to margin-calls-2 @ offset 2
relay crashed before marking the row published; restarting
relay run 2: published outbox row 2 to margin-calls-2 @ offset 3
consumer: delivered=2 applied=1  CP-7 balance=2500000.00`}},

{title:`Find and split a hot partition`,
 what:`Publish 12,000 exposure events to 6 partitions, where one counterparty is 70% of the traffic. Key by counterparty, then salt the key with 6 and with 24 suffixes.`,
 files:[{name:'Main.java (key choice)',code:`String cp = rnd.nextDouble() < 0.7 ? "CP-BIGBANK" : "CP-" + rnd.nextInt(499);
String key = buckets == 1 ? cp : cp + "#" + (i % buckets);   // salt: spread one key over several`}],
 hood:`Keyed by counterparty, one partition got 8,989 of 12,000 messages, so one consumer would do three quarters of the work. Six salt suffixes did not spread evenly: several suffixed keys hashed to the same partitions. Twenty-four suffixes were better but still uneven. Salting also gives up per-counterparty ordering. If ordering matters, prefer a finer natural key (the agreement or trade) or a dedicated partition for the big tenant.`,
 run:{cmd:`$ ./mvnw -q exec:java -Dexec.args=partitions
exposures-by-cp      messages per partition: [561, 8989, 611, 608, 575, 656]
exposures-salted-6   messages per partition: [3373, 3421, 3375, 561, 638, 632]
exposures-salted-24  messages per partition: [3397, 1999, 1991, 1281, 1291, 2041]`}},

{title:`Rate limit a client with a token bucket`,
 what:`Allow bursts of 10 and a steady 5 requests per second per client, implemented atomically in Redis with a Lua script. Send 50 requests over about a second.`,
 files:[{name:'Main.java (token bucket, Lua)',lang:'log',code:`local tokens = tonumber(redis.call('HGET', KEYS[1], 'tokens') or ARGV[1])
local ts = tonumber(redis.call('HGET', KEYS[1], 'ts') or ARGV[3])
tokens = math.min(tonumber(ARGV[1]), tokens + (ARGV[3] - ts) / 1000 * tonumber(ARGV[2]))
local allowed = 0
if tokens >= 1 then tokens = tokens - 1; allowed = 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', ARGV[3])
return allowed`}],
 hood:`The burst of 10 passed, then about 5 per second: 16 allowed in 1.3 seconds and 34 rejected (return 429 with a Retry-After header). Running the whole check-and-update as one Lua script makes it atomic across every API instance; separate GET and SET calls would let concurrent requests overspend.`,
 run:{cmd:`$ ./mvnw -q exec:java -Dexec.args=ratelimit
token bucket (10 burst, 5/s): requests=50 over 1265 ms  allowed=16  rejected with 429=34`}},

{title:`Starve and fix a connection pool`,
 what:`A pool of 5 database connections, 50 concurrent requests, each making a 300 ms remote pricing call. First hold the connection during the remote call, then make the call first and keep the transaction short.`,
 files:[{name:'Main.java (two versions)',code:`// bad: the connection is held for the whole remote call
try (Connection c = ds.getConnection()) { pricing.call(); save(c); }

// good: do slow work outside, hold the connection only for the database
var price = pricing.call();
try (Connection c = ds.getConnection()) { save(c, price); }`}],
 hood:`Holding connections across a remote call meant only 5 requests could make progress; the rest waited past the 1-second pool timeout and failed. Moving the remote call outside served all 50 in about the time of one remote call. By Little's law, connections needed = rate x hold time, so cutting the hold time is worth more than growing the pool, which would only move the queue into the database.`,
 run:{cmd:`$ ./mvnw -q exec:java -Dexec.args=pool
hold connection during remote call   pool=5 requests=50  ok=16  timed out=34  time=1306 ms
remote call first, short transaction pool=5 requests=50  ok=50  timed out=0   time=314 ms`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'system-design-q-01',short:`First step`,q:`An interviewer says "Design a margin-call service." What do you do first?`,
 opts:["Draw a microservice for each feature so the boundaries are clear from the start","Ask about functional and non-functional requirements and the expected scale","Pick Kafka and Cassandra, since a margin-call service will need both eventually","Write the database schema, because the data model drives everything else"],ans:1,
 exp:`Requirements and numbers drive every later choice. Asking whether duplicates are acceptable or how stale exposure may be changes the design more than any technology pick.`},
{id:'system-design-q-02',short:`Per-second`,q:`About how many requests per second is 10 million requests a day, on average?`,
 opts:[`~12`,`~115`,`~1,150`,`~11,500`],ans:1,
 exp:`A day is about 86,400 seconds, roughly 10^5, so 10^7 / 10^5 = 100, about 115 exactly. Then multiply by a peak factor of 2 to 10.`},
{id:'system-design-q-03',short:`Stateless`,q:`Why keep application servers stateless?`,
 opts:["They use less memory, because no session data is held between requests","Any instance can serve any request, so instances can be added or replaced freely","Stateless code is always faster, because it avoids locks on shared state","Load balancers require it, since they cannot route a request to a server that keeps per-user state"],ans:1,
 exp:`With state in shared stores (database, Redis, object storage), horizontal scaling and failover are simple. Sticky state on one instance makes both hard.`},
{id:'system-design-q-04',short:`Cache writes`,q:`After updating an agreement in the database, what should the service usually do with its cache entry?`,
 opts:["Update the cache with the new value in the same transaction as the write","Delete the cache key so the next read reloads it from the database","Nothing: the TTL will replace the stale value within a minute or two","Flush the whole cache so no stale agreement can be served anywhere"],ans:1,
 exp:`Deleting avoids a race where a concurrent reader writes an older value back after your update. Waiting for the TTL leaves stale data for its whole duration.`},
{id:'system-design-q-05',short:`Stampede`,q:`A hot cache key expires and the database is flooded. Which fix targets the cause?`,
 opts:["A bigger database instance that can absorb the burst of identical queries","A rebuild lock or request coalescing so only one request reloads the key","A longer connection timeout so the queued requests do not fail while waiting","More application servers so the burst is spread across more pools"],ans:1,
 exp:`The problem is many identical concurrent rebuilds. Letting one request rebuild while others wait or serve the stale value removes it; in the lab, 200 database queries became 1.`},
{id:'system-design-q-06',short:`Read your writes`,q:`A user creates a margin call and immediately reloads the page, which reads from an async replica. The call is missing. Fix?`,
 opts:["Increase the replica's memory so it applies the replication stream faster","Route that user's reads to the leader for a short time after they write","Use eventual consistency everywhere and show users a refresh button","Disable caching for the margin-call list so every read hits the database"],ans:1,
 exp:`Async replicas lag behind the leader. Read-your-writes routing hides the lag for the user who just wrote.`},
{id:'system-design-q-07',short:`Quorum`,q:`N = 3 replicas. Which setting guarantees that a read overlaps the latest successful write?`,
 opts:[`W = 1, R = 1`,`W = 2, R = 1`,`W = 2, R = 2`,`W = 1, R = 2`],ans:2,
 exp:`R + W must exceed N: 2 + 2 = 4 > 3, so every read set shares at least one replica with every write set.`},
{id:'system-design-q-08',short:`Hot key`,q:`Kafka events are keyed by counterparty and one counterparty produces 70% of the traffic. Adding partitions does not help. Why?`,
 opts:["Kafka limits a topic to 6 partitions unless the cluster is resized","All messages with one key go to one partition, so it stays hot whatever the count","The consumers are too slow, and adding partitions cannot speed up a single consumer's processing","The producer needs [[acks=all]] before new partitions receive any traffic"],ans:1,
 exp:`The key's hash decides the partition. Split the hot key (salting, a finer key) or give it dedicated capacity; know that splitting loses per-key ordering.`},
{id:'system-design-q-09',short:`CAP`,q:`During a network partition, what does CAP force a replicated system to choose?`,
 opts:["Between consistency and availability","Between latency and throughput for the replicas","Between SQL and NoSQL storage for the data","Between the number of partitions and replicas"],ans:0,
 exp:`With a partition, a node either refuses requests it cannot answer consistently, or answers and risks stale data. PACELC adds that without a partition you still trade latency against consistency.`},
{id:'system-design-q-10',short:`Kafka order`,q:`Which ordering does Kafka guarantee?`,
 opts:[`Across the whole topic`,`Within one partition`,`Across all topics of a cluster`,`None at all`],ans:1,
 exp:`Order is per partition. Key messages by the entity whose order matters so its messages land in the same partition.`},
{id:'system-design-q-11',short:`Exactly once`,q:`How do you get "exactly once" processing of payment events in practice?`,
 opts:["Use a message broker that promises exactly-once delivery over the network","At-least-once delivery plus idempotent processing, deduplicated by message id","Disable retries, so a message is either delivered once or lost and alerted on","Process each message twice and compare the results before committing either"],ans:1,
 exp:`Networks force a choice between possible loss and possible duplicates. Choosing duplicates and deduping gives exactly-once effect, as the outbox lab showed: delivered 2, applied 1.`},
{id:'system-design-q-12',short:`Dual write`,q:`A service saves a margin call, then publishes an event to Kafka. What can go wrong?`,
 opts:["Nothing, as long as both the save and the publish report success","A crash between the two loses the event, and a retry can duplicate it","Kafka rejects events whose payload was produced inside a database transaction","Postgres locks the topic until the transaction that saved the call commits"],ans:1,
 exp:`Two systems cannot commit atomically without coordination. The outbox puts the event in the same local transaction as the row; a relay publishes it afterwards.`},
{id:'system-design-q-13',short:`Saga`,q:`A margin call settlement spans three services. Why use a saga instead of two-phase commit?`,
 opts:["Sagas are faster in every case, because they never wait for a coordinator","2PC blocks and couples availability; a saga uses local transactions with compensations","2PC is not supported by Postgres, so a saga is the only option when that database is involved","Sagas guarantee isolation, so intermediate states are never visible to readers"],ans:1,
 exp:`Sagas trade isolation (intermediate states are visible) for availability and loose coupling. Make the states explicit and every step idempotent.`},
{id:'system-design-q-14',short:`Retries`,q:`Three service layers each retry failed calls 3 times. A dependency is down. How many calls can one user request cause at the bottom?`,
 opts:[`9`,`12`,`64`,`3`],ans:2,
 exp:`Each layer makes up to 4 attempts, and they multiply: 4 x 4 x 4 = 64. Retry at one layer, use jittered backoff and a retry budget, and add circuit breakers.`},
{id:'system-design-q-15',short:`Pool`,q:`200 requests per second each hold a database connection for 300 ms. About how many connections are needed?`,
 opts:[`6`,`60`,`200`,`600`],ans:1,
 exp:`Little's law: concurrency = arrival rate x time in system = 200 x 0.3 = 60. Cutting the hold time is usually better than enlarging the pool.`},
{id:'system-design-q-16',short:`Money type`,q:`How should a service store a margin call amount?`,
 opts:["[[double]], rounded to two places when the amount is displayed","[[float]], which is enough for amounts below a few million","A decimal type such as [[BigDecimal]] or [[NUMERIC(18,2)]], with a currency","A string, so the amount is stored exactly as the client sent it, with its own currency symbol"],ans:2,
 exp:`Binary floating point cannot represent most decimal fractions exactly (0.1 + 0.2 is not 0.3), so totals drift. Decimal types with explicit rounding keep money exact.`},
{id:'system-design-q-17',short:`URL shortener`,q:`Why does a 7-character base62 code suffice for a URL shortener storing about 180 billion URLs?`,
 opts:["Because 7 times 62 gives 434 combinations per character position","Because 62 to the power of 7 is about 3.5 trillion possible codes","Because URLs are deleted after a year, so the codes are reused in time","It does not suffice; an 8-character code is needed for that volume"],ans:1,
 exp:`62^7 is roughly 3.5 x 10^12, comfortably above 1.8 x 10^11. The harder part is generating ids without collisions, for example with a counter range per server.`},
{id:'system-design-q-18',short:`News feed`,q:`In a news feed, why not fan out on write for a celebrity with 50 million followers?`,
 opts:["It is illegal under data protection rules to copy posts into other users' feeds","One post would trigger 50 million feed writes; merge celebrity posts at read time","Celebrities post rarely, so their posts are not worth writing into feeds at all","Caches cannot store feeds that large, so celebrity posts must stay in the database"],ans:1,
 exp:`Fan-out on write suits normal users; for huge accounts the write amplification is too large, so their posts are pulled in when followers read their feed.`},
{id:'system-design-q-19',short:`Rate limiting`,q:`Why implement a distributed token bucket as one Redis Lua script?`,
 opts:["Lua is faster than Java for arithmetic, which keeps the limiter cheap under load","The read, refill, check and update must be atomic across all API instances","Redis cannot store fractional token counts unless a script writes them","Scripts never expire, so the bucket state survives a Redis restart"],ans:1,
 exp:`Separate read and write calls race: two instances can both see one token left and both spend it. A script runs atomically inside Redis.`},
{id:'system-design-q-20',short:`p99`,q:`After adding a cache, median latency drops from 6.5 ms to 0.3 ms but p99 stays near 9 ms. Why?`,
 opts:["The cache is broken and serves stale values, which the slow requests then recompute","The slowest requests are still cache misses that go to the database","p99 cannot change, because it measures the database rather than the cache","Redis is slower than Postgres for the largest agreement records"],ans:1,
 exp:`A cache improves the common path; the tail is made of misses and other slow paths. Track and improve tail latency separately, for example by pre-warming hot keys.`},
{id:'system-design-q-21',short:`Retry vs idempotency key`,q:`A payment POST times out. Contrast simply retrying with retrying using an idempotency key.`,
 opts:["A plain retry can duplicate it; with the key the server returns the first result","A plain retry is always safe, because POST requests are idempotent by definition","The key makes the timeout impossible, since the gateway then waits for the server","Both behave the same, because the database rejects duplicate rows by itself"],ans:0,
 exp:`POST is not idempotent. The client sends the same key on every retry and the server stores the first result under it, so a retry returns that result instead of charging twice.`},
{id:'system-design-q-22',short:`Availability maths`,q:`Two components that must both work are each 99.9% available. What availability does a request that crosses both get?`,
 opts:["99.9%, the same as one component, since the slower one decides", "99.9999%, since two components always make the path more reliable", "About 99.8%, since 0.999 x 0.999 = 0.998", "100%, since independent failures cancel each other out"],ans:2,
 exp:`Availabilities in sequence multiply (0.998001); only redundant copies in parallel improve the figure, and only if their failures are independent.`},
{id:'system-design-q-23',short:`Token revocation`,q:`A signed JWT access token is valid for 24 hours. A user's account is compromised. What is the main problem with that design?`,
 opts:["It stays valid until it expires, so make it short-lived", "Nothing, since a signed token can always be recalled", "Signatures cannot be verified without calling the issuer", "JWTs cannot carry the user's identity to other services"],ans:1,
 exp:`A signed token needs no lookup, which is also why it cannot be revoked early: use short expiry plus a refresh token, and a denylist for emergencies.`},
{id:'system-design-q-24',short:`Canary release`,q:`Why release a new version to 1% of traffic first?`,
 opts:["It removes the need for monitoring after the release", "It lets the old version be deleted from the servers at once", "A bad release harms few users and can be rolled back fast", "It makes the build pipeline run faster than usual"],ans:3,
 exp:`A canary limits the blast radius and widens only while error rate and latency stay within the thresholds set in advance.`},
{id:'system-design-q-25',short:`Stream or batch`,q:`A dashboard must show order counts within seconds, and finance needs the exact end-of-day figure. What fits?`,
 opts:["Stream for now, batch recompute for the exact figure", "Batch only, run every minute through the whole day", "Stream only, trusting the live counts as the final figure", "GraphQL, since it lets the client ask for exact figures"],ans:0,
 exp:`Streams give fresh but possibly approximate numbers (late events, retries); a batch job over the complete data gives the exact total.`},
{id:'system-design-q-26',short:`DNS TTL`,q:`You lower a DNS record's TTL from one day to one minute before a planned failover. What do you gain and pay?`,
 opts:["Faster resolution for everyone, at no cost", "A slower failover, but fewer lookups for resolvers", "Changes spread sooner, with more lookups", "Nothing, since clients ignore the TTL of a record"],ans:2,
 exp:`Resolvers cache a record for its TTL, so a short TTL speeds up a failover but adds lookups.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'system-design-d-01',title:`Database melts at 09:00`,
 symptom:`09:00:00  agreement cache entries expire (TTL set at 08:00 warm-up)
09:00:01  Postgres CPU 100%, 214 identical queries for agreement 812 in flight
09:00:03  API p99 4.8 s, then recovers`,
 file:`AgreementCache.java`,lang:`java`,code:`String v = redis.get(key);
if (v == null) { v = db.loadAgreement(id); redis.setex(key, 3600, v); }   // look here`,
 opts:["Postgres needs more CPU to absorb the morning spike in identical queries","A cache stampede: every request that misses rebuilds the same key at once","Redis is down, so every read falls through to the database until it restarts","The TTL is too long, so stale agreements are rebuilt all at once when they expire"],ans:1,
 exp:`All keys were warmed at the same time with the same TTL, so they expired together and every concurrent miss went to the database. In the lab a rebuild lock cut 200 queries to 1; random TTL jitter spreads expiries.`},
{id:'system-design-d-02',title:`Counterparty received three margin calls`,
 symptom:`Gateway log:  POST /margin-calls -> timeout after 2 s (x2), then 201
Database:     3 rows for agreement 812, same amount, 2.4 s apart
Counterparty: "Why are you calling us for 7.5 million?"`,
 opts:["The database committed one row three times because of a replication bug","The client retried a non-idempotent POST after the timeouts, creating three calls","The gateway timeout is too short, so raising it to 10 seconds would have prevented all three calls","Use GET instead of POST so the gateway can cache the response and stop retrying"],ans:1,
 exp:`Timeouts do not mean failure; the first two requests succeeded but their responses were lost. A raised timeout only makes this rarer. With an idempotency key the lab stored 1 call for 3 (and for 20 concurrent) attempts.`},
{id:'system-design-d-03',title:`Balance doubled after a deploy`,
 symptom:`Outbox relay restarted during deploy at 14:02
Kafka: margin-calls-2 offsets 2 and 3 carry the same messageId
Collateral balance CP-7: 5,000,000.00 (expected 2,500,000.00)`,
 file:`CollateralConsumer.java`,lang:`java`,code:`for (var rec : consumer.poll(timeout)) {
    balances.add(cp(rec), amount(rec));    // look here
}
consumer.commitSync();`,
 opts:["Kafka is configured wrongly and delivered the message to two consumer groups","The consumer is not idempotent, so the duplicate delivery was applied twice","The relay should never restart during a deploy; make it a singleton with a lock","Use [[acks=1]] so the relay does not wait and cannot publish the event twice"],ans:1,
 exp:`An outbox relay gives at-least-once delivery: a crash between publishing and marking the row published sends the event again. The consumer must dedupe; in the lab the duplicate was delivered and ignored.`},
{id:'system-design-d-04',title:`One consumer is always behind`,
 symptom:`Consumer group exposure-engine, topic exposures (6 partitions)
partition 1 lag: 1,240,000      partitions 0,2,3,4,5 lag: < 100
Adding consumers 7-12: they sit idle`,
 opts:["The consumers need more memory to keep up with the backlog on that partition","A hot key: one counterparty dominates, so one partition carries most of the traffic","Kafka lost data on the other partitions, which is why their lag is so low","The topic needs compaction so the lagging partition shrinks to its latest keys and catches up"],ans:1,
 exp:`One partition is read by one consumer in a group, and the key decides the partition. The lab saw 8,989 of 12,000 messages in one partition when keyed by counterparty.`},
{id:'system-design-d-05',title:`Timeouts with an idle database`,
 symptom:`HikariPool-1 - Connection is not available, request timed out after 1000ms (total=5, active=5, idle=0, waiting=45)
Postgres: 5 sessions, all "idle in transaction", CPU 3%`,
 file:`MarginService.java`,lang:`java`,code:`@Transactional
public MarginCall issue(Agreement a) {
    var price = pricingClient.revalue(a);   // 300 ms HTTP call, look here
    return calls.save(MarginCall.of(a, price));
}`,
 opts:["Raise the pool to 500 connections so no request has to wait for one","The transaction holds a connection during the slow remote pricing call","Postgres is too slow and needs more CPU, which shows up as idle connections","Use a read replica so the pricing lookups do not compete with the writes"],ans:1,
 exp:`"Idle in transaction" with a full pool means connections are held while waiting for something else. In the lab, moving the remote call outside took 34 timeouts to 0.`},
{id:'system-design-d-06',title:`Retry storm`,
 symptom:`Pricing service down for 40 s at 11:20
Requests reaching pricing: 64x normal, in waves every 1 s exactly
Pricing cannot recover while the waves continue`,
 opts:["Pricing needs autoscaling so it can absorb the extra load while it recovers","Retries at several layers multiply and fire in lockstep every second","Disable all retries forever, since they do more harm than good under failure","Increase timeouts to 60 seconds so fewer calls are abandoned and retried"],ans:1,
 exp:`Three layers with three retries make up to 64 attempts, and fixed 1-second delays synchronise clients into waves. Jitter spreads them; a circuit breaker stops calling a failing dependency.`},
{id:'system-design-d-07',title:`The call disappears after creating it`,
 symptom:`POST /margin-calls -> 201 {id: 9812}
GET  /margin-calls/9812 (200 ms later) -> 404
GET  /margin-calls/9812 (3 s later)   -> 200`,
 opts:["The id generator is wrong and handed out an id that does not exist yet","Reads go to an async replica that lags behind the leader for a few seconds","The cache TTL is too short, so the new call is evicted before it is read","The 201 was returned before the transaction committed, so the row did not exist"],ans:1,
 exp:`Asynchronous replication lag makes a just-written row invisible on followers for a moment. Route post-write reads to the leader or wait for the replica to catch up to the write's position.`},
{id:'system-design-d-08',title:`Totals off by a cent`,
 symptom:`Reconciliation with custodian, 2026-11-10
our total:        12,500,000.009999998
custodian total:  12,500,000.01
break: 1 of 4,812 lines`,
 file:`Exposure.java`,lang:`java`,code:`double total = 0;
for (Position p : positions) total += p.value();   // look here`,
 opts:["The custodian rounds wrongly and the break is on their side of the file","Money is summed in binary floating point, which cannot represent most cents exactly","Use [[float]] instead of [[double]], since single precision rounds more predictably","Round the final total to two places and move on; the break is below tolerance"],ans:1,
 exp:`Floating point errors accumulate over thousands of additions. Decimal arithmetic with stated scale and rounding gives results that reconcile exactly.`},
{id:'system-design-d-09',title:`Rate limiter lets bursts through`,
 symptom:`Limit: 5 requests/s per client, 6 API instances
Observed for client-42: 27 requests accepted in the same second`,
 file:`RateLimiter.java`,lang:`java`,code:`long count = redis.get(key) == null ? 0 : Long.parseLong(redis.get(key));
if (count < 5) { redis.incr(key); return ALLOW; }    // look here`,
 opts:["Redis is too slow to answer within the window, so requests are let through","Read-then-write is not atomic, so concurrent requests all see the same count","Each instance needs its own limit of 5, so the global limit is 30 by design","Use a database instead of Redis, because Redis cannot enforce per-client limits"],ans:1,
 exp:`Between the GET and the INCR, other instances read the old value too. Atomic operations inside Redis make the limit hold across all instances, as in the lab's token bucket.`},
{id:'system-design-d-10',title:`Events out of order`,
 symptom:`Collateral service received for CP-7:
  CallSettled  (offset 811, partition 4)
  CallIssued   (offset 102, partition 1)
Status ended as ISSUED for a settled call.`,
 file:`EventPublisher.java`,lang:`java`,code:`producer.send(new ProducerRecord<>("margin-events", UUID.randomUUID().toString(), json));   // look here`,
 opts:["Kafka reordered a partition during a leader election on the broker","Each event gets a random key, so one call's events land in different partitions","The consumer is too fast and processes the second event before the first arrives","Use more partitions so each call's events are spread out and processed in parallel"],ans:1,
 exp:`Kafka orders messages only within a partition. Keying by the entity whose order matters keeps its events in one partition, in order.`}
];
