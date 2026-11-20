"""Helpers shared by the lab commands: connections, a tiny table printer and EXPLAIN output."""
import time
import psycopg

DSN = "host=127.0.0.1 port=54317 user=postgres options='-c timezone=UTC'"


def connect(db="ledger", autocommit=True):
    return psycopg.connect(f"{DSN} dbname={db}", autocommit=autocommit)


def rows(c, sql, params=None):
    cur = c.execute(sql, params)
    return cur.fetchall() if cur.description else []


def show(c, sql, params=None, title=None):
    """Run a query and print it like psql would."""
    cur = c.execute(sql, params)
    if title:
        print(title)
    if not cur.description:
        print(cur.statusmessage)
        return
    heads = [d.name for d in cur.description]
    data = [["" if v is None else str(v) for v in r] for r in cur.fetchall()]
    widths = [max(len(h), *(len(r[i]) for r in data)) if data else len(h) for i, h in enumerate(heads)]
    print(" | ".join(h.ljust(w) for h, w in zip(heads, widths)).rstrip())
    print("-+-".join("-" * w for w in widths))
    for r in data:
        print(" | ".join(v.ljust(w) for v, w in zip(r, widths)).rstrip())
    print(f"({len(data)} row{'s' if len(data) != 1 else ''})")


def explain(c, sql, params=None, buffers=True, keep=None):
    """EXPLAIN ANALYZE and print the plan; `keep` filters the lines (a substring list)."""
    opts = "analyze, buffers, summary on" if buffers else "analyze, summary on"
    out = [r[0] for r in c.execute(f"explain ({opts}) {sql}", params).fetchall()]
    skip = False
    for line in out:
        if line.startswith("Planning:"):
            skip = True
            continue
        if skip and line.startswith("  Buffers"):
            skip = False
            continue
        skip = False
        if line.startswith("Planning Time") or "I/O Timings" in line:
            continue
        if keep and not any(k in line for k in keep):
            continue
        print(line)
    return out


def timeit(c, sql, params=None, n=3):
    """Median wall time in ms of running the query n times."""
    ts = []
    for _ in range(n):
        t = time.perf_counter()
        c.execute(sql, params).fetchall()
        ts.append((time.perf_counter() - t) * 1000)
    ts.sort()
    return ts[len(ts) // 2]


def exec_time(plan):
    """Execution time (ms) from an EXPLAIN ANALYZE plan."""
    for line in plan:
        if line.startswith("Execution Time"):
            return float(line.split(":")[1].split()[0])
    return None


def wait_quiet(c, seconds=15):
    """Wait until no other session (autovacuum workers included) holds a snapshot, so VACUUM can clean up."""
    end = time.time() + seconds
    while time.time() < end:
        n = c.execute("select count(*) from pg_stat_activity where backend_xmin is not null and pid <> pg_backend_pid() and datname = 'ledger'").fetchone()[0]
        if n == 0:
            return
        time.sleep(0.2)
