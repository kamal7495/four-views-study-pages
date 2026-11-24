df = make_sales(200_000)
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
print(f"2,000 concats in a loop {t_g*1000:.0f} ms | build a list, make the frame once {t_l*1000:.2f} ms")
