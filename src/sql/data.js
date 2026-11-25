/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'model',short:'Keys and money',title:`Keys, constraints and money in a ledger schema`,
 body:[
  `A ledger is only as trustworthy as the rules the database itself enforces. Use [[numeric(18,2)]] for money, never floating point. Put a primary key on every table, a [[UNIQUE]] constraint on the idempotency key that arrives from upstream (in the lab, [[trade.ref]]), and [[CHECK]] constraints for rules a single row can break (quantity not zero, price above zero, status in a fixed list). Foreign keys keep entries attached to real trades and accounts.`,
  `Postgres creates an index for a primary key or unique constraint but not for a foreign key. The referencing column is yours to index, and without one every delete or key update on the parent table has to scan the child table. In the lab a delete of one unreferenced trade took about 13 ms without an index on [[ledger_entry.trade_id]] and about 0.12 ms with it. Double entry (every trade's two legs sum to zero) is a rule across rows, so it needs a constraint trigger or a periodic reconciliation query, not a CHECK.`],
 analogy:`Like validation in a typed API, but enforced at the last gate: whatever application, script or migration writes the data, the same rules apply.`,
 codes:[
  {file:'Instead of: money as a float, no key on the reference',lang:'sql',code:`create table trade (
  id    bigserial primary key,
  ref   text,                 -- upstream retries create duplicates
  price double precision      -- 0.1 + 0.2 <> 0.3
);`},
  {file:'Try: exact numbers, unique idempotency key, indexed foreign key',lang:'sql',code:`create table trade (
  id    bigint generated always as identity primary key,
  ref   text not null unique,
  price numeric(18,4) not null check (price > 0)
);
create index on ledger_entry (trade_id);   -- the FK column is not indexed for you`}],
 say:`I let the database enforce what must never be false: exact numeric types, unique idempotency keys, checks, and foreign keys with their own index.`},

{id:'planner',short:'Planner',title:`The planner, cost estimates and statistics`,
 body:[
  `SQL says what you want; the planner chooses how. It enumerates plans (which indexes, which join order and method), prices each with a cost model, and runs the cheapest. The prices rest on statistics collected by [[ANALYZE]] (autovacuum runs it for you): per column, the number of distinct values, the most common values with their frequencies, a histogram of the rest, and the correlation between value order and physical order.`,
  `Because the estimate is the input, bad statistics give bad plans. The planner assumes columns are independent, so when they are not, it multiplies selectivities and guesses far too low. In the lab, three predicates that all describe the same instrument gave an estimate near 3,500 rows against 27,394 actual. [[CREATE STATISTICS ... (dependencies)]] teaches it the relationship (estimate 26,470 afterwards). A large mismatch does not always change the plan, but it is the first thing to check when a plan looks wrong.`],
 analogy:`A route planner that only knows average speeds per road: usually fine, badly wrong when it does not know that two roads close together every morning.`,
 codes:[
  {file:'Instead of: hoping the planner works out the correlation',lang:'sql',code:`select count(*) from trade
where instrument = 'GILT10' and market = 'XLON' and ccy = 'GBP';
-- planner multiplies 1/12 x 1/3 x 1/3 and expects about 3,500 rows; 27,394 match`},
  {file:'Try: tell it the columns depend on each other',lang:'sql',code:`create statistics trade_instr_dep (dependencies)
  on instrument, market, ccy from trade;
analyze trade;      -- estimate now about 26,470`}],
 say:`Plans are only as good as the row estimates, so I compare estimated with actual rows first and fix statistics before I reach for hints.`},

{id:'explain',short:'EXPLAIN',title:`Reading EXPLAIN (ANALYZE, BUFFERS)`,
 body:[
  `[[EXPLAIN]] shows the chosen plan with estimated costs and rows; [[EXPLAIN ANALYZE]] also runs the statement and shows actual time and rows for every node. Read each node for three things: the node type (Seq Scan, Index Scan, Bitmap Heap Scan, Hash Join...), estimated against actual rows, and, with [[BUFFERS]], how many 8 kB pages were found in shared buffers (hit) or had to be read. Actual time and rows are per loop, so multiply by [[loops]] for nodes inside a nested loop.`,
  `Buffers are a steadier measure than milliseconds, because time depends on what is cached. In the lab a plain index scan of 20% of the table touched 51,522 buffers and a bitmap scan of the same rows touched about 4,000. Remember that ANALYZE really executes the statement: wrap an UPDATE or DELETE in a transaction and roll it back. Look for [[Rows Removed by Filter]] (work done and thrown away) and big gaps between estimated and actual rows.`],
 analogy:`A profiler for a query: the plan is the call tree, buffers are the allocations, and loops are how many times each function was called.`,
 codes:[
  {file:'Instead of: timing the query from the application',lang:'sql',code:`-- "it takes 2 seconds", no idea where the time goes
select count(*) from trade where account_id < 400;`},
  {file:'Try: look at the plan with buffers, safely for writes',lang:'sql',code:`begin;
explain (analyze, buffers)
  update trade set qty = qty where id between 1000 and 1099;
rollback;                      -- ANALYZE really ran the update`}],
 say:`I read the plan bottom-up and compare estimated with actual rows and buffers; milliseconds alone depend on the cache.`},

{id:'btree',short:'B-tree indexes',title:`B-tree indexes and column order`,
 body:[
  `A B-tree index keeps entries sorted, so it serves equality, ranges and ORDER BY on its leading columns. For a composite index the order matters: equality columns first, then the range column. The index [[(account_id, trade_date)]] jumps to one account and reads a contiguous run of dates; the index [[(trade_date, account_id)]] has to scan the whole date range and check the account inside it. In the lab the same query took 0.03 ms with the first and about 0.6 ms with the second.`,
  `An index is not free. Every insert and every non-HOT update must maintain every index, and each index takes space: the 300,000-row trade table carried about 15 MB of indexes beside 31 MB of data before the lab added more. An index nothing reads costs writes for nothing, so check [[pg_stat_user_indexes.idx_scan]] before adding another (but keep the ones that back a primary key or unique constraint).`],
 analogy:`A phone book sorted by surname then first name: great for "Patel, A", useless for "everyone named Anita".`,
 codes:[
  {file:'Instead of: range column first',lang:'sql',code:`create index on trade (trade_date, account_id);
-- where account_id = 500 and trade_date >= '2026-01-01'
-- scans every entry in the date range, then checks account_id`},
  {file:'Try: equality columns first, range last',lang:'sql',code:`create index on trade (account_id, trade_date);
-- jumps to account 500, reads only its dates`}],
 say:`Equality columns lead, the range column follows, and I weigh each index against its cost on every write.`},

{id:'special',short:'Covering, partial',title:`Covering, partial and expression indexes`,
 body:[
  `Three variations make an index fit the query. A covering index adds payload columns with [[INCLUDE]], so the query can be answered from the index alone (an index-only scan). That only works for pages the visibility map marks all-visible, which VACUUM maintains; the lab shows [[Heap Fetches: 0]] after a vacuum. A partial index has a [[WHERE]] clause and holds only matching rows: the index on pending trades was 56 kB against 2,200 kB for a full index on the same column. An expression index stores a computed value for queries that use the same expression.`,
  `The expression in the query must match the index exactly, and the function must be immutable. In the lab, [[lower(ref) = 't00012345']] ignored the index on [[ref]] and scanned all 300,000 rows (about 17 ms), and an index on [[lower(ref)]] cut it to about 0.02 ms. An attempt to index [[date_trunc('month', trade_date)]] was rejected because that expression depends on the time zone and is not immutable. Other index types exist for other jobs: GIN for arrays, jsonb and full text, GiST for ranges and exclusion constraints, BRIN for huge append-only tables ordered by the indexed column.`],
 analogy:`A pre-cut cheat sheet: one card for just the questions that come up, or one with the answer already written on it.`,
 codes:[
  {file:'Instead of: a function hides the index',lang:'sql',code:`select * from trade where lower(ref) = 't00012345';   -- seq scan, about 17 ms
select count(*) from trade
where date_trunc('month', trade_date) = date '2026-03-01';  -- filters every index entry`},
  {file:'Try: match the index, or use a range on the bare column',lang:'sql',code:`create index on trade (lower(ref));                   -- about 0.02 ms
select count(*) from trade
where trade_date >= date '2026-03-01' and trade_date < date '2026-04-01';
create index on trade (account_id, trade_date) include (qty);   -- index-only scans
create index on trade (settle_date) where status = 'pending';   -- 56 kB`}],
 say:`I make the index match the query: covering for hot reads, partial for a small active subset, expression when the query applies a function.`},

{id:'scans',short:'Scan types',title:`Sequential, index and bitmap scans`,
 body:[
  `A sequential scan reads the whole table in order. An index scan follows the index and fetches each matching row from the table, in index order. A bitmap scan collects all matching row locations from the index first, sorts them into table order, then reads each page once. The planner picks by estimated selectivity and by [[correlation]], the statistic that says whether index order matches physical order.`,
  `The lab shows both sides. One week of trades (1.3%) took 15 ms by sequential scan and 0.27 ms by index. Half the table by the [[trade_date]] index was still cheap, because that column has correlation 1.0 and the rows sit together. A scattered column (correlation near 0), 20% of rows by [[account_id]], was best as a bitmap scan (about 4,000 page visits); a forced plain index scan touched 51,522 buffers. Defaults assume spinning disks ([[random_page_cost]] 4); on SSD, values nearer 1.1 to 2 are common, but change it only against measurements.`],
 analogy:`Finding every book by one author: walk the whole library, or look up each title and run to its shelf, or write all the shelf numbers down, sort them, and make one pass.`,
 codes:[
  {file:'Instead of: forcing the index everywhere',lang:'sql',code:`set enable_seqscan = off;       -- "the index is always faster"
select count(*), sum(qty) from trade where account_id < 400;   -- 51,522 buffers`},
  {file:'Try: let the planner choose, give it correct statistics',lang:'sql',code:`reset enable_seqscan;
explain (analyze, buffers)
select count(*), sum(qty) from trade where account_id < 400;   -- Bitmap Heap Scan, about 4,000 pages
select attname, correlation from pg_stats where tablename = 'trade';`}],
 say:`Index versus sequential versus bitmap is a cost decision driven by selectivity and correlation; I measure before I override it.`},

{id:'joins',short:'Join methods',title:`Nested loop, hash and merge joins`,
 body:[
  `A nested loop takes each row from the outer input and probes the inner input, ideally through an index: excellent when the outer side is small. A hash join builds a hash table on one input (the smaller) and streams the other past it: the usual choice for large equi-joins, but it wants memory, and when the table does not fit in [[work_mem]] it is split into batches that spill to disk. A merge join needs both inputs sorted on the join key and is cheap when an index already provides that order.`,
  `The choice follows the row estimates. In the lab, a join of about 5,500 pending trades to their ledger entries used a nested loop (3.9 ms) and the planner's rejected alternative, a hash join that scans all 600,000 entries, took 35 ms. The estimate there was 2 rows against 5,494 actual, and the plan was still right at this size, which is the point: a wrong estimate is a warning, not proof of a bad plan. On much larger tables the same error is what turns a hash join into a nested loop that never finishes.`],
 analogy:`Matching name tags to guests: ask each guest to find their tag (nested loop), put all the tags in a bowl first (hash), or sort both lists and walk down them together (merge).`,
 codes:[
  {file:'Instead of: guessing the join method',lang:'sql',code:`/*+ NestedLoop(t e) */          -- Postgres ignores hints; people reach for
select count(*) from trade t join ledger_entry e on e.trade_id = t.id;`},
  {file:'Try: look at what was chosen and what was rejected',lang:'sql',code:`explain (analyze) select count(*) from trade t join ledger_entry e on e.trade_id = t.id
where t.status = 'pending';
set enable_nestloop = off;       -- diagnostic only: see the alternative's cost
explain (analyze) select count(*) from trade t join ledger_entry e on e.trade_id = t.id
where t.status = 'pending';`}],
 say:`Join method follows row estimates, so I check estimates, indexes on join keys and work_mem before I think about forcing anything.`},

{id:'patterns',short:'SQL patterns',title:`SQL patterns a ledger needs`,
 body:[
  `Window functions compute across rows without collapsing them: [[sum(amount) over (order by posted_at, id)]] is a running balance. A recursive CTE walks a hierarchy such as desk, fund and client. Since PostgreSQL 12 a plain CTE referenced once is inlined into the main query, so it is not an optimisation fence unless you write [[MATERIALIZED]]. [[INSERT ... ON CONFLICT DO NOTHING]] (or DO UPDATE) makes a retried message idempotent: in the lab the second delivery of the same [[ref]] returned no row and left one row in the table.`,
  `Two traps appear in code review. SQL uses three-valued logic, so [[x NOT IN (list containing NULL)]] is never true: the lab query returned 0 rows where NOT EXISTS returned 1,938. And [[OFFSET]] paging reads and discards every skipped row: page 5,000 took about 23 ms and 4,295 buffers, while keyset paging ([[where (trade_date, id) > (last_date, last_id)]]) took 0.02 ms and 5 buffers, and stays flat however deep you go.`],
 analogy:`NOT IN with a NULL is a guest list with one name written as "someone": nobody can be proven absent from it.`,
 codes:[
  {file:'Instead of: NOT IN and OFFSET',lang:'sql',code:`select count(*) from account
where id not in (select account_id from blocked);       -- 0 rows if blocked has a NULL
select id from trade order by trade_date, id offset 250000 limit 50;   -- reads 250,050 rows`},
  {file:'Try: NOT EXISTS and keyset paging',lang:'sql',code:`select count(*) from account a
where not exists (select 1 from blocked b where b.account_id = a.id);   -- 1,938
select id from trade where (trade_date, id) > ('2026-03-31', 250000)
order by trade_date, id limit 50;                                       -- 5 buffers`}],
 say:`I use NOT EXISTS, keyset paging and ON CONFLICT by default, and I know a CTE is no longer a fence unless I make it one.`},

{id:'mvcc',short:'MVCC',title:`MVCC: row versions and snapshots`,
 body:[
  `Postgres never overwrites a row in place. An UPDATE writes a new row version in the table and marks the old one as ended; a DELETE only marks the row ended. Each version carries [[xmin]] (the transaction that created it) and [[xmax]] (the one that ended it). A snapshot is the set of transactions that had committed when it was taken, and a query sees exactly the versions that snapshot can see. Readers therefore never block writers and writers never block readers.`,
  `The lab shows it with pageinspect: two updates left three versions on one page, linked by [[ctid]], and a reader in a repeatable-read transaction still saw 650.00 after another session had committed a deposit (5,650.00 for everyone else). The cost is that old versions pile up until VACUUM removes them, which is why long transactions, unused replication slots and updates to hot rows show up as bloat. An update that changes no indexed column and fits on the same page is a HOT update and needs no new index entries.`],
 analogy:`Git for rows: an update commits a new version, every transaction reads from the commit that was current when it began, and garbage collection removes commits nobody can reach.`,
 codes:[
  {file:'Instead of: assuming an update changes the row in place',lang:'sql',code:`update balance set amount = amount - 250 where account_id = 1;
-- "the row is now 750": there are two versions on the page until VACUUM`},
  {file:'Try: look at the versions',lang:'sql',code:`create extension pageinspect;
select lp, t_xmin, t_xmax, t_ctid,
       (t_infomask2 & 16384) > 0 as hot_updated
from heap_page_items(get_raw_page('balance', 0));`}],
 say:`Updates create new row versions and readers use snapshots, so reads never block writes, and VACUUM pays the bill later.`},

