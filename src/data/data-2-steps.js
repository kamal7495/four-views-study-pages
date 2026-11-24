/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Understand arrays: shapes, broadcasting, views and dtypes`,
 what:`Build a small array and predict row and column sums, broadcast with and without keepdims, write through a slice and a fancy index, and trigger overflow, float and NaN surprises.`,
 files:[{name:`arrays.py`,lang:`py`,code:`a = np.arange(12).reshape(3, 4)
print("shape", a.shape, "dtype", a.dtype, "strides", a.strides, "nbytes", a.nbytes)
print("row sums", a.sum(axis=1).tolist(), "column sums", a.sum(axis=0).tolist())
print("== broadcasting: (3,4) minus (4,) and minus (3,1)")
print((a - a.mean(axis=0)).tolist()[0], "<- column-centred first row")
print((a - a.mean(axis=1, keepdims=True)).tolist()[0], "<- row-centred first row")
try: np.ones((3, 4)) + np.ones((3,))
except ValueError as e: print("shape (3,4) + (3,) ->", str(e)[:70])
print("== views and copies")
v = a[:, 1:3]; v[0, 0] = 99; print("slice is a view: a[0,1] became", a[0, 1], "| shares memory:", np.shares_memory(a, v))
f = a[[0, 2]]; f[0, 0] = -1; print("fancy indexing copies: a[0,0] is still", a[0, 0], "| shares memory:", np.shares_memory(a, f))
print("== boolean masks and dtype surprises")
x = np.array([1, 2, 3, 4, 5, 6]); print("x[x % 2 == 0] =", x[x % 2 == 0].tolist(), "| mean of mask =", (x > 3).mean())
print("int overflow: np.int8(127) + np.int8(1) =", np.int8(127) + np.int8(1))
print("0.1 + 0.2 == 0.3:", 0.1 + 0.2 == 0.3, "| np.isclose:", bool(np.isclose(0.1 + 0.2, 0.3)))
print("nan == nan:", np.nan == np.nan, "| np.isnan:", bool(np.isnan(np.nan)), "| sum with nan:", np.sum([1, np.nan]), "| nansum:", np.nansum([1, np.nan]))`}],
 hood:`Row sums [6, 22, 38], column sums [12, 15, 18, 21]. Shape (3,4) + (3,) failed to broadcast. A slice shared memory (a[0,1] became 99) and a fancy index did not. np.int8(127) + 1 gave -128, 0.1 + 0.2 == 0.3 was False and a sum with nan was nan.`,
 run:{cmd:`$ python lab.py arrays
shape (3, 4) dtype int64 strides (32, 8) nbytes 96
row sums [6, 22, 38] column sums [12, 15, 18, 21]
== broadcasting: (3,4) minus (4,) and minus (3,1)
[-4.0, -4.0, -4.0, -4.0] <- column-centred first row
[-1.5, -0.5, 0.5, 1.5] <- row-centred first row
shape (3,4) + (3,) -> operands could not be broadcast together with shapes (3,4) (3,) 
== views and copies
slice is a view: a[0,1] became 99 | shares memory: True
fancy indexing copies: a[0,0] is still 0 | shares memory: False
== boolean masks and dtype surprises
x[x % 2 == 0] = [2, 4, 6] | mean of mask = 0.5
int overflow: np.int8(127) + np.int8(1) = -128
0.1 + 0.2 == 0.3: False | np.isclose: True
nan == nan: False | np.isnan: True | sum with nan: nan | nansum: 1.0`}},

{title:`Choose dtypes and see the memory change`,
 what:`Generate 200,000 synthetic sales rows and measure memory per column, then convert to category and smaller numeric types.`,
 files:[{name:`dtypes.py`,lang:`py`,code:`df = make_sales(200_000)
