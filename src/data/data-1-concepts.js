/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'arrays',short:`NumPy arrays`,title:`NumPy arrays: shape, dtype, broadcasting, views and copies`,
 body:[
  `A NumPy array is a block of same-typed numbers with a shape and strides. The lab's (3, 4) int64 array had strides (32, 8) and 96 bytes. Operations apply to whole arrays without a Python loop, and broadcasting stretches a smaller shape across a larger one: subtracting the column means (shape (4,)) centred each column and subtracting the row means with keepdims=True (shape (3, 1)) centred each row, while adding shape (3, 4) and (3,) failed with 'operands could not be broadcast together'.`,
  `A slice is a view onto the same memory (writing a[0, 1] through a slice changed the original and np.shares_memory was True), while fancy indexing with a list of rows makes a copy (the original stayed 0). Watch the dtype: np.int8(127) + np.int8(1) wrapped to -128, 0.1 + 0.2 == 0.3 was False (use np.isclose), nan == nan was False (use np.isnan) and a sum containing nan was nan (nansum gave 1.0).`],
 analogy:`A spreadsheet's column of cells, but with one type for every cell and operations that apply to a whole column or block in one step.`,
 codes:[
  {file:`Instead of: a Python loop over elements`,lang:`text`,code:`total = 0
for x in values:
    total += x * 2        # one Python step per element`},
  {file:`Try: whole-array operations and explicit checks`,lang:`text`,code:`total = (values * 2).sum()
np.isclose(a, b); np.isnan(x); np.nansum(values)`}],
 say:`I use whole-array operations, know that slices are views and fancy indexing copies, and check dtype, broadcasting shapes and NaN behaviour explicitly.`},

{id:'dtypes',short:`Dtypes and memory`,title:`Dtypes, memory and the pandas 3 defaults`,
 body:[
  `Every column has a dtype, and the dtype decides memory, speed and what is possible. In the lab a 200,000-row table used 15.5 MB, of which the text column took 10.7 MB. Converting the four-value region column to category and using int8, int16 and float32 for the numbers cut it to 1.6 MB (9.7 times smaller). float32 stores about seven digits: 1234567.89 became 1.2345679e+06 while float64 kept it. A missing value turns an integer column into float64, unless you choose the nullable Int64 dtype.`,
  `The lab ran pandas 3.1.1, where text columns default to a dedicated str dtype. Check the defaults of the version you run rather than assuming them: dtype changes silently change memory use, comparisons and missing-value behaviour. Choose types at read time (dtype= and parse_dates=), read only the columns you need and check df.dtypes and memory_usage(deep=True) before scaling up.`],
 analogy:`Like choosing the container for goods: a labelled box for each category, not a loose pile, and small boxes where the contents are small.`,
 codes:[
  {file:`Instead of: letting every column default`,lang:`text`,code:`df = pd.read_csv('sales.csv')        # text as objects, 64-bit everything`},
  {file:`Try: declare types and categories`,lang:`text`,code:`df = pd.read_csv('sales.csv', dtype={'qty': 'int8', 'region': 'category'},
                 usecols=['region', 'qty', 'amount'])`}],
 say:`I choose dtypes deliberately (category, small integers, nullable types), read only needed columns and measure memory before scaling.`},

{id:'messy',short:`Reading messy data`,title:`Reading messy CSV data without trusting it`,
 body:[
  `A nine-row sales file showed the usual problems. read_csv left the amount column as text because of '1,450.00' and 'N/A'; with na_values=['N/A'] and thousands=',' it became numbers. The file held one exact duplicate row (order 1003), a customer spelled ' Alice ', 'bob' and 'Bob', a status written 'shipped' and 'Shipped' and missing, a date written 'not a date' and another in a different format, and a quantity of -1. Count and look before you fix: isna().sum(), duplicated(), unique() and dtypes are the first five minutes of any dataset.`,
  `Every guess should be explicit. The date 03/01/2026 is the 3rd of January day-first and the 1st of March month-first, and pandas will not know which you meant. Prefer formats you control, state the format in code and keep a count of what each rule changed so the dataset can be audited.`],
 analogy:`Like receiving a delivery: you open and count the boxes before you shelve anything.`,
 codes:[
  {file:`Instead of: cleaning by trial and error`,lang:`text`,code:`df = pd.read_csv('orders.csv'); df.dropna().groupby('customer').sum()        # silently drops rows`},
  {file:`Try: inspect first, then read with explicit rules`,lang:`text`,code:`df.isna().sum(); df.duplicated().sum(); df['status'].unique()
pd.read_csv(path, na_values=['N/A'], thousands=',', dtype={'order_id': 'int64'})`}],
 say:`I inspect missing values, duplicates, spellings and types first, then read with explicit rules and count what each rule changes.`},

