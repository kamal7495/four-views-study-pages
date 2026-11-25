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