print("rows", len(df), "| default dtypes:", dict(df.dtypes.astype(str)))
m0 = df.memory_usage(deep=True)
print("memory by column (MB):", {k: round(v / 1e6, 2) for k, v in m0.items() if k != "Index"}, "| total", round(m0.sum() / 1e6, 2))
d2 = df.assign(region=df["region"].astype("category"), qty=df["qty"].astype("int8"), cust=df["cust"].astype("int16"), amount=df["amount"].astype("float32"))
m1 = d2.memory_usage(deep=True)
print("after category + smaller numeric types:", round(m1.sum() / 1e6, 2), "MB (" + str(round(m0.sum() / m1.sum(), 1)) + "x smaller)")
print("region as category: codes", d2["region"].cat.codes.dtype, "categories", list(d2["region"].cat.categories))
print("float32 loses precision:", np.float32(1234567.89), "| float64:", np.float64(1234567.89))
s = pd.Series([1, 2, None]); print("int with a missing value becomes", s.dtype, "| nullable Int64:", pd.Series([1, 2, None], dtype="Int64").dtype)
print("pandas", pd.__version__, "| default string dtype:", pd.Series(["a"]).dtype)`}],
 hood:`15.5 MB total (10.7 MB for the region text), 1.6 MB after category, int8, int16 and float32 (9.7x smaller). float32 turned 1234567.89 into 1.2345679e+06. An integer column with a missing value became float64. pandas 3.1.1 uses a str dtype for text.`,
 run:{cmd:`$ python lab.py dtypes
rows 200000 | default dtypes: {'cust': 'int64', 'region': 'str', 'amount': 'float64', 'qty': 'int64'}
memory by column (MB): {'cust': 1.6, 'region': 10.7, 'amount': 1.6, 'qty': 1.6} | total 15.5
after category + smaller numeric types: 1.6 MB (9.7x smaller)
region as category: codes int8 categories ['east', 'north', 'south', 'west']
float32 loses precision: 1.2345679e+06 | float64: 1234567.89
int with a missing value becomes float64 | nullable Int64: Int64
pandas 3.1.1 | default string dtype: str`}},

{title:`Inspect a messy CSV before touching it`,
 what:`Read a nine-row sales file and report dtypes, missing values, duplicates and the distinct spellings, then read it again with explicit na_values and thousands.`,
 files:[{name:`messy.py`,lang:`py`,code:`df = raw_df()
print(df.to_string())
print("== what read_csv decided")
print(dict(df.dtypes.astype(str)))
print("missing values per column:", df.isna().sum().to_dict())
print("exact duplicate rows:", int(df.duplicated().sum()), "| duplicated order_id:", int(df["order_id"].duplicated().sum()))
print("distinct customer spellings:", sorted(df["customer"].unique().tolist()))
print("distinct status:", df["status"].fillna("<missing>").unique().tolist())
print("== N/A and the amount column")
print("amount parsed as:", df["amount"].dtype, "->", df["amount"].tolist())
print("with na_values and thousands:", raw_df(na_values=["N/A"], thousands=",")["amount"].tolist())`}],
 hood:`amount came in as text. 1 exact duplicate, 3 missing amounts and 1 missing status, spellings ' Alice ', 'bob', 'Shipped'. With na_values=['N/A'] and thousands=',' the amounts became numbers.`,
 run:{cmd:`$ python lab.py messy
   order_id customer country  order_date    amount  qty    status
0      1001   Alice       IN  2026-01-03   1200.50    2   shipped
1      1002      bob      in  03/01/2026  1,450.00    1   shipped
2      1003    Carol      US  2026-01-05       NaN    3  returned
3      1003    Carol      US  2026-01-05       NaN    3  returned
4      1004     dave      GB  2026-01-07      99.9   -1   shipped
5      1005      Eve      IN  not a date       310    4   Shipped
6      1006    Frank      US  2026-01-09      5000    1   shipped
7      1007      bob      IN  2026-01-10       NaN    2   pending
8      1008    Grace      GB  2026-01-11     75.25    1       NaN
== what read_csv decided
{'order_id': 'int64', 'customer': 'str', 'country': 'str', 'order_date': 'str', 'amount': 'str', 'qty': 'int64', 'status': 'str'}
missing values per column: {'order_id': 0, 'customer': 0, 'country': 0, 'order_date': 0, 'amount': 3, 'qty': 0, 'status': 1}
exact duplicate rows: 1 | duplicated order_id: 1
distinct customer spellings: [' Alice ', 'Carol', 'Eve', 'Frank', 'Grace', 'bob', 'dave']
distinct status: ['shipped', 'returned', 'Shipped', 'pending', '<missing>']
== N/A and the amount column
amount parsed as: str -> ['1200.50', '1,450.00', nan, nan, '99.9', '310', '5000', nan, '75.25']
with na_values and thousands: [1200.5, 1450.0, nan, nan, 99.9, 310.0, 5000.0, nan, 75.25]`}},

{title:`Clean with counted rules`,
 what:`Apply cleaning rules one at a time with a log: de-duplicate, normalise text, parse dates strictly, flag bad quantities and keep missing amounts as NaN. Predict how the mean changes if NaN is filled with 0.`,
 files:[{name:`clean.py`,lang:`py`,code:`df = raw_df(na_values=["N/A"], thousands=",")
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
print("ambiguous date '03/01/2026': day-first ->", pd.to_datetime("03/01/2026", dayfirst=True).date(), "| month-first ->", pd.to_datetime("03/01/2026", dayfirst=False).date())`}],
 hood:`1 duplicate dropped, 2 dates became NaT, 1 quantity flagged and 2 amounts left missing. Mean 1,355.94 with NaN ignored against 1,016.96 filled with 0. 03/01/2026 is 3 January day-first and 1 March month-first.`,
 run:{cmd:`$ python lab.py clean
