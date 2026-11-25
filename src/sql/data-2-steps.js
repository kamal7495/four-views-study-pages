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
