# MVCC internals: every UPDATE writes a new row version; readers keep their snapshot; VACUUM reclaims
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
show(c, "select ctid, xmin, xmax, * from balance", title="\n-- after two UPDATEs: SELECT shows only the newest version")
versions("-- the page itself holds three versions (HOT = same page, no index change)")

# a reader that started before the writer keeps its snapshot
r = connect(autocommit=False)
r.execute("set transaction isolation level repeatable read")
print("\nreader (repeatable read) sees:", rows(r, "select amount from balance where account_id = 1")[0][0], "  snapshot:", rows(r, "select pg_current_snapshot()")[0][0])
c.execute("update balance set amount = amount + 5000 where account_id = 1")
print("writer committed a deposit; a fresh session sees:", rows(c, "select amount from balance where account_id = 1")[0][0])
print("reader still sees:", rows(r, "select amount from balance where account_id = 1")[0][0], "  (same snapshot)")
r.commit()
print("after the reader commits it sees:", rows(r, "select amount from balance where account_id = 1")[0][0])
r.close()

wait_quiet(c)
c.execute("vacuum balance")
versions("\n-- after VACUUM: line 1 is now a redirect (flags 2) to the live row; the dead versions are unused (flags 0)")
show(c, "select pg_relation_size('balance') as bytes, (select count(*) from balance) as live_rows")
c.execute("drop table balance")