rows with an unparseable date: [[1002, '03/01/2026'], [1005, 'not a date']]
== what was done
  dropped exact duplicates: 1
  dates that did not match ISO and became NaT: 2
  rows with qty < 1 flagged: 1
  missing amounts left as NaN, not filled with 0: 2
== result
   order_id customer country order_date   amount  qty    status  qty_ok
0      1001    Alice      IN 2026-01-03  1200.50    2   shipped    True
1      1002      Bob      IN        NaT  1450.00    1   shipped    True
2      1003    Carol      US 2026-01-05      NaN    3  returned    True
4      1004     Dave      GB 2026-01-07    99.90   -1   shipped   False
5      1005      Eve      IN        NaT   310.00    4   shipped    True
6      1006    Frank      US 2026-01-09  5000.00    1   shipped    True
7      1007      Bob      IN 2026-01-10      NaN    2   pending    True
8      1008    Grace      GB 2026-01-11    75.25    1       NaN    True
mean amount ignoring NaN: 1355.94 | if NaN were filled with 0: 1016.96
ambiguous date '03/01/2026': day-first -> 2026-01-03 | month-first -> 2026-03-01`}},

{title:`Join without losing or doubling rows`,
 what:`Join four orders to a customer table that lists one customer twice. Predict the row count and total for inner and left joins, then validate the key relationship.`,
 files:[{name:`merge.py`,lang:`py`,code:`cust = pd.DataFrame({"cust_id": [1, 2, 3, 3], "name": ["Ann", "Raj", "Zed", "Zed (old)"]})
orders = pd.DataFrame({"order": [10, 11, 12, 13], "cust_id": [1, 2, 3, 9], "amount": [100.0, 250.0, 75.0, 40.0]})
print("orders total:", orders["amount"].sum(), "| rows:", len(orders))
inner = orders.merge(cust, on="cust_id", how="inner")
print("inner join rows:", len(inner), "| total:", inner["amount"].sum(), "<- lost order 13 (no customer 9) and doubled order 12")
left = orders.merge(cust, on="cust_id", how="left", indicator=True)
print("left join rows:", len(left), "| total:", left["amount"].sum()); print(left["_merge"].value_counts().to_dict())
try: orders.merge(cust, on="cust_id", validate="m:1")
except Exception as e: print("validate='m:1' ->", type(e).__name__ + ":", str(e).splitlines()[0][:80])
dedup = cust.drop_duplicates("cust_id", keep="first")
ok = orders.merge(dedup, on="cust_id", how="left", validate="m:1")
print("after de-duplicating the lookup: rows", len(ok), "| total", ok["amount"].sum(), "| unmatched customers:", int(ok["name"].isna().sum()))
print("== concat against merge")
print(pd.concat([orders, orders]).shape, "<- stacking rows; index repeats:", pd.concat([orders, orders]).index.is_unique)`}],
 hood:`Inner: 4 rows, total 500 (order 13 lost, order 12 doubled). Left: 5 rows, total 540. validate='m:1' raised MergeError. After de-duplicating: 4 rows, total 465, 1 unmatched customer.`,
 run:{cmd:`$ python lab.py merge
orders total: 465.0 | rows: 4
inner join rows: 4 | total: 500.0 <- lost order 13 (no customer 9) and doubled order 12
left join rows: 5 | total: 540.0
{'both': 4, 'left_only': 1, 'right_only': 0}
validate='m:1' -> MergeError: Merge keys are not unique in right dataset; not a many-to-one merge
after de-duplicating the lookup: rows 4 | total 465.0 | unmatched customers: 1
== concat against merge
(8, 3) <- stacking rows; index repeats: False`}},

{title:`Aggregate with groupby`,
 what:`Group 200,000 orders by region, use named aggregations, transform and pivot_table, and compare the mean of means with the overall mean.`,
 files:[{name:`groupby.py`,lang:`py`,code:`df = make_sales(200_000)
