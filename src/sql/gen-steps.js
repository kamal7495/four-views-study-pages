// Builds data-2-steps.js from the lab code and its recorded output (src/labs/sql).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'sql');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
rd('out/all.txt').split(/^## /m).slice(1).forEach(b => { const i = b.indexOf('\n'); out[b.slice(0, i).trim()] = b.slice(i + 1).replace(/\s+$/, ''); });
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const schema = rd('ledger/schema.sql'), seed = rd('ledger/seed.sql'), start = rd('start.sh');
const steps = [
 { title: 'Start PostgreSQL 17 and load a settlement ledger',
   what: 'Build a settlement database for a trading desk: accounts that form a tree (desk, fund, client), instruments, 300,000 trades, and 600,000 ledger entries (two legs per trade, so every trade balances to zero). The server is a real PostgreSQL 17.12 binary for macOS arm64 started from [[src/labs/sql/start.sh]] on port 54317, with no Docker; the lab is Python with psycopg 3. The data is synthetic and generated with a fixed seed, so counts such as 27,394 trades for one instrument are the same on every run.',
   files: [f('start.sh', start, 'sh'), f('ledger/schema.sql', schema, 'sql'), f('ledger/seed.sql (trades and entries)', cut(seed, '-- 300,000 trades', 'analyze;'), 'sql'), cmdf('setup')],
   hood: 'Three design choices matter later. Money is numeric, not float. The column [[trade.ref]] is unique, which will make retries idempotent. And [[ledger_entry.trade_id]] is a foreign key with no index: Postgres creates indexes for primary and unique keys but never for foreign keys. The last query is the double-entry check: no trade has legs that fail to cancel. The table sizes (31 MB of trades with 15 MB of indexes, 48 MB of entries) are what every plan in the next steps works against.',
   run: { cmd: run('setup') } },
 { title: 'Read a plan: when an index helps and when it does not',
   what: 'Run the same kind of query through EXPLAIN (ANALYZE, BUFFERS) four ways: one week of trades with no index, with an index, half the table by a column whose order matches the disk, and 20% of the table by a scattered column, letting the planner choose and then forcing a plain index scan.',
   files: [cmdf('scan')],
   hood: 'One week (1.3% of rows) took about 15 ms and 4,000 buffers by sequential scan and 0.27 ms and 57 buffers by index. Half the table by the [[trade_date]] index was still only about 10 ms, because that column has correlation 1.0: matching rows sit next to each other, so each page is read once. The [[account_id]] column has correlation near 0. For 20% of rows the planner chose a bitmap scan (about 4,050 buffers, 6 ms) and the forced plain index scan touched 51,522 buffers. The two last queries differ little in milliseconds here because everything is cached, but buffers show the real I/O difference. Times depend on the machine; the buffer counts do not.',
   run: { cmd: run('scan') } },
 { title: 'Design indexes: column order, covering, partial and expression',
   what: 'Measure five index decisions on the trade table: composite column order, a covering index with INCLUDE and an index-only scan, a partial index for pending trades, a function that hides an index (and the expression index that fixes it), and the unindexed foreign key.',
   files: [cmdf('index')],
   hood: 'With the range column first ([[trade_date, account_id]]) the query took about 0.6 ms; with the equality column first ([[account_id, trade_date]]) about 0.03 ms. The covering index gave an index-only scan with Heap Fetches: 0 (0.018 ms) once VACUUM had set the visibility map. The partial index on pending trades was 56 kB against 2,200 kB for the full index on the same column. Wrapping the column in date_trunc made Postgres read every index entry (about 23 ms; the filter discarded 282,968 rows) against 0.7 ms for the same month as a range; lower(ref) went from a 17 ms scan to 0.015 ms with a matching expression index. An attempt to index date_trunc on a date failed because that function is not immutable. Finally the foreign key: deleting one unreferenced trade took about 13 ms without an index on [[ledger_entry.trade_id]] and 0.12 ms with it.',
   run: { cmd: run('index') } },
 { title: 'Statistics and join choice: when estimates are wrong',
   what: 'Ask the planner about correlated columns, fix its estimate with extended statistics, then look at a join where the estimate was off by a factor of more than 2,000 and see whether the plan was actually wrong.',
   files: [cmdf('stats')],
   hood: 'Three predicates that all describe one instrument gave an estimate near 3,500 rows against 27,394 actual, because the planner multiplied three independent selectivities. After CREATE STATISTICS with dependencies the estimate was about 26,500. The dependency numbers (1.0 means one column fully determines the other) are in pg_stats_ext. The second case estimated 2 rows against 5,494 actual, and the nested-loop plan was still the right one: 3.9 ms against 35 ms for the hash join it rejected. A large error is a warning to investigate, not proof the plan is bad; on a table a hundred times larger the same error is what picks a nested loop that never finishes.',
   run: { cmd: run('stats') } },
 { title: 'SQL patterns: windows, CTEs, upserts, NULLs and paging',
   what: 'Write the queries a ledger needs: a running balance with a window function, a recursive CTE that rolls clients up to desks, an idempotent insert with ON CONFLICT, the NOT IN trap with a NULL, and OFFSET against keyset pagination.',
   files: [cmdf('patterns')],
   hood: 'The running balance comes from [[sum(amount) over (order by posted_at, id)]]. The recursive CTE gave 194 clients under each of the four desks it printed. The second delivery of the same message returned no row and left exactly one. NOT IN returned 0 because one NULL in the list makes every comparison unknown, where NOT EXISTS returned 1,938. Page 5,000 by OFFSET read 250,050 rows (about 23 ms, 4,295 buffers); keyset paging fetched the same kind of page in 0.02 ms and 5 buffers, and keeps that cost on page 50,000.',
   run: { cmd: run('patterns') } },
 { title: 'MVCC: see the row versions with pageinspect',
   what: 'Insert a row, update it twice, and look inside the page. Then start a repeatable-read reader, commit a deposit from another session, and see what each session reads. Finish with VACUUM and look at the page again.',
   files: [cmdf('mvcc')],
   hood: 'After two updates the page holds three versions, each with its own xmin and xmax, linked through t_ctid; the first two are marked HOT updated because no index column changed and the new version fit on the page. The repeatable-read reader kept seeing 650.00 after the deposit, while a new session saw 5,650.00: same table, two snapshots. VACUUM turned line 1 into a redirect, freed lines 2 and 3, and left the live version, so the page is still 8 kB but now has room. (The transaction numbers differ on every run; what stays fixed is the pattern.)',
   run: { cmd: run('mvcc') } },
 { title: 'Isolation anomalies: lost update, write skew and the retry',
   what: 'Interleave two sessions step by step to reproduce a lost update at READ COMMITTED and two ways to fix it, then write skew at REPEATABLE READ and what SERIALIZABLE does about it.',
   files: [cmdf('isolation')],
   hood: 'Both sessions read 100.00; the deposits of 10 and 20 ended at 120.00. With an atomic UPDATE, B waited for A\'s row lock and the result was 130.00, and so it was with SELECT FOR UPDATE. For write skew each session checked the total (200), withdrew 150 from a different row, and at REPEATABLE READ both committed: -100 in total. At SERIALIZABLE the second COMMIT failed with SQLSTATE 40001, and the retry saw a total of 50 and refused. That failure is the feature: the application must catch 40001 and re-run the whole transaction.',
   run: { cmd: run('isolation') } },
 { title: 'Locks: SKIP LOCKED, deadlocks and the DDL queue',
   what: 'Claim work from a queue with and without SKIP LOCKED, create a deadlock with two transfers that lock accounts in opposite order, then reproduce the migration outage: an idle transaction, an ALTER TABLE, and a plain SELECT queued behind it.',
   files: [cmdf('locks')],
   hood: 'SKIP LOCKED gave worker 2 the next three rows instead of waiting. The two opposite-order transfers produced one commit and one 40P01 deadlock error (which one is chosen can differ between runs); with a fixed order both committed. In the lock queue, pg_blocking_pids shows the chain: the ALTER is blocked by the idle transaction, and the innocent SELECT is blocked by the ALTER, so it waited about 1 s. With lock_timeout 300 ms the ALTER gave up, and the SELECT waited about 0.2 s.',
   run: { cmd: run('locks') } },
 { title: 'Partitioning: pruning and retention by DROP',
   what: 'Load the entries into 19 monthly partitions and a plain table, then compare pruning, the unique-key rule and removing three months of data by DELETE and by DETACH and DROP.',
   files: [cmdf('partition')],
   hood: 'A one-month query scanned 1 partition of 19 (2.2 ms); with pruning switched off it scanned all 19 (about 18 ms), and a filter on account_id alone scanned all 19 too. A unique index on id alone was refused because it lacks the partition column. Removing three months took about 14 ms by DELETE (and left dead rows for VACUUM) and about 5 ms by dropping partitions, with nothing to clean up. At 600,000 rows both are fast; the DELETE grows with volume and the DROP does not.',
   run: { cmd: run('partition') } },
 { title: 'Bloat, VACUUM and operating the database',
   what: 'Update 2,000 rows 20 times in two tables with different fillfactors, hold a transaction open while running VACUUM, and then read pg_stat_statements, index usage and the autovacuum trigger arithmetic.',
   files: [cmdf('vacuum'), cmdf('ops')],
   hood: 'After 40,000 updates only 4,541 were HOT with full pages (1,912 kB, about 18 times the 104 kB the same rows need) against 37,515 at fillfactor 70 (336 kB). While an old snapshot was open, VACUUM could remove only 273 versions and reported 10,000 dead but not yet removable; after it ended, all 10,000 went. The file stayed at 2,360 kB until VACUUM FULL rewrote it to 104 kB. Then the operating view: pg_stat_statements put the join at the top (20 calls, about 18 ms each, about 366 ms in total), pg_stat_user_indexes showed trade_date_id, trade_date_idx and trade_pending unread (the primary and unique key indexes also show 0 scans yet must stay), and the autovacuum arithmetic gave about 120,050 dead rows to fire on the 600,000-row table, or about 12,050 with a 0.02 scale factor. One 100-row update wrote 723 WAL records, 68,712 bytes.',
   run: { cmd: run('vacuum') + '\n\n' + run('ops') } },
 { title: 'Copy changes to another server, then recover to a moment before a mistake',
   what: 'Publish a table from one PostgreSQL 17 server to a subscriber on another, insert, delete and alter it on the publisher, then take a base backup, archive WAL, run a bad DELETE and restore a copy to a point just before it. Predict whether the subscriber keeps the rows after a DELETE and whether the table change reaches it.',
   files: [cmdf('replication')],
   hood: 'The subscriber copied the 3 existing rows when the subscription was created and received the later insert. After DELETE FROM t on the publisher the subscriber had 0 rows, so logical replication copies a mistake as faithfully as a change. ALTER TABLE ADD COLUMN was not replicated (publisher columns id, v, extra; subscriber id, v). For recovery, a base backup was a copy of the stopped data directory, 2 WAL segments were archived, the DELETE emptied the table, and a copy restored to the recorded timestamp before it (with recovery.signal and a restore_command) came up out of recovery holding rows 1, 2 and 3. Streaming replication was not run: this build has no pg_basebackup.',
   run: { cmd: run('replication') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
