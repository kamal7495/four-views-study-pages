# Locking: work queues with SKIP LOCKED, deadlocks, and the DDL lock queue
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

print("\n== 2. a deadlock: two transfers lock the same two accounts in opposite order")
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

print("\n== 3. the DDL lock queue: one idle transaction, one ALTER TABLE, and everyone else waits")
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
print("\nsafer: SET lock_timeout, so the ALTER fails fast instead of queueing every reader behind it")
idle = tx(); rows(idle, "select count(*) from trade where id < 10")
out = {}
t1 = threading.Thread(target=ddl, args=("300ms", out, "ddl")); t1.start(); time.sleep(0.1)
t2 = threading.Thread(target=reader, args=(out, "reader")); t2.start(); t1.join(); t2.join()
print(out["ddl"]); print(out["reader"]); idle.rollback()
c.execute("drop table settle_queue, acct")