{id:'isolation',short:'Isolation levels',title:`Isolation levels, anomalies and retries`,
 body:[
  `Postgres implements three behaviours: READ COMMITTED (the default; every statement takes a fresh snapshot, and READ UNCOMMITTED behaves the same), REPEATABLE READ (one snapshot for the whole transaction, which also prevents phantoms in Postgres) and SERIALIZABLE (snapshots plus tracking of read and write dependencies, so the outcome equals some serial order). Each level allows fewer anomalies and aborts more transactions with SQLSTATE 40001 that the application must retry.`,
  `The lab reproduced the two classic ledger bugs. Lost update at READ COMMITTED: two sessions each read 100.00, wrote back +10 and +20, and the balance ended 120.00 instead of 130.00; the fixes are an atomic [[set bal = bal + 20]] or [[SELECT ... FOR UPDATE]]. Write skew: two sessions each checked that the two accounts together held 200, each withdrew 150 from a different account, and at REPEATABLE READ both committed for a total of -100. At SERIALIZABLE the second commit failed with 40001, and on retry the check refused the withdrawal.`],
 analogy:`Two clerks each check that the vault has enough cash, then each take half out. Each looked at a true fact that the other was about to change.`,
 codes:[
  {file:'Instead of: read in the application, write back',lang:'sql',code:`select bal from cash where id = 1;          -- both sessions read 100
update cash set bal = 110 where id = 1;     -- app computed 100 + 10
update cash set bal = 120 where id = 1;     -- other app computed 100 + 20: a deposit is lost`},
  {file:'Try: atomic update, or serializable plus a retry loop',lang:'sql',code:`update cash set bal = bal + 20 where id = 1;      -- the row lock serialises the writers
-- invariant across rows: begin isolation level serializable; ... ; commit;
-- on SQLSTATE 40001, roll back and run the whole transaction again`}],
 say:`I pick the level by the invariant: atomic updates for single rows, SELECT FOR UPDATE for read-then-write, serializable with a retry loop for rules across rows.`},

{id:'locks',short:'Row and table locks',title:`Row locks, table locks and SKIP LOCKED`,
 body:[
  `Writers take row-level locks, stored in the row version itself, so locking a million rows does not fill a lock table. [[SELECT ... FOR UPDATE]] locks the rows you read; [[FOR NO KEY UPDATE]], [[FOR SHARE]] and [[FOR KEY SHARE]] are weaker. [[NOWAIT]] fails at once instead of waiting and [[SKIP LOCKED]] skips rows another session holds, which turns a table into a safe work queue. Table-level locks have eight modes; plain reads take ACCESS SHARE, and most ALTER TABLE forms take ACCESS EXCLUSIVE, which conflicts with everything.`,
  `In the lab, worker 1 claimed ids 1 to 3 and worker 2, using SKIP LOCKED, claimed 4 to 6; a third worker without SKIP LOCKED waited and hit the 300 ms lock_timeout (SQLSTATE 55P03). To see who blocks whom, join [[pg_stat_activity]] with [[pg_blocking_pids(pid)]] and look at [[pg_locks]]. Set [[lock_timeout]] on migrations and [[idle_in_transaction_session_timeout]] on applications.`],
 analogy:`A restaurant kitchen with order tickets: each cook takes the next ticket nobody has picked up (SKIP LOCKED) rather than queueing at the first one.`,
 codes:[
  {file:'Instead of: every worker queues on the same rows',lang:'sql',code:`select id from settle_queue where state = 'new'
order by id limit 3 for update;       -- second worker waits for the first to commit`},
  {file:'Try: claim without waiting',lang:'sql',code:`select id from settle_queue where state = 'new'
order by id limit 3 for update skip locked;   -- worker 2 gets the next rows
select pid, pg_blocking_pids(pid), wait_event_type, left(query, 40)
from pg_stat_activity where wait_event_type = 'Lock';`}],
 say:`I claim work with SKIP LOCKED, find blockers with pg_blocking_pids, and always set lock_timeout on anything that takes a heavy lock.`},

{id:'deadlock',short:'Deadlocks, DDL queue',title:`Deadlocks and the DDL lock queue`,
 body:[
  `A deadlock is a cycle: transaction A holds row 1 and wants row 2, transaction B holds row 2 and wants row 1. Postgres notices after [[deadlock_timeout]] (1 s by default), aborts one of them with SQLSTATE 40P01 and lets the other continue. In the lab one of two opposite-order transfers failed with "deadlock detected"; when both locked the lowest id first, both committed. A fixed lock order, and short transactions, prevent them.`,
  `The quieter outage is the lock queue. A migration such as [[ALTER TABLE ... ADD COLUMN]] needs ACCESS EXCLUSIVE, so it waits for every earlier transaction on that table, including one that merely read a row and then sat idle in a transaction. While it waits, every later query on the table queues behind it. In the lab the ALTER waited behind one idle session and a plain SELECT waited behind the ALTER, about 1 s until the idle session ended. With [[lock_timeout = '300ms']] the ALTER gave up and the SELECT was held up only about 0.2 s.`],
 analogy:`A one-lane bridge: a single wide load that must cross alone waits for the bridge to empty, and every car behind it waits for the wide load.`,
 codes:[
  {file:'Instead of: a migration with no timeout',lang:'sql',code:`alter table trade add column review_flag boolean;
-- waits behind an idle-in-transaction session; every query on trade waits behind it`},
  {file:'Try: fail fast and retry in a quiet moment',lang:'sql',code:`set lock_timeout = '300ms';
alter table trade add column review_flag boolean;     -- 55P03 if it cannot get the lock quickly
-- and in the application: idle_in_transaction_session_timeout = '30s'`}],
 say:`Deadlocks come from inconsistent lock order; migrations queue everyone, so I run them with a lock_timeout and retry.`},

{id:'vacuum',short:'VACUUM, bloat',title:`VACUUM, autovacuum, bloat and HOT updates`,
 body:[
  `VACUUM removes row versions that no snapshot can see, marks their space reusable, updates the visibility map and freezes old transaction ids. Autovacuum runs it when dead rows exceed [[autovacuum_vacuum_threshold]] (50) plus [[autovacuum_vacuum_scale_factor]] (0.2) times the row count: for the 600,000-row ledger_entry about 120,050 dead rows, which is a lot, so busy large tables often get a smaller per-table scale factor (0.02 gives about 12,050). A plain VACUUM does not shrink the file; [[VACUUM FULL]] rewrites it under an exclusive lock.`,
  `A cleanup is limited by the oldest snapshot anywhere. In the lab, after 5 more rounds of updates on a table, VACUUM with one old repeatable-read transaction open reported 10,000 dead row versions not yet removable; once that transaction ended, all 10,000 were removed. Updates that keep the row on the same page and change no indexed column are HOT: with fillfactor 100, 4,541 of 40,000 updates were HOT and the table grew to 1,912 kB; with fillfactor 70, 37,515 were HOT and it stayed at 336 kB.`],
 analogy:`Dishes in a restaurant: autovacuum is the dishwasher, but it cannot clean a plate a customer is still holding.`,
 codes:[
  {file:'Instead of: ignoring the long-lived transaction',lang:'sql',code:`begin transaction isolation level repeatable read;
select count(*) from account;     -- then the report script waits on a user for an hour
-- vacuum: "10000 are dead but not yet removable"`},
  {file:'Try: bound it, tune the hot table, watch the horizon',lang:'sql',code:`alter system set idle_in_transaction_session_timeout = '60s';
alter table hot_acct set (fillfactor = 70, autovacuum_vacuum_scale_factor = 0.02);
select pid, state, now() - xact_start as age, backend_xmin
from pg_stat_activity where backend_xmin is not null order by age desc;`}],
 say:`Bloat comes from dead versions that cannot be cleaned, so I hunt long transactions and unused slots before I tune autovacuum.`},

{id:'partition',short:'Partitioning',title:`Declarative partitioning and retention`,
 body:[
  `Partitioning splits one logical table into physical child tables by range, list or hash. The planner prunes partitions the query cannot match, so a month of data touches one partition: the lab's one-month query scanned 1 of 19 partitions (2.2 ms) and 19 of 19 with pruning switched off (about 18 ms). The bigger win is operational: retention becomes [[DETACH PARTITION]] plus [[DROP TABLE]], which writes no dead rows, instead of a huge DELETE followed by VACUUM. Removing three months took about 5 ms by partition against 14 ms for the DELETE (with 600,000 rows; the gap grows with volume).`,
  `The rules to remember: a primary key or unique constraint must include every partition key column (the lab's unique index on [[id]] alone failed with SQLSTATE 0A000), so uniqueness is only per partition key; queries that do not filter on the key scan every partition (the account_id query scanned 19 of 19); and thousands of partitions slow planning. Partition for pruning and retention, not as a general speed-up.`],
 analogy:`Monthly archive boxes instead of one giant filing cabinet: finding March means opening one box, and shredding last year means throwing out boxes.`,
 codes:[
  {file:'Instead of: delete the old rows',lang:'sql',code:`delete from ledger_entry where posted_at < '2025-04-01';
-- millions of dead versions, WAL, then VACUUM; the file does not shrink`},
  {file:'Try: range partitions by month, detach and drop',lang:'sql',code:`create table entry_p (id bigint, posted_at timestamptz not null, amount numeric(18,2),
  primary key (id, posted_at)) partition by range (posted_at);
create table entry_p_2026_03 partition of entry_p
  for values from ('2026-03-01') to ('2026-04-01');
alter table entry_p detach partition entry_p_2025_01;
drop table entry_p_2025_01;`}],
 say:`I partition by time for pruning and cheap retention, accept that unique keys must include the partition column, and do not expect speed-ups for queries that ignore the key.`},

{id:'wal',short:'WAL, durability',title:`WAL, checkpoints, durability and replication`,
 body:[
  `Postgres writes every change to the write-ahead log (WAL) and flushes it before it reports a commit; data pages reach disk later, at checkpoints or when evicted. After a crash it replays the WAL from the last checkpoint. That ordering is why a commit is durable although the table files lag behind, and why the WAL is also the basis for physical (streaming) replication, point-in-time recovery from a base backup plus archived WAL, and logical replication that decodes changes per table.`,
  `Durability is tunable. [[synchronous_commit = on]] (the default) waits for the local flush; [[off]] returns earlier and can lose the last fraction of a second of commits after a crash, but cannot corrupt the database; with synchronous replication a commit can also wait for a standby. Writes cost WAL: [[EXPLAIN (ANALYZE, WAL)]] in the lab showed 723 records and 68,712 bytes for an update of 100 rows in a table with several indexes. More indexes and more updates mean more WAL, more replication traffic and more disk I/O at checkpoints. Three uses of the same log are worth telling apart. Streaming replication ships WAL to a standby that replays it, copying the whole cluster at the same major version (from the PostgreSQL documentation; the lab build has no pg_basebackup, so it was not run). Logical replication publishes row changes for chosen tables to a subscriber, which can be another server or version: in the lab, a subscription copied the 3 existing rows and later inserts, a DELETE on the publisher emptied the subscriber too, and ALTER TABLE ADD COLUMN was not replicated, so the schemas drifted. And point-in-time recovery restores a base backup and replays archived WAL to a chosen time, which is what undoes a bad DELETE that replication copies straight to the copy: the lab archived 2 WAL segments, ran the DELETE, and a restore to the timestamp recorded just before it came up with rows 1, 2 and 3.`],
 analogy:`A ship's log written before the cargo is moved: if the ship goes down mid-move, the log says exactly what was done and what was not.`,
 codes:[
  {file:'Instead of: turning off durability to fix slow commits',lang:'sql',code:`alter system set fsync = off;      -- a crash can corrupt the whole cluster
alter system set synchronous_commit = off;   -- loses recent commits, keeps consistency`},
  {file:'Try: measure the write cost, then batch or tune deliberately',lang:'sql',code:`begin;
explain (analyze, wal) update trade set qty = qty where id between 1000 and 1099;
rollback;
-- fewer, larger transactions; group commits; fewer indexes; then consider synchronous_commit per transaction`}],
 say:`A commit is durable once its WAL is flushed; I trade durability for speed per transaction, never by disabling fsync, and I count the WAL cost of each extra index.`}
];
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Start PostgreSQL 17 and load a settlement ledger`,
 what:`Build a settlement database for a trading desk: accounts that form a tree (desk, fund, client), instruments, 300,000 trades, and 600,000 ledger entries (two legs per trade, so every trade balances to zero). The server is a real PostgreSQL 17.12 binary for macOS arm64 started from [[src/labs/sql/start.sh]] on port 54317, with no Docker; the lab is Python with psycopg 3. The data is synthetic and generated with a fixed seed, so counts such as 27,394 trades for one instrument are the same on every run.`,
 files:[{name:`start.sh`,lang:`sh`,code:`#!/bin/sh
# Starts the local PostgreSQL 17 used by the lab (binaries in ../../../.tools/pg17, data in ./.pgdata, port 54317).
set -e
cd "$(dirname "$0")"
PG="$(cd ../../.. && pwd)/.tools/pg17"
D="$PWD/.pgdata"
if [ ! -d "$D" ]; then
  "$PG/bin/initdb" -D "$D" -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
fi
if ! "$PG/bin/pg_ctl" -D "$D" status >/dev/null 2>&1; then
  "$PG/bin/pg_ctl" -D "$D" -l "$PWD/pg.log" -w \\
    -o "-p 54317 -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp -c shared_preload_libraries=pg_stat_statements -c shared_buffers=256MB -c max_connections=50 -c log_lock_waits=on -c track_io_timing=on" start >/dev/null
fi
echo "PostgreSQL ready on 127.0.0.1:54317"`},
  {name:`ledger/schema.sql`,lang:`sql`,code:`-- Settlement ledger: accounts form a tree, trades settle, every trade posts two ledger entries (double entry).
create table account (
  id        int primary key,
  name      text not null unique,
  kind      text not null check (kind in ('desk', 'fund', 'client')),
  parent_id int references account (id)
);

create table instrument (
  code   text primary key,
  market text not null,
  ccy    char(3) not null
);

create table trade (
  id          bigint generated always as identity primary key,
  ref         text not null unique,                 -- idempotency key from the upstream system
  account_id  int not null references account (id),
  instrument  text not null references instrument (code),
  market      text not null,                        -- denormalised on purpose: it is a function of instrument
  ccy         char(3) not null,
  qty         int not null check (qty <> 0),
  price       numeric(18, 4) not null check (price > 0),
  trade_date  date not null,
  settle_date date not null,
  status      text not null check (status in ('pending', 'settled', 'failed')),
  created_at  timestamptz not null default now()
);

create table ledger_entry (
  id         bigint generated always as identity primary key,
  trade_id   bigint not null references trade (id),   -- note: no index on the foreign key yet
  account_id int not null references account (id),
  amount     numeric(18, 2) not null,                 -- signed: debits negative, credits positive
  posted_at  timestamptz not null,
  memo       text
);`},
  {name:`ledger/seed.sql (trades and entries)`,lang:`sql`,code:`-- 300,000 trades; ids rise with trade_date, so the table is physically ordered by date
insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status)
select 'T' || lpad(g::text, 8, '0'), 61 + (random() * 1939)::int, i.code, i.market, i.ccy,
       (1 + random() * 999)::int * case when random() < 0.5 then 1 else -1 end,
       round((50 + random() * 150)::numeric, 4),
       d, d + 2,
       case when d > date '2026-06-20' then 'pending' when random() < 0.01 then 'failed' else 'settled' end
from (select g, date '2025-01-01' + (g * 546 / 300000) as d, 1 + (random() * 11)::int as k from generate_series(0, 299999) g) s
join (select code, market, ccy, row_number() over (order by code) as k from instrument) i using (k);

-- two entries per trade: client leg and desk cash leg
insert into ledger_entry (trade_id, account_id, amount, posted_at, memo)
select t.id, t.account_id, -round(t.qty * t.price, 2), t.settle_date + time '09:00' + random() * interval '8 hours', 'settlement'
from trade t;
insert into ledger_entry (trade_id, account_id, amount, posted_at, memo)
select t.id, 1 + (t.id % 10)::int, round(t.qty * t.price, 2), t.settle_date + time '09:00' + random() * interval '8 hours', 'settlement'
from trade t;`},
  {name:`cmds/setup.py`,lang:`py`,code:`# Create the database, the schema and 300,000 trades with 600,000 ledger entries
a = psycopg.connect(f"{DSN} dbname=postgres", autocommit=True)
a.execute("drop database if exists ledger with (force)")
a.execute("create database ledger")
c = connect()
c.execute(open("ledger/schema.sql").read())
t = time.perf_counter()
c.execute(open("ledger/seed.sql").read())
print(f"seeded in {time.perf_counter() - t:.1f} s")
show(c, "select version()")
show(c, """select relname as table, reltuples::bigint as rows, pg_size_pretty(pg_table_size(oid)) as heap,
                  pg_size_pretty(pg_indexes_size(oid)) as indexes
           from pg_class where relname in ('account','instrument','trade','ledger_entry') order by 2 desc""")
# double entry: every trade's two legs must cancel
show(c, "select count(*) as unbalanced_trades from (select trade_id from ledger_entry group by trade_id having sum(amount) <> 0) x")`}],
 hood:`Three design choices matter later. Money is numeric, not float. The column [[trade.ref]] is unique, which will make retries idempotent. And [[ledger_entry.trade_id]] is a foreign key with no index: Postgres creates indexes for primary and unique keys but never for foreign keys. The last query is the double-entry check: no trade has legs that fail to cancel. The table sizes (31 MB of trades with 15 MB of indexes, 48 MB of entries) are what every plan in the next steps works against.`,
 run:{cmd:`$ python lab.py setup
seeded in 5.3 s
version
------------------------------------------------------------------------------------------------------------------
PostgreSQL 17.12 on aarch64-apple-darwin24.6.0, compiled by Apple clang version 17.0.0 (clang-1700.0.13.5), 64-bit
(1 row)
table        | rows   | heap   | indexes
-------------+--------+--------+--------
ledger_entry | 600000 | 48 MB  | 13 MB
trade        | 300000 | 31 MB  | 15 MB
account      | 2000   | 152 kB | 144 kB
instrument   | 12     | 16 kB  | 16 kB
(4 rows)
unbalanced_trades
-----------------
0
(1 row)`}},

{title:`Read a plan: when an index helps and when it does not`,
 what:`Run the same kind of query through EXPLAIN (ANALYZE, BUFFERS) four ways: one week of trades with no index, with an index, half the table by a column whose order matches the disk, and 20% of the table by a scattered column, letting the planner choose and then forcing a plain index scan.`,
 files:[{name:`cmds/scan.py`,lang:`py`,code:`# Read a plan: sequential scan, index scan, and where the index stops helping
c = connect()
c.execute("drop index if exists trade_date_idx, trade_account_idx")
c.execute("set max_parallel_workers_per_gather = 0")
week = "select count(*), sum(qty) from trade where trade_date between '2026-03-01' and '2026-03-07'"
print("-- no index: one week of trades (1.3% of the table)")
explain(c, week)
c.execute("create index trade_date_idx on trade (trade_date)")
print("\\n-- with an index on trade_date: the same week")
explain(c, week)
# trade_date is perfectly correlated with the physical row order, so even half the table is cheap by index
half = "select count(*), sum(qty) from trade where trade_date between '2025-01-01' and '2025-09-30'"
print("\\n-- trade_date index, nine months (50% of rows): rows sit next to each other on disk")
explain(c, half)
# account_id is scattered: matching rows are spread over every page
c.execute("create index trade_account_idx on trade (account_id)")
scattered = "select count(*), sum(qty) from trade where account_id < 400"
print("\\n-- account_id < 400 (about 20% of rows, scattered over every page): the planner's choice")
explain(c, scattered)
c.execute("set enable_seqscan = off; set enable_bitmapscan = off")
print("\\n-- the same query with seq scan and bitmap scan forbidden: a plain index scan")
explain(c, scattered)
c.execute("reset enable_seqscan; reset enable_bitmapscan")
show(c, "select attname, n_distinct, correlation from pg_stats where tablename = 'trade' and attname in ('trade_date','account_id') order by 1")`}],
 hood:`One week (1.3% of rows) took about 15 ms and 4,000 buffers by sequential scan and 0.27 ms and 57 buffers by index. Half the table by the [[trade_date]] index was still only about 10 ms, because that column has correlation 1.0: matching rows sit next to each other, so each page is read once. The [[account_id]] column has correlation near 0. For 20% of rows the planner chose a bitmap scan (about 4,050 buffers, 6 ms) and the forced plain index scan touched 51,522 buffers. The two last queries differ little in milliseconds here because everything is cached, but buffers show the real I/O difference. Times depend on the machine; the buffer counts do not.`,
 run:{cmd:`$ python lab.py scan
-- no index: one week of trades (1.3% of the table)
Aggregate  (cost=8519.53..8519.54 rows=1 width=16) (actual time=26.852..26.852 rows=1 loops=1)
  Buffers: shared hit=4000
  ->  Seq Scan on trade  (cost=0.00..8500.00 rows=3906 width=4) (actual time=20.750..26.734 rows=3846 loops=1)
        Filter: ((trade_date >= '2026-03-01'::date) AND (trade_date <= '2026-03-07'::date))
        Rows Removed by Filter: 296154
        Buffers: shared hit=4000
Execution Time: 26.877 ms

-- with an index on trade_date: the same week
Aggregate  (cost=169.95..169.96 rows=1 width=16) (actual time=0.395..0.395 rows=1 loops=1)
  Buffers: shared hit=52 read=5
  ->  Index Scan using trade_date_idx on trade  (cost=0.30..150.42 rows=3906 width=4) (actual time=0.009..0.216 rows=3846 loops=1)
        Index Cond: ((trade_date >= '2026-03-01'::date) AND (trade_date <= '2026-03-07'::date))
        Buffers: shared hit=52 read=5
Execution Time: 0.404 ms

-- trade_date index, nine months (50% of rows): rows sit next to each other on disk
Aggregate  (cost=6318.92..6318.93 rows=1 width=16) (actual time=15.028..15.028 rows=1 loops=1)
  Buffers: shared hit=2002 read=136
  ->  Index Scan using trade_date_idx on trade  (cost=0.30..5567.20 rows=150345 width=4) (actual time=0.003..8.092 rows=150000 loops=1)
        Index Cond: ((trade_date >= '2025-01-01'::date) AND (trade_date <= '2025-09-30'::date))
        Buffers: shared hit=2002 read=136
Execution Time: 15.032 ms

-- account_id < 400 (about 20% of rows, scattered over every page): the planner's choice
Aggregate  (cost=5512.18..5512.19 rows=1 width=16) (actual time=8.178..8.178 rows=1 loops=1)
  Buffers: shared hit=4000 read=46
  ->  Bitmap Heap Scan on trade  (cost=589.18..5248.47 rows=52743 width=4) (actual time=1.525..5.935 rows=52435 loops=1)
        Recheck Cond: (account_id < 400)
        Heap Blocks: exact=4000
        Buffers: shared hit=4000 read=46
        ->  Bitmap Index Scan on trade_account_idx  (cost=0.00..576.00 rows=52743 width=0) (actual time=1.191..1.191 rows=52435 loops=1)
              Index Cond: (account_id < 400)
              Buffers: shared read=46
Execution Time: 8.190 ms

-- the same query with seq scan and bitmap scan forbidden: a plain index scan
Aggregate  (cost=17366.51..17366.52 rows=1 width=16) (actual time=11.186..11.186 rows=1 loops=1)
  Buffers: shared hit=51522
  ->  Index Scan using trade_account_idx on trade  (cost=0.42..17102.80 rows=52743 width=4) (actual time=0.004..8.494 rows=52435 loops=1)
        Index Cond: (account_id < 400)
        Buffers: shared hit=51522
Execution Time: 11.193 ms
attname    | n_distinct | correlation
-----------+------------+------------
account_id | 1940.0     | 0.006416593
trade_date | 546.0      | 1.0
(2 rows)`}},

{title:`Design indexes: column order, covering, partial and expression`,
 what:`Measure five index decisions on the trade table: composite column order, a covering index with INCLUDE and an index-only scan, a partial index for pending trades, a function that hides an index (and the expression index that fixes it), and the unindexed foreign key.`,
 files:[{name:`cmds/index.py`,lang:`py`,code:`# Index design: column order, covering indexes, partial indexes, functions on columns, foreign keys
c = connect()
c.execute("set max_parallel_workers_per_gather = 0")
c.execute("drop index if exists trade_date_idx, trade_account_idx, trade_acct_date, trade_date_acct, trade_cover, trade_pending")
q = "select id, qty from trade where account_id = 500 and trade_date >= '2026-01-01' and trade_date < '2026-04-01'"

def buffers(plan):
    return next(l.split("Buffers:")[1].strip() for l in plan if "Buffers:" in l and l.startswith("  "))

c.execute("create index trade_date_acct on trade (trade_date, account_id)")
print("-- index (trade_date, account_id): the range column comes first")
p1 = explain(c, q, keep=["Scan", "Index Cond", "Execution"])
c.execute("drop index trade_date_acct")
c.execute("create index trade_acct_date on trade (account_id, trade_date)")
print("\\n-- index (account_id, trade_date): equality column first, range column second")
p2 = explain(c, q, keep=["Scan", "Index Cond", "Execution"])

c.execute("create index trade_cover on trade (account_id, trade_date) include (qty)")
c.execute("drop index trade_acct_date")
c.execute("vacuum (analyze) trade")
q2 = "select qty from trade where account_id = 500 and trade_date >= '2026-01-01' and trade_date < '2026-04-01'"
print("\\n-- covering index (account_id, trade_date) INCLUDE (qty), after VACUUM set the visibility map")
explain(c, q2, keep=["Scan", "Index Cond", "Heap Fetches", "Execution"])

# partial index: only the rows the settlement worker reads
c.execute("create index trade_pending on trade (settle_date) where status = 'pending'")
c.execute("create index trade_settle_full on trade (settle_date)")
show(c, """select indexrelid::regclass as index, pg_size_pretty(pg_relation_size(indexrelid)) as size
           from pg_index where indexrelid::regclass::text in ('trade_pending','trade_settle_full') order by 1""")
c.execute("drop index trade_settle_full")

# a function on the indexed column hides the index
c.execute("create index trade_date_idx on trade (trade_date)")
print("\\n-- WHERE date_trunc('month', trade_date) = '2026-03-01': the function wraps the column")
explain(c, "select count(*) from trade where date_trunc('month', trade_date) = date '2026-03-01'", keep=["Scan", "Filter", "Execution"])
print("\\n-- the same month as a range on the bare column")
explain(c, "select count(*) from trade where trade_date >= date '2026-03-01' and trade_date < date '2026-04-01'", keep=["Scan", "Index Cond", "Execution"])
# the same trap with text: a case-insensitive lookup on a case-sensitive index
print("\\n-- WHERE lower(ref) = 't00012345': the unique index on ref cannot be used")
explain(c, "select id from trade where lower(ref) = 't00012345'", keep=["Scan", "Filter", "Execution"])
c.execute("create index trade_ref_lower on trade (lower(ref))")
print("\\n-- an expression index that matches the expression exactly")
explain(c, "select id from trade where lower(ref) = 't00012345'", keep=["Scan", "Index Cond", "Execution"])
c.execute("drop index trade_ref_lower")

# an unindexed foreign key: every parent delete scans the child table
print("\\n-- delete one trade that has no entries: the foreign key check must find child rows")
c.execute("insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status) values ('T-TEST', 61, 'UKX', 'XLON', 'GBP', 1, 1, '2026-06-30', '2026-07-02', 'pending')")
def delete_time():
    c.execute("insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status) values ('T-TEST2', 61, 'UKX', 'XLON', 'GBP', 1, 1, '2026-06-30', '2026-07-02', 'pending')")
    t = time.perf_counter(); c.execute("delete from trade where ref = 'T-TEST2'"); return (time.perf_counter() - t) * 1000
no_idx = min(delete_time() for _ in range(3))
c.execute("create index ledger_entry_trade_idx on ledger_entry (trade_id)")
with_idx = min(delete_time() for _ in range(3))
print(f"delete without an index on ledger_entry.trade_id: {no_idx:.1f} ms")
print(f"delete with that index:                          {with_idx:.2f} ms   (about {no_idx / with_idx:.0f}x faster)")
c.execute("delete from trade where ref = 'T-TEST'")`}],
 hood:`With the range column first ([[trade_date, account_id]]) the query took about 0.6 ms; with the equality column first ([[account_id, trade_date]]) about 0.03 ms. The covering index gave an index-only scan with Heap Fetches: 0 (0.018 ms) once VACUUM had set the visibility map. The partial index on pending trades was 56 kB against 2,200 kB for the full index on the same column. Wrapping the column in date_trunc made Postgres read every index entry (about 23 ms; the filter discarded 282,968 rows) against 0.7 ms for the same month as a range; lower(ref) went from a 17 ms scan to 0.015 ms with a matching expression index. An attempt to index date_trunc on a date failed because that function is not immutable. Finally the foreign key: deleting one unreferenced trade took about 13 ms without an index on [[ledger_entry.trade_id]] and 0.12 ms with it.`,
 run:{cmd:`$ python lab.py index
-- index (trade_date, account_id): the range column comes first
Index Scan using trade_date_acct on trade  (cost=0.42..1202.99 rows=26 width=12) (actual time=0.011..0.828 rows=25 loops=1)
  Index Cond: ((trade_date >= '2026-01-01'::date) AND (trade_date < '2026-04-01'::date) AND (account_id = 500))
Execution Time: 0.843 ms

-- index (account_id, trade_date): equality column first, range column second
Bitmap Heap Scan on trade  (cost=4.75..102.92 rows=26 width=12) (actual time=0.014..0.030 rows=25 loops=1)
  ->  Bitmap Index Scan on trade_acct_date  (cost=0.00..4.75 rows=26 width=0) (actual time=0.009..0.009 rows=25 loops=1)
        Index Cond: ((account_id = 500) AND (trade_date >= '2026-01-01'::date) AND (trade_date < '2026-04-01'::date))
