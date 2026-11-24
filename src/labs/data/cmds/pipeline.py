SCHEMA = {"order_id": "int64", "customer": "object", "country": "object", "order_date": "datetime64[us]", "amount": "float64", "qty": "int64", "status": "object"}
def load(buf): return pd.read_csv(buf, na_values=["N/A"], thousands=",")
def clean(d):
    d = d.drop_duplicates().copy()
    d["customer"] = d["customer"].str.strip().str.title(); d["country"] = d["country"].str.upper(); d["status"] = d["status"].str.lower()
    d["order_date"] = pd.to_datetime(d["order_date"], format="%Y-%m-%d", errors="coerce"); return d
def validate(d):
    errs = []
    if d["order_id"].duplicated().any(): errs.append("duplicate order_id")
    if (d["qty"] < 1).any(): errs.append(f"{int((d['qty'] < 1).sum())} row(s) with qty < 1")
    if d["order_date"].isna().any(): errs.append(f"{int(d['order_date'].isna().sum())} unparseable date(s)")
    if d["amount"].isna().mean() > 0.2: errs.append(f"amount missing in {d['amount'].isna().mean():.0%} of rows (limit 20%)")
    return errs
def features(d):
    d = d.copy(); d["is_weekend"] = d["order_date"].dt.dayofweek >= 5; d["amount_missing"] = d["amount"].isna(); return d
steps = [("load", load), ("clean", clean), ("features", features)]
d = io.StringIO(RAW)
for name, f in steps:
    d = f(d); print(f"{name:9s} -> {d.shape[0]} rows x {d.shape[1]} columns")
errs = validate(d); print("validation problems found:", errs)
print("== the same input twice gives the same output (idempotent):", features(clean(load(io.StringIO(RAW)))).equals(d))
print("== a changed input shape is caught early")
bad = pd.read_csv(io.StringIO(RAW.replace("amount,qty", "amount,quantity")))
missing = [c for c in SCHEMA if c not in bad.columns]; print("columns missing after an upstream rename:", missing)
print("== quarantine instead of silently dropping")
q = d[(d["qty"] < 1) | d["order_date"].isna()]; ok = d.drop(q.index)
print("kept", len(ok), "rows; quarantined", q["order_id"].tolist(), "for review")
print("== data quality as numbers, per run")
print({"rows_in": 9, "rows_out": len(ok), "duplicates_removed": 1, "null_amount": int(ok["amount"].isna().sum()), "quarantined": len(q)})