{id:'clean',short:`Cleaning rules`,title:`Cleaning with explicit, counted rules`,
 body:[
  `The lab cleaned the file one rule at a time and kept a log: 1 duplicate dropped, names stripped and title-cased (so ' Alice ', 'bob' and 'Bob' became Alice and Bob), country upper-cased, status lower-cased, 2 dates that did not match the ISO format became NaT (flagged, not guessed), 1 row with quantity below 1 flagged and 2 missing amounts left as NaN. The choice matters: the mean amount was 1,355.94 ignoring the missing values and 1,016.96 if they were filled with 0.`,
  `Prefer flags and quarantine over silent deletion or invented values. Fill with a statistic only when you can justify it and keep an indicator column, drop duplicates on a key not on the whole row when only some columns matter, and put every rule in code that can run again. Cleaning is part of the model: changing it changes the answer.`],
 analogy:`Like proofreading with tracked changes: every correction is visible and can be reviewed or reversed.`,
 codes:[
  {file:`Instead of: filling and dropping to make errors disappear`,lang:`text`,code:`df['amount'] = df['amount'].fillna(0); df = df[df['qty'] > 0]        # the average is now wrong`},
  {file:`Try: flag, count and decide`,lang:`text`,code:`df['amount_missing'] = df['amount'].isna()
df['qty_ok'] = df['qty'] >= 1
print(df['amount_missing'].sum(), (~df['qty_ok']).sum())`}],
 say:`I clean with explicit rules, count each change, flag instead of guessing and keep an indicator for imputed values.`},

{id:'merge',short:`Joins`,title:`Joins and the rows they silently change`,
 body:[
  `A join can change row counts and totals without any error. The lab joined four orders (total 465) to a customer table with one customer listed twice: an inner join returned 4 rows with total 500 (order 13 was lost because customer 9 does not exist and order 12 was doubled by the duplicate), and a left join returned 5 rows and total 540. The indicator column counted 4 matched rows and 1 left-only row.`,
  `Defend every join: validate='m:1' raised MergeError ('Merge keys are not unique in right dataset') on the duplicate customer, and after de-duplicating the lookup the left join kept 4 rows and total 465 with 1 unmatched customer, visible instead of lost. Check row counts and totals before and after, use how= deliberately, and remember that concat stacks rows and can repeat an index.`],
 analogy:`Like matching two address books: a person listed twice in one book gets two letters, and a person missing from one gets none.`,
 codes:[
  {file:`Instead of: trusting the default join`,lang:`text`,code:`orders.merge(customers, on='cust_id')        # inner join: rows vanish or multiply`},
  {file:`Try: validate, keep unmatched rows, assert totals`,lang:`text`,code:`m = orders.merge(customers, on='cust_id', how='left', validate='m:1', indicator=True)
assert len(m) == len(orders) and m['amount'].sum() == orders['amount'].sum()`}],
 say:`I choose the join type deliberately, validate the key relationship, keep an indicator and check row counts and totals.`},

{id:'groupby',short:`Group and aggregate`,title:`groupby, aggregation and transform`,
 body:[
  `groupby splits by key, applies a function and combines. On 200,000 synthetic orders, region-level count, mean and sum took one line (about 50,000 rows each and means near 100), named aggregation gave revenue, orders and average per region, and transform('mean') added each row's group mean while keeping all 200,000 rows. pivot_table reshaped the same data by region and quantity.`,
  `Averages need care. The mean of the four regional means (100.1577) differed from the overall mean (100.1571) because the groups have different sizes, so weight when you combine. Decide what a row is before grouping (an order, a customer, a day), and remember that groupby drops missing keys unless told otherwise. Group by two keys and the result has a MultiIndex (region and qty gave 20 rows, which unstack turned into a 4 by 5 table). For time series, a DatetimeIndex lets resample('W') aggregate to weeks (60 days gave 9 rows, the first holding only 4 days because 2026-01-01 is a Thursday) and rolling(7).mean() leaves the first 6 values missing; shift(1) lags by a day. On 2,000,000 rows query() took 18.5 ms against 45.0 ms for the equivalent mask, while eval gave no gain without the optional numexpr library.`],
 analogy:`Like sorting mail into pigeonholes, then summing each pigeonhole: the totals are right only if every letter has exactly one pigeonhole.`,
 codes:[
  {file:`Instead of: a loop over unique keys`,lang:`text`,code:`for r in df['region'].unique():
    out[r] = df[df['region'] == r]['amount'].mean()        # a full scan per key`},
  {file:`Try: one groupby with named aggregations`,lang:`text`,code:`df.groupby('region').agg(revenue=('rev', 'sum'), orders=('rev', 'size'), avg=('amount', 'mean'))`}],
 say:`I aggregate with groupby and named aggregations, use transform to keep rows, and weight when combining group means.`},

