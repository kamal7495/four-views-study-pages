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