Execution Time: 0.037 ms

-- covering index (account_id, trade_date) INCLUDE (qty), after VACUUM set the visibility map
Index Only Scan using trade_cover on trade  (cost=0.42..5.01 rows=26 width=4) (actual time=0.014..0.015 rows=25 loops=1)
  Index Cond: ((account_id = 500) AND (trade_date >= '2026-01-01'::date) AND (trade_date < '2026-04-01'::date))
  Heap Fetches: 0
Execution Time: 0.030 ms
index             | size
------------------+--------
trade_pending     | 56 kB
trade_settle_full | 2200 kB
(2 rows)

-- WHERE date_trunc('month', trade_date) = '2026-03-01': the function wraps the column
  ->  Index Only Scan using trade_date_idx on trade  (cost=0.30..7850.30 rows=1500 width=0) (actual time=24.016..31.257 rows=17032 loops=1)
        Filter: (date_trunc('month'::text, (trade_date)::timestamp with time zone) = '2026-03-01'::date)
        Rows Removed by Filter: 282968
Execution Time: 31.745 ms

-- the same month as a range on the bare column
  ->  Index Only Scan using trade_date_idx on trade  (cost=0.30..411.18 rows=17344 width=0) (actual time=0.004..0.542 rows=17032 loops=1)
        Index Cond: ((trade_date >= '2026-03-01'::date) AND (trade_date < '2026-04-01'::date))
Execution Time: 1.034 ms

-- WHERE lower(ref) = 't00012345': the unique index on ref cannot be used
Seq Scan on trade  (cost=0.00..8500.00 rows=1500 width=8) (actual time=0.948..22.311 rows=1 loops=1)
  Filter: (lower(ref) = 't00012345'::text)
  Rows Removed by Filter: 299999
Execution Time: 22.314 ms

-- an expression index that matches the expression exactly
Bitmap Heap Scan on trade  (cost=36.05..2982.92 rows=1500 width=8) (actual time=0.014..0.014 rows=1 loops=1)
  ->  Bitmap Index Scan on trade_ref_lower  (cost=0.00..35.67 rows=1500 width=0) (actual time=0.011..0.011 rows=1 loops=1)
        Index Cond: (lower(ref) = 't00012345'::text)
Execution Time: 0.020 ms

-- delete one trade that has no entries: the foreign key check must find child rows
delete without an index on ledger_entry.trade_id: 17.9 ms
delete with that index:                          0.14 ms   (about 133x faster)`}},

{title:`Statistics and join choice: when estimates are wrong`,
 what:`Ask the planner about correlated columns, fix its estimate with extended statistics, then look at a join where the estimate was off by a factor of more than 2,000 and see whether the plan was actually wrong.`,
 files:[{name:`cmds/stats.py`,lang:`py`,code:`# Planner statistics: correlated columns fool the row estimate; a wrong estimate is not always a wrong plan
c = connect()
c.execute("set max_parallel_workers_per_gather = 0")
c.execute("drop statistics if exists trade_instr_dep")
c.execute("analyze trade")
filt = "instrument = 'GILT10' and market = 'XLON' and ccy = 'GBP'"
print("-- three predicates that say the same thing (one instrument trades on one market in one currency)")
explain(c, f"select count(*) from trade where {filt}", buffers=False, keep=["Seq Scan", "Execution"])
c.execute("create statistics trade_instr_dep (dependencies) on instrument, market, ccy from trade")
c.execute("analyze trade")
print("\\n-- after CREATE STATISTICS ... (dependencies) on the three columns, and ANALYZE")
explain(c, f"select count(*) from trade where {filt}", buffers=False, keep=["Seq Scan", "Execution"])
show(c, "select statistics_name, kinds, dependencies from pg_stats_ext where statistics_name = 'trade_instr_dep'")

# second case: status and dates are tied together by the business rule "recent trades are pending"
join = """select count(*), sum(e.amount) from trade t join ledger_entry e on e.trade_id = t.id
          where t.status = 'pending' and t.trade_date >= date '2026-06-21' and t.settle_date >= date '2026-06-23'"""
print("\\n-- pending trades from the last 10 days, joined to their ledger entries")
plan = explain(c, join, buffers=False, keep=["Join", "Loop", "Hash", "Scan", "Execution"])
c.execute("set enable_nestloop = off")
print("\\n-- the same query with nested loops forbidden, to see the alternative the planner rejected")
alt = explain(c, join, buffers=False, keep=["Join", "Hash", "Scan", "Execution"])
c.execute("reset enable_nestloop")
print(f"\\nchosen plan {exec_time(plan):.1f} ms, rejected plan {exec_time(alt):.1f} ms")`}],
 hood:`Three predicates that all describe one instrument gave an estimate near 3,500 rows against 27,394 actual, because the planner multiplied three independent selectivities. After CREATE STATISTICS with dependencies the estimate was about 26,500. The dependency numbers (1.0 means one column fully determines the other) are in pg_stats_ext. The second case estimated 2 rows against 5,494 actual, and the nested-loop plan was still the right one: 3.9 ms against 35 ms for the hash join it rejected. A large error is a warning to investigate, not proof the plan is bad; on a table a hundred times larger the same error is what picks a nested loop that never finishes.`,
 run:{cmd:`$ python lab.py stats
-- three predicates that say the same thing (one instrument trades on one market in one currency)
  ->  Seq Scan on trade  (cost=0.00..9251.00 rows=3740 width=0) (actual time=0.004..15.724 rows=27394 loops=1)
Execution Time: 16.454 ms

-- after CREATE STATISTICS ... (dependencies) on the three columns, and ANALYZE
  ->  Seq Scan on trade  (cost=0.00..9251.00 rows=27590 width=0) (actual time=0.005..15.710 rows=27394 loops=1)
Execution Time: 16.423 ms
statistics_name | kinds | dependencies
----------------+-------+-------------------------------------------------------------------------------------------------------------------------------
trade_instr_dep | ['f'] | {"4 => 5": 1.000000, "4 => 6": 1.000000, "5 => 6": 1.000000, "6 => 5": 0.685367, "4, 5 => 6": 1.000000, "4, 6 => 5": 1.000000}
(1 row)

-- pending trades from the last 10 days, joined to their ledger entries
  ->  Nested Loop  (cost=0.71..34.30 rows=4 width=8) (actual time=0.017..5.057 rows=10988 loops=1)
        ->  Index Scan using trade_pending on trade t  (cost=0.28..11.36 rows=2 width=8) (actual time=0.009..0.512 rows=5494 loops=1)
        ->  Index Scan using ledger_entry_trade_idx on ledger_entry e  (cost=0.42..11.45 rows=2 width=16) (actual time=0.000..0.001 rows=2 loops=5494)
Execution Time: 5.489 ms

-- the same query with nested loops forbidden, to see the alternative the planner rejected
  ->  Hash Join  (cost=11.39..13772.41 rows=4 width=8) (actual time=23.657..48.753 rows=10988 loops=1)
        Hash Cond: (e.trade_id = t.id)
        ->  Seq Scan on ledger_entry e  (cost=0.00..12186.00 rows=600000 width=16) (actual time=0.002..25.301 rows=600000 loops=1)
        ->  Hash  (cost=11.36..11.36 rows=2 width=8) (actual time=0.734..0.734 rows=5494 loops=1)
              ->  Index Scan using trade_pending on trade t  (cost=0.28..11.36 rows=2 width=8) (actual time=0.003..0.499 rows=5494 loops=1)
Execution Time: 49.210 ms

chosen plan 5.5 ms, rejected plan 49.2 ms`}},

{title:`SQL patterns: windows, CTEs, upserts, NULLs and paging`,
 what:`Write the queries a ledger needs: a running balance with a window function, a recursive CTE that rolls clients up to desks, an idempotent insert with ON CONFLICT, the NOT IN trap with a NULL, and OFFSET against keyset pagination.`,
 files:[{name:`cmds/patterns.py`,lang:`py`,code:`# SQL a ledger needs: running balances, hierarchies, idempotent posting, NULL traps and keyset paging
c = connect()
c.execute("set max_parallel_workers_per_gather = 0")
show(c, """select posted_at::date as day, amount,
                  sum(amount) over (order by posted_at, id) as running_balance
           from ledger_entry where account_id = 3 order by posted_at, id limit 5""",
     title="-- running balance of desk account 3 (window function)")

show(c, """with recursive tree as (
             select id, id as desk from account where kind = 'desk'
             union all
             select a.id, t.desk from account a join tree t on a.parent_id = t.id)
           select t.desk, count(distinct a.id) filter (where a.kind = 'client') as clients,
                  round(sum(e.amount)) as net_position
           from tree t join account a on a.id = t.id join ledger_entry e on e.account_id = t.id
           group by t.desk order by t.desk limit 4""",
     title="\\n-- recursive CTE: roll every client's entries up to the desk at the root of the tree")

print("\\n-- idempotent posting: the same upstream message delivered twice")
ins = """insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status)
         values ('T-RETRY-1', 61, 'UKX', 'XLON', 'GBP', 100, 10.5, '2026-06-30', '2026-07-02', 'pending')
         on conflict (ref) do nothing returning id"""
print("first delivery :", rows(c, ins))
print("second delivery:", rows(c, ins))
show(c, "select count(*) as rows_with_that_ref from trade where ref = 'T-RETRY-1'")
c.execute("delete from trade where ref = 'T-RETRY-1'")

c.execute("create temp table blocked (account_id int)")
c.execute("insert into blocked values (61), (62), (null)")
show(c, "select count(*) as not_in from account where kind = 'client' and id not in (select account_id from blocked)",
     title="\\n-- NOT IN against a list that contains one NULL")
show(c, "select count(*) as not_exists from account a where kind = 'client' and not exists (select 1 from blocked b where b.account_id = a.id)",
     title="-- the same question with NOT EXISTS")

print("\\n-- page 5,000 of the trade list, 50 rows a page: OFFSET against keyset")
off = "select id, ref from trade order by trade_date, id offset 250000 limit 50"
c.execute("create index if not exists trade_date_id on trade (trade_date, id)")
p1 = explain(c, off, keep=["Limit", "Scan", "Buffers", "Execution"])
last = rows(c, "select trade_date, id from trade order by trade_date, id offset 249999 limit 1")[0]
key = f"select id, ref from trade where (trade_date, id) > ('{last[0]}', {last[1]}) order by trade_date, id limit 50"
print()
p2 = explain(c, key, keep=["Limit", "Scan", "Index Cond", "Buffers", "Execution"])
print(f"\\noffset {exec_time(p1):.1f} ms against keyset {exec_time(p2):.2f} ms")`}],
 hood:`The running balance comes from [[sum(amount) over (order by posted_at, id)]]. The recursive CTE gave 194 clients under each of the four desks it printed. The second delivery of the same message returned no row and left exactly one. NOT IN returned 0 because one NULL in the list makes every comparison unknown, where NOT EXISTS returned 1,938. Page 5,000 by OFFSET read 250,050 rows (about 23 ms, 4,295 buffers); keyset paging fetched the same kind of page in 0.02 ms and 5 buffers, and keeps that cost on page 50,000.`,
 run:{cmd:`$ python lab.py patterns
-- running balance of desk account 3 (window function)
day        | amount     | running_balance
-----------+------------+----------------
2025-01-03 | -1360.68   | -1360.68
2025-01-03 | -121127.47 | -122488.15
2025-01-03 | -30200.00  | -152688.15
2025-01-03 | 15713.44   | -136974.71
2025-01-03 | 97297.21   | -39677.50
(5 rows)

-- recursive CTE: roll every client's entries up to the desk at the root of the tree
desk | clients | net_position
-----+---------+-------------
1    | 194     | -4735266
2    | 194     | 6619403
3    | 194     | 30875471
4    | 194     | -3112583
(4 rows)

-- idempotent posting: the same upstream message delivered twice
first delivery : [(300008,)]
second delivery: []
rows_with_that_ref
------------------
1
(1 row)

-- NOT IN against a list that contains one NULL
not_in
------
0
(1 row)
-- the same question with NOT EXISTS
not_exists
----------
1938
(1 row)

-- page 5,000 of the trade list, 50 rows a page: OFFSET against keyset
Limit  (cost=15322.09..15325.15 rows=50 width=22) (actual time=33.699..33.713 rows=50 loops=1)
  Buffers: shared hit=3334 read=961
  ->  Index Scan using trade_date_id on trade  (cost=0.42..18386.42 rows=300000 width=22) (actual time=0.012..27.762 rows=250050 loops=1)
        Buffers: shared hit=3334 read=961
Execution Time: 33.721 ms

Limit  (cost=0.42..9.45 rows=50 width=22) (actual time=0.007..0.016 rows=50 loops=1)
  Buffers: shared hit=4 read=1
  ->  Index Scan using trade_date_id on trade  (cost=0.42..9026.05 rows=50000 width=22) (actual time=0.007..0.014 rows=50 loops=1)
        Index Cond: (ROW(trade_date, id) > ROW('2026-03-31'::date, 250000))
        Buffers: shared hit=4 read=1
Execution Time: 0.030 ms

offset 33.7 ms against keyset 0.03 ms`}},

{title:`MVCC: see the row versions with pageinspect`,
 what:`Insert a row, update it twice, and look inside the page. Then start a repeatable-read reader, commit a deposit from another session, and see what each session reads. Finish with VACUUM and look at the page again.`,
 files:[{name:`cmds/mvcc.py`,lang:`py`,code:`# MVCC internals: every UPDATE writes a new row version; readers keep their snapshot; VACUUM reclaims
c = connect()
c.execute("create extension if not exists pageinspect")
c.execute("drop table if exists balance")
c.execute("create table balance (account_id int primary key, amount numeric(18,2) not null, note text) with (autovacuum_enabled = off)")
c.execute("insert into balance values (1, 1000.00, 'opening')")

def versions(title):
    show(c, """select lp, lp_flags as flags, t_xmin as xmin, t_xmax as xmax, t_ctid as ctid,
                      (t_infomask2 & 16384) > 0 as hot_updated, (t_infomask2 & 32768) > 0 as heap_only
               from heap_page_items(get_raw_page('balance', 0)) order by lp""", title=title)

show(c, "select ctid, xmin, xmax, * from balance", title="-- after INSERT: one row version")
c.execute("update balance set amount = amount - 250 where account_id = 1")
c.execute("update balance set amount = amount - 100 where account_id = 1")
show(c, "select ctid, xmin, xmax, * from balance", title="\\n-- after two UPDATEs: SELECT shows only the newest version")
versions("-- the page itself holds three versions (HOT = same page, no index change)")

# a reader that started before the writer keeps its snapshot
r = connect(autocommit=False)
r.execute("set transaction isolation level repeatable read")
print("\\nreader (repeatable read) sees:", rows(r, "select amount from balance where account_id = 1")[0][0], "  snapshot:", rows(r, "select pg_current_snapshot()")[0][0])
c.execute("update balance set amount = amount + 5000 where account_id = 1")
print("writer committed a deposit; a fresh session sees:", rows(c, "select amount from balance where account_id = 1")[0][0])
print("reader still sees:", rows(r, "select amount from balance where account_id = 1")[0][0], "  (same snapshot)")
r.commit()
print("after the reader commits it sees:", rows(r, "select amount from balance where account_id = 1")[0][0])
r.close()

