# SQL a ledger needs: running balances, hierarchies, idempotent posting, NULL traps and keyset paging
c = connect()
c.execute("set max_parallel_workers_per_gather = 0")
show(c, """select posted_at::date as day, amount,
                  sum(amount) over (order by posted_at, id) as running_balance
           from ledger_entry where account_id = 3 order by posted_at, id limit 5""",
     title="-- running balance of desk account 3 (window function)")

show(c, """with recursive tree as (
             select id, id as desk from account where kind = 'desk'
             union all
             select a.id, t.desk from account a join tree t on a.parent_id = t.id)
           select t.desk, count(distinct a.id) filter (where a.kind = 'client') as clients,
                  round(sum(e.amount)) as net_position
           from tree t join account a on a.id = t.id join ledger_entry e on e.account_id = t.id
           group by t.desk order by t.desk limit 4""",
     title="\n-- recursive CTE: roll every client's entries up to the desk at the root of the tree")

print("\n-- idempotent posting: the same upstream message delivered twice")
ins = """insert into trade (ref, account_id, instrument, market, ccy, qty, price, trade_date, settle_date, status)
         values ('T-RETRY-1', 61, 'UKX', 'XLON', 'GBP', 100, 10.5, '2026-06-30', '2026-07-02', 'pending')
         on conflict (ref) do nothing returning id"""
print("first delivery :", rows(c, ins))
print("second delivery:", rows(c, ins))
show(c, "select count(*) as rows_with_that_ref from trade where ref = 'T-RETRY-1'")
c.execute("delete from trade where ref = 'T-RETRY-1'")

c.execute("create temp table blocked (account_id int)")
c.execute("insert into blocked values (61), (62), (null)")
show(c, "select count(*) as not_in from account where kind = 'client' and id not in (select account_id from blocked)",
     title="\n-- NOT IN against a list that contains one NULL")
show(c, "select count(*) as not_exists from account a where kind = 'client' and not exists (select 1 from blocked b where b.account_id = a.id)",
     title="-- the same question with NOT EXISTS")

print("\n-- page 5,000 of the trade list, 50 rows a page: OFFSET against keyset")
off = "select id, ref from trade order by trade_date, id offset 250000 limit 50"
c.execute("create index if not exists trade_date_id on trade (trade_date, id)")
p1 = explain(c, off, keep=["Limit", "Scan", "Buffers", "Execution"])
last = rows(c, "select trade_date, id from trade order by trade_date, id offset 249999 limit 1")[0]
key = f"select id, ref from trade where (trade_date, id) > ('{last[0]}', {last[1]}) order by trade_date, id limit 50"
print()
p2 = explain(c, key, keep=["Limit", "Scan", "Index Cond", "Buffers", "Execution"])
print(f"\noffset {exec_time(p1):.1f} ms against keyset {exec_time(p2):.2f} ms")