{id:'speed',short:`Vectorise`,title:`Vectorising instead of looping or apply`,
 body:[
  `The same revenue sum (60,071,712) over 200,000 rows took about 60 ms with an itertuples loop, about 379 ms with apply(axis=1), 0.16 ms vectorised and 0.08 ms with NumPy's dot: roughly 380 times and 2,400 times faster than the loop and apply. String methods cost more than comparisons (22.7 ms against 4.1 ms), and building a DataFrame by concatenating one row 2,000 times took 93 ms against 0.14 ms for collecting a list and creating the frame once.`,
  `Think in columns: use arithmetic on columns, boolean masks, where/clip/map and built-in .str and .dt methods, and fall back to apply only when no column operation exists. Sort an index before repeated lookups (0.012 ms in a sorted index against 0.14 ms unsorted for one key), and never grow a DataFrame row by row. Timings vary by machine, so measure.`],
 analogy:`Like painting a wall with a roller instead of a brush: one pass over the whole surface.`,
 codes:[
  {file:`Instead of: row by row`,lang:`text`,code:`df.apply(lambda r: r['amount'] * r['qty'], axis=1).sum()        # 379 ms in the lab`},
  {file:`Try: column arithmetic`,lang:`text`,code:`(df['amount'] * df['qty']).sum()        # 0.16 ms in the lab`}],
 say:`I vectorise with column operations, avoid apply(axis=1) and row-by-row growth, and measure before and after.`},

{id:'features',short:`Feature engineering`,title:`Feature engineering: dates, missing values, encoding and scaling`,
 body:[
  `Features turn cleaned columns into model inputs. Dates give day of week, month and weekend flags (a missing date produced NaT, and the weekend flag silently said False for it, so handle missing values first). A missing amount got an indicator column plus the median (755.25) as a filled value. Country became one-hot columns c_GB, c_IN and c_US, while a numeric code for status would imply an order (returned above shipped) that does not exist.`,
  `Transform skewed numbers: the skewness of a lognormal amount fell from 10.06 to 0.06 with log1p. Standardising gave mean 0 and standard deviation 1. One outlier of 1,000,000 moved the mean of four values from 11.5 to 200,009.2 but the median only to 12.0, so choose robust statistics when outliers exist. Every feature must be computable at prediction time with the same code.`],
 analogy:`Like preparing ingredients: wash, cut and measure them the same way every time, so the recipe behaves the same each day.`,
 codes:[
  {file:`Instead of: ad-hoc columns in a notebook`,lang:`text`,code:`df['x'] = df['amount'] / 7        # where does 7 come from, and who computes it in production?`},
  {file:`Try: named, reusable, documented features`,lang:`text`,code:`def add_features(d):
    d = d.copy(); d['is_weekend'] = d['order_date'].dt.dayofweek >= 5
    d['amount_missing'] = d['amount'].isna(); return d`}],
 say:`I build features in functions that run identically in training and production, handle missing values first and pick encodings and scalers that fit the data.`},

{id:'leakage',short:`Leakage and splits`,title:`Leakage and validation splits`,
 body:[
  `Leakage makes a model look better than it will be. In the lab an honest threshold model scored 0.854 on training and 0.852 held out. A feature derived from the label scored 1.000 held out, which is too good to be true and would not exist at prediction time. A scaler fitted on train plus test gave mean 0.108 instead of 0.058 from train alone, so test data influenced preprocessing. Duplicated rows split at random put 38 of 50 test rows into the training set as well.`,
  `For time-ordered data split by time: a nearest-in-time model had error 0.75 on a random split of a random walk and 2.54 when predicting the future from the past. Fit imputers, scalers and encoders on training data only, split before engineering anything that learns from data, deduplicate across the split and keep a final untouched test set that you use once.`],
 analogy:`Like an exam: if the student saw the questions beforehand, a perfect score tells you nothing.`,
 codes:[
  {file:`Instead of: preprocess everything, then split`,lang:`text`,code:`X = scaler.fit_transform(X_all); X_train, X_test = split(X)        # test statistics leaked`},
  {file:`Try: split first, fit on train only`,lang:`text`,code:`X_train, X_test = split(X_all); scaler.fit(X_train)
X_train, X_test = scaler.transform(X_train), scaler.transform(X_test)`}],
 say:`I split before fitting anything, split by time for time-ordered data, deduplicate across splits and treat a too-good score as a leak until proven otherwise.`},