wait_quiet(c)
c.execute("vacuum balance")
versions("\\n-- after VACUUM: line 1 is now a redirect (flags 2) to the live row; the dead versions are unused (flags 0)")
show(c, "select pg_relation_size('balance') as bytes, (select count(*) from balance) as live_rows")
c.execute("drop table balance")`}],
 hood:`After two updates the page holds three versions, each with its own xmin and xmax, linked through t_ctid; the first two are marked HOT updated because no index column changed and the new version fit on the page. The repeatable-read reader kept seeing 650.00 after the deposit, while a new session saw 5,650.00: same table, two snapshots. VACUUM turned line 1 into a redirect, freed lines 2 and 3, and left the live version, so the page is still 8 kB but now has room. (The transaction numbers differ on every run; what stays fixed is the pattern.)`,
 run:{cmd:`$ python lab.py mvcc
-- after INSERT: one row version
ctid  | xmin | xmax | account_id | amount  | note
------+------+------+------------+---------+--------
(0,1) | 1322 | 0    | 1          | 1000.00 | opening
(1 row)

-- after two UPDATEs: SELECT shows only the newest version
ctid  | xmin | xmax | account_id | amount | note
------+------+------+------------+--------+--------
(0,3) | 1324 | 0    | 1          | 650.00 | opening
(1 row)
-- the page itself holds three versions (HOT = same page, no index change)
lp | flags | xmin | xmax | ctid  | hot_updated | heap_only
---+-------+------+------+-------+-------------+----------
1  | 1     | 1322 | 1323 | (0,2) | True        | False
2  | 1     | 1323 | 1324 | (0,3) | True        | True
3  | 1     | 1324 | 0    | (0,3) | False       | True
(3 rows)

reader (repeatable read) sees: 650.00   snapshot: 1325:1325:
writer committed a deposit; a fresh session sees: 5650.00
reader still sees: 650.00   (same snapshot)
after the reader commits it sees: 5650.00

-- after VACUUM: line 1 is now a redirect (flags 2) to the live row; the dead versions are unused (flags 0)
lp | flags | xmin | xmax | ctid  | hot_updated | heap_only
---+-------+------+------+-------+-------------+----------
1  | 2     |      |      |       |             |
2  | 0     |      |      |       |             |
3  | 0     |      |      |       |             |
4  | 1     | 1325 | 0    | (0,4) | False       | True
(4 rows)
bytes | live_rows
------+----------
8192  | 1
(1 row)`}},

{title:`Isolation anomalies: lost update, write skew and the retry`,
 what:`Interleave two sessions step by step to reproduce a lost update at READ COMMITTED and two ways to fix it, then write skew at REPEATABLE READ and what SERIALIZABLE does about it.`,
 files:[{name:`cmds/isolation.py`,lang:`py`,code:`# Isolation anomalies in a settlement ledger: lost update, write skew, and the serializable retry
setup = connect()
setup.execute("drop table if exists cash, limits")
setup.execute("create table cash (id int primary key, bal numeric(12,2) not null)")
setup.execute("insert into cash values (1, 100)")
setup.execute("create table limits (id int primary key, bal numeric(12,2) not null)")
setup.execute("insert into limits values (1, 100), (2, 100)")

def tx(level="read committed"):
    c = connect(autocommit=False)
    c.execute(f"set transaction isolation level {level}")
    return c

print("== 1. lost update at READ COMMITTED: read in the app, add, write back")
a, b = tx(), tx()
va = rows(a, "select bal from cash where id = 1")[0][0]
vb = rows(b, "select bal from cash where id = 1")[0][0]
a.execute("update cash set bal = %s where id = 1", (va + 10,)); a.commit()
b.execute("update cash set bal = %s where id = 1", (vb + 20,)); b.commit()
print(f"both read {va}; A deposits 10, B deposits 20; balance is now {rows(setup, 'select bal from cash')[0][0]} (should be 130)")

setup.execute("update cash set bal = 100")
print("\\n== 2. the fixes: let the database do the arithmetic, or lock the row you read")
a, b = tx(), tx()
a.execute("update cash set bal = bal + 10 where id = 1")
import threading
t = threading.Thread(target=lambda: (b.execute("update cash set bal = bal + 20 where id = 1"), b.commit()))
t.start(); time.sleep(0.3)
print("B is waiting for A's row lock:", t.is_alive())
a.commit(); t.join()
print("atomic UPDATE: balance is", rows(setup, "select bal from cash")[0][0])
setup.execute("update cash set bal = 100")
a, b = tx(), tx()
va = rows(a, "select bal from cash where id = 1 for update")[0][0]
t = threading.Thread(target=lambda: (rows(b, "select bal from cash where id = 1 for update"), b.execute("update cash set bal = bal + 20 where id = 1"), b.commit()))
t.start(); time.sleep(0.3)
a.execute("update cash set bal = %s where id = 1", (va + 10,)); a.commit(); t.join()
print("SELECT ... FOR UPDATE: balance is", rows(setup, "select bal from cash")[0][0])

print("\\n== 3. write skew: rule 'the two accounts together must stay at or above zero'")
def withdraw(conn, acct, amount):
    total = rows(conn, "select sum(bal) from limits")[0][0]
    if total - amount < 0:
        return f"refused (total {total})"
    conn.execute("update limits set bal = bal - %s where id = %s", (amount, acct))
    return f"allowed (total was {total})"
for level in ("repeatable read", "serializable"):
    setup.execute("update limits set bal = 100")
    a, b = tx(level), tx(level)
    print(f"{level}: A {withdraw(a, 1, 150)}; B {withdraw(b, 2, 150)}")
    a.commit()
    try:
        b.commit()
        print("  both committed ->", [str(r[0]) for r in rows(setup, "select bal from limits order by id")], "total", rows(setup, "select sum(bal) from limits")[0][0])
    except psycopg.errors.SerializationFailure as e:
        print(f"  B's COMMIT failed: {e.sqlstate} {str(e).splitlines()[0]}")
        b.rollback()
        b = tx(level)
        print("  B retries in a new transaction:", withdraw(b, 2, 150)); b.commit()
        print("  final balances:", [str(r[0]) for r in rows(setup, "select bal from limits order by id")])
setup.execute("drop table cash, limits")`}],
 hood:`Both sessions read 100.00; the deposits of 10 and 20 ended at 120.00. With an atomic UPDATE, B waited for A's row lock and the result was 130.00, and so it was with SELECT FOR UPDATE. For write skew each session checked the total (200), withdrew 150 from a different row, and at REPEATABLE READ both committed: -100 in total. At SERIALIZABLE the second COMMIT failed with SQLSTATE 40001, and the retry saw a total of 50 and refused. That failure is the feature: the application must catch 40001 and re-run the whole transaction.`,
 run:{cmd:`$ python lab.py isolation
== 1. lost update at READ COMMITTED: read in the app, add, write back
both read 100.00; A deposits 10, B deposits 20; balance is now 120.00 (should be 130)

== 2. the fixes: let the database do the arithmetic, or lock the row you read
B is waiting for A's row lock: True
atomic UPDATE: balance is 130.00
SELECT ... FOR UPDATE: balance is 130.00

== 3. write skew: rule 'the two accounts together must stay at or above zero'
repeatable read: A allowed (total was 200.00); B allowed (total was 200.00)
  both committed -> ['-50.00', '-50.00'] total -100.00
serializable: A allowed (total was 200.00); B allowed (total was 200.00)
  B's COMMIT failed: 40001 could not serialize access due to read/write dependencies among transactions
  B retries in a new transaction: refused (total 50.00)
  final balances: ['-50.00', '100.00']`}},

{title:`Locks: SKIP LOCKED, deadlocks and the DDL queue`,
 what:`Claim work from a queue with and without SKIP LOCKED, create a deadlock with two transfers that lock accounts in opposite order, then reproduce the migration outage: an idle transaction, an ALTER TABLE, and a plain SELECT queued behind it.`,
 files:[{name:`cmds/locks.py`,lang:`py`,code:`# Locking: work queues with SKIP LOCKED, deadlocks, and the DDL lock queue
c = connect()
c.execute("drop table if exists settle_queue, acct")
c.execute("create table settle_queue (id int primary key, trade_ref text, state text default 'new')")
c.execute("insert into settle_queue select g, 'T' || g from generate_series(1, 9) g")
c.execute("create table acct (id int primary key, bal numeric not null)")
c.execute("insert into acct values (1, 100), (2, 100)")
def tx():
    return connect(autocommit=False)

print("== 1. two workers claim work from the same table")
w1, w2 = tx(), tx()
claim = "select id from settle_queue where state = 'new' order by id limit 3 for update skip locked"
print("worker 1 claims:", [r[0] for r in rows(w1, claim)])
print("worker 2 claims:", [r[0] for r in rows(w2, claim)], " (skipped the locked rows)")
w2.rollback()
w3 = tx(); w3.execute("set lock_timeout = '300ms'")
try:
    rows(w3, "select id from settle_queue where state = 'new' order by id limit 3 for update")
except psycopg.errors.LockNotAvailable as e:
    print("without SKIP LOCKED worker 3 waits then fails:", e.sqlstate, str(e).splitlines()[0])
w3.rollback(); w1.rollback()

print("\\n== 2. a deadlock: two transfers lock the same two accounts in opposite order")
def transfer(first, second, name, out):
    conn = tx()
    try:
        conn.execute("update acct set bal = bal - 10 where id = %s", (first,))
        time.sleep(0.4)
        conn.execute("update acct set bal = bal + 10 where id = %s", (second,))
        conn.commit(); out[name] = "committed"
    except psycopg.errors.DeadlockDetected as e:
        conn.rollback(); out[name] = f"{e.sqlstate} {str(e).splitlines()[0]}"
c.execute("alter system set deadlock_timeout = '200ms'"); c.execute("select pg_reload_conf()")
out = {}
ts = [threading.Thread(target=transfer, args=(1, 2, "transfer A (1 then 2)", out)), threading.Thread(target=transfer, args=(2, 1, "transfer B (2 then 1)", out))]
[t.start() for t in ts]; [t.join() for t in ts]
for k in sorted(out): print(f"{k}: {out[k]}")
out = {}
ts = [threading.Thread(target=transfer, args=(1, 2, "transfer A (1 then 2)", out)), threading.Thread(target=transfer, args=(1, 2, "transfer B (1 then 2, same order)", out))]
[t.start() for t in ts]; [t.join() for t in ts]
print("with a fixed order (lowest id first):")
for k in sorted(out): print(f"  {k}: {out[k]}")
c.execute("alter system reset deadlock_timeout"); c.execute("select pg_reload_conf()")

print("\\n== 3. the DDL lock queue: one idle transaction, one ALTER TABLE, and everyone else waits")
idle = tx(); rows(idle, "select count(*) from trade where id < 10")      # holds ACCESS SHARE on trade, then goes idle
def ddl(timeout, out, key):
    d = connect(); d.execute(f"set lock_timeout = '{timeout}'")
    t = time.perf_counter()
    try:
        d.execute("alter table trade add column review_flag boolean"); out[key] = "ALTER TABLE succeeded"
    except psycopg.errors.LockNotAvailable as e:
        out[key] = f"ALTER TABLE gave up after {time.perf_counter() - t:.1f} s: {e.sqlstate}"
def reader(out, key):
    d = connect(); t = time.perf_counter()
    d.execute("select count(*) from trade where id < 5").fetchall()
    out[key] = f"plain SELECT waited {time.perf_counter() - t:.1f} s"
out = {}
t1 = threading.Thread(target=ddl, args=("5s", out, "ddl")); t1.start(); time.sleep(0.3)
t2 = threading.Thread(target=reader, args=(out, "reader")); t2.start(); time.sleep(0.5)
show(c, """select pid, state, wait_event_type, wait_event, pg_blocking_pids(pid) as blocked_by, left(query, 52) as query
           from pg_stat_activity where datname = 'ledger' and pid <> pg_backend_pid() and (wait_event_type = 'Lock' or state = 'idle in transaction') order by pid""")
time.sleep(0.5); idle.rollback(); t1.join(); t2.join()
print(out["ddl"]); print(out["reader"])
c.execute("alter table trade drop column if exists review_flag")
print("\\nsafer: SET lock_timeout, so the ALTER fails fast instead of queueing every reader behind it")
idle = tx(); rows(idle, "select count(*) from trade where id < 10")
out = {}
t1 = threading.Thread(target=ddl, args=("300ms", out, "ddl")); t1.start(); time.sleep(0.1)
t2 = threading.Thread(target=reader, args=(out, "reader")); t2.start(); t1.join(); t2.join()
print(out["ddl"]); print(out["reader"]); idle.rollback()
c.execute("drop table settle_queue, acct")`}],
 hood:`SKIP LOCKED gave worker 2 the next three rows instead of waiting. The two opposite-order transfers produced one commit and one 40P01 deadlock error (which one is chosen can differ between runs); with a fixed order both committed. In the lock queue, pg_blocking_pids shows the chain: the ALTER is blocked by the idle transaction, and the innocent SELECT is blocked by the ALTER, so it waited about 1 s. With lock_timeout 300 ms the ALTER gave up, and the SELECT waited about 0.2 s.`,
 run:{cmd:`$ python lab.py locks
== 1. two workers claim work from the same table
worker 1 claims: [1, 2, 3]
worker 2 claims: [4, 5, 6]  (skipped the locked rows)
without SKIP LOCKED worker 3 waits then fails: 55P03 canceling statement due to lock timeout

== 2. a deadlock: two transfers lock the same two accounts in opposite order
transfer A (1 then 2): committed
transfer B (2 then 1): 40P01 deadlock detected
with a fixed order (lowest id first):
  transfer A (1 then 2): committed
  transfer B (1 then 2, same order): committed

== 3. the DDL lock queue: one idle transaction, one ALTER TABLE, and everyone else waits
pid   | state               | wait_event_type | wait_event | blocked_by | query
------+---------------------+-----------------+------------+------------+-------------------------------------------------
15581 | idle in transaction | Client          | ClientRead | []         | select count(*) from trade where id < 10
15582 | active              | Lock            | relation   | [15581]    | alter table trade add column review_flag boolean
15583 | active              | Lock            | relation   | [15582]    | select count(*) from trade where id < 5
(3 rows)
ALTER TABLE succeeded
plain SELECT waited 1.0 s

safer: SET lock_timeout, so the ALTER fails fast instead of queueing every reader behind it
ALTER TABLE gave up after 0.3 s: 55P03
plain SELECT waited 0.2 s`}},