g = df.groupby("region")["amount"].agg(["count", "mean", "sum"]).round(2)
print(g)
print("rows per customer: min", int(df.groupby("cust").size().min()), "max", int(df.groupby("cust").size().max()))
df["rev"] = df["amount"] * df["qty"]
t = df.groupby("region").agg(revenue=("rev", "sum"), orders=("rev", "size"), avg=("amount", "mean")).round(1)
print(t)
print("== transform keeps the row count; agg collapses it")
df["region_mean"] = df.groupby("region")["amount"].transform("mean")
print("rows", len(df), "| first row amount", df["amount"].iloc[0], "region_mean", round(df["region_mean"].iloc[0], 2))
print("share of total by region:", (t["revenue"] / t["revenue"].sum()).round(3).to_dict())
p = df.pivot_table(index="region", columns="qty", values="amount", aggfunc="mean").round(1)
print(p.iloc[:, :3].to_string())
print("== mean of means is not the overall mean")
a = df.groupby("region")["amount"].mean().mean(); b = df["amount"].mean()
print("mean of the region means:", round(a, 4), "| overall mean:", round(b, 4), "| differ:", a != b)`}],
 hood:`About 50,000 rows per region and means near 100. transform kept 200,000 rows. The mean of region means was 100.1577 against 100.1571 overall.`,
 run:{cmd:`$ python lab.py groupby
        count    mean         sum
region                           
east    50321   99.85  5024305.31
north   49771  100.25  4989672.95
south   50170  100.26  5029934.54
west    49738  100.28  4987498.44
rows per customer: min 20 max 65
           revenue  orders    avg
region                           
east    15023236.8   50321   99.8
north   14985203.1   49771  100.3
south   15116380.4   50170  100.3
west    14946891.8   49738  100.3
== transform keeps the row count; agg collapses it
rows 200000 | first row amount 86.05 region_mean 100.25
share of total by region: {'east': 0.25, 'north': 0.249, 'south': 0.252, 'west': 0.249}
qty         1      2      3
region                     
east    100.9   99.9   99.6
north   100.0  100.5  101.0
south   100.1   99.6  100.6
west    101.0   99.6  101.3
== mean of means is not the overall mean
mean of the region means: 100.1577 | overall mean: 100.1571 | differ: True`}},

{title:`Measure vectorisation`,
 what:`Compute the same revenue sum with an itertuples loop, apply(axis=1), column arithmetic and np.dot; then time string methods, index lookups and growing a frame by concat.`,
 files:[{name:`speed.py`,lang:`py`,code:`df = make_sales(200_000)
def t(f, rep=3):
    best = 9e9
    for _ in range(rep):
        s = time.perf_counter(); r = f(); best = min(best, time.perf_counter() - s)
    return best, r
t_loop, r1 = t(lambda: sum(row.amount * row.qty for row in df.itertuples()), 2)
t_apply, r2 = t(lambda: df.apply(lambda r: r["amount"] * r["qty"], axis=1).sum(), 1)
t_vec, r3 = t(lambda: (df["amount"] * df["qty"]).sum())
t_np, r4 = t(lambda: float(np.dot(df["amount"].to_numpy(), df["qty"].to_numpy())))
print(f"itertuples loop {t_loop*1000:8.1f} ms | apply(axis=1) {t_apply*1000:8.1f} ms | vectorised {t_vec*1000:6.2f} ms | numpy dot {t_np*1000:6.2f} ms")
print("same answer:", round(r1, 1), round(r2, 1), round(r3, 1), round(r4, 1))
print(f"vectorised is {t_loop/t_vec:,.0f}x faster than the loop and {t_apply/t_vec:,.0f}x faster than apply(axis=1)")
s = df["region"]
t_str, _ = t(lambda: s.str.upper().str.startswith("N").sum()); t_cat, _ = t(lambda: (s == "north").sum())
print(f"string method chain {t_str*1000:.1f} ms | comparison {t_cat*1000:.2f} ms")
idx = df.set_index("cust"); k = 1234
t_mask, a1 = t(lambda: df[df["cust"] == k].shape[0]); t_idx, a2 = t(lambda: idx.loc[k].shape[0] if k in idx.index else 0)
print(f"filter by mask {t_mask*1000:.2f} ms | lookup by (unsorted) index {t_idx*1000:.2f} ms | same rows: {a1 == a2}")
idx2 = idx.sort_index(); t_s, _ = t(lambda: idx2.loc[k].shape[0]); print(f"lookup in a sorted index {t_s*1000:.3f} ms")
print("== growing a DataFrame row by row")
def grow(n=2000):
    d = pd.DataFrame({"a": [0]})
    for i in range(n): d = pd.concat([d, pd.DataFrame({"a": [i]})], ignore_index=True)
    return len(d)