{id:'pipeline',short:`Pipelines`,title:`Reproducible data pipelines: functions, validation and quarantine`,
 body:[
  `The lab's pipeline was three functions: load, clean and features, each run in order and reporting its shape (9 rows by 7 columns, then 8 by 7, then 8 by 9). A validate step reported 3 problems (1 row with qty below 1, 2 unparseable dates and amount missing in 25% of rows against a 20% limit), and a check on the columns caught an upstream rename (quantity for qty). Running the pipeline twice on the same input gave identical output, which is idempotence.`,
  `Do not drop bad rows silently: quarantine them (5 kept, 3 set aside for review) and publish counts per run (rows in, rows out, duplicates removed, nulls, quarantined) so a change in quality is visible. Keep steps small and pure, validate schema and ranges at the boundary, version the code and the data, and add tests with a tiny fixture file.`],
 analogy:`Like a factory line with quality gates: defective parts go to a bin that someone inspects, and the counts at each gate tell you when something upstream changed.`,
 codes:[
  {file:`Instead of: one long notebook that mutates a global frame`,lang:`text`,code:`df = pd.read_csv(...); df = df[...]; df['x'] = ...; # rerun cells in a different order and get a different answer`},
  {file:`Try: pure steps, validation and a quarantine`,lang:`text`,code:`d = features(clean(load(path)))
errors = validate(d); bad = d[(d['qty'] < 1) | d['order_date'].isna()]; ok = d.drop(bad.index)`}],
 say:`I write pipelines as small pure functions with validation, quarantine and run counts, and test them on a tiny fixture.`},

{id:'copy',short:`Copies and chained assignment`,title:`Copy semantics and chained assignment`,
 body:[
  `Pandas has historically been confusing about whether an operation changes the original or a copy. The lab's pandas 3.1.1 uses copy-on-write: the chained assignment d[d.a > 0]['b'] = 1 left b as [0, 0, 0], while one .loc assignment gave [1, 0, 1]. Changing a subset left the parent alone (parent a stayed [1, -2, 3] while the subset became [999, 3]), and so did changing an extracted column. Code written for older versions (which relied on views or produced SettingWithCopyWarning) can behave differently after an upgrade, and the NumPy array from a column was read-only, so test on the version you deploy.`,
  `Write updates in the unambiguous form: df.loc[mask, 'b'] = 1 for assignment, df = df.assign(c=...) for new columns and .copy() when you intend to modify a subset. Pin the pandas version in your environment, read the release notes before upgrading and keep a few characterisation tests of key transformations.`],
 analogy:`Like editing a shared document: either everyone sees your edit or you work on your own copy, and you should always know which one.`,
 codes:[
  {file:`Instead of: chained indexing`,lang:`text`,code:`df[df['qty'] > 0]['flag'] = True        # which object is changed?`},
  {file:`Try: one explicit .loc assignment`,lang:`text`,code:`df.loc[df['qty'] > 0, 'flag'] = True`}],
 say:`I assign with .loc, copy explicitly when I mean to, and pin and test the pandas version I deploy.`},

{id:'quality',short:`Data quality`,title:`Data quality checks and honest numbers`,
 body:[
  `A pipeline is only as good as its checks. Useful ones are cheap: row counts before and after each step, uniqueness of keys, allowed ranges (qty at least 1), allowed values (status in a known set), freshness (latest date) and the share of missing values. In the lab 2 of 8 amounts were missing (25%), above the 20% limit, which would stop a nightly job before a model trained on thin data.`,
  `Distinguish an error (stop), a warning (log and continue) and a quarantine (set aside). Publish quality numbers on every run, alert on changes rather than absolute levels, and agree who owns each rule. Remember that a clean-looking dataset can still be wrong in ways code cannot see, so keep a human review path for the surprising cases.`],
 analogy:`Like instrument checks before a flight: a short checklist run every time, with a clear rule for what stops the take-off.`,
 codes:[
  {file:`Instead of: hoping the data is fine`,lang:`text`,code:`model.fit(df)        # trained on whatever arrived tonight`},
  {file:`Try: assert expectations, then proceed`,lang:`text`,code:`assert df['order_id'].is_unique and (df['qty'] >= 1).all()
assert df['amount'].isna().mean() <= 0.2, 'too many missing amounts'`}],
 say:`I check keys, ranges, categories, freshness and missing share on every run, and decide per rule whether to stop, warn or quarantine.`},

];
