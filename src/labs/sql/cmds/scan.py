# Read a plan: sequential scan, index scan, and where the index stops helping
c = connect()
c.execute("drop index if exists trade_date_idx, trade_account_idx")
c.execute("set max_parallel_workers_per_gather = 0")
week = "select count(*), sum(qty) from trade where trade_date between '2026-03-01' and '2026-03-07'"
print("-- no index: one week of trades (1.3% of the table)")
explain(c, week)
c.execute("create index trade_date_idx on trade (trade_date)")
print("\n-- with an index on trade_date: the same week")
explain(c, week)
# trade_date is perfectly correlated with the physical row order, so even half the table is cheap by index
half = "select count(*), sum(qty) from trade where trade_date between '2025-01-01' and '2025-09-30'"
print("\n-- trade_date index, nine months (50% of rows): rows sit next to each other on disk")
explain(c, half)
# account_id is scattered: matching rows are spread over every page
c.execute("create index trade_account_idx on trade (account_id)")
scattered = "select count(*), sum(qty) from trade where account_id < 400"
print("\n-- account_id < 400 (about 20% of rows, scattered over every page): the planner's choice")
explain(c, scattered)
c.execute("set enable_seqscan = off; set enable_bitmapscan = off")
print("\n-- the same query with seq scan and bitmap scan forbidden: a plain index scan")
explain(c, scattered)
c.execute("reset enable_seqscan; reset enable_bitmapscan")
show(c, "select attname, n_distinct, correlation from pg_stats where tablename = 'trade' and attname in ('trade_date','account_id') order by 1")