{title:`Partitioning: pruning and retention by DROP`,
 what:`Load the entries into 19 monthly partitions and a plain table, then compare pruning, the unique-key rule and removing three months of data by DELETE and by DETACH and DROP.`,
 files:[{name:`cmds/partition.py`,lang:`py`,code:`# Range partitioning by month: pruning, the unique-key rule, and retention by DROP instead of DELETE
c = connect()
c.execute("set max_parallel_workers_per_gather = 0")
c.execute("drop table if exists entry_p, entry_plain")
c.execute("""create table entry_p (
    id bigint not null, trade_id bigint not null, account_id int not null, amount numeric(18,2) not null,
    posted_at timestamptz not null, memo text,
    primary key (id, posted_at)) partition by range (posted_at)""")
for y, m in [(2025, i) for i in range(1, 13)] + [(2026, i) for i in range(1, 8)]:
    ny, nm = (y, m + 1) if m < 12 else (y + 1, 1)
    c.execute(f"create table entry_p_{y}_{m:02d} partition of entry_p for values from ('{y}-{m:02d}-01') to ('{ny}-{nm:02d}-01')")
t = time.perf_counter()
c.execute("insert into entry_p select * from ledger_entry")
c.execute("create table entry_plain (like ledger_entry including defaults)")
c.execute("insert into entry_plain select * from ledger_entry")
c.execute("create index on entry_plain (posted_at)")
c.execute("analyze entry_p; analyze entry_plain")
print(f"loaded 600,000 rows into 19 monthly partitions and one plain table in {time.perf_counter() - t:.1f} s")
show(c, "select count(*) as partitions, pg_size_pretty(sum(pg_total_relation_size(inhrelid))) as total_size from pg_inherits where inhparent = 'entry_p'::regclass")

month = "select count(*), sum(amount) from {t} where posted_at >= '2026-03-01' and posted_at < '2026-04-01'"
print("\\n-- one month of entries from the partitioned table")
def pruned(sql):
    plan = explain(c, sql, buffers=False, keep=["Execution"])
    return sum(1 for l in plan if "Scan on" in l)
plan = explain(c, month.format(t="entry_p"), buffers=False, keep=["Scan", "Filter", "Execution"])
print("partitions scanned:", sum(1 for l in plan if "Scan on" in l), "of 19")
c.execute("set enable_partition_pruning = off")
print("\\n-- the same query with partition pruning switched off")
print("partitions scanned:", pruned(month.format(t="entry_p")), "of 19")
c.execute("reset enable_partition_pruning")
print("\\n-- a filter that does not mention the partition key (account_id only)")
print("partitions scanned:", pruned("select count(*) from entry_p where account_id = 500"), "of 19")

print("\\n-- the unique-key rule")
try:
    c.execute("create unique index on entry_p (id)")
except psycopg.errors.FeatureNotSupported as e:
    print(f"{e.sqlstate} {str(e).splitlines()[0]}")
    print(str(e).splitlines()[1] if len(str(e).splitlines()) > 1 else "")

print("\\n-- retention: remove the oldest three months")
c.execute("begin")
t = time.perf_counter()
c.execute("delete from entry_plain where posted_at < '2025-04-01'")
d = (time.perf_counter() - t) * 1000
n = rows(c, "select count(*) from entry_plain where posted_at < '2025-04-01'")[0][0]
dead = rows(c, "select pg_size_pretty(pg_relation_size('entry_plain')) , (select count(*) from entry_plain)")[0]
c.execute("rollback")
print(f"DELETE from the plain table: {d:.0f} ms (rows left that match: {n}; the table file keeps its size, dead rows wait for VACUUM)")
t = time.perf_counter()
for m in (1, 2, 3):
    c.execute(f"alter table entry_p detach partition entry_p_2025_{m:02d}")
    c.execute(f"drop table entry_p_2025_{m:02d}")
p = (time.perf_counter() - t) * 1000
print(f"DETACH + DROP three partitions: {p:.0f} ms")
show(c, "select count(*) as rows_left from entry_p")
c.execute("drop table entry_plain, entry_p")`}],
 hood:`A one-month query scanned 1 partition of 19 (2.2 ms); with pruning switched off it scanned all 19 (about 18 ms), and a filter on account_id alone scanned all 19 too. A unique index on id alone was refused because it lacks the partition column. Removing three months took about 14 ms by DELETE (and left dead rows for VACUUM) and about 5 ms by dropping partitions, with nothing to clean up. At 600,000 rows both are fast; the DELETE grows with volume and the DROP does not.`,
 run:{cmd:`$ python lab.py partition
loaded 600,000 rows into 19 monthly partitions and one plain table in 2.1 s
partitions | total_size
-----------+-----------
19         | 67 MB
(1 row)

-- one month of entries from the partitioned table
  ->  Seq Scan on entry_p_2026_03 entry_p  (cost=0.00..862.99 rows=34059 width=8) (actual time=0.002..1.384 rows=34066 loops=1)
        Filter: ((posted_at >= '2026-03-01 00:00:00+00'::timestamp with time zone) AND (posted_at < '2026-04-01 00:00:00+00'::timestamp with time zone))
Execution Time: 2.243 ms
partitions scanned: 1 of 19

-- the same query with partition pruning switched off
Execution Time: 18.345 ms
partitions scanned: 19 of 19

-- a filter that does not mention the partition key (account_id only)
Execution Time: 13.911 ms
partitions scanned: 19 of 19

-- the unique-key rule
0A000 unique constraint on partitioned table must include all partitioning columns
DETAIL:  UNIQUE constraint on table "entry_p" lacks column "posted_at" which is part of the partition key.

-- retention: remove the oldest three months
DELETE from the plain table: 14 ms (rows left that match: 0; the table file keeps its size, dead rows wait for VACUUM)
DETACH + DROP three partitions: 5 ms
rows_left
---------
503296
(1 row)`}},

{title:`Bloat, VACUUM and operating the database`,
 what:`Update 2,000 rows 20 times in two tables with different fillfactors, hold a transaction open while running VACUUM, and then read pg_stat_statements, index usage and the autovacuum trigger arithmetic.`,
 files:[{name:`cmds/vacuum.py`,lang:`py`,code:`# VACUUM, bloat, HOT updates, and the long transaction that stops cleanup
c = connect()
rd = connect()
c.execute("create extension if not exists pgstattuple")
c.execute("drop table if exists hot_acct, hot_acct_ff")
for name, ff in (("hot_acct", 100), ("hot_acct_ff", 70)):
    c.execute(f"create table {name} (id int primary key, bal numeric not null, touched_at timestamptz) with (fillfactor = {ff}, autovacuum_enabled = off)")
    c.execute(f"insert into {name} select g, 1000, now() from generate_series(1, 2000) g")
    c.execute(f"vacuum {name}")
c.execute("select pg_stat_reset_single_table_counters('hot_acct'::regclass)")
c.execute("select pg_stat_reset_single_table_counters('hot_acct_ff'::regclass)")

def churn(name, rounds=20):
    for _ in range(rounds):
        c.execute(f"update {name} set bal = bal + 1")

def report(name, title):
    c.execute("select pg_stat_force_next_flush()"); c.execute("select 1")
    show(rd, f"""select relname, n_live_tup as live, n_dead_tup as dead, n_tup_upd as updates, n_tup_hot_upd as hot_updates,
                        pg_size_pretty(pg_relation_size('{name}')) as size
                 from pg_stat_user_tables where relname = '{name}'""", title=title)

print("== 1. 40,000 updates of 2,000 rows (autovacuum off for the demo)")
churn("hot_acct"); report("hot_acct", "-- fillfactor 100: every page is full, so each new version must go to another page")
churn("hot_acct_ff"); report("hot_acct_ff", "\\n-- fillfactor 70: room on the page, so updates can stay HOT")

print("\\n== 2. a long transaction holds the cleanup horizon back")
c.execute("drop table hot_acct_ff")
notes = []
def tuples_line():
    return next(l for l in "\\n".join(notes).splitlines() if l.startswith("tuples:"))
c.add_notice_handler(lambda d: notes.append(d.message_primary))
old = connect(autocommit=False)
old.execute("set transaction isolation level repeatable read")
rows(old, "select count(*) from account")          # takes a snapshot, then sits idle
churn("hot_acct", 5)
c.execute("vacuum (verbose, index_cleanup off) hot_acct")
print("VACUUM while the old transaction is open:")
print("  " + tuples_line())
print("  table size:", rows(c, "select pg_size_pretty(pg_relation_size('hot_acct'))")[0][0])
old.rollback()
wait_quiet(c)
notes.clear()
c.execute("vacuum (verbose, index_cleanup off) hot_acct")
print("VACUUM after the old transaction ends:")
print("  " + tuples_line())
print("  table size:", rows(c, "select pg_size_pretty(pg_relation_size('hot_acct'))")[0][0], "(plain VACUUM frees space for reuse, it does not shrink the file)")
c.execute("vacuum full hot_acct")
print("after VACUUM FULL (rewrites the table, takes an exclusive lock):", rows(c, "select pg_size_pretty(pg_relation_size('hot_acct'))")[0][0])
c.execute("drop table hot_acct")`},
  {name:`cmds/ops.py`,lang:`py`,code:`# Operating it: which statements cost the most, which indexes earn their keep, when autovacuum fires
c = connect()
c.execute("create extension if not exists pg_stat_statements")
c.execute("select pg_stat_statements_reset()")
c.execute("select pg_stat_reset()")
for i in range(200):
    c.execute("select id, qty from trade where account_id = %s and trade_date >= '2026-01-01'", (61 + i,)).fetchall()
for i in range(20):
    c.execute("select count(*), sum(e.amount) from ledger_entry e join trade t on t.id = e.trade_id where t.instrument = %s", ("GILT10",)).fetchall()
for i in range(50):
    c.execute("select * from ledger_entry where trade_id = %s", (1000 + i,)).fetchall()
c.execute("select * from trade where lower(ref) = %s", ("t00000042",)).fetchall()

show(c, """select left(regexp_replace(query, '\\\\s+', ' ', 'g'), 62) as statement, calls,
                  round(total_exec_time::numeric, 1) as total_ms, round(mean_exec_time::numeric, 2) as mean_ms, rows
           from pg_stat_statements where query not like '%pg_stat%' and query like 'select%'
           order by total_exec_time desc limit 4""", title="-- pg_stat_statements: top statements by total time (literals are normalised to $1)")

c.execute("select pg_stat_force_next_flush()"); c.execute("select 1")
show(c, """select indexrelname as index, idx_scan as scans, pg_size_pretty(pg_relation_size(indexrelid)) as size
           from pg_stat_user_indexes where relname in ('trade', 'ledger_entry') order by idx_scan, pg_relation_size(indexrelid) desc""",
     title="\\n-- pg_stat_user_indexes since the stats reset: indexes nobody read are candidates to drop")

show(c, """select name, setting from pg_settings where name in
           ('autovacuum_vacuum_threshold', 'autovacuum_vacuum_scale_factor', 'autovacuum_naptime', 'idle_in_transaction_session_timeout', 'work_mem', 'random_page_cost') order by name""",
     title="\\n-- settings that decide when cleanup runs")
n = rows(c, "select reltuples::bigint from pg_class where relname = 'ledger_entry'")[0][0]
print(f"\\nautovacuum fires on ledger_entry after about 50 + 0.2 x {n:,} = {int(50 + 0.2 * n):,} dead rows")
c.execute("alter table ledger_entry set (autovacuum_vacuum_scale_factor = 0.02)")
print(f"with a per-table scale factor of 0.02 it fires after about {int(50 + 0.02 * n):,}")
c.execute("alter table ledger_entry reset (autovacuum_vacuum_scale_factor)")

print("\\n-- a statement's WAL cost: one UPDATE of 100 rows, EXPLAIN (ANALYZE, WAL)")
c.execute("begin")
for (line,) in c.execute("explain (analyze, wal, summary off) update trade set qty = qty where id between 1000 and 1099").fetchall():
    if "WAL" in line or line.startswith("Update"):
        print(line)
c.execute("rollback")`}],
 hood:`After 40,000 updates only 4,541 were HOT with full pages (1,912 kB, about 18 times the 104 kB the same rows need) against 37,515 at fillfactor 70 (336 kB). While an old snapshot was open, VACUUM could remove only 273 versions and reported 10,000 dead but not yet removable; after it ended, all 10,000 went. The file stayed at 2,360 kB until VACUUM FULL rewrote it to 104 kB. Then the operating view: pg_stat_statements put the join at the top (20 calls, about 18 ms each, about 366 ms in total), pg_stat_user_indexes showed trade_date_id, trade_date_idx and trade_pending unread (the primary and unique key indexes also show 0 scans yet must stay), and the autovacuum arithmetic gave about 120,050 dead rows to fire on the 600,000-row table, or about 12,050 with a 0.02 scale factor. One 100-row update wrote 723 WAL records, 68,712 bytes.`,
 run:{cmd:`$ python lab.py vacuum
== 1. 40,000 updates of 2,000 rows (autovacuum off for the demo)
-- fillfactor 100: every page is full, so each new version must go to another page
relname  | live | dead  | updates | hot_updates | size
---------+------+-------+---------+-------------+--------
hot_acct | 2000 | 36473 | 40000   | 4541        | 1912 kB
(1 row)

-- fillfactor 70: room on the page, so updates can stay HOT
relname     | live | dead | updates | hot_updates | size
------------+------+------+---------+-------------+-------
hot_acct_ff | 2000 | 5440 | 40000   | 37515       | 336 kB
(1 row)

== 2. a long transaction holds the cleanup horizon back
VACUUM while the old transaction is open:
  tuples: 273 removed, 12000 remain, 10000 are dead but not yet removable
  table size: 2360 kB
VACUUM after the old transaction ends:
  tuples: 10000 removed, 2000 remain, 0 are dead but not yet removable
  table size: 2360 kB (plain VACUUM frees space for reuse, it does not shrink the file)
after VACUUM FULL (rewrites the table, takes an exclusive lock): 104 kB

$ python lab.py ops
-- pg_stat_statements: top statements by total time (literals are normalised to $1)
statement                                                      | calls | total_ms | mean_ms | rows
---------------------------------------------------------------+-------+----------+---------+------
select count(*), sum(e.amount) from ledger_entry e join trade  | 20    | 365.6    | 18.28   | 20
select * from trade where lower(ref) = $1                      | 1     | 8.4      | 8.37    | 1
select id, qty from trade where account_id = $1 and trade_date | 200   | 4.8      | 0.02    | 10268
select * from ledger_entry where trade_id = $1                 | 50    | 2.4      | 0.05    | 100
(4 rows)

-- pg_stat_user_indexes since the stats reset: indexes nobody read are candidates to drop
index                  | scans | size
-----------------------+-------+--------
ledger_entry_pkey      | 0     | 13 MB
trade_ref_key          | 0     | 9264 kB
trade_date_id          | 0     | 9264 kB
trade_date_idx         | 0     | 2200 kB
trade_pending          | 0     | 56 kB
trade_pkey             | 22    | 6600 kB
ledger_entry_trade_idx | 72    | 12 MB
trade_cover            | 200   | 9256 kB
(8 rows)

-- settings that decide when cleanup runs
name                                | setting
------------------------------------+--------
autovacuum_naptime                  | 60
autovacuum_vacuum_scale_factor      | 0.2
autovacuum_vacuum_threshold         | 50
idle_in_transaction_session_timeout | 0
random_page_cost                    | 4
work_mem                            | 4096
(6 rows)

autovacuum fires on ledger_entry after about 50 + 0.2 x 600,000 = 120,050 dead rows
with a per-table scale factor of 0.02 it fires after about 12,050

-- a statement's WAL cost: one UPDATE of 100 rows, EXPLAIN (ANALYZE, WAL)
Update on trade  (cost=0.42..11.74 rows=0 width=0) (actual time=6.918..6.918 rows=0 loops=1)
  WAL: records=723 bytes=68712`}},

