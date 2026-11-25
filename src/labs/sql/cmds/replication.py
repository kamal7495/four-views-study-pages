import os, shutil, subprocess, time, psycopg
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd(), "..", "..", ".."))
PG = os.path.join(ROOT, ".tools", "pg17", "bin"); W = os.path.join(ROOT, ".tools", "pg-scratch")
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
def sh(*a, check=True): return subprocess.run(list(a), check=check, capture_output=True, text=True)
def init(name, port, extra=""):
    d = os.path.join(W, name); sh(os.path.join(PG, "initdb"), "-D", d, "-U", "postgres", "--auth=trust", "-E", "UTF8", "--locale=C")
    open(os.path.join(d, "postgresql.conf"), "a").write(f"\nport={port}\nlisten_addresses='127.0.0.1'\nunix_socket_directories='{W}'\nfsync=off\n{extra}\n"); return d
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
    print("\n== point-in-time recovery: a base backup, archived WAL and a recovery target before the mistake")
    arch = os.path.join(W, "archive"); os.makedirs(arch)
    R = init("main", 54323, f"wal_level=replica\narchive_mode=on\narchive_command='cp %p {arch}/%f'"); dirs.append(R); start(R)
    c = conn(54323); c.execute("create table orders(id int primary key, note text)"); c.execute("checkpoint"); c.close(); stop(R)
    base = os.path.join(W, "base"); shutil.copytree(R, base); print("base backup: a copy of the stopped data directory,", len(os.listdir(base)), "entries")
    start(R); c = conn(54323)
    c.execute("insert into orders values (1,'first'),(2,'second'),(3,'third')"); time.sleep(0.2)
    target = q(c, "select clock_timestamp()")[0][0]; time.sleep(0.2)
    c.execute("delete from orders"); print("the mistake: DELETE removed all rows; rows now:", len(q(c, "select * from orders")))
    c.execute("select pg_switch_wal()"); time.sleep(1.5); c.close(); stop(R)
    print("archived WAL segments:", len(os.listdir(arch)))
    rec = os.path.join(W, "restored"); shutil.copytree(base, rec)
    open(os.path.join(rec, "postgresql.auto.conf"), "a").write(f"\nport=54324\nrestore_command='cp {arch}/%f %p'\nrecovery_target_time='{target.isoformat()}'\nrecovery_target_action='promote'\narchive_mode=off\n"); open(os.path.join(rec, "recovery.signal"), "w").close(); dirs.append(rec)
    start(rec); c = conn(54324)
    for _ in range(50):
        if not q(c, "select pg_is_in_recovery()")[0][0]: break
        time.sleep(0.2)
    print("recovered to a moment just before the DELETE: rows =", q(c, "select id, note from orders order by id"), "| still in recovery:", q(c, "select pg_is_in_recovery()")[0][0])
    c.close()
finally:
    for d in dirs: stop(d)
    shutil.rmtree(W, ignore_errors=True)
