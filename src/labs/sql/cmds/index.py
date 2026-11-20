# Index design: column order, covering indexes, partial indexes, functions on columns, foreign keys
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
print("\n-- index (account_id, trade_date): equality column first, range column second")
p2 = explain(c, q, keep=["Scan", "Index Cond", "Execution"])

c.execute("create index trade_cover on trade (account_id, trade_date) include (qty)")
c.execute("drop index trade_acct_date")
c.execute("vacuum (analyze) trade")
q2 = "select qty from trade where account_id = 500 and trade_date >= '2026-01-01' and trade_date < '2026-04-01'"
print("\n-- covering index (account_id, trade_date) INCLUDE (qty), after VACUUM set the visibility map")
explain(c, q2, keep=["Scan", "Index Cond", "Heap Fetches", "Execution"])

# partial index: only the rows the settlement worker reads
c.execute("create index trade_pending on trade (settle_date) where status = 'pending'")
c.execute("create index trade_settle_full on trade (settle_date)")
show(c, """select indexrelid::regclass as index, pg_size_pretty(pg_relation_size(indexrelid)) as size
           from pg_index where indexrelid::regclass::text in ('trade_pending','trade_settle_full') order by 1""")
c.execute("drop index trade_settle_full")

# a function on the indexed column hides the index
c.execute("create index trade_date_idx on trade (trade_date)")
print("\n-- WHERE date_trunc('month', trade_date) = '2026-03-01': the function wraps the column")
explain(c, "select count(*) from trade where date_trunc('month', trade_date) = date '2026-03-01'", keep=["Scan", "Filter", "Execution"])
print("\n-- the same month as a range on the bare column")
explain(c, "select count(*) from trade where trade_date >= date '2026-03-01' and trade_date < date '2026-04-01'", keep=["Scan", "Index Cond", "Execution"])
# the same trap with text: a case-insensitive lookup on a case-sensitive index
print("\n-- WHERE lower(ref) = 't00012345': the unique index on ref cannot be used")
explain(c, "select id from trade where lower(ref) = 't00012345'", keep=["Scan", "Filter", "Execution"])
c.execute("create index trade_ref_lower on trade (lower(ref))")
print("\n-- an expression index that matches the expression exactly")
explain(c, "select id from trade where lower(ref) = 't00012345'", keep=["Scan", "Index Cond", "Execution"])
c.execute("drop index trade_ref_lower")

# an unindexed foreign key: every parent delete scans the child table
print("\n-- delete one trade that has no entries: the foreign key check must find child rows")
c.execute("insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status) values ('T-TEST', 61, 'UKX', 'XLON', 'GBP', 1, 1, '2026-06-30', '2026-07-02', 'pending')")
def delete_time():
    c.execute("insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status) values ('T-TEST2', 61, 'UKX', 'XLON', 'GBP', 1, 1, '2026-06-30', '2026-07-02', 'pending')")
    t = time.perf_counter(); c.execute("delete from trade where ref = 'T-TEST2'"); return (time.perf_counter() - t) * 1000
no_idx = min(delete_time() for _ in range(3))
c.execute("create index ledger_entry_trade_idx on ledger_entry (trade_id)")
with_idx = min(delete_time() for _ in range(3))
print(f"delete without an index on ledger_entry.trade_id: {no_idx:.1f} ms")
print(f"delete with that index:                          {with_idx:.2f} ms   (about {no_idx / with_idx:.0f}x faster)")
c.execute("delete from trade where ref = 'T-TEST'")