t_g, _ = t(grow, 1); t_l, _ = t(lambda: len(pd.DataFrame({"a": [i for i in range(2001)]})), 3)
print(f"2,000 concats in a loop {t_g*1000:.0f} ms | build a list, make the frame once {t_l*1000:.2f} ms")`}],
 hood:`About 60 ms (loop), 379 ms (apply), 0.16 ms (vectorised) and 0.08 ms (np.dot) for 60,071,712. Concat in a loop took 93 ms against 0.14 ms for building once. A sorted index looked up in 0.012 ms.`,
 run:{cmd:`$ python lab.py speed
itertuples loop     59.3 ms | apply(axis=1)    379.3 ms | vectorised   0.16 ms | numpy dot   0.07 ms
same answer: 60071712.0 60071712.0 60071712.0 60071712.0
vectorised is 379x faster than the loop and 2,425x faster than apply(axis=1)
string method chain 22.7 ms | comparison 4.08 ms
filter by mask 0.11 ms | lookup by (unsorted) index 0.15 ms | same rows: True
lookup in a sorted index 0.012 ms
== growing a DataFrame row by row
2,000 concats in a loop 93 ms | build a list, make the frame once 0.14 ms`}},

{title:`Engineer features`,
 what:`Derive date, missing-value, encoding and scaling features from the cleaned file, and test skew and outlier sensitivity.`,
 files:[{name:`features.py`,lang:`py`,code:`df = raw_df(na_values=["N/A"], thousands=",").drop_duplicates()
df["customer"] = df["customer"].str.strip().str.title(); df["country"] = df["country"].str.upper()
df["order_date"] = pd.to_datetime(df["order_date"], format="%Y-%m-%d", errors="coerce")
df["status"] = df["status"].str.lower()
print("== date features")
df["dow"] = df["order_date"].dt.dayofweek; df["is_weekend"] = df["dow"] >= 5; df["month"] = df["order_date"].dt.month
print(df[["order_id", "order_date", "dow", "is_weekend"]].to_string())
print("== missing values: indicator plus an imputed value")
df["amount_missing"] = df["amount"].isna(); med = df["amount"].median(); df["amount_f"] = df["amount"].fillna(med)
print("median", med, "| filled rows:", df.loc[df["amount_missing"], "order_id"].tolist())
print("== encoding")
oh = pd.get_dummies(df["country"], prefix="c", dtype=int); print(oh.columns.tolist(), "| rows", len(oh))
rank = {"pending": 0, "shipped": 1, "returned": 2}; print("ordinal map only suits ordered values; here an arbitrary map would imply returned > shipped:", df["status"].map(rank).tolist())
print("== log transform for a skewed amount")
r = np.random.default_rng(1).lognormal(5, 1.2, 100_000)
skew = lambda x: float(((x - x.mean()) ** 3).mean() / x.std() ** 3)
print("skewness raw", round(skew(r), 2), "| after log1p", round(skew(np.log1p(r)), 2))
print("== scaling")
z = (r - r.mean()) / r.std(); print("standardised mean", round(float(z.mean()), 6), "std", round(float(z.std()), 6))
print("a single outlier of 1e6 moves the mean of [10,12,11,13] from", np.mean([10, 12, 11, 13]), "to", round(float(np.mean([10, 12, 11, 13, 1e6])), 1), "but the median only to", float(np.median([10, 12, 11, 13, 1e6])))`}],
 hood:`NaT gave is_weekend False. Median 755.25 filled orders 1003 and 1007. One-hot gave c_GB, c_IN and c_US. Skewness went from 10.06 to 0.06 with log1p, and one outlier moved the mean from 11.5 to 200,009.2 but the median only to 12.0.`,
 run:{cmd:`$ python lab.py features
== date features
   order_id order_date  dow  is_weekend
