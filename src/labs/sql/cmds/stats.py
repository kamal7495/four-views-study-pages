# Planner statistics: correlated columns fool the row estimate; a wrong estimate is not always a wrong plan
c = connect()
c.execute("set max_parallel_workers_per_gather = 0")
c.execute("drop statistics if exists trade_instr_dep")
c.execute("analyze trade")
filt = "instrument = 'GILT10' and market = 'XLON' and ccy = 'GBP'"
print("-- three predicates that say the same thing (one instrument trades on one market in one currency)")
explain(c, f"select count(*) from trade where {filt}", buffers=False, keep=["Seq Scan", "Execution"])
c.execute("create statistics trade_instr_dep (dependencies) on instrument, market, ccy from trade")
c.execute("analyze trade")
print("\n-- after CREATE STATISTICS ... (dependencies) on the three columns, and ANALYZE")
explain(c, f"select count(*) from trade where {filt}", buffers=False, keep=["Seq Scan", "Execution"])
show(c, "select statistics_name, kinds, dependencies from pg_stats_ext where statistics_name = 'trade_instr_dep'")

# second case: status and dates are tied together by the business rule "recent trades are pending"
join = """select count(*), sum(e.amount) from trade t join ledger_entry e on e.trade_id = t.id
          where t.status = 'pending' and t.trade_date >= date '2026-06-21' and t.settle_date >= date '2026-06-23'"""
print("\n-- pending trades from the last 10 days, joined to their ledger entries")
plan = explain(c, join, buffers=False, keep=["Join", "Loop", "Hash", "Scan", "Execution"])
c.execute("set enable_nestloop = off")
print("\n-- the same query with nested loops forbidden, to see the alternative the planner rejected")
alt = explain(c, join, buffers=False, keep=["Join", "Hash", "Scan", "Execution"])
c.execute("reset enable_nestloop")
print(f"\nchosen plan {exec_time(plan):.1f} ms, rejected plan {exec_time(alt):.1f} ms")
