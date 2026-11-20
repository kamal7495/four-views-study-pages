# Operating it: which statements cost the most, which indexes earn their keep, when autovacuum fires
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

show(c, """select left(regexp_replace(query, '\\s+', ' ', 'g'), 62) as statement, calls,
                  round(total_exec_time::numeric, 1) as total_ms, round(mean_exec_time::numeric, 2) as mean_ms, rows
           from pg_stat_statements where query not like '%pg_stat%' and query like 'select%'
           order by total_exec_time desc limit 4""", title="-- pg_stat_statements: top statements by total time (literals are normalised to $1)")

c.execute("select pg_stat_force_next_flush()"); c.execute("select 1")
show(c, """select indexrelname as index, idx_scan as scans, pg_size_pretty(pg_relation_size(indexrelid)) as size
           from pg_stat_user_indexes where relname in ('trade', 'ledger_entry') order by idx_scan, pg_relation_size(indexrelid) desc""",
     title="\n-- pg_stat_user_indexes since the stats reset: indexes nobody read are candidates to drop")

show(c, """select name, setting from pg_settings where name in
           ('autovacuum_vacuum_threshold', 'autovacuum_vacuum_scale_factor', 'autovacuum_naptime', 'idle_in_transaction_session_timeout', 'work_mem', 'random_page_cost') order by name""",
     title="\n-- settings that decide when cleanup runs")
n = rows(c, "select reltuples::bigint from pg_class where relname = 'ledger_entry'")[0][0]
print(f"\nautovacuum fires on ledger_entry after about 50 + 0.2 x {n:,} = {int(50 + 0.2 * n):,} dead rows")
c.execute("alter table ledger_entry set (autovacuum_vacuum_scale_factor = 0.02)")
print(f"with a per-table scale factor of 0.02 it fires after about {int(50 + 0.02 * n):,}")
c.execute("alter table ledger_entry reset (autovacuum_vacuum_scale_factor)")

print("\n-- a statement's WAL cost: one UPDATE of 100 rows, EXPLAIN (ANALYZE, WAL)")
c.execute("begin")
for (line,) in c.execute("explain (analyze, wal, summary off) update trade set qty = qty where id between 1000 and 1099").fetchall():
    if "WAL" in line or line.startswith("Update"):
        print(line)
c.execute("rollback")
