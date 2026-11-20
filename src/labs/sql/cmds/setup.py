# Create the database, the schema and 300,000 trades with 600,000 ledger entries
a = psycopg.connect(f"{DSN} dbname=postgres", autocommit=True)
a.execute("drop database if exists ledger with (force)")
a.execute("create database ledger")
c = connect()
c.execute(open("ledger/schema.sql").read())
t = time.perf_counter()
c.execute(open("ledger/seed.sql").read())
print(f"seeded in {time.perf_counter() - t:.1f} s")
show(c, "select version()")
show(c, """select relname as table, reltuples::bigint as rows, pg_size_pretty(pg_table_size(oid)) as heap,
                  pg_size_pretty(pg_indexes_size(oid)) as indexes
           from pg_class where relname in ('account','instrument','trade','ledger_entry') order by 2 desc""")
# double entry: every trade's two legs must cancel
show(c, "select count(*) as unbalanced_trades from (select trade_id from ledger_entry group by trade_id having sum(amount) <> 0) x")