0      1001 2026-01-03  5.0        True
1      1002        NaT  NaN       False
2      1003 2026-01-05  0.0       False
4      1004 2026-01-07  2.0       False
5      1005        NaT  NaN       False
6      1006 2026-01-09  4.0       False
7      1007 2026-01-10  5.0        True
8      1008 2026-01-11  6.0        True
== missing values: indicator plus an imputed value
median 755.25 | filled rows: [1003, 1007]
== encoding
['c_GB', 'c_IN', 'c_US'] | rows 8
ordinal map only suits ordered values; here an arbitrary map would imply returned > shipped: [1.0, 1.0, 2.0, 1.0, 1.0, 1.0, 0.0, nan]
== log transform for a skewed amount
skewness raw 10.06 | after log1p 0.06
== scaling
standardised mean -0.0 std 1.0
a single outlier of 1e6 moves the mean of [10,12,11,13] from 11.5 to 200009.2 but the median only to 12.0`}},

{title:`Cause and cure leakage`,
 what:`Fit a threshold model honestly, then add a label-derived feature, fit a scaler on all the data, split time-ordered data at random and duplicate rows across the split.`,
 files:[{name:`leakage.py`,lang:`py`,code:`rng = np.random.default_rng(0)
n = 2000
X = rng.normal(size=(n, 5)); y = (X[:, 0] + 0.5 * rng.normal(size=n) > 0).astype(int)
def fit_threshold(x, y):
    best = (0, 0.0)
    for th in np.linspace(-2, 2, 81):
        acc = ((x > th).astype(int) == y).mean()
        if acc > best[0]: best = (acc, th)
    return best
acc, th = fit_threshold(X[:1500, 0], y[:1500])
print(f"honest: threshold {th:.2f} fitted on 1,500 training rows | train accuracy {acc:.3f} | held-out accuracy {((X[1500:, 0] > th).astype(int) == y[1500:]).mean():.3f}")
print("== leakage 1: a feature that is derived from the label")
leak = y + rng.normal(scale=0.05, size=n)
a2, t2 = fit_threshold(leak[:1500], y[:1500]); print(f"with a leaked feature: held-out accuracy {((leak[1500:] > t2).astype(int) == y[1500:]).mean():.3f} (looks perfect; it will not exist at prediction time)")
print("== leakage 2: fitting the scaler on all the data")
big = rng.normal(0, 1, 1000); small = rng.normal(5, 1, 10)
data = np.concatenate([big, small]); train, test = data[:1000], data[1000:]
print("mean fitted on train only:", round(float(train.mean()), 3), "| mean fitted on train+test:", round(float(data.mean()), 3), "<- test information leaked into the scaler")
print("== leakage 3: a random split of time-ordered data")
walk = np.cumsum(rng.normal(size=1000))   # a random walk: each value is close to its neighbours in time
def nearest_pred(train_idx, test_idx):
    ti = np.sort(train_idx); pos = np.clip(np.searchsorted(ti, test_idx), 1, len(ti) - 1)
    pick = np.where(np.abs(ti[pos] - test_idx) < np.abs(ti[pos - 1] - test_idx), ti[pos], ti[pos - 1]); return walk[pick]
rand_idx = rng.permutation(1000); tr, te = rand_idx[:800], rand_idx[800:]
err_rand = np.abs(nearest_pred(tr, te) - walk[te]).mean(); err_time = np.abs(nearest_pred(np.arange(800), np.arange(800, 1000)) - walk[800:]).mean()
print(f"nearest-in-time model: error with a random split {err_rand:.2f} | error predicting the future from the past {err_time:.2f}")
print("== duplicates across the split")
d = np.concatenate([X[:100], X[:100]]); idx = rng.permutation(200); print("100 rows duplicated, then split at random: test rows that also appear in train:", int(len(set(map(tuple, d[idx[:150]].round(6))) & set(map(tuple, d[idx[150:]].round(6))))), "of 50")`}],
 hood:`Honest held-out accuracy 0.852; leaked feature 1.000. Scaler mean 0.058 (train) against 0.108 (all). Nearest-in-time error 0.75 random split against 2.54 forward. 38 of 50 test rows also appeared in training.`,
 run:{cmd:`$ python lab.py leakage
