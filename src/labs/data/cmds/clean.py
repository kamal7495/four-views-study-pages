df = raw_df(na_values=["N/A"], thousands=",")
n0 = len(df); log = []
df = df.drop_duplicates(); log.append(("dropped exact duplicates", n0 - len(df)))
df["customer"] = df["customer"].str.strip().str.title(); df["country"] = df["country"].str.upper(); df["status"] = df["status"].str.lower()
d1 = pd.to_datetime(df["order_date"], format="%Y-%m-%d", errors="coerce")
bad = int(d1.isna().sum()); log.append(("dates that did not match ISO and became NaT", bad))
print("rows with an unparseable date:", df.loc[d1.isna(), ["order_id", "order_date"]].values.tolist())
df["order_date"] = d1
bad_qty = df["qty"] < 1; log.append(("rows with qty < 1 flagged", int(bad_qty.sum())))
df["qty_ok"] = ~bad_qty
n_missing = int(df["amount"].isna().sum()); log.append(("missing amounts left as NaN, not filled with 0", n_missing))
print("== what was done")
for k, v in log: print(f"  {k}: {v}")
print("== result")
print(df.to_string())
print("mean amount ignoring NaN:", round(df["amount"].mean(), 2), "| if NaN were filled with 0:", round(df["amount"].fillna(0).mean(), 2))
print("ambiguous date '03/01/2026': day-first ->", pd.to_datetime("03/01/2026", dayfirst=True).date(), "| month-first ->", pd.to_datetime("03/01/2026", dayfirst=False).date())
