# VACUUM, bloat, HOT updates, and the long transaction that stops cleanup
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
churn("hot_acct_ff"); report("hot_acct_ff", "\n-- fillfactor 70: room on the page, so updates can stay HOT")

print("\n== 2. a long transaction holds the cleanup horizon back")
c.execute("drop table hot_acct_ff")
notes = []
def tuples_line():
    return next(l for l in "\n".join(notes).splitlines() if l.startswith("tuples:"))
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
c.execute("drop table hot_acct")
