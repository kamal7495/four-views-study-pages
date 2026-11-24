import numpy as np, pandas as pd, io
RAW = """order_id,customer,country,order_date,amount,qty,status
1001, Alice ,IN,2026-01-03,1200.50,2,shipped
1002,bob,in,03/01/2026,"1,450.00",1,shipped
1003,Carol,US,2026-01-05,,3,returned
1003,Carol,US,2026-01-05,,3,returned
1004,dave,GB,2026-01-07,99.9,-1,shipped
1005,Eve,IN,not a date,310,4,Shipped
1006,Frank,US,2026-01-09,5000,1,shipped
1007,bob,IN,2026-01-10,N/A,2,pending
1008,Grace,GB,2026-01-11,75.25,1,
"""
def raw_df(**kw): return pd.read_csv(io.StringIO(RAW), **kw)
def make_sales(n=200_000, seed=3):
    r = np.random.default_rng(seed)
    return pd.DataFrame({"cust": r.integers(0, 5000, n), "region": r.choice(["north", "south", "east", "west"], n),
                         "amount": np.round(r.gamma(2.0, 50.0, n), 2), "qty": r.integers(1, 6, n)})