{title:`Copy changes to another server, then recover to a moment before a mistake`,
 what:`Publish a table from one PostgreSQL 17 server to a subscriber on another, insert, delete and alter it on the publisher, then take a base backup, archive WAL, run a bad DELETE and restore a copy to a point just before it. Predict whether the subscriber keeps the rows after a DELETE and whether the table change reaches it.`,
 files:[{name:`cmds/replication.py`,lang:`py`,code:`import os, shutil, subprocess, time, psycopg
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd(), "..", "..", ".."))
PG = os.path.join(ROOT, ".tools", "pg17", "bin"); W = os.path.join(ROOT, ".tools", "pg-scratch")
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
def sh(*a, check=True): return subprocess.run(list(a), check=check, capture_output=True, text=True)
def init(name, port, extra=""):
    d = os.path.join(W, name); sh(os.path.join(PG, "initdb"), "-D", d, "-U", "postgres", "--auth=trust", "-E", "UTF8", "--locale=C")
    open(os.path.join(d, "postgresql.conf"), "a").write(f"\\nport={port}\\nlisten_addresses='127.0.0.1'\\nunix_socket_directories='{W}'\\nfsync=off\\n{extra}\\n"); return d
def start(d): sh(os.path.join(PG, "pg_ctl"), "-D", d, "-l", d + ".log", "-w", "start")
def stop(d): sh(os.path.join(PG, "pg_ctl"), "-D", d, "-m", "fast", "-w", "stop", check=False)
def conn(port): return psycopg.connect(f"host=127.0.0.1 port={port} user=postgres dbname=postgres", autocommit=True)
def q(c, sql): return c.execute(sql).fetchall()
dirs = []
try:
    print("== logical replication: a publication on one server and a subscription on another")
    P = init("pub", 54321, "wal_level=logical"); S = init("sub", 54322); dirs += [P, S]; start(P); start(S)
    p, s = conn(54321), conn(54322)
    for c in (p, s): c.execute("create table t(id int primary key, v text)")
    p.execute("insert into t values (1,'a'),(2,'b'),(3,'c')"); p.execute("create publication pub for table t")
    s.execute("create subscription sub connection 'host=127.0.0.1 port=54321 dbname=postgres user=postgres' publication pub")
    def wait(n, tries=100):
        for _ in range(tries):
            if len(q(s, "select * from t")) == n: return True
            time.sleep(0.1)
        return False
    print("initial copy: subscriber rows after the subscription was created:", len(q(s, "select * from t")) if wait(3) else "not synced")
    p.execute("insert into t values (4,'d')"); print("insert on the publisher reached the subscriber:", wait(4))
    p.execute("delete from t"); print("a bad DELETE on the publisher also reached the subscriber (rows left there):", len(q(s, "select * from t")) if wait(0) else "still replicating")
    p.execute("alter table t add column extra int"); print("DDL is not replicated: publisher columns", [r[0] for r in q(p, "select column_name from information_schema.columns where table_name='t' order by ordinal_position")], "| subscriber columns", [r[0] for r in q(s, "select column_name from information_schema.columns where table_name='t' order by ordinal_position")])
    p.close(); s.close()
    print("\\n== point-in-time recovery: a base backup, archived WAL and a recovery target before the mistake")
    arch = os.path.join(W, "archive"); os.makedirs(arch)
    R = init("main", 54323, f"wal_level=replica\\narchive_mode=on\\narchive_command='cp %p {arch}/%f'"); dirs.append(R); start(R)
    c = conn(54323); c.execute("create table orders(id int primary key, note text)"); c.execute("checkpoint"); c.close(); stop(R)
    base = os.path.join(W, "base"); shutil.copytree(R, base); print("base backup: a copy of the stopped data directory,", len(os.listdir(base)), "entries")
    start(R); c = conn(54323)
    c.execute("insert into orders values (1,'first'),(2,'second'),(3,'third')"); time.sleep(0.2)
    target = q(c, "select clock_timestamp()")[0][0]; time.sleep(0.2)
    c.execute("delete from orders"); print("the mistake: DELETE removed all rows; rows now:", len(q(c, "select * from orders")))
    c.execute("select pg_switch_wal()"); time.sleep(1.5); c.close(); stop(R)
    print("archived WAL segments:", len(os.listdir(arch)))
    rec = os.path.join(W, "restored"); shutil.copytree(base, rec)
    open(os.path.join(rec, "postgresql.auto.conf"), "a").write(f"\\nport=54324\\nrestore_command='cp {arch}/%f %p'\\nrecovery_target_time='{target.isoformat()}'\\nrecovery_target_action='promote'\\narchive_mode=off\\n"); open(os.path.join(rec, "recovery.signal"), "w").close(); dirs.append(rec)
    start(rec); c = conn(54324)
    for _ in range(50):
        if not q(c, "select pg_is_in_recovery()")[0][0]: break
        time.sleep(0.2)
    print("recovered to a moment just before the DELETE: rows =", q(c, "select id, note from orders order by id"), "| still in recovery:", q(c, "select pg_is_in_recovery()")[0][0])
    c.close()
finally:
    for d in dirs: stop(d)
    shutil.rmtree(W, ignore_errors=True)`}],
 hood:`The subscriber copied the 3 existing rows when the subscription was created and received the later insert. After DELETE FROM t on the publisher the subscriber had 0 rows, so logical replication copies a mistake as faithfully as a change. ALTER TABLE ADD COLUMN was not replicated (publisher columns id, v, extra; subscriber id, v). For recovery, a base backup was a copy of the stopped data directory, 2 WAL segments were archived, the DELETE emptied the table, and a copy restored to the recorded timestamp before it (with recovery.signal and a restore_command) came up out of recovery holding rows 1, 2 and 3. Streaming replication was not run: this build has no pg_basebackup.`,
 run:{cmd:`$ python lab.py replication
== logical replication: a publication on one server and a subscription on another
initial copy: subscriber rows after the subscription was created: 3
insert on the publisher reached the subscriber: True
a bad DELETE on the publisher also reached the subscriber (rows left there): 0
DDL is not replicated: publisher columns ['id', 'v', 'extra'] | subscriber columns ['id', 'v']

== point-in-time recovery: a base backup, archived WAL and a recovery target before the mistake
base backup: a copy of the stopped data directory, 23 entries
the mistake: DELETE removed all rows; rows now: 0
archived WAL segments: 2
recovered to a moment just before the DELETE: rows = [(1, 'first'), (2, 'second'), (3, 'third')] | still in recovery: False`}}
];
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'sql-q-01',short:`FK index`,q:`You declare [[ledger_entry.trade_id REFERENCES trade(id)]] in PostgreSQL. What index exists on [[trade_id]]?`,
 opts:["None: foreign keys are not indexed, so you create the index yourself","A hash index, created automatically to speed up the foreign key check","A B-tree index, created together with the foreign key constraint","A unique index, because the constraint points at a primary key"],ans:0,
 exp:`Postgres indexes primary and unique keys but not the referencing side of a foreign key. In the lab, deleting one unreferenced trade took about 13 ms without an index on [[trade_id]] and 0.12 ms with one.`},
{id:'sql-q-02',short:`Column order`,q:`A query filters [[account_id = 500 AND trade_date >= '2026-01-01']]. Which composite index serves it best?`,
 opts:["(trade_date, account_id): the range column leads so the scan starts at one date","(account_id, trade_date): the equality column leads and the range follows","One separate index per column, since Postgres always combines them well","(trade_date) alone, as dates are far more selective than account numbers"],ans:1,
 exp:`Equality columns first, range column last. The lab measured about 0.03 ms for (account_id, trade_date) and about 0.6 ms for the reverse, which has to scan the whole date range and test the account inside it.`},
{id:'sql-q-03',short:`Index-only scan`,q:`A covering index [[(account_id, trade_date) INCLUDE (qty)]] shows [[Heap Fetches: 0]] only after what?`,
 opts:["The table has been clustered on the index so rows are in key order","The planner statistics were rebuilt with a larger statistics target","VACUUM has marked the pages all-visible in the visibility map","The query was run twice, so the plan could be cached in memory"],ans:2,
 exp:`An index-only scan may skip the table only for pages the visibility map marks all-visible; VACUUM maintains it. Recently changed pages force heap fetches to check row visibility.`},
{id:'sql-q-04',short:`Expression index`,q:`[[WHERE lower(ref) = 't00012345']] ignores the unique index on [[ref]]. What fixes it?`,
 opts:["Raise random_page_cost so that the planner prefers index scans over table scans","Run ANALYZE so that the planner learns about the new lower-case values","Add a hint that tells the planner to use the existing index","An index on [[lower(ref)]], which matches the expression exactly"],ans:3,
 exp:`The index stores [[ref]], not [[lower(ref)]]. In the lab the query scanned all 300,000 rows (about 17 ms); an expression index on [[lower(ref)]] cut it to about 0.015 ms. The function must be immutable.`},
{id:'sql-q-05',short:`Partial index`,q:`The settlement worker reads only pending trades, about 2% of the table. What is the main benefit of a partial index [[WHERE status = 'pending']]?`,
 opts:["It is much smaller (56 kB against 2,200 kB) and cheaper to maintain","It makes the planner skip statistics collection on that column entirely","It enforces a unique constraint across all rows with that status","It lets index-only scans work on columns that are not in the index"],ans:0,
 exp:`A partial index holds only the matching rows, so it is small and is updated only when rows enter or leave the subset. The query must imply the index predicate to use it.`},
{id:'sql-q-06',short:`NOT IN and NULL`,q:`[[SELECT count(*) FROM account WHERE id NOT IN (SELECT account_id FROM blocked)]] returns 0 although 1,938 accounts are not blocked. Why?`,
 opts:["The subquery is evaluated once, so rows are cached from the first match","One NULL in [[blocked]] makes every comparison unknown","NOT IN only compares the first column of the subquery result set, not the rest","The planner rewrote NOT IN as an inner join, which dropped the rows"],ans:1,
 exp:`[[x NOT IN (a, b, NULL)]] is never true: it is false or unknown. Use [[NOT EXISTS]], which returned 1,938 in the lab, or filter out the NULLs.`},
{id:'sql-q-07',short:`Keyset paging`,q:`Why is [[WHERE (trade_date, id) > (:last_date, :last_id) ORDER BY trade_date, id LIMIT 50]] faster than [[OFFSET 250000 LIMIT 50]]?`,
 opts:["It caches earlier pages inside the server session for later use","OFFSET is not allowed together with an ORDER BY clause in Postgres","It starts after the last row seen, so nothing is skipped","It uses a hash index that finds the requested page number directly"],ans:2,
 exp:`OFFSET reads and throws away every skipped row: about 23 ms and 4,295 buffers in the lab. Keyset paging seeks in the index and read 5 buffers (0.02 ms), and stays flat on deep pages.`},
{id:'sql-q-08',short:`Bitmap scan`,q:`For 20% of a table, scattered across all its pages, the planner chose a bitmap scan, not a plain index scan. What did the plain index scan cost in the lab?`,
 opts:["No buffers at all, since all matching rows were already inside the index","About the same buffers, but with slower index traversal in memory","Fewer buffers, but it cannot be used together with an aggregate","51,522 buffers against about 4,050: every row sits on a different page"],ans:3,
 exp:`With correlation near 0 every matching row is on a different page, so a plain index scan revisits pages repeatedly. A bitmap scan sorts the row locations and reads each page once.`},
{id:'sql-q-09',short:`Estimates`,q:`[[EXPLAIN ANALYZE]] shows [[rows=3545]] estimated and [[rows=27394]] actual for three predicates on columns that depend on each other. What is the usual fix?`,
 opts:["CREATE STATISTICS (dependencies) on the columns, then ANALYZE","Run VACUUM FULL so that the planner statistics are rebuilt from scratch","Increase work_mem, because the estimate is limited by available memory","Add an index on each of the three columns separately for the planner"],ans:0,
 exp:`The planner assumes columns are independent and multiplies selectivities. Extended statistics teach it about functional dependencies; the estimate became about 26,500.`},
{id:'sql-q-10',short:`ANALYZE runs it`,q:`You want the real timing of an [[UPDATE]] in production-like data. What is the safe way to use EXPLAIN ANALYZE?`,
 opts:["Use plain EXPLAIN, which executes the update first and then rolls it back","Wrap it in BEGIN and ROLLBACK, as ANALYZE really executes it","Nothing special: ANALYZE only simulates data-changing statements safely","Run it with autocommit on, which undoes the update automatically afterwards"],ans:1,
 exp:`EXPLAIN ANALYZE executes the statement. For INSERT, UPDATE and DELETE, run it inside a transaction and roll back. Plain EXPLAIN only plans.`},
{id:'sql-q-11',short:`UPDATE internals`,q:`What does an UPDATE do to the row on disk in PostgreSQL?`,
 opts:["Overwrites the row in place and writes the old values to an undo log","Locks the page, rewrites it, and leaves no earlier version behind it","Writes a new row version and sets the old version's [[xmax]]","Marks the row deleted and moves it to a separate history table"],ans:2,
 exp:`Postgres is multi-version: the lab showed three versions on one page after two updates, linked by [[ctid]]. VACUUM later reclaims the dead ones. There is no undo log.`},
{id:'sql-q-12',short:`Snapshots`,q:`A REPEATABLE READ session read 650.00. Another session committed a deposit of 5,000. What does the first session read next in the same transaction?`,
 opts:["5,650.00, because committed data is always visible to every session","An error, because the row changed after the transaction had begun","NULL, because the old version was removed when the deposit committed","650.00, because it keeps using the snapshot taken at its first query"],ans:3,
 exp:`REPEATABLE READ uses one snapshot for the whole transaction, so it keeps seeing 650.00 (a fresh session sees 5,650.00). Only if it tried to update that row would it fail with 40001.`},
{id:'sql-q-13',short:`Lost update`,q:`Two requests read a balance of 100, add 10 and 20 in the application, and write back; the result is 120. Which change fixes it at the default isolation level?`,
 opts:["Use [[SET bal = bal + 20]], so the row lock serialises writers","Switch to READ UNCOMMITTED, so that both requests see the latest value","Add an index on the balance column to speed up the write step","Wrap the read and the write in two separate transactions of their own"],ans:0,
 exp:`The database does the arithmetic under the row lock, so the second update waits and then adds to 110 (130 in the lab). [[SELECT ... FOR UPDATE]] also works. READ UNCOMMITTED is READ COMMITTED in Postgres.`},
{id:'sql-q-14',short:`Write skew`,q:`Two transactions each check [[sum(bal) >= 150]] across two rows and then withdraw from different rows. At REPEATABLE READ both commit. What stops it?`,
 opts:["Taking a table lock with a lock timeout around every single read","SERIALIZABLE, then catching SQLSTATE 40001 and retrying the transaction","Making the transactions shorter, which removes any concurrent overlap","Adding a CHECK constraint on each row's balance, which is already enough"],ans:1,
 exp:`Write skew is invisible to row locks and to snapshot isolation. SERIALIZABLE detects the dependency and fails one commit with 40001; the retry sees the new total (50 in the lab) and refuses.`},
{id:'sql-q-15',short:`SKIP LOCKED`,q:`Five workers poll a table with [[ORDER BY id LIMIT 3 FOR UPDATE]] and queue behind each other. What changes the behaviour?`,
 opts:["Adding NOWAIT, so that every worker waits for the one before it","Raising max_connections so that each worker gets its own lock table","Adding [[SKIP LOCKED]], so each worker takes rows nobody else holds","Using SERIALIZABLE, which assigns each worker a separate range of rows"],ans:2,
 exp:`SKIP LOCKED ignores rows locked by other transactions, so workers claim different rows without waiting (1 to 3 and 4 to 6 in the lab). NOWAIT errors instead of waiting.`},
{id:'sql-q-16',short:`Deadlock`,q:`Two transfers lock accounts 1 then 2, and 2 then 1. One fails with SQLSTATE 40P01. What prevents it?`,
 opts:["A larger shared_buffers setting, which gives each session more locks","A shorter deadlock_timeout, so that Postgres detects the cycle sooner","Running every transfer at SERIALIZABLE instead of READ COMMITTED","Locking in a fixed order, for example lowest account id first"],ans:3,
 exp:`A cycle needs opposite lock orders. With a fixed order both transfers committed in the lab. A shorter deadlock_timeout only changes how fast the victim is chosen.`},
{id:'sql-q-17',short:`Migration outage`,q:`An [[ALTER TABLE ... ADD COLUMN]] waits behind an idle-in-transaction session, and then every query on the table hangs. How do you make the migration safe?`,
 opts:["Set [[lock_timeout]] so it fails fast, and retry when quiet","Run it inside a long transaction so that it keeps the lock for itself","Switch the table to UNLOGGED while the migration is running on it","Lower the isolation level to READ UNCOMMITTED before running the command"],ans:0,
 exp:`ALTER needs ACCESS EXCLUSIVE, and queued lock requests make later queries wait behind it. With a 300 ms lock_timeout it gave up in the lab and the SELECT was held up only about 0.2 s. Also cap idle transactions.`},
{id:'sql-q-18',short:`Not removable`,q:`VACUUM reports [[10000 are dead but not yet removable]]. What is the most likely cause?`,
 opts:["Autovacuum is disabled for the whole cluster in postgresql.conf","An old transaction or slot holds a snapshot that still sees them","The visibility map is corrupt and needs to be rebuilt from backups","The table has too many indexes for VACUUM to be able to process them"],ans:1,
 exp:`Cleanup is bounded by the oldest snapshot. In the lab one idle REPEATABLE READ transaction left 10,000 versions unremovable; after it ended, VACUUM removed them. Look at [[pg_stat_activity.backend_xmin]] and replication slots.`},
{id:'sql-q-19',short:`Partition keys`,q:`[[CREATE UNIQUE INDEX ON entry_p (id)]] fails on a table partitioned by [[posted_at]]. Why?`,
 opts:["Unique indexes are not supported on any partitioned table in Postgres","Partitioned tables cannot have a primary key, only a unique index","A unique key must include the partition key, so it is per partition","The id column must be declared as a bigint, not an identity column"],ans:2,
 exp:`SQLSTATE 0A000: the constraint lacks a partition key column. A primary key such as [[(id, posted_at)]] works. There is no global unique index across partitions.`},
{id:'sql-q-20',short:`Reclaim space`,q:`After many updates a table file is 2,360 kB and a plain VACUUM runs. What happens to the file size?`,
 opts:["It shrinks to the live data, so the operating system gets the space","It grows slightly, since vacuum writes a copy of the table beside it","It is truncated to zero and then rebuilt from the write-ahead log files","It stays about the same: only VACUUM FULL shrinks the file"],ans:3,
 exp:`Plain VACUUM marks space reusable but rarely shrinks the file. VACUUM FULL rewrote it to 104 kB in the lab, but takes an exclusive lock; alternatives rewrite online (for example with extensions).`},
{id:'sql-q-21',short:`PITR`,q:`A bad DELETE ran at 10:02 and streaming replication copied it to the standby. What restores the rows?`,
 opts:["Logical replication to a second server, run the same way", "VACUUM FULL on the table, which rewrites it from old pages", "Point-in-time recovery: a base backup plus archived WAL to 10:01", "Failing over to the standby, since it is a full copy"],ans:3,
 exp:`Replication copies the mistake. PITR restores a backup and replays archived WAL to a chosen moment: in the lab the restore to a timestamp before the DELETE came back with rows 1, 2 and 3, while logical replication copied the DELETE to the subscriber.`},
{id:'sql-q-22',short:`Logical replication`,q:`A bad DELETE runs on a logical-replication publisher. What happens on the subscriber?`,
 opts:["Nothing, because logical replication ignores deletes", "It keeps the rows, since a subscription only adds data", "It replays the DELETE and loses the rows too", "It stops replicating until someone approves the change"],ans:2,
 exp:`In the lab the subscriber went from 4 rows to 0: replication copies mistakes as faithfully as changes.`},
{id:'sql-q-23',short:`DDL and replication`,q:`ALTER TABLE ADD COLUMN runs on a logical-replication publisher. What is true on the subscriber?`,
 opts:["The column appears there automatically", "The schema is not copied: you must alter it yourself", "The subscription is dropped by the server at once", "The new column is added but stays empty for all rows"],ans:1,
 exp:`Logical replication copies row changes, not DDL: the lab's subscriber kept columns id and v while the publisher had id, v and extra.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'sql-d-01',title:`The case-insensitive lookup that scans the table`,
 symptom:`GET /trades?ref=T00012345 takes 17 ms at 300,000 rows and grows with the table.
EXPLAIN: Seq Scan on trade  Filter: (lower(ref) = 't00012345')  Rows Removed by Filter: 299999
There is a unique index on trade(ref).`,
 file:`TradeRepository.sql`,lang:`sql`,code:`select id from trade
where lower(ref) = lower(:ref);      -- look here: the index is on ref, not on lower(ref)`,
 opts:["The query wraps the column in a function, so the index on ref cannot match","The planner statistics are stale, so ANALYZE has to run on the trade table","The unique index on ref is corrupt, so it must be rebuilt with REINDEX first","The table is too small for an index to help, so a scan is the best plan"],ans:0,
 exp:`An index is used only when the query's expression matches it. Create an index on [[lower(ref)]] (about 0.015 ms in the lab), or store and compare a normalised value.`},
{id:'sql-d-02',title:`The blocklist that blocks nobody`,
 symptom:`Nightly job: clients not on the blocklist should receive statements. Today it sent 0.
SELECT count(*) ... WHERE id NOT IN (SELECT account_id FROM blocked)  ->  0
1,938 client accounts exist; the blocklist has 3 rows, one of which has account_id NULL.`,
 file:`statements.sql`,lang:`sql`,code:`select a.id from account a
where a.kind = 'client'
  and a.id not in (select account_id from blocked);   -- look here: nullable subquery column`,
 opts:["The subquery is evaluated once, so rows are reused from the first loop","The blocklist has a NULL, so every NOT IN comparison is unknown, not true","NOT IN compares only the first row of the subquery, which here is NULL","The planner turned the subquery into a join and dropped the unmatched rows"],ans:1,
 exp:`[[x NOT IN (..., NULL)]] is never true. Use [[NOT EXISTS]] (1,938 rows in the lab) or exclude NULLs in the subquery, and make the column NOT NULL if a NULL has no meaning.`},
{id:'sql-d-03',title:`Right columns, wrong order`,
 symptom:`Query: WHERE account_id = 500 AND trade_date >= '2026-01-01'  returns 25 rows in about 0.6 ms
Index in use: trade_date_acct (trade_date, account_id); about 100 rows scanned per matching row on the busiest accounts
A teammate's test index (account_id, trade_date) takes 0.03 ms`,
 file:`V12__indexes.sql`,lang:`sql`,code:`create index trade_date_acct
  on trade (trade_date, account_id);     -- look here: the range column leads`,
 opts:["The index is too large for memory, so the planner has to read it from disk","The index needs the INCLUDE clause before it can be used for ranges","The range column leads, so the scan covers the date range first","Postgres can use only the first column of a multicolumn index at all"],ans:2,
 exp:`Put equality columns first and the range column last. With the reverse order the index scan visits every entry in the date range and tests the account inside it. Postgres does use later columns, just less efficiently.`},
{id:'sql-d-04',title:`Two deposits, one lost`,
 symptom:`Reconciliation: balance is 120.00, ledger entries sum to 130.00.
Two requests arrived together; both logged "balance before: 100.00".
Isolation level: READ COMMITTED (default). No errors in the logs.`,
 file:`CashService.java`,lang:`java`,code:`BigDecimal bal = jdbc.queryForObject("select bal from cash where id = ?", BigDecimal.class, id);
jdbc.update("update cash set bal = ? where id = ?", bal.add(amount), id);   // look here: read, compute, write`,
 opts:["The transaction should have used SERIALIZABLE, which is the only correct fix","The database dropped one write because two sessions wrote at the same time","The balance column needs a CHECK constraint to reject out-of-date writes","The app computes the new value from a stale read and overwrites the other"],ans:3,
 exp:`Classic lost update. Let the database compute it ([[SET bal = bal + ?]], which waits on the row lock) or read with [[FOR UPDATE]]. Both produced 130.00 in the lab. The database did exactly what each statement said.`},
{id:'sql-d-05',title:`Transfers that fail on Mondays`,
 symptom:`ERROR: deadlock detected   (SQLSTATE 40P01)
DETAIL: Process 15393 waits for ShareLock on transaction 1181; blocked by process 15392.
Happens when A->B and B->A transfers between the same two accounts arrive together.`,
 file:`TransferService.java`,lang:`java`,code:`debit(from, amount);     // update acct ... where id = :from
credit(to, amount);      // update acct ... where id = :to   (look here: lock order follows the request)`,
 opts:["Transfers lock accounts in request order, so opposite ones form a cycle","deadlock_timeout is set too low, so Postgres reports cycles that would resolve","The accounts table is missing an index on its primary key column","The application uses too many connections, so Postgres runs out of locks"],ans:0,
 exp:`Opposite lock order creates a cycle; Postgres aborts one transaction with 40P01. Lock rows in a fixed order (lowest id first) and retry on 40P01. With a fixed order both transfers committed in the lab.`},
{id:'sql-d-06',title:`The table that will not shrink its dead rows`,
 symptom:`VACUUM VERBOSE hot_acct: tuples: 273 removed, 12000 remain, 10000 are dead but not yet removable
Table size 2,360 kB for 2,000 live rows; autovacuum runs every minute and changes nothing.
pg_stat_activity: one session "idle in transaction", xact_start 3 hours ago.`,
 file:`ReportJob.java`,lang:`java`,code:`conn.setAutoCommit(false);
conn.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
var total = query(conn, "select count(*) from account");
waitForUserApproval();          // look here: transaction held open for hours
conn.commit();`,
 opts:["Autovacuum is too slow, and its cost delay should be set to zero","An old snapshot can still see the dead versions, so VACUUM must keep them","The fillfactor is too high, so no space can be reused on the pages","The table needs VACUUM FULL, because plain VACUUM cannot remove any dead rows"],ans:1,
 exp:`Cleanup is limited by the oldest snapshot in the cluster. Close the transaction (or set [[idle_in_transaction_session_timeout]]); VACUUM then removed all 10,000 in the lab.`},
{id:'sql-d-07',title:`Deleting one row takes 13 ms`,
 symptom:`DELETE FROM trade WHERE id = 300001   (a trade with no entries) takes about 13 ms and scales with ledger_entry.
EXPLAIN shows nothing odd for the DELETE itself; the cost is inside the foreign key trigger.
After CREATE INDEX ON ledger_entry (trade_id): 0.12 ms.`,
 file:`schema.sql`,lang:`sql`,code:`create table ledger_entry (
  id       bigint generated always as identity primary key,
  trade_id bigint not null references trade (id),   -- look here: referencing column has no index
  amount   numeric(18,2) not null
);`,
 opts:["The primary key on trade is bloated and needs rebuilding with REINDEX","The delete must wait for autovacuum to finish cleaning the child table","The foreign key check scans ledger_entry, which has no index on trade_id","The constraint is deferred, so Postgres runs the check again at commit time"],ans:2,
 exp:`Postgres does not index the referencing column of a foreign key. Each parent delete or key update must search the child table, a sequential scan without an index.`},
{id:'sql-d-08',title:`A one-line migration takes the site down`,
 symptom:`14:02 ALTER TABLE trade ADD COLUMN review_flag boolean   (instant on a test copy)
14:02 every query on trade hangs; connections pile up
pg_blocking_pids: SELECT -> ALTER TABLE -> one session "idle in transaction"`,
 file:`V13__add_flag.sql`,lang:`sql`,code:`alter table trade add column review_flag boolean;   -- look here: needs ACCESS EXCLUSIVE, no lock_timeout`,
 opts:["Adding a column rewrites the whole table, so it holds the lock for minutes","The migration tool opened a second connection that deadlocked with the first one","The new column forces an update of every index, which blocks all readers","The ALTER waits for an old transaction and later queries queue behind it"],ans:3,
 exp:`The command itself is fast, but it must wait for earlier transactions, and waiting lock requests block everyone after them. Use [[SET lock_timeout]] (the ALTER gave up after 0.3 s in the lab), retry when quiet, and cap idle transactions.`},
{id:'sql-d-09',title:`Infinite scroll gets slower with every page`,
 symptom:`Page 5,000 (50 rows a page) takes about 23 ms and touches 4,295 buffers; page 1 takes 0.1 ms.
EXPLAIN: Limit -> Index Scan ... rows=250050  (250,050 rows produced for 50 returned)
Latency grows linearly with the page number.`,
 file:`TradeController.java`,lang:`java`,code:`return jdbc.query("select id, ref from trade order by trade_date, id limit 50 offset ?",
                  mapper, page * 50);          // look here: skips rows by reading them`,
 opts:["OFFSET reads and discards skipped rows; keyset paging seeks to the last key","The ORDER BY is not covered by any index, so each page has to sort everything","The page size is too small, so many more requests are needed overall","The table needs partitioning by trade_date to speed up deep pages"],ans:0,
 exp:`OFFSET cost grows with the offset. Keyset paging ([[WHERE (trade_date, id) > (:d, :id)]]) read 5 buffers in 0.02 ms and does not grow. The ORDER BY here is covered by an index; the cost is the skipping.`},
{id:'sql-d-10',title:`Estimated 3,545 rows, got 27,394`,
 symptom:`EXPLAIN ANALYZE: Seq Scan on trade (rows=3545) (actual rows=27394)
Filter: instrument = 'GILT10' AND market = 'XLON' AND ccy = 'GBP'
Joined reports on this filter are sometimes planned badly. Each instrument has exactly one market and one currency.`,
 file:`plan_review.sql`,lang:`sql`,code:`-- statistics are per column; no extended statistics exist
select count(*) from trade
where instrument = 'GILT10' and market = 'XLON' and ccy = 'GBP';`,
 opts:["The table has never been vacuumed, so its row count was never recorded here","The planner treats columns as independent and multiplies selectivities","The indexes on these columns are too large for the planner to consider them","The statistics target is zero, which disables estimates for these columns"],ans:1,
 exp:`1/12 x 1/3 x 1/3 gives about 3,500 rows; the real answer is one twelfth of the table. [[CREATE STATISTICS ... (dependencies)]] brought the estimate to about 26,500. In the lab the plans stayed correct at this size; the risk is on larger tables, where the same error can flip a join method. That consequence is not reproduced here.`}
];
