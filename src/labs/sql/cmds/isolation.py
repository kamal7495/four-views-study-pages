# Isolation anomalies in a settlement ledger: lost update, write skew, and the serializable retry
setup = connect()
setup.execute("drop table if exists cash, limits")
setup.execute("create table cash (id int primary key, bal numeric(12,2) not null)")
setup.execute("insert into cash values (1, 100)")
setup.execute("create table limits (id int primary key, bal numeric(12,2) not null)")
setup.execute("insert into limits values (1, 100), (2, 100)")

def tx(level="read committed"):
    c = connect(autocommit=False)
    c.execute(f"set transaction isolation level {level}")
    return c

print("== 1. lost update at READ COMMITTED: read in the app, add, write back")
a, b = tx(), tx()
va = rows(a, "select bal from cash where id = 1")[0][0]
vb = rows(b, "select bal from cash where id = 1")[0][0]
a.execute("update cash set bal = %s where id = 1", (va + 10,)); a.commit()
b.execute("update cash set bal = %s where id = 1", (vb + 20,)); b.commit()
print(f"both read {va}; A deposits 10, B deposits 20; balance is now {rows(setup, 'select bal from cash')[0][0]} (should be 130)")

setup.execute("update cash set bal = 100")
print("\n== 2. the fixes: let the database do the arithmetic, or lock the row you read")
a, b = tx(), tx()
a.execute("update cash set bal = bal + 10 where id = 1")
import threading
t = threading.Thread(target=lambda: (b.execute("update cash set bal = bal + 20 where id = 1"), b.commit()))
t.start(); time.sleep(0.3)
print("B is waiting for A's row lock:", t.is_alive())
a.commit(); t.join()
print("atomic UPDATE: balance is", rows(setup, "select bal from cash")[0][0])
setup.execute("update cash set bal = 100")
a, b = tx(), tx()
va = rows(a, "select bal from cash where id = 1 for update")[0][0]
t = threading.Thread(target=lambda: (rows(b, "select bal from cash where id = 1 for update"), b.execute("update cash set bal = bal + 20 where id = 1"), b.commit()))
t.start(); time.sleep(0.3)
a.execute("update cash set bal = %s where id = 1", (va + 10,)); a.commit(); t.join()
print("SELECT ... FOR UPDATE: balance is", rows(setup, "select bal from cash")[0][0])

print("\n== 3. write skew: rule 'the two accounts together must stay at or above zero'")
def withdraw(conn, acct, amount):
    total = rows(conn, "select sum(bal) from limits")[0][0]
    if total - amount < 0:
        return f"refused (total {total})"
    conn.execute("update limits set bal = bal - %s where id = %s", (amount, acct))
    return f"allowed (total was {total})"
for level in ("repeatable read", "serializable"):
    setup.execute("update limits set bal = 100")
    a, b = tx(level), tx(level)
    print(f"{level}: A {withdraw(a, 1, 150)}; B {withdraw(b, 2, 150)}")
    a.commit()
    try:
        b.commit()
        print("  both committed ->", [str(r[0]) for r in rows(setup, "select bal from limits order by id")], "total", rows(setup, "select sum(bal) from limits")[0][0])
    except psycopg.errors.SerializationFailure as e:
        print(f"  B's COMMIT failed: {e.sqlstate} {str(e).splitlines()[0]}")
        b.rollback()
        b = tx(level)
        print("  B retries in a new transaction:", withdraw(b, 2, 150)); b.commit()
        print("  final balances:", [str(r[0]) for r in rows(setup, "select bal from limits order by id")])
setup.execute("drop table cash, limits")