honest: threshold 0.05 fitted on 1,500 training rows | train accuracy 0.854 | held-out accuracy 0.852
== leakage 1: a feature that is derived from the label
with a leaked feature: held-out accuracy 1.000 (looks perfect; it will not exist at prediction time)
== leakage 2: fitting the scaler on all the data
mean fitted on train only: 0.058 | mean fitted on train+test: 0.108 <- test information leaked into the scaler
== leakage 3: a random split of time-ordered data
nearest-in-time model: error with a random split 0.75 | error predicting the future from the past 2.54
== duplicates across the split
100 rows duplicated, then split at random: test rows that also appear in train: 38 of 50`}},

{title:`Assemble a validated pipeline`,
 what:`Run load, clean and features in order, validate the result, detect a renamed column and quarantine bad rows with per-run counts.`,
 files:[{name:`pipeline.py`,lang:`py`,code:`SCHEMA = {"order_id": "int64", "customer": "object", "country": "object", "order_date": "datetime64[us]", "amount": "float64", "qty": "int64", "status": "object"}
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
print({"rows_in": 9, "rows_out": len(ok), "duplicates_removed": 1, "null_amount": int(ok["amount"].isna().sum()), "quarantined": len(q)})`}],
 hood:`9x7, 8x7, 8x9 rows by columns. Validation found 3 problems, a column rename was caught (qty missing), 5 rows kept and 3 quarantined. Re-running gave the same output.`,
 run:{cmd:`$ python lab.py pipeline
load      -> 9 rows x 7 columns
clean     -> 8 rows x 7 columns
features  -> 8 rows x 9 columns
validation problems found: ['1 row(s) with qty < 1', '2 unparseable date(s)', 'amount missing in 25% of rows (limit 20%)']
== the same input twice gives the same output (idempotent): True
== a changed input shape is caught early
columns missing after an upstream rename: ['qty']
== quarantine instead of silently dropping
kept 5 rows; quarantined [1002, 1004, 1005] for review
== data quality as numbers, per run
{'rows_in': 9, 'rows_out': 5, 'duplicates_removed': 1, 'null_amount': 2, 'quarantined': 3}`}},

{title:`Copies and chained assignment in pandas 3`,
 what:`Try chained assignment, .loc assignment, changing a subset and changing an extracted column, then check whether NumPy views are writable.`,
 files:[{name:`copies.py`,lang:`py`,code:`df = pd.DataFrame({"a": [1, -2, 3], "b": [0, 0, 0]})
print("pandas", pd.__version__, "| copy-on-write on by default in 3.x:", pd.options.mode.copy_on_write if hasattr(pd.options.mode, "copy_on_write") else "n/a")
d1 = df.copy(); d1[d1["a"] > 0]["b"] = 1
print("chained assignment d[d.a > 0]['b'] = 1 -> b is", d1["b"].tolist(), "(unchanged: the update went to a temporary copy)")
d2 = df.copy(); d2.loc[d2["a"] > 0, "b"] = 1
print("one .loc assignment -> b is", d2["b"].tolist())
sub = df[df["a"] > 0]; sub.iloc[0, 0] = 999
print("modifying a subset leaves the parent alone: parent a =", df["a"].tolist(), "| subset a =", sub["a"].tolist())
s = df["a"]; s.iloc[0] = 42; print("modifying an extracted column leaves the frame alone: df a =", df["a"].tolist(), "| column a =", s.tolist())
arr = df["a"].to_numpy(); print("the NumPy array from a column is read-only here:", not arr.flags.writeable)
d3 = df.assign(c=df["a"] * 2); print("assign returns a new frame; original columns:", list(df.columns), "| new:", list(d3.columns))`}],
 hood:`Chained assignment left b as [0, 0, 0]; .loc gave [1, 0, 1]. Changing a subset or a column left the parent alone, and the NumPy array from a column was read-only.`,
 run:{cmd:`$ python lab.py copies
pandas 3.1.1 | copy-on-write on by default in 3.x: True
chained assignment d[d.a > 0]['b'] = 1 -> b is [0, 0, 0] (unchanged: the update went to a temporary copy)
one .loc assignment -> b is [1, 0, 1]
modifying a subset leaves the parent alone: parent a = [1, -2, 3] | subset a = [999, 3]
modifying an extracted column leaves the frame alone: df a = [1, -2, 3] | column a = [42, -2, 3]
the NumPy array from a column is read-only here: True
assign returns a new frame; original columns: ['a', 'b'] | new: ['a', 'b', 'c']`}},

{title:`Index by several keys and by time`,
 what:`Use ufuncs and argsort, group by two keys and unstack, resample and roll a daily series, and compare query() and eval() with masks on 2,000,000 rows. Predict how many rows weekly resampling gives and how many values rolling(7) leaves missing.`,
 files:[{name:`timeseries.py`,lang:`py`,code:`rng = np.random.default_rng(5)
