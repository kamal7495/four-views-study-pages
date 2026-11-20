# Range partitioning by month: pruning, the unique-key rule, and retention by DROP instead of DELETE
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
print("\n-- one month of entries from the partitioned table")
def pruned(sql):
    plan = explain(c, sql, buffers=False, keep=["Execution"])
    return sum(1 for l in plan if "Scan on" in l)
plan = explain(c, month.format(t="entry_p"), buffers=False, keep=["Scan", "Filter", "Execution"])
print("partitions scanned:", sum(1 for l in plan if "Scan on" in l), "of 19")
c.execute("set enable_partition_pruning = off")
print("\n-- the same query with partition pruning switched off")
print("partitions scanned:", pruned(month.format(t="entry_p")), "of 19")
c.execute("reset enable_partition_pruning")
print("\n-- a filter that does not mention the partition key (account_id only)")
print("partitions scanned:", pruned("select count(*) from entry_p where account_id = 500"), "of 19")

print("\n-- the unique-key rule")
try:
    c.execute("create unique index on entry_p (id)")
except psycopg.errors.FeatureNotSupported as e:
    print(f"{e.sqlstate} {str(e).splitlines()[0]}")
    print(str(e).splitlines()[1] if len(str(e).splitlines()) > 1 else "")

print("\n-- retention: remove the oldest three months")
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
c.execute("drop table entry_plain, entry_p")
