df = pd.DataFrame({"a": [1, -2, 3], "b": [0, 0, 0]})
print("pandas", pd.__version__, "| copy-on-write on by default in 3.x:", pd.options.mode.copy_on_write if hasattr(pd.options.mode, "copy_on_write") else "n/a")
d1 = df.copy(); d1[d1["a"] > 0]["b"] = 1
print("chained assignment d[d.a > 0]['b'] = 1 -> b is", d1["b"].tolist(), "(unchanged: the update went to a temporary copy)")
d2 = df.copy(); d2.loc[d2["a"] > 0, "b"] = 1
print("one .loc assignment -> b is", d2["b"].tolist())
sub = df[df["a"] > 0]; sub.iloc[0, 0] = 999
print("modifying a subset leaves the parent alone: parent a =", df["a"].tolist(), "| subset a =", sub["a"].tolist())
s = df["a"]; s.iloc[0] = 42; print("modifying an extracted column leaves the frame alone: df a =", df["a"].tolist(), "| column a =", s.tolist())
arr = df["a"].to_numpy(); print("the NumPy array from a column is read-only here:", not arr.flags.writeable)
d3 = df.assign(c=df["a"] * 2); print("assign returns a new frame; original columns:", list(df.columns), "| new:", list(d3.columns))