print("== ufuncs and sorting")
x = np.array([3, 1, 2, 5, 4]); print("np.add.accumulate:", np.add.accumulate(x).tolist(), "| np.add.reduce:", int(np.add.reduce(x)), "| argsort:", np.argsort(x).tolist(), "| np.maximum(x, 3):", np.maximum(x, 3).tolist())
print("== MultiIndex: two keys, then unstack")
d = make_sales(200_000)
g = d.groupby(["region", "qty"])["amount"].mean().round(1); print("index levels:", g.index.names, "| rows:", len(g))
print("one slice, .loc['north']:", g.loc["north"].round(1).to_dict())
u = g.unstack("qty"); print("unstacked shape:", u.shape, "| east, qty 1 and 5:", u.loc["east", [1, 5]].tolist())
print("== time series: resample and rolling")
idx = pd.date_range("2026-01-01", periods=60, freq="D")
s = pd.Series(rng.integers(80, 120, 60), index=idx)
w = s.resample("W").sum(); print("60 days resampled to weeks:", len(w), "rows | the first period holds only", int(s[:"2026-01-04"].count()), "days (2026-01-01 is a Thursday) | first full week sum:", int(w.iloc[1]))
r = s.rolling(7).mean(); print("rolling(7) mean: first value at position", r.index.get_loc(r.first_valid_index()), "| missing at the start:", int(r.isna().sum()))
print("shift(1) lags a day:", s.shift(1).iloc[1] == s.iloc[0], "| day-over-day change on day 2:", round(float(s.pct_change().iloc[1]), 4))
print("== query() and eval() against masks")
def t(f, rep=5):
    best = 9e9
    for _ in range(rep):
        a = time.perf_counter(); r = f(); best = min(best, time.perf_counter() - a)
    return best, r
big = make_sales(2_000_000)
tm, a = t(lambda: len(big[(big["amount"] > 100) & (big["qty"] == 3) & (big["region"] == "east")]))
tq, b = t(lambda: len(big.query("amount > 100 and qty == 3 and region == 'east'")))
print(f"2,000,000 rows: boolean mask {tm*1000:.1f} ms | query {tq*1000:.1f} ms | same rows: {a == b} ({a})")
te, _ = t(lambda: (big["amount"] * big["qty"] + 1).sum()); tv, _ = t(lambda: big.eval("amount * qty + 1").sum())
print(f"arithmetic: plain {te*1000:.1f} ms | eval {tv*1000:.1f} ms (numexpr is optional and is not installed, so eval brings no gain here)")`}],
 hood:`add.accumulate gave [3, 4, 6, 11, 15] and argsort [1, 2, 0, 4, 3]. Grouping by region and qty gave a 20-row MultiIndex that unstacked to a 4 by 5 table. 60 days became 9 weekly rows (the first period held only 4 days) and rolling(7) left 6 missing values at the start. query took 18.5 ms against 45.0 ms for the mask on the same 40,554 rows; eval gave no gain without numexpr.`,
 run:{cmd:`$ python lab.py timeseries
== ufuncs and sorting
np.add.accumulate: [3, 4, 6, 11, 15] | np.add.reduce: 15 | argsort: [1, 2, 0, 4, 3] | np.maximum(x, 3): [3, 3, 3, 5, 4]
== MultiIndex: two keys, then unstack
index levels: ['region', 'qty'] | rows: 20
one slice, .loc['north']: {1: 100.0, 2: 100.5, 3: 101.0, 4: 100.1, 5: 99.7}
unstacked shape: (4, 5) | east, qty 1 and 5: [100.9, 98.7]
== time series: resample and rolling
60 days resampled to weeks: 9 rows | the first period holds only 4 days (2026-01-01 is a Thursday) | first full week sum: 686
rolling(7) mean: first value at position 6 | missing at the start: 6
shift(1) lags a day: True | day-over-day change on day 2: 0.0566
== query() and eval() against masks
2,000,000 rows: boolean mask 45.0 ms | query 18.5 ms | same rows: True (40554)
arithmetic: plain 1.8 ms | eval 3.5 ms (numexpr is optional and is not installed, so eval brings no gain here)`}}
];
