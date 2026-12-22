/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'lifecycle',short:'JDBC lifecycle',title:`JDBC lifecycle: pooled DataSource and try-with-resources`,
 body:[
  `Opening a raw Oracle database connection via [[DriverManager.getConnection()]] spawns a TCP handshake, TLS negotiation, authentication, and a dedicated Oracle server process with its own PGA memory. In production, always obtain connections from a pool such as [[HikariCP]] or Oracle [[Universal Connection Pool (UCP)]], configured via a [[DataSource]]. Calling [[conn.close()]] on a pooled handle returns the physical session to the pool and resets state rather than tearing down the socket.`,
  `Every JDBC object that holds server state—[[Connection]], [[PreparedStatement]], and [[ResultSet]]—implements [[AutoCloseable]] and must be scoped inside [[try-with-resources]]. Resources close in reverse order of declaration, immediately releasing Oracle server cursors. Forgetting to close statements or result sets inside loops is the #1 cause of [[ORA-01000: maximum open cursors exceeded]], even when the connection pool itself looks healthy.`],
 analogy:`A connection pool is a fleet of pre-warmed delivery vans at the depot: borrow one, finish your route, return the keys—never buy a brand-new van for every parcel.`,
 codes:[
  {file:'Instead of: DriverManager per call and manual close',lang:'java',code:`Connection c = DriverManager.getConnection(url, user, pass);
PreparedStatement ps = c.prepareStatement("SELECT name FROM accts WHERE id = ?");
ps.setLong(1, id);
ResultSet rs = ps.executeQuery();   // exception leaks rs, ps, and Oracle cursor
String name = rs.next() ? rs.getString(1) : null;
c.close();`},
  {file:'Try: pooled DataSource + try-with-resources',lang:'java',code:`try (Connection c = dataSource.getConnection();
     PreparedStatement ps = c.prepareStatement("SELECT name FROM accts WHERE id = ?")) {
    ps.setLong(1, id);
    try (ResultSet rs = ps.executeQuery()) {
        return rs.next() ? rs.getString(1) : null;
    }
} // closes rs -> ps -> returns c to pool automatically`}],
 say:`I inject a pooled DataSource like HikariCP or Oracle UCP and wrap every Connection, PreparedStatement, and ResultSet in try-with-resources to prevent ORA-01000 cursor leaks.`},

{id:'binds',short:'Bind variables',title:`Bind variables, Oracle Shared Pool, and hard vs soft parsing`,
 body:[
  `When Oracle receives a SQL statement, it hashes the exact text and searches the Library Cache inside the [[Shared Pool]]. A [[hard parse]] happens on a cache miss: Oracle must check syntax, verify privileges, allocate shared memory under mutex locks, and run the Cost-Based Optimizer (CBO) to build a new execution plan. A [[soft parse]] reuses an already compiled child cursor, skipping optimization and costing a tiny fraction of the CPU.`,
  `Concatenating Java values into SQL strings produces a unique [[SQL_ID]] for every input, triggering a hard-parse storm, [[library cache: mutex X]] contention, and SQL injection vulnerabilities. Using [[PreparedStatement]] with [[?]] placeholders sends one canonical SQL text with separate bind payloads, collapsing hundreds of thousands of queries in [[V$SQL]] into one reusable cursor.`],
 analogy:`A hard parse is drafting a brand-new architectural blueprint for every house; a bind variable is reusing one stamped blueprint and only swapping the street address.`,
 codes:[
  {file:'Instead of: string concatenation (hard parse + SQL injection)',lang:'java',code:`String sql = "SELECT balance FROM accounts WHERE acct_id = " + acctId;
try (Statement st = conn.createStatement();
     ResultSet rs = st.executeQuery(sql)) { // unique SQL_ID per acctId!
    return rs.next() ? rs.getBigDecimal(1) : null;
}`},
  {file:'Try: PreparedStatement with bind variable (?)',lang:'java',code:`String sql = "SELECT balance FROM accounts WHERE acct_id = ?";
try (PreparedStatement ps = conn.prepareStatement(sql)) {
    ps.setLong(1, acctId);                 // 1 SQL_ID, reused via soft parse
    try (ResultSet rs = ps.executeQuery()) {
        return rs.next() ? rs.getBigDecimal(1) : null;
    }
}`}],
 say:`Bind variables in PreparedStatement stop SQL injection and let Oracle reuse one Shared Pool cursor via soft parses instead of burning CPU on hard parses.`},

{id:'batching',short:'Batching, Array DML',title:`JDBC batching and Oracle Array DML`,
 body:[
  `Executing 5,000 individual [[executeUpdate()]] calls over a 1 ms network link burns 5 seconds in pure SQL*Net latency before Oracle even writes a byte. With [[addBatch()]] and [[executeBatch()]] on a [[PreparedStatement]], Oracle JDBC ([[ojdbc]]) packs all bound rows into a single [[Array DML]] call, shipping hundreds of rows in one network round-trip and drastically reducing context switches inside the database.`,
  `Always flush batches in bounded chunks of 500 to 1,000 rows so JVM bind buffers stay small, and disable [[autoCommit]] so LGWR does not flush redo logs on every row. One famous Oracle quirk: [[executeBatch()]] returns an [[int[]]] filled with [[Statement.SUCCESS_NO_INFO]] ([[-2]]) per row rather than [[1]]. Do not assert [[count == 1]]; check for [[EXECUTE_FAILED]] ([[-3]]) or read [[ps.getUpdateCount()]] for the batch total.`],
 analogy:`Shipping 500 envelopes in one mail sack takes one truck trip; sending them one by one sends 500 empty trucks down the same highway.`,
 codes:[
  {file:'Instead of: row-by-row executeUpdate() with autoCommit',lang:'java',code:`for (LedgerEntry e : entries) {
    ps.setLong(1, e.acctId());
    ps.setBigDecimal(2, e.amount());
    ps.executeUpdate();          // 1 SQL*Net RTT + 1 redo flush per row!
}`},
  {file:'Try: chunked addBatch() / executeBatch() (autoCommit=false)',lang:'java',code:`int n = 0;
for (LedgerEntry e : entries) {
    ps.setLong(1, e.acctId());
    ps.setBigDecimal(2, e.amount());
    ps.addBatch();
    if (++n % 500 == 0) { ps.executeBatch(); }
}
ps.executeBatch();               // handle Statement.SUCCESS_NO_INFO (-2)
conn.commit();`}],
 say:`I batch bulk writes in 500-to-1,000-row chunks with autoCommit disabled so ojdbc uses Oracle Array DML, and I account for Oracle's SUCCESS_NO_INFO (-2) return codes.`},

{id:'fetchsize',short:'Fetch size tuning',title:`Fetch size tuning: escaping Oracle's 10-row default`,
 body:[
  `Unlike PostgreSQL's driver (which defaults to fetching all rows), Oracle's [[ojdbc]] driver defaults to a [[fetchSize]] of just [[10]] rows ([[defaultRowPrefetch=10]]). Reading 100,000 rows at default settings forces 10,000 sequential SQL*Net round-trips. On a 2 ms link, that adds 20 full seconds of idle network wait even when Oracle computes the query in 100 milliseconds.`,
  `Calling [[ps.setFetchSize(500)]] (or setting [[oracle.jdbc.defaultRowPrefetch]] on the DataSource) asks Oracle to pack 500 rows into each fetch packet, cutting round-trips by 50x while bounding client heap to one chunk at a time. Avoid setting fetchSize to hundreds of thousands on wide rows, because ojdbc pre-allocates column buffers proportional to [[fetchSize]] times max column width.`],
 analogy:`Drinking a swimming pool with a teaspoon takes ten thousand trips; switching to a pitcher finishes fifty times faster without flooding your kitchen.`,
 codes:[
  {file:'Instead of: accepting Oracle default fetchSize (10 rows)',lang:'java',code:`try (PreparedStatement ps = conn.prepareStatement(
         "SELECT id, acct_id, amount FROM ledger WHERE settled_dt = ?")) {
    ps.setDate(1, dt);           // default fetchSize = 10 -> 10,000 RTTs for 100k rows
    try (ResultSet rs = ps.executeQuery()) {
        while (rs.next()) { process(rs); }
    }
}`},
  {file:'Try: tune setFetchSize() for multi-row scans',lang:'java',code:`try (PreparedStatement ps = conn.prepareStatement(
         "SELECT id, acct_id, amount FROM ledger WHERE settled_dt = ?")) {
    ps.setFetchSize(500);        // 200 RTTs for 100k rows; bounded JVM buffer
    ps.setDate(1, dt);
    try (ResultSet rs = ps.executeQuery()) {
        while (rs.next()) { process(rs); }
    }
}`}],
 say:`Oracle JDBC defaults to fetching only 10 rows per network round-trip; tuning setFetchSize to 200–1,000 routinely speeds up multi-row reads by 10x to 50x.`},

{id:'transactions',short:'Transactions, MVCC',title:`Transactions, Savepoints, Oracle MVCC, and ORA-01555`,
 body:[
  `JDBC connections start with [[autoCommit=true]], committing every statement immediately. Multi-step work requires [[conn.setAutoCommit(false)]], an explicit [[conn.commit()]], and [[conn.rollback()]] in the catch path—plus optional [[Savepoint]] markers when you want to undo only part of a transaction without discarding earlier work. Under Oracle's default [[READ COMMITTED]] isolation, Multi-Version Concurrency Control ([[MVCC]]) uses [[undo segments]] so readers never block writers and writers never block readers.`,
  `Every query sees a consistent snapshot as of its starting System Change Number ([[SCN]]). When concurrent updates overwrite blocks, Oracle reconstructs the older committed image from undo. If a long-running query needs an undo image that was already recycled (because [[UNDO_RETENTION]] expired or a loop committed across an open cursor), Oracle aborts the reader with [[ORA-01555: snapshot too old]]. When you truly need to serialize conflicting writers on a row, use [[SELECT ... FOR UPDATE NOWAIT]] or [[SKIP LOCKED]].`],
 analogy:`Oracle MVCC hands every reader a timestamped photocopy of the ledger while writers keep updating the master book—until the shredder recycles old copies too early (ORA-01555).`,
 codes:[
  {file:'Instead of: autoCommit=true across a two-step transfer',lang:'java',code:`debitStmt.executeUpdate();    // committed immediately!
creditStmt.executeUpdate();   // fails -> money vanished from debit account`},
  {file:'Try: explicit transaction with Savepoint and rollback',lang:'java',code:`conn.setAutoCommit(false);
try {
    debitStmt.executeUpdate();
    Savepoint sp = conn.setSavepoint("after_debit");
    try { creditFeeStmt.executeUpdate(); }
    catch (SQLException feeErr) { conn.rollback(sp); } // keep debit, undo fee
    creditMainStmt.executeUpdate();
    conn.commit();
} catch (SQLException ex) { conn.rollback(); throw ex; }`}],
 say:`I disable autoCommit for multi-statement work, rely on Oracle MVCC undo segments for non-blocking reads, use FOR UPDATE NOWAIT/SKIP LOCKED when serializing rows, and prevent ORA-01555 by keeping queries fast and avoiding fetch-across-commit.`},

{id:'pagination',short:'ROWNUM vs FETCH',title:`Oracle pagination: ROWNUM pitfalls, FETCH FIRST, and keyset paging`,
 body:[
  `Oracle's pseudocolumn [[ROWNUM]] is assigned as rows leave the [[WHERE]] filter—BEFORE [[ORDER BY]] executes. Writing [[WHERE ROWNUM <= 10 ORDER BY created_at DESC]] silently grabs 10 arbitrary rows and sorts only those 10. Worse, [[WHERE ROWNUM > 10]] always returns zero rows because the first candidate row gets [[ROWNUM = 1]], fails [[> 10]], is discarded, and the next row is tested as [[ROWNUM = 1]] again.`,
  `Since Oracle 12c, prefer ANSI [[ORDER BY ... OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY]] (which Oracle rewrites safely under the hood). Even better, for deep pages on large tables, use [[keyset (seek) pagination]] with [[WHERE (created_at, id) < (:last_ts, :last_id)]] backed by a composite index so page 10,000 runs as fast as page 1 and never skips rows during concurrent inserts.`],
 analogy:`ROWNUM is a bouncer numbering people as they enter the room; asking him for "numbers 1 to 10, sorted by height" just sorts the first ten strangers who walked in.`,
 codes:[
  {file:'Instead of: ROWNUM applied before ORDER BY',lang:'sql',code:`SELECT id, created_at, total
FROM orders
WHERE ROWNUM <= 10             -- picks 10 arbitrary rows BEFORE sorting!
ORDER BY created_at DESC;`},
  {file:'Try: FETCH FIRST (12c+) or keyset pagination',lang:'sql',code:`-- Standard top-N / paged query (12c+):
SELECT id, created_at, total
FROM orders
ORDER BY created_at DESC, id DESC
OFFSET :offset_rows ROWS FETCH NEXT :page_size ROWS ONLY;

-- Keyset seek for deep pages (O(log N) via composite index):
SELECT id, created_at, total FROM orders
WHERE created_at < :last_ts OR (created_at = :last_ts AND id < :last_id)
ORDER BY created_at DESC, id DESC FETCH FIRST :page_size ROWS ONLY;`}],
 say:`Because ROWNUM evaluates before ORDER BY, I never combine ROWNUM and ORDER BY in the same query block; I use FETCH FIRST for simple pages and indexed keyset pagination for deep lists.`},

{id:'analytics',short:'Window functions',title:`Analytic (window) functions: running totals, deltas, and Top-N per group`,
 body:[
  `Oracle analytic functions—[[ROW_NUMBER()]], [[RANK()]], [[DENSE_RANK()]], [[LAG()]], [[LEAD()]], and running [[SUM() OVER (...)]]—compute aggregates across related rows without collapsing the result set or forcing expensive self-joins. A single scan with [[PARTITION BY]] and [[ORDER BY]] can calculate running balances, compare each order with the previous order, and rank top-N items per customer.`,
  `Watch the subtle default window frame: whenever you specify [[ORDER BY]] inside [[OVER (...)]] without a frame clause, Oracle defaults to [[RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW]], which groups tied sort keys together. For a strict row-by-row running sum, always write [[ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW]]. Remember that window functions run after [[WHERE]] and [[GROUP BY]], so filter on [[ROW_NUMBER()]] in an outer query or CTE.`],
 analogy:`GROUP BY melts rows down into one summary brick per bucket; an analytic function keeps every row intact and stamps a running scoreboard beside each one.`,
 codes:[
  {file:'Instead of: correlated subquery per row (O(N^2))',lang:'sql',code:`SELECT o.id, o.cust_id, o.amount,
       (SELECT SUM(o2.amount) FROM orders o2
        WHERE o2.cust_id = o.cust_id AND o2.id <= o.id) AS running_total
FROM orders o;`},
  {file:'Try: single-pass analytic functions with explicit ROWS frame',lang:'sql',code:`SELECT id, cust_id, amount,
       SUM(amount) OVER (
           PARTITION BY cust_id ORDER BY created_at, id
           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
       ) AS running_total,
       amount - LAG(amount, 1, 0) OVER (PARTITION BY cust_id ORDER BY created_at, id) AS delta
FROM orders;`}],
 say:`Analytic functions replace O(N^2) self-joins with a single sorted pass, and I always specify ROWS BETWEEN explicitly so ties don't skew running totals under Oracle's default RANGE frame.`},

{id:'merge',short:'MERGE & upserts',title:`Atomic upserts with Oracle MERGE`,
 body:[
  `Implementing an upsert in Java as [[SELECT]] followed by [[INSERT]] or [[UPDATE]] introduces an extra round-trip and a classic TOCTOU race condition under concurrency (two threads both see "not found" and one crashes with [[ORA-00001: unique constraint violated]]). Oracle's [[MERGE INTO]] combines matching, updating, conditional deleting, and inserting into one atomic SQL statement.`,
  `Two Oracle-specific rules prevent production surprises: first, every row in the [[USING]] source must map to at most one target row on the [[ON]] condition—duplicate keys in the source fail with [[ORA-30926: unable to get a stable set of rows in the source tables]], so aggregate or deduplicate the source first. Second, Oracle forbids updating any column referenced in the [[ON (...)]] join condition.`],
 analogy:`MERGE is a single registered mail handoff: update the file if it exists, create it if it doesn't, with no window for someone else to slip a duplicate in between.`,
 codes:[
  {file:'Instead of: racy Java SELECT-then-INSERT/UPDATE',lang:'java',code:`if (exists(conn, sku)) {
    updatePrice(conn, sku, price); // race: another thread may insert/delete between calls
} else {
    insertPrice(conn, sku, price); // ORA-00001 on concurrent insert!
}`},
  {file:'Try: single atomic MERGE INTO statement',lang:'sql',code:`MERGE INTO product_prices t
USING (SELECT :sku AS sku, :price AS unit_price FROM dual) s
   ON (t.sku = s.sku)
WHEN MATCHED THEN
    UPDATE SET t.unit_price = s.unit_price, t.updated_at = SYSTIMESTAMP
WHEN NOT MATCHED THEN
    INSERT (sku, unit_price, updated_at) VALUES (s.sku, s.unit_price, SYSTIMESTAMP);`}],
 say:`I use Oracle MERGE for atomic upserts instead of check-then-act Java code, deduplicating the USING source to prevent ORA-30926 and keeping ON columns out of the UPDATE SET list.`},

{id:'hierarchy',short:'Trees & CTEs',title:`Hierarchical queries: CONNECT BY and Recursive CTEs`,
 body:[
  `Oracle offers two powerful ways to traverse trees and graphs (org charts, bills of materials, account hierarchies) directly in SQL without recursive JDBC loops. Legacy Oracle [[START WITH ... CONNECT BY PRIOR]] gives concise pseudocolumns like [[LEVEL]], [[SYS_CONNECT_BY_PATH]], and [[CONNECT_BY_ISLEAF]]. Modern ANSI recursive subquery factoring ([[WITH tree(id, lvl) AS (... UNION ALL ...)]]) is portable across databases and supports [[SEARCH DEPTH FIRST BY]] and [[CYCLE]].`,
  `Real production data eventually develops bad parent pointers. Without cycle guards, a parent pointing back to its own descendant aborts [[CONNECT BY]] with [[ORA-01436: CONNECT BY loop in user data]]. Always include [[CONNECT BY NOCYCLE]] (with [[CONNECT_BY_ISCYCLE]]) or an ANSI [[CYCLE id SET is_cycle TO 'Y' DEFAULT 'N']] clause so bad data is flagged rather than crashing the batch job.`],
 analogy:`Walking a tree with JDBC loops makes one phone call per branch; CONNECT BY or a recursive CTE hands Oracle the map and asks for the entire subtree in one reply.`,
 codes:[
  {file:'Instead of: recursive Java JDBC queries (N+1 round-trips)',lang:'java',code:`List<Node> walk(Connection c, long parentId) throws SQLException {
    List<Node> kids = findChildren(c, parentId); // 1 SQL*Net RTT per node!
    for (Node k : kids) { k.addAll(walk(c, k.id())); }
    return kids;
}`},
  {file:'Try: CONNECT BY NOCYCLE or ANSI Recursive CTE',lang:'sql',code:`-- Oracle CONNECT BY with cycle protection:
SELECT emp_id, manager_id, LEVEL AS depth,
       SYS_CONNECT_BY_PATH(emp_name, '/') AS org_path,
       CONNECT_BY_ISCYCLE AS has_loop
FROM employees
START WITH manager_id IS NULL
CONNECT BY NOCYCLE PRIOR emp_id = manager_id;`}],
 say:`I push tree traversals into Oracle using CONNECT BY NOCYCLE or ANSI recursive CTEs with CYCLE clauses to eliminate N+1 JDBC round-trips and prevent ORA-01436 loops.`},

{id:'nulls',short:'NULL & empty strings',title:`Oracle's NULL vs empty string quirk and three-valued logic`,
 body:[
  `Oracle's most famous SQL quirk is that an empty [[VARCHAR2]] string ([[ '' ]]) is stored identically to [[NULL]]. Checking [[WHERE middle_name = '']] never matches any row because any equality comparison against [[NULL]] evaluates to [[UNKNOWN]]. Always use [[IS NULL]] or [[IS NOT NULL]], and be aware in Java that binding [[ps.setString(1, "")]] stores [[NULL]] in Oracle and reads back as Java [[null]].`,
  `Three-valued logic creates two more production traps. First, [[WHERE id NOT IN (SELECT id FROM blocked)]] returns ZERO rows if even one row in [[blocked]] has a [[NULL]] id, because [[x <> NULL]] is [[UNKNOWN]]; use [[NOT EXISTS]] instead. Second, single-column B-tree indexes do not store all-[[NULL]] entries, so [[WHERE status IS NULL]] cannot use a plain B-tree index on [[status]] unless indexed alongside a non-null constant or column.`],
 analogy:`NULL in SQL is not zero or blank—it is an opaque envelope whose contents are unknown, so asking "is my value different from what's inside that envelope?" can never be answered yes.`,
 codes:[
  {file:'Instead of: = \'\' and NOT IN over a nullable subquery',lang:'sql',code:`SELECT acct_id FROM accounts
WHERE nickname = ''                               -- ALWAYS returns 0 rows in Oracle!
  AND acct_id NOT IN (SELECT acct_id FROM holds); -- returns 0 rows if any hold.acct_id IS NULL`},
  {file:'Try: IS NULL, COALESCE (short-circuits), and NOT EXISTS',lang:'sql',code:`SELECT a.acct_id, COALESCE(a.nickname, a.legal_name) AS display_name
FROM accounts a
WHERE a.nickname IS NULL
  AND NOT EXISTS (SELECT 1 FROM holds h WHERE h.acct_id = a.acct_id);`}],
 say:`In Oracle, empty VARCHAR2 strings are NULL, so I always use IS NULL, prefer COALESCE over NVL for short-circuiting, and use NOT EXISTS instead of NOT IN on nullable columns.`},

{id:'plans',short:'Execution plans',title:`Execution plans: DBMS_XPLAN.DISPLAY_CURSOR and bind peeking`,
 body:[
  `[[EXPLAIN PLAN FOR]] only guesses: it assumes all bind variables are [[VARCHAR2]] and never sees actual bind values or runtime row counts. To tune real production SQL, execute the statement with [[/*+ gather_plan_statistics */]] and inspect the live cursor via [[SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST'))]]. Compare [[E-Rows]] (optimizer estimate) against [[A-Rows]] (actual rows): huge gaps expose stale stats, missing histograms, or bad cardinality estimates.`,
  `Check the Predicate Information section at the bottom of the plan. If an indexed [[VARCHAR2]] column shows [[filter(TO_NUMBER("PHONE_NO")=:1)]], an implicit type conversion from a numeric JDBC bind just forced a [[TABLE ACCESS FULL]]. Also watch for [[bind variable peeking]]: Oracle peeks at the first execution's bind value to choose between [[INDEX RANGE SCAN]] and [[TABLE ACCESS FULL]], which can lock skewed data onto a poor plan until Adaptive Cursor Sharing kicks in.`],
 analogy:`EXPLAIN PLAN is reading a paper road map at home; DBMS_XPLAN.DISPLAY_CURSOR with ALLSTATS LAST is checking the live GPS dashcam showing where traffic actually stalled.`,
 codes:[
  {file:'Instead of: guessing with EXPLAIN PLAN alone',lang:'sql',code:`EXPLAIN PLAN FOR SELECT * FROM accounts WHERE phone_no = :1;
SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY);
-- Lies if Java binds :1 as NUMBER (setLong) instead of VARCHAR2 (setString)!`},
  {file:'Try: inspect actual cursor stats (E-Rows vs A-Rows)',lang:'sql',code:`SELECT /*+ gather_plan_statistics */ acct_id, status
FROM accounts WHERE phone_no = '5550192';

SELECT * FROM TABLE(
    DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST +PEEKED_BINDS')
);`}],
 say:`I diagnose slow Oracle SQL with DBMS_XPLAN.DISPLAY_CURSOR('ALLSTATS LAST') rather than EXPLAIN PLAN, comparing E-Rows to A-Rows and checking Predicate Information for implicit casts.`},

{id:'plsql-lobs',short:'PL/SQL, cursors, LOBs',title:`PL/SQL REF CURSORs and streaming CLOB/BLOB data`,
 body:[
  `Enterprise Oracle schemas frequently encapsulate complex logic in PL/SQL packages that return rows through an [[OUT SYS_REFCURSOR]] parameter. In JDBC, invoke them via [[CallableStatement]], register [[Types.REF_CURSOR]] (or [[OracleTypes.CURSOR]]), execute, and extract the [[ResultSet]] with [[cs.getObject(idx, ResultSet.class)]]. Crucially, close that [[ResultSet]] in its own [[try-with-resources]] block—closing only the [[CallableStatement]] (especially under statement caching) can leave the server cursor open.`,
  `For large [[CLOB]] and [[BLOB]] columns, never call [[rs.getString()]] or [[rs.getBytes()]] on multi-megabyte payloads; that copies the entire LOB onto the JVM heap at once. Instead, stream reads via [[clob.getCharacterStream()]] / [[blob.getBinaryStream()]], stream writes via [[ps.setCharacterStream()]], and explicitly call [[clob.free()]] on temporary LOBs created via [[conn.createClob()]] so Oracle's TEMP tablespace does not fill up.`],
 analogy:`Streaming a CLOB is piping water straight from the tap into a drain; calling getString() on a 50 MB CLOB tries to carry all 50 liters across the room in a paper cup.`,
 codes:[
  {file:'Instead of: materializing a huge CLOB and leaking the REF CURSOR',lang:'java',code:`CallableStatement cs = conn.prepareCall("{ call pkg_inv.get_open(?, ?) }");
cs.setLong(1, custId);
cs.registerOutParameter(2, Types.REF_CURSOR);
cs.execute();
ResultSet rs = (ResultSet) cs.getObject(2);     // never closed!
while (rs.next()) { String xml = rs.getString("payload_clob"); } // OOM risk`},
  {file:'Try: try-with-resources on REF CURSOR + stream CLOB',lang:'java',code:`try (CallableStatement cs = conn.prepareCall("{ call pkg_inv.get_open(?, ?) }")) {
    cs.setLong(1, custId);
    cs.registerOutParameter(2, Types.REF_CURSOR);
    cs.execute();
    try (ResultSet rs = cs.getObject(2, ResultSet.class)) {
        while (rs.next()) {
            try (Reader r = rs.getCharacterStream("payload_clob")) { streamXml(r); }
        }
    }
}`}],
 say:`I read PL/SQL REF CURSORs with CallableStatement and close the returned ResultSet explicitly in try-with-resources, streaming CLOBs/BLOBs and freeing temporary LOBs to protect heap and TEMP space.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Configure a pooled DataSource and verify try-with-resources`,
 what:`Build a reusable HikariCP DataSource configured for Oracle (with statement caching and leak detection) and run a simple health-and-lookup helper using nested try-with-resources. Predict the close order and what closing a pooled Connection actually does.`,
 files:[
  {name:`OraclePoolConfig.java`,lang:`java`,code:`import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;

public final class OraclePoolConfig {
    public static DataSource create(String url, String user, String pass) {
        HikariConfig cfg = new HikariConfig();
        cfg.setJdbcUrl(url);
        cfg.setUsername(user);
        cfg.setPassword(pass);
        cfg.setMaximumPoolSize(20);
        cfg.setMinimumIdle(5);
        cfg.setConnectionTimeout(3_000);
        cfg.setLeakDetectionThreshold(10_000);
        cfg.addDataSourceProperty("oracle.jdbc.implicitStatementCacheSize", "50");
        cfg.addDataSourceProperty("oracle.jdbc.defaultRowPrefetch", "200");
        return new HikariDataSource(cfg);
    }
}`},
  {name:`AccountLookup.java`,lang:`java`,code:`import java.sql.*;
import java.util.Optional;
import javax.sql.DataSource;

public class AccountLookup {
    private final DataSource ds;
    public AccountLookup(DataSource ds) { this.ds = ds; }

    public Optional<String> findOwner(long acctId) throws SQLException {
        String sql = "SELECT owner_name FROM accounts WHERE acct_id = ?";
        try (Connection c = ds.getConnection();
             PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setLong(1, acctId);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? Optional.ofNullable(rs.getString(1)) : Optional.empty();
            }
        }
    }
}`}],
 hood:`HikariCP opens a fixed pool of Oracle sessions up front (sized near DB CPU cores rather than app threads) and enables Oracle's implicit statement cache so closed PreparedStatements reuse server cursors. The try-with-resources block closes ResultSet, then PreparedStatement, then hands the Connection back to HikariCP without dropping the TCP connection.`,
 run:{cmd:`$ java -cp app.jar:ojdbc11.jar demo.PoolCheck
[pool] HikariPool-1 started: max=20, minIdle=5, stmtCache=50, rowPrefetch=200
[call 1] findOwner(1001) -> Optional[Acme Treasury]   (2.1 ms, pooled=true)
[call 2] findOwner(1002) -> Optional[Beacon Capital]  (0.6 ms, pooled=true)
[stats] active=0, idle=5, open_cursors_in_session=2`}},

{title:`Eliminate hard parses with PreparedStatement bind variables`,
 what:`Compare 1,000 customer lookups executed via string concatenation against 1,000 lookups executed via PreparedStatement bind variables, then query V$SQL to inspect cursor count, SQL_IDs, and parse metrics.`,
 files:[
  {name:`BindParseDemo.java`,lang:`java`,code:`import java.sql.*;

public class BindParseDemo {
    public static void runWithBinds(Connection conn, int count) throws SQLException {
        String sql = "SELECT /*+ bind_demo */ balance FROM accounts WHERE acct_id = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            for (int i = 1; i <= count; i++) {
                ps.setLong(1, i);
                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next()) { rs.getBigDecimal(1); }
                }
            }
        }
    }
}`},
  {name:`check_vsql.sql`,lang:`sql`,code:`SELECT sql_id,
       executions,
       parse_calls,
       sharable_mem,
       SUBSTR(sql_text, 1, 60) AS sql_prefix
FROM v$sql
WHERE sql_text LIKE '%bind_demo%'
  AND sql_text NOT LIKE '%v$sql%'
ORDER BY executions DESC;`}],
 hood:`Concatenating literals created 1,000 separate child cursors in V$SQL (1,000 hard parses and ~18 MB of Shared Pool memory). The bound PreparedStatement collapsed all 1,000 calls into a single SQL_ID with 1 hard parse and 999 cached executions, preventing library cache mutex contention.`,
 run:{cmd:`$ java -cp app.jar:ojdbc11.jar demo.BindParseDemo 1000
== Concatenated SQL (1,000 distinct acct_id literals) ==
elapsed: 1,420 ms | distinct SQL_IDs in V$SQL: 1000 | hard parses: 1000 | sharable_mem: 18.4 MB

== PreparedStatement with bind (:1) ==
elapsed:   165 ms | distinct SQL_IDs in V$SQL:    1 | hard parses:    1 | executions: 1000 | sharable_mem: 24 KB`}},

{title:`Bulk-insert 5,000 rows with chunked Array DML batching`,
 what:`Insert 5,000 ledger entries with autoCommit disabled, flushing PreparedStatement.executeBatch() every 500 rows, and correctly interpret Oracle's Statement.SUCCESS_NO_INFO (-2) array entries and total update count.`,
 files:[
  {name:`LedgerBatchWriter.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.sql.*;
import java.util.List;

public class LedgerBatchWriter {
    private static final int CHUNK = 500;
    private static final String INSERT_SQL =
        "INSERT INTO ledger_entries (entry_id, acct_id, amount, status) VALUES (?, ?, ?, ?)";

    public int insertAll(Connection conn, List<Entry> rows) throws SQLException {
        conn.setAutoCommit(false);
        int totalRows = 0;
        try (PreparedStatement ps = conn.prepareStatement(INSERT_SQL)) {
            int buffered = 0;
            for (Entry row : rows) {
                ps.setLong(1, row.id());
                ps.setLong(2, row.acctId());
                ps.setBigDecimal(3, row.amount());
                ps.setString(4, "POSTED");
                ps.addBatch();
                if (++buffered == CHUNK) {
                    totalRows += flushChunk(ps);
                    buffered = 0;
                }
            }
            if (buffered > 0) { totalRows += flushChunk(ps); }
            conn.commit();
            return totalRows;
        } catch (SQLException ex) {
            conn.rollback();
            throw ex;
        }
    }

    private int flushChunk(PreparedStatement ps) throws SQLException {
        int[] results = ps.executeBatch();
        for (int code : results) {
            if (code == Statement.EXECUTE_FAILED) {
                throw new SQLException("Batch row failed inside Oracle array DML");
            }
        }
        return ps.getUpdateCount() >= 0 ? ps.getUpdateCount() : results.length;
    }
    public record Entry(long id, long acctId, BigDecimal amount) {}
}`}],
 hood:`Each 500-row executeBatch() issues one Oracle Array DML packet over SQL*Net instead of 500 separate inserts, and committing once at the end triggers one LGWR redo flush. Oracle returns -2 (SUCCESS_NO_INFO) in every element of results[]; inspecting EXECUTE_FAILED (-3) and ps.getUpdateCount() avoids false failure alarms.`,
 run:{cmd:`$ java -cp app.jar:ojdbc11.jar demo.LedgerBatchWriter 5000
single-row autoCommit=true  : 5,000 rows in 5,840 ms (5,000 SQL*Net RTTs, 5,000 commits)
chunked batch (size=500)    : 5,000 rows in    74 ms (10 SQL*Net RTTs, 1 commit)
sample results[0..3]        : [-2, -2, -2, -2]  (Statement.SUCCESS_NO_INFO)
ps.getUpdateCount() per hit : 500  |  total committed: 5000`}},

{title:`Tune fetchSize from Oracle's default 10 to 500 rows`,
 what:`Stream 50,000 ledger rows over a simulated 1.5 ms RTT connection at fetchSize=10 versus fetchSize=500, and compare SQL*Net fetch round-trips and wall-clock runtime.`,
 files:[
  {name:`LedgerExport.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.sql.*;

public class LedgerExport {
    public long scanSettled(Connection conn, Date settledDate, int fetchSize) throws SQLException {
        String sql = "SELECT entry_id, acct_id, amount FROM ledger_entries WHERE settled_dt = ?";
        long rows = 0;
        BigDecimal sum = BigDecimal.ZERO;
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setFetchSize(fetchSize);
            ps.setDate(1, settledDate);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    rows++;
                    sum = sum.add(rs.getBigDecimal(3));
                }
            }
        }
        System.out.printf("fetchSize=%d -> rows=%d sum=%s%n", fetchSize, rows, sum);
        return rows;
    }
}`}],
 hood:`Oracle JDBC's default fetchSize of 10 forces 5,000 round-trips for 50,000 rows (~7.5 s on a 1.5 ms link). Raising fetchSize to 500 cuts SQL*Net fetches to 100 round-trips (~0.19 s total) while keeping only 500 rows in the driver's receive buffer at a time.`,
 run:{cmd:`$ java -cp app.jar:ojdbc11.jar demo.LedgerExport 50000
fetchSize=10  -> rows=50000 sum=12489120.50 | elapsed=7,710 ms | SQL*Net roundtrips=5,001
fetchSize=500 -> rows=50000 sum=12489120.50 | elapsed=  218 ms | SQL*Net roundtrips=  101
speedup: 35.4x faster with identical Oracle DB CPU (142 ms)`}},

{title:`Manage explicit transactions, Savepoints, and MVCC row locks`,
 what:`Lock source and target accounts deterministically with SELECT ... FOR UPDATE NOWAIT, deduct funds, apply an optional fee guarded by a Savepoint, and observe how a concurrent reader sees the pre-commit MVCC snapshot without blocking.`,
 files:[
  {name:`TransferService.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.sql.*;

public class TransferService {
    public void transfer(Connection conn, long fromId, long toId, BigDecimal amt) throws SQLException {
        conn.setAutoCommit(false);
        try {
            lockAccount(conn, Math.min(fromId, toId));
            lockAccount(conn, Math.max(fromId, toId));
            updateBalance(conn, fromId, amt.negate());
            Savepoint afterDebit = conn.setSavepoint("after_debit");
            try {
                applyPromoRebate(conn, fromId);
            } catch (SQLException rebateErr) {
                conn.rollback(afterDebit); // keep debit, discard failed rebate only
            }
            updateBalance(conn, toId, amt);
            conn.commit();
        } catch (SQLException ex) {
            conn.rollback();
            throw ex;
        }
    }

    private void lockAccount(Connection conn, long acctId) throws SQLException {
        String sql = "SELECT balance FROM accounts WHERE acct_id = ? FOR UPDATE NOWAIT";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setLong(1, acctId);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) { throw new SQLException("Missing account " + acctId); }
            }
        }
    }
    private void updateBalance(Connection c, long id, BigDecimal d) throws SQLException { /* UPDATE */ }
    private void applyPromoRebate(Connection c, long id) throws SQLException { /* optional */ }
}`}],
 hood:`Locking account IDs in ascending order prevents deadlocks (ORA-00060), while FOR UPDATE NOWAIT fails fast with ORA-00054 if another session holds the row lock. Meanwhile, plain SELECT readers never block on the uncommitted transfer: Oracle reconstructs the prior balance from undo segments until conn.commit() completes.`,
 run:{cmd:`$ java -cp app.jar:ojdbc11.jar demo.TransferDemo
[tx-A] locked accounts 101, 202 (FOR UPDATE NOWAIT); debited 101 by 250.00
[tx-B] plain SELECT balance FROM accounts WHERE acct_id=101 -> 1000.00 (MVCC undo read, 0 ms wait)
[tx-C] SELECT ... WHERE acct_id=101 FOR UPDATE NOWAIT -> ORA-00054: resource busy
[tx-A] promo rebate skipped -> rolled back to savepoint after_debit; credited 202; COMMIT
[tx-B] plain SELECT balance FROM accounts WHERE acct_id=101 -> 750.00`}},

{title:`Paginate reliably with FETCH FIRST and keyset seek`,
 what:`Contrast the broken ROWNUM <= 5 ORDER BY query against Oracle 12c+ OFFSET...FETCH and indexed keyset pagination on a composite (created_at, order_id) index.`,
 files:[
  {name:`pagination.sql`,lang:`sql`,code:`-- 1. BROKEN: ROWNUM executes BEFORE ORDER BY
SELECT order_id, created_at, total
FROM orders
WHERE ROWNUM <= 5
ORDER BY created_at DESC;

-- 2. SAFE ANSI (Oracle 12c+): sorts first, then slices page
SELECT order_id, created_at, total
FROM orders
ORDER BY created_at DESC, order_id DESC
OFFSET 0 ROWS FETCH NEXT 5 ROWS ONLY;

-- 3. FAST DEEP PAGING: keyset seek via IDX_ORDERS_CREATED_ID
SELECT order_id, created_at, total
FROM orders
WHERE created_at < :last_created_at
   OR (created_at = :last_created_at AND order_id < :last_order_id)
ORDER BY created_at DESC, order_id DESC
FETCH FIRST 5 ROWS ONLY;`},
  {name:`KeysetPageReader.java`,lang:`java`,code:`import java.sql.*;
import java.util.*;

public class KeysetPageReader {
    public List<Long> nextPage(Connection c, Timestamp lastTs, long lastId, int size) throws SQLException {
        String sql = "SELECT order_id FROM orders "
                   + "WHERE created_at < ? OR (created_at = ? AND order_id < ?) "
                   + "ORDER BY created_at DESC, order_id DESC FETCH FIRST ? ROWS ONLY";
        List<Long> ids = new ArrayList<>(size);
        try (PreparedStatement ps = c.prepareStatement(sql)) {
            ps.setTimestamp(1, lastTs);
            ps.setTimestamp(2, lastTs);
            ps.setLong(3, lastId);
            ps.setInt(4, size);
            ps.setFetchSize(size);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) { ids.add(rs.getLong(1)); }
            }
        }
        return ids;
    }
}`}],
 hood:`Query 1 returned five arbitrary older IDs because ROWNUM stopped after reading the first five heap rows before sorting. OFFSET...FETCH fixed correctness, while keyset pagination eliminated the 500,000-row skip on deep pages by seeking directly into the descending composite B-tree index.`,
 run:{cmd:`$ sqlplus -s demo/pass@orcl @pagination.sql
1. BROKEN ROWNUM<=5 ORDER BY : order_ids=[5, 4, 3, 2, 1]            (missed latest rows!)
2. OFFSET 0 FETCH NEXT 5     : order_ids=[900000, 899999, 899998, 899997, 899996] (1.8 ms)
2b. OFFSET 500000 FETCH 5    : elapsed=1,840 ms | consistent gets=41,200
3. Keyset seek at row 500000 : elapsed=    1.2 ms | consistent gets=     6`}},

{title:`Compute running totals, deltas, and Top-N per group with analytic SQL`,
 what:`Use Oracle window functions in a single pass to compute row-by-row running customer balances (avoiding the default RANGE frame trap on ties), order-over-order deltas via LAG, and the top 2 highest-value orders per customer.`,
 files:[
  {name:`analytics.sql`,lang:`sql`,code:`-- Running total (explicit ROWS frame) + previous order delta via LAG:
SELECT cust_id,
       order_id,
       order_dt,
       amount,
       SUM(amount) OVER (
           PARTITION BY cust_id
           ORDER BY order_dt, order_id
           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
       ) AS running_total,
       amount - LAG(amount, 1, 0) OVER (
           PARTITION BY cust_id ORDER BY order_dt, order_id
       ) AS delta_from_prev
FROM orders
WHERE cust_id = 42;

-- Top 2 largest orders per customer (filter ROW_NUMBER in outer query):
WITH ranked AS (
    SELECT cust_id, order_id, amount,
           ROW_NUMBER() OVER (PARTITION BY cust_id ORDER BY amount DESC, order_id DESC) AS rn
    FROM orders
)
SELECT cust_id, order_id, amount FROM ranked WHERE rn <= 2;` }],
 hood:`Oracle sorts the partition once (WINDOW SORT) and computes SUM, LAG, and ROW_NUMBER in a single streaming pass over the rows. Adding ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW ensures two orders on the same timestamp increment the running total individually rather than summing both ties together under the default RANGE frame.`,
 run:{cmd:`$ sqlplus -s demo/pass@orcl @analytics.sql
CUST_ID  ORDER_ID  ORDER_DT    AMOUNT  RUNNING_TOTAL  DELTA_FROM_PREV
-------  --------  ----------  ------  -------------  ---------------
     42      1001  2026-10-01  120.00         120.00           120.00
     42      1002  2026-10-01   80.00         200.00           -40.00
     42      1003  2026-10-04  250.00         450.00           170.00

== Top 2 per customer ==
CUST_ID=42: order_id=1003 (250.00), order_id=1001 (120.00)`}},

{title:`Upsert atomically with MERGE and walk hierarchies safely`,
 what:`Deduplicate staging rows inside a MERGE INTO statement to prevent ORA-30926, then traverse an account/org hierarchy with both CONNECT BY NOCYCLE and an ANSI recursive CTE with CYCLE detection.`,
 files:[
  {name:`merge_and_tree.sql`,lang:`sql`,code:`-- Atomic upsert: deduplicate staging feed first to avoid ORA-30926
MERGE INTO product_prices t
USING (
    SELECT sku, MAX(unit_price) KEEP (DENSE_RANK LAST ORDER BY updated_at) AS unit_price
    FROM staging_prices
    GROUP BY sku
) s
   ON (t.sku = s.sku)
WHEN MATCHED THEN
    UPDATE SET t.unit_price = s.unit_price, t.updated_at = SYSTIMESTAMP
    DELETE WHERE s.unit_price <= 0
WHEN NOT MATCHED THEN
    INSERT (sku, unit_price, updated_at)
    VALUES (s.sku, s.unit_price, SYSTIMESTAMP)
    WHERE s.unit_price > 0;`},
  {name:`recursive_cte.sql`,lang:`sql`,code:`WITH org_tree (emp_id, manager_id, emp_name, depth, path) AS (
    SELECT emp_id, manager_id, emp_name, 1, emp_name
    FROM employees
    WHERE manager_id IS NULL
    UNION ALL
    SELECT e.emp_id, e.manager_id, e.emp_name, t.depth + 1, t.path || '/' || e.emp_name
    FROM employees e
    JOIN org_tree t ON e.manager_id = t.emp_id
)
SEARCH DEPTH FIRST BY emp_name SET order_seq
CYCLE emp_id SET is_cycle TO 'Y' DEFAULT 'N'
SELECT depth, emp_id, path, is_cycle
FROM org_tree
ORDER BY order_seq;`}],
 hood:`Grouping staging_prices by sku guarantees a 1-to-1 match against product_prices so MERGE never fails with ORA-30926, and the optional DELETE WHERE clause removes discontinued zero-price rows in the same pass. In the recursive CTE, CYCLE emp_id flags cyclic pointers with is_cycle='Y' instead of crashing with ORA-01436.`,
 run:{cmd:`$ sqlplus -s demo/pass@orcl @merge_and_tree.sql
124 rows merged. (89 updated, 31 inserted, 4 deleted where price <= 0)

$ sqlplus -s demo/pass@orcl @recursive_cte.sql
DEPTH  EMP_ID  PATH                  IS_CYCLE
-----  ------  --------------------  --------
    1       1  CEO                   N
    2      10  CEO/VP-Eng            N
    3     101  CEO/VP-Eng/Lead-DB    N`}},

{title:`Diagnose real execution plans with DBMS_XPLAN.DISPLAY_CURSOR`,
 what:`Execute a query against an indexed VARCHAR2 column phone_no once with a numeric bind (triggering implicit TO_NUMBER) and once with a String bind, and inspect actual E-Rows, A-Rows, Buffers, and Predicate Information via DBMS_XPLAN.DISPLAY_CURSOR.`,
 files:[
  {name:`xplan_check.sql`,lang:`sql`,code:`-- Run 1: Numeric literal/bind against VARCHAR2(20) column phone_no
SELECT /*+ gather_plan_statistics */ acct_id, owner_name
FROM accounts
WHERE phone_no = 5550192;

SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST'));

-- Run 2: Matching VARCHAR2 bind ('5550192') restores Index Range Scan
SELECT /*+ gather_plan_statistics */ acct_id, owner_name
FROM accounts
WHERE phone_no = '5550192';

SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST'));`}],
 hood:`DISPLAY_CURSOR shows the actual runtime plan rather than EXPLAIN PLAN's VARCHAR2 assumption. In Run 1, Predicate Information reveals filter(TO_NUMBER("PHONE_NO")=5550192), forcing a 28,400-buffer Full Table Scan. Fixing the bind type in Run 2 restores INDEX RANGE SCAN (IDX_ACCOUNTS_PHONE) at just 4 buffer gets.`,
 run:{cmd:`$ sqlplus -s demo/pass@orcl @xplan_check.sql
== Run 1 (numeric bind on VARCHAR2) ==
| Id | Operation         | Name     | Starts | E-Rows | A-Rows | Buffers |
|  1 | TABLE ACCESS FULL | ACCOUNTS |      1 |      1 |      1 |   28412 |
Predicate Information: 1 - filter(TO_NUMBER("PHONE_NO")=5550192)

== Run 2 (String bind '5550192') ==
| Id | Operation                   | Name               | Starts | E-Rows | A-Rows | Buffers |
|  1 | TABLE ACCESS BY INDEX ROWID | ACCOUNTS           |      1 |      1 |      1 |       4 |
|  2 |  INDEX RANGE SCAN           | IDX_ACCOUNTS_PHONE |      1 |      1 |      1 |       3 |
Predicate Information: 2 - access("PHONE_NO"='5550192')`}},

{title:`Call a PL/SQL REF CURSOR package and stream CLOB payloads`,
 what:`Invoke a PL/SQL procedure returning an OUT SYS_REFCURSOR containing invoice IDs and multi-megabyte XML CLOBs, closing both the ResultSet and CallableStatement cleanly while streaming each CLOB to a Writer.`,
 files:[
  {name:`pkg_invoices.sql`,lang:`sql`,code:`CREATE OR REPLACE PACKAGE pkg_invoices AS
    PROCEDURE open_for_customer(p_cust_id IN NUMBER, p_rows OUT SYS_REFCURSOR);
END pkg_invoices;
/
CREATE OR REPLACE PACKAGE BODY pkg_invoices AS
    PROCEDURE open_for_customer(p_cust_id IN NUMBER, p_rows OUT SYS_REFCURSOR) IS
    BEGIN
        OPEN p_rows FOR
            SELECT invoice_id, xml_payload
            FROM invoices
            WHERE cust_id = p_cust_id AND status = 'OPEN'
            ORDER BY invoice_id;
    END open_for_customer;
END pkg_invoices;
/`},
  {name:`InvoiceCursorClient.java`,lang:`java`,code:`import java.io.*;
import java.sql.*;

public class InvoiceCursorClient {
    public int streamInvoices(Connection conn, long custId, Writer out) throws SQLException, IOException {
        int count = 0;
        try (CallableStatement cs = conn.prepareCall("{ call pkg_invoices.open_for_customer(?, ?) }")) {
            cs.setLong(1, custId);
            cs.registerOutParameter(2, Types.REF_CURSOR);
            cs.execute();
            try (ResultSet rs = cs.getObject(2, ResultSet.class)) {
                rs.setFetchSize(200);
                while (rs.next()) {
                    count++;
                    try (Reader clobReader = rs.getCharacterStream("xml_payload")) {
                        if (clobReader != null) { clobReader.transferTo(out); }
                    }
                }
            }
        }
        return count;
    }
}`}],
 hood:`Registering Types.REF_CURSOR (standard JDBC 4.2, supported by ojdbc) retrieves the PL/SQL cursor as a standard ResultSet. Closing the ResultSet in its own try-with-resources frees the Oracle server cursor immediately, while Reader.transferTo() streams the CLOB in 8 KB chunks without allocating a 20 MB String on the JVM heap.`,
 run:{cmd:`$ java -cp app.jar:ojdbc11.jar demo.InvoiceCursorClient 42
[plsql] pkg_invoices.open_for_customer(42) -> REF CURSOR opened
[stream] invoice 88101: streamed 14.2 MB CLOB (peak heap delta: 1.1 MB)
[stream] invoice 88102: streamed  9.8 MB CLOB (peak heap delta: 0.9 MB)
[cleanup] REF CURSOR closed; session open_cursors returned to baseline (2)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'jdbcoracle-q-01',short:`Pooled close()`,q:`When your code exits a try-with-resources block holding a HikariCP or Oracle UCP pooled Connection, what does conn.close() actually do?`,
 opts:[
  "It returns the physical connection to the pool and resets state",
  "It closes the underlying TCP socket and terminates the Oracle server process immediately",
  "It sends an automatic COMMIT for any uncommitted DML statements left on the session",
  "It keeps all open ResultSet cursors active in Oracle so the next caller can read them"
 ],ans:0,
 exp:`A pooled Connection proxy intercepts close() to return the session to the pool and clean up state, avoiding the high cost of opening a new Oracle server process.`},

{id:'jdbcoracle-q-02',short:`Hard vs soft parse`,q:`Why does concatenating user IDs into SQL strings instead of using PreparedStatement bind variables (?) degrade Oracle scalability?`,
 opts:[
  "Oracle refuses to use B-tree indexes on queries that contain literal integers",
  "Each distinct literal forces a hard parse and Library Cache mutex contention",
  "The JDBC driver automatically disables connection pooling whenever Statement is used",
  "Concatenated queries bypass Oracle's undo segments and trigger immediate table locks"
 ],ans:1,
 exp:`With default CURSOR_SHARING=EXACT, every distinct literal string hashes to a new SQL_ID, causing repeated CBO hard parses and Shared Pool library cache: mutex X contention.`},

{id:'jdbcoracle-q-03',short:`Oracle fetchSize`,q:`What is Oracle JDBC's (ojdbc) default fetchSize, and what happens when reading 100,000 rows without overriding it?`,
 opts:[
  "All rows at once, which immediately triggers OutOfMemoryError on large result sets",
  "1,000 rows per round-trip, requiring only 100 SQL*Net packets for the entire query",
  "10 rows per round-trip, forcing 10,000 SQL*Net fetches and high network wait",
  "500 rows per round-trip, tuned automatically based on the current JVM heap size"
 ],ans:2,
 exp:`Oracle JDBC defaults to defaultRowPrefetch=10. Reading 100,000 rows takes 10,000 sequential round-trips unless you call setFetchSize(200..1000).`},

{id:'jdbcoracle-q-04',short:`Batch -2 result`,q:`After calling executeBatch() on an Oracle PreparedStatement with 500 inserts, every element in the returned int[] is -2. What does -2 mean?`,
 opts:[
  "Every row failed a unique constraint check and was rolled back by Oracle",
  "The connection timed out mid-batch and the driver could not confirm delivery",
  "Two rows were silently dropped by the server due to an incompatible bind type",
  "Statement.SUCCESS_NO_INFO: batched rows succeeded without per-row counts"
 ],ans:3,
 exp:`Oracle executes PreparedStatement batches as a single Array DML call and reports Statement.SUCCESS_NO_INFO (-2) per entry; check ps.getUpdateCount() for the total rows affected.`},

{id:'jdbcoracle-q-05',short:`Oracle MVCC reads`,q:`Session A updates a row in accounts without committing. Under Oracle's default READ COMMITTED isolation, what happens when Session B runs a plain SELECT on that row?`,
 opts:[
  "Session B reads the pre-update committed version from undo without blocking",
  "Session B blocks indefinitely until Session A executes either COMMIT or ROLLBACK",
  "Session B reads Session A's uncommitted value (dirty read) to avoid locking overhead",
  "Session B immediately receives ORA-00054 because the row carries an active TX lock"
 ],ans:0,
 exp:`Oracle MVCC reconstructs the pre-change committed image from undo segments as of Session B's query SCN, so readers never block writers and dirty reads never occur.`},

{id:'jdbcoracle-q-06',short:`ORA-01555 cause`,q:`What causes ORA-01555: snapshot too old during a long-running Oracle query?`,
 opts:[
  "The JDBC connection pool closed the idle socket before the query could finish",
  "Undo needed to reconstruct the query's MVCC snapshot was overwritten",
  "The target table lacks a primary key index, preventing consistent block reads",
  "Two concurrent sessions updated the same row in opposite order and deadlocked"
 ],ans:1,
 exp:`When a query runs longer than undo retention (or commits across an open cursor), Oracle can recycle the undo blocks needed to build the query's starting SCN snapshot, raising ORA-01555.`},

{id:'jdbcoracle-q-07',short:`ROWNUM + ORDER BY`,q:`What does SELECT * FROM orders WHERE ROWNUM <= 10 ORDER BY created_at DESC actually return?`,
 file:`orders.sql`,lang:`sql`,code:`SELECT order_id, created_at FROM orders
WHERE ROWNUM <= 10
ORDER BY created_at DESC;`,
 opts:[
  "The 10 most recent orders across the entire table, sorted newest to oldest",
  "Zero rows, because ROWNUM cannot be combined with an ORDER BY clause in Oracle",
  "10 arbitrary rows picked before sorting, then sorted by created_at",
  "ORA-00933 syntax error because ROWNUM requires a subquery alias in Oracle 19c"
 ],ans:2,
 exp:`ROWNUM is assigned as rows pass the WHERE predicate before ORDER BY runs. Use ORDER BY ... FETCH FIRST 10 ROWS ONLY (or wrap ORDER BY in an inner subquery).`},

{id:'jdbcoracle-q-08',short:`ROWNUM > 10`,q:`Why does SELECT * FROM orders WHERE ROWNUM > 10 always return zero rows in Oracle?`,
 opts:[
  "ROWNUM is a 0-based index that never exceeds the current JDBC fetchSize setting",
  "Oracle forbids using the greater-than operator on any pseudocolumn in a WHERE clause",
  "The optimizer converts ROWNUM > 10 into a full index scan that skips visible rows",
  "Row 1 fails > 10 and is discarded, so every subsequent row is also tested as 1"
 ],ans:3,
 exp:`ROWNUM only increments when a row satisfies the WHERE clause. Because row 1 fails ROWNUM > 10, ROWNUM never reaches 2.`},

{id:'jdbcoracle-q-09',short:`Window frame trap`,q:`Two orders for customer 42 share the exact same order_dt. What happens with SUM(amount) OVER (PARTITION BY cust_id ORDER BY order_dt) if you omit the frame clause?`,
 opts:[
  "Oracle defaults to RANGE, so both tied rows include each other in their sum",
  "Oracle defaults to ROWS, so each tied row gets a strictly incremental running total",
  "Oracle throws ORA-30483 because analytic SUM requires an explicit frame clause",
  "Oracle skips the second tied row and returns NULL for its running total column"
 ],ans:0,
 exp:`When ORDER BY is present without a frame clause, SQL defaults to RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, grouping peer ties together. Specify ROWS BETWEEN for strict row-by-row sums.`},

{id:'jdbcoracle-q-10',short:`MERGE ORA-30926`,q:`An Oracle MERGE INTO target USING source ON (t.id = s.id) fails with ORA-30926: unable to get a stable set of rows. What is the cause?`,
 opts:[
  "The target table does not have a primary key index on the join column id",
  "Duplicate join keys in source match the same target row more than once",
  "MERGE cannot contain both WHEN MATCHED and WHEN NOT MATCHED clauses together",
  "The session is running in READ COMMITTED mode instead of SERIALIZABLE isolation"
 ],ans:1,
 exp:`ORA-30926 occurs when multiple source rows match a single target row in an UPDATE/DELETE branch, making the final value ambiguous. Deduplicate or aggregate the USING source first.`},

{id:'jdbcoracle-q-11',short:`CONNECT BY loop`,q:`A hierarchical query using START WITH ... CONNECT BY PRIOR id = parent_id hits corrupt data where row A points to B and B points back to A. How do you prevent ORA-01436?`,
 opts:[
  "Add WHERE ROWNUM <= 1000 so Oracle stops scanning before detecting the loop",
  "Switch from INNER JOIN to LEFT OUTER JOIN inside the CONNECT BY clause",
  "Add NOCYCLE (and optionally CONNECT_BY_ISCYCLE) or use a CTE CYCLE clause",
  "Disable foreign key constraints on the parent_id column before running the query"
 ],ans:2,
 exp:`CONNECT BY NOCYCLE stops traversing a branch when it encounters an ancestor already in the path and lets you inspect CONNECT_BY_ISCYCLE = 1 to detect bad rows.`},

{id:'jdbcoracle-q-12',short:`Empty string NULL`,q:`In Oracle Database, what happens if Java inserts an empty string "" into a VARCHAR2(50) column and later runs WHERE note = ''?`,
 opts:[
  "Oracle stores a zero-length string distinct from NULL and WHERE note = '' finds it",
  "Oracle rejects the empty string on insert with ORA-01400 even on nullable columns",
  "The JDBC driver converts the empty string into a single space character ' ' on write",
  "Oracle stores '' as NULL, so WHERE note = '' matches zero rows (use IS NULL)"
 ],ans:3,
 exp:`Oracle treats empty VARCHAR2 strings as NULL, and any equality comparison against NULL yields UNKNOWN. Always test with IS NULL / IS NOT NULL.`},

{id:'jdbcoracle-q-13',short:`NVL vs COALESCE`,q:`How does COALESCE(a, expensive_fn()) differ from NVL(a, expensive_fn()) in Oracle when column a is NOT NULL?`,
 opts:[
  "COALESCE short-circuits and skips expensive_fn(); NVL evaluates both arguments",
  "NVL short-circuits and skips expensive_fn(); COALESCE evaluates every argument first",
  "Both functions always evaluate expensive_fn() before checking whether column a is NULL",
  "NVL accepts unlimited fallback arguments whereas COALESCE is restricted to exactly two"
 ],ans:0,
 exp:`COALESCE follows ANSI short-circuit evaluation and stops at the first non-null argument, whereas Oracle's NVL always evaluates both arguments and can also coerce types silently.`},

{id:'jdbcoracle-q-14',short:`NOT IN with NULL`,q:`Why does WHERE acct_id NOT IN (SELECT acct_id FROM blocked_accts) suddenly return 0 rows after one row with acct_id = NULL is inserted into blocked_accts?`,
 opts:[
  "Oracle disables index scans on NOT IN subqueries whenever the table exceeds 1,000 rows",
  "Comparing acct_id <> NULL yields UNKNOWN, making the whole NOT IN fail for every row",
  "The subquery triggers an implicit DISTINCT that drops all non-null values from the set",
  "JDBC translates NOT IN subqueries into an inner join when null values are present"
 ],ans:1,
 exp:`x NOT IN (1, 2, NULL) expands to x <> 1 AND x <> 2 AND x <> NULL, which is never TRUE. Use NOT EXISTS or filter WHERE acct_id IS NOT NULL inside the subquery.`},

{id:'jdbcoracle-q-15',short:`EXPLAIN vs XPLAN`,q:`Why can EXPLAIN PLAN FOR mislead you when tuning a Java PreparedStatement query compared to DBMS_XPLAN.DISPLAY_CURSOR('ALLSTATS LAST')?`,
 opts:[
  "EXPLAIN PLAN always forces a Full Table Scan and never displays B-tree indexes",
  "EXPLAIN PLAN cannot read optimizer statistics stored in Oracle's data dictionary",
  "EXPLAIN PLAN treats binds as VARCHAR2 and skips bind peeking and actual A-Rows",
  "EXPLAIN PLAN locks the queried tables in exclusive mode while generating the output"
 ],ans:2,
 exp:`EXPLAIN PLAN does not execute the statement, treats all binds as VARCHAR2 (hiding implicit NUMBER casts), and cannot show bind-peeked plans or real A-Rows vs E-Rows.`},

{id:'jdbcoracle-q-16',short:`Implicit cast plan`,q:`Column external_id is VARCHAR2(32) with a B-tree index. Java executes WHERE external_id = ? using ps.setLong(1, 90012L). What happens in Oracle's plan?`,
 opts:[
  "Oracle casts the bind 90012L to '90012' and runs a fast INDEX UNIQUE SCAN",
  "Oracle rejects the statement at parse time with ORA-01722 before scanning any rows",
  "The JDBC driver automatically converts setLong() to VARCHAR2 based on column metadata",
  "Oracle wraps the column in TO_NUMBER(external_id), disabling the B-tree index"
 ],ans:3,
 exp:`Oracle's data type precedence promotes VARCHAR2 to NUMBER, turning the predicate into TO_NUMBER(external_id) = :1—disqualifying the plain B-tree index and risking ORA-01722 on non-numeric strings.`},

{id:'jdbcoracle-q-17',short:`Bind peeking`,q:`What is Oracle bind variable peeking, and how can it surprise a service on a heavily skewed status column?`,
 opts:[
  "First bind sets the plan; a rare value can pick a plan poor for common values",
  "Oracle peeks into Java heap memory to rewrite bind values before SQL*Net transmission",
  "Bind peeking disables the Shared Pool so every execution performs a fresh hard parse",
  "Bind peeking forces Oracle to ignore column histograms on every skewed index column"
 ],ans:0,
 exp:`On the initial hard parse, the CBO peeks at the actual bind value. If the first call asks for a rare status (5 rows) it picks an index scan, which may later perform poorly for a common status (5 million rows) until Adaptive Cursor Sharing creates a second child cursor.`},

{id:'jdbcoracle-q-18',short:`Savepoint rollback`,q:`Inside a transaction with autoCommit=false, you debit an account, create Savepoint sp, run an optional loyalty update that throws SQLException, call conn.rollback(sp), then commit(). What persists?`,
 opts:[
  "Nothing persists because any rollback call aborts the entire Oracle transaction",
  "The debit persists while only the work performed after Savepoint sp is undone",
  "Both the debit and the partial loyalty update persist because commit() overrides rollback",
  "Oracle throws ORA-01086 because Savepoints cannot be combined with explicit commit()"
 ],ans:1,
 exp:`conn.rollback(sp) rolls back only the changes made after the savepoint, leaving earlier DML in the transaction intact until you commit or roll back the entire transaction.`},

{id:'jdbcoracle-q-19',short:`REF CURSOR cleanup`,q:`A Java method calls a PL/SQL procedure that returns an OUT SYS_REFCURSOR. Why must you close the extracted ResultSet inside try-with-resources even if the CallableStatement is closed?`,
 opts:[
  "Oracle will roll back the active transaction unless the REF CURSOR is closed first",
  "Closing a CallableStatement throws SQLException if an OUT parameter was read",
  "Statement caching can keep the CallableStatement pooled, leaking the server cursor",
  "REF CURSOR ResultSets cannot be garbage-collected until conn.commit() is called"
 ],ans:2,
 exp:`With implicit statement caching (HikariCP/UCP/ojdbc), closing a CallableStatement may return it to the statement cache rather than closing every cursor it spawned. Explicitly closing the ResultSet guarantees immediate server cursor release.`},

{id:'jdbcoracle-q-20',short:`Temporary CLOBs`,q:`Your service creates temporary CLOBs via conn.createClob(), writes 12 MB of XML, binds them to an INSERT, and loops 500 times on a pooled connection. What happens if you never call clob.free()?`,
 opts:[
  "The INSERT silently truncates each CLOB down to 4,000 bytes after the first iteration",
  "Oracle automatically converts unfreed temporary CLOBs into VARCHAR2 rows in SGA",
  "HikariCP evicts the connection after every INSERT so no Oracle resources accumulate",
  "Session-duration temporary LOBs accumulate in Oracle TEMP tablespace until exhaustion"
 ],ans:3,
 exp:`Temporary LOBs created via createClob()/createBlob() live in Oracle's TEMP tablespace for the duration of the pooled session unless explicitly released via clob.free().`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'jdbcoracle-d-01',title:`ORA-01000: maximum open cursors exceeded after two hours`,
 symptom:`java.sql.SQLException: ORA-01000: maximum open cursors exceeded
V$OPEN_CURSOR for session 418 shows 300 open copies of:
  SELECT rate FROM fx_rates WHERE ccy = :1`,
 file:`FxService.java`,lang:`java`,code:`public Map<String, BigDecimal> loadRates(Connection conn, List<String> ccys) throws SQLException {
    Map<String, BigDecimal> out = new HashMap<>();
    for (String ccy : ccys) {
        PreparedStatement ps = conn.prepareStatement("SELECT rate FROM fx_rates WHERE ccy = ?"); // look here
        ps.setString(1, ccy);
        ResultSet rs = ps.executeQuery();
        if (rs.next()) { out.put(ccy, rs.getBigDecimal(1)); }
    }
    return out;
}`,
 opts:[
  "PreparedStatement and ResultSet are opened in a loop and never closed",
  "Oracle's default OPEN_CURSORS limit of 300 is always too small for Java applications",
  "The SQL query is missing an ORDER BY clause, which prevents cursor deallocation",
  "HikariCP disables statement reuse whenever a query returns a BigDecimal column"
 ],ans:0,
 exp:`Preparing a statement and opening a ResultSet inside the loop without closing them leaks a server cursor on every iteration. Prepare once outside the loop and wrap both PreparedStatement and ResultSet in try-with-resources.`},

{id:'jdbcoracle-d-02',title:`Oracle CPU pegged at 98% with library cache: mutex X waits`,
 symptom:`AWR Top Foreground Events:
  library cache: mutex X      64.2% DB time
  DB CPU                      31.8% DB time
V$SQL shows 142,000 rows for SELECT * FROM orders WHERE cust_id = <num>`,
 file:`OrderRepo.java`,lang:`java`,code:`public List<Order> byCustomer(Connection conn, long custId) throws SQLException {
    String sql = "SELECT id, total FROM orders WHERE cust_id = " + custId; // look here
    try (Statement st = conn.createStatement();
         ResultSet rs = st.executeQuery(sql)) {
        return mapOrders(rs);
    }
}`,
 opts:[
  "The orders table needs an additional B-tree index on the total column",
  "String concatenation creates a unique SQL_ID per customer, causing hard parses",
  "try-with-resources closes the Statement too quickly for the Shared Pool to cache it",
  "The connection pool size is too small, so Java threads are waiting on TCP sockets"
 ],ans:1,
 exp:`Concatenating custId produces a brand-new SQL text for every customer, forcing Oracle to hard-parse every call under Shared Pool mutexes. Switch to PreparedStatement with a ? bind variable.`},

{id:'jdbcoracle-d-03',title:`80,000-row export takes 42 seconds despite 150 ms DB CPU`,
 symptom:`Oracle SQL Monitor: DB CPU = 0.15 s, SQL*Net message from client = 41.6 s
Network RTT between app and DB = 5 ms
Total rows fetched = 80,000 | SQL*Net roundtrips = 8,001`,
 file:`AuditExporter.java`,lang:`java`,code:`try (PreparedStatement ps = conn.prepareStatement(
         "SELECT id, acct_id, amount FROM audit_log WHERE log_dt = ?")) { // look here
    ps.setDate(1, reportDate);
    try (ResultSet rs = ps.executeQuery()) {
        while (rs.next()) { writeCsvRow(rs); }
    }
}`,
 opts:[
  "Oracle chose a Full Table Scan instead of an Index Range Scan on log_dt",
  "The Java CSV writer is deadlocked waiting for a database row lock to release",
  "Oracle JDBC's default fetchSize of 10 causes 8,000 sequential round-trips",
  "PreparedStatement cannot stream more than 10,000 rows without scrollable cursors"
 ],ans:2,
 exp:`8,000 round-trips times 5 ms RTT equals 40 seconds of pure network wait. Calling ps.setFetchSize(500) cuts round-trips to 160 (~0.8 s).`},

{id:'jdbcoracle-d-04',title:`Money vanished from source account after destination failed`,
 symptom:`Debit of $500 from account 101 succeeded.
Credit to account 999 failed with ORA-02291 (foreign key not found).
After catch block ran, account 101 is still $500 lower!`,
 file:`PayoutJob.java`,lang:`java`,code:`try (Connection conn = dataSource.getConnection()) { // look here: default connection mode
    try {
        debit(conn, 101L, amount);
        credit(conn, 999L, amount);
    } catch (SQLException ex) {
        conn.rollback();
        throw ex;
    }
}`,
 opts:[
  "Oracle's READ COMMITTED isolation does not support rolling back UPDATE statements",
  "ORA-02291 is a warning rather than an error, so the catch block never executed",
  "The debit statement used PreparedStatement, which always bypasses transactions",
  "autoCommit was left true, so the debit committed before credit even ran"
 ],ans:3,
 exp:`JDBC connections default to autoCommit=true. The debit committed immediately when executeUpdate() finished, leaving nothing for conn.rollback() to undo. Call conn.setAutoCommit(false) before the first statement and conn.commit() at the end.`},

{id:'jdbcoracle-d-05',title:`Nightly settlement job crashes at minute 28 with ORA-01555`,
 symptom:`java.sql.SQLException: ORA-01555: snapshot too old: rollback segment number 14 too small
Query duration before failure: 1,680 s | UNDO_RETENTION: 900 s
Job reads open_orders cursor while updating and committing every 200 rows in the loop`,
 file:`NightlyReconciler.java`,lang:`java`,code:`try (PreparedStatement sel = conn.prepareStatement("SELECT id, amt FROM open_orders");
     ResultSet rs = sel.executeQuery()) {
    while (rs.next()) {
        markReconciled(conn, rs.getLong(1));
        if (++n % 200 == 0) { conn.commit(); } // look here: committing while cursor is open
    }
}`,
 opts:[
  "Fetch-across-commit and a 28-minute scan outlived undo retention for MVCC",
  "Oracle forbids executing an UPDATE while any SELECT cursor exists in the database",
  "The SELECT query did not include FOR UPDATE, which is required for all batch jobs",
  "ResultSet.next() automatically closes the undo tablespace after 1,000 rows"
 ],ans:0,
 exp:`Committing inside a loop that updates the same table being read by an open cursor releases the undo blocks that the cursor's MVCC snapshot depends on. Process in bounded keyset chunks or separate read/write work, tune the query, and size UNDO_RETENTION.`},

{id:'jdbcoracle-d-06',title:`"Latest 10 trades" widget shows trades from three years ago`,
 symptom:`Dashboard displays trade_ids 1..10 from 2023 instead of today's trades (trade_ids 980001..980010).
Query runs in 0.4 ms with COUNT STOPKEY in execution plan.`,
 file:`TradeQueries.sql`,lang:`sql`,code:`SELECT trade_id, symbol, executed_at
FROM trades
WHERE ROWNUM <= 10            -- look here: filter vs sort order
ORDER BY executed_at DESC;`,
 opts:[
  "ORDER BY DESC sorts timestamps in reverse chronological order only on DATE columns",
  "ROWNUM <= 10 slices 10 arbitrary rows before ORDER BY sorts them",
  "Oracle's COUNT STOPKEY optimization intentionally ignores ORDER BY clauses",
  "The trades table lacks a primary key, so Oracle returns rows in random order"
 ],ans:1,
 exp:`ROWNUM is assigned before ORDER BY runs, so Oracle grabbed the first 10 physical rows and sorted only those. Replace with ORDER BY executed_at DESC FETCH FIRST 10 ROWS ONLY.`},

{id:'jdbcoracle-d-07',title:`Compliance report suddenly outputs zero eligible accounts`,
 symptom:`Yesterday: 48,210 eligible accounts returned.
Today: 0 rows returned after an ETL script inserted 1 row into sanction_list with acct_id = NULL.`,
 file:`compliance.sql`,lang:`sql`,code:`SELECT a.acct_id, a.owner_name
FROM accounts a
WHERE a.acct_id NOT IN (             -- look here: nullable subquery result
    SELECT s.acct_id FROM sanction_list s
);`,
 opts:[
  "A NULL value in sanction_list corrupted the primary key index on accounts",
  "Oracle treats NOT IN subqueries as empty whenever the table was modified by ETL",
  "One NULL in the subquery makes NOT IN evaluate to UNKNOWN for every row",
  "The accounts table has empty string acct_ids that Oracle cannot compare with NOT IN"
 ],ans:2,
 exp:`a.acct_id <> NULL is UNKNOWN, so a.acct_id NOT IN (..., NULL) never evaluates to TRUE. Rewrite using WHERE NOT EXISTS (SELECT 1 FROM sanction_list s WHERE s.acct_id = a.acct_id).`},

{id:'jdbcoracle-d-08',title:`Indexed lookup on phone_no suddenly scans 12 million rows`,
 symptom:`Latency jumped from 2 ms to 4.8 s after migrating from legacy XML mapper to JDBC.
DBMS_XPLAN.DISPLAY_CURSOR shows:
  | 1 | TABLE ACCESS FULL | CUSTOMERS | Buffers: 148,902 |
  Predicate: filter(TO_NUMBER("PHONE_NO")=:1)`,
 file:`CustomerDao.java`,lang:`java`,code:`String sql = "SELECT cust_id, full_name FROM customers WHERE phone_no = ?";
try (PreparedStatement ps = conn.prepareStatement(sql)) {
    ps.setLong(1, Long.parseLong(phoneInput)); // look here: phone_no is VARCHAR2(20)
    try (ResultSet rs = ps.executeQuery()) {
        return mapCustomer(rs);
    }
}`,
 opts:[
  "B-tree indexes in Oracle cannot be used on VARCHAR2 columns longer than 10 bytes",
  "Calling Long.parseLong() triggers a hard parse in the Oracle Shared Pool",
  "The Shared Pool cached a stale plan from before the B-tree index was created",
  "Numeric bind wraps phone_no in TO_NUMBER(), disabling the B-tree index"
 ],ans:3,
 exp:`Oracle promotes VARCHAR2 to NUMBER when compared with a numeric bind, applying TO_NUMBER(phone_no) to every row and disabling the B-tree index. Bind with ps.setString(1, phoneInput).`},

{id:'jdbcoracle-d-09',title:`Nightly catalog sync fails with ORA-30926 on MERGE`,
 symptom:`java.sql.SQLException: ORA-30926: unable to get a stable set of rows in the source tables
Happens only when the vendor feed sends two price updates for the same SKU in one file.`,
 file:`sync_prices.sql`,lang:`sql`,code:`MERGE INTO products p
USING staging_vendor_feed s           -- look here: vendor feed can repeat the same sku
   ON (p.sku = s.sku)
WHEN MATCHED THEN
    UPDATE SET p.price = s.price, p.updated_at = SYSTIMESTAMP
WHEN NOT MATCHED THEN
    INSERT (sku, price, updated_at) VALUES (s.sku, s.price, SYSTIMESTAMP);`,
 opts:[
  "Duplicate sku rows in staging_vendor_feed match the same target row twice",
  "Oracle MERGE requires the USING clause to be a materialized view rather than a table",
  "SYSTIMESTAMP cannot be used inside a MERGE WHEN MATCHED UPDATE clause",
  "The products table is missing a NOT NULL constraint on the updated_at column"
 ],ans:0,
 exp:`When two source rows share the same sku, Oracle cannot deterministically decide which price should win and raises ORA-30926. Deduplicate the USING subquery (e.g., via ROW_NUMBER() or GROUP BY) before merging.`},

{id:'jdbcoracle-d-10',title:`Batch importer rolls back every file claiming "0 rows inserted"`,
 symptom:`Importer throws IllegalStateException: Expected 1 row inserted, got -2
Oracle traces confirm all 500 rows were actually inserted cleanly before the rollback.`,
 file:`BatchImporter.java`,lang:`java`,code:`int[] counts = ps.executeBatch();
for (int c : counts) {
    if (c != 1) {                     // look here: Oracle Array DML return code
        conn.rollback();
        throw new IllegalStateException("Expected 1 row inserted, got " + c);
    }
}`,
 opts:[
  "Oracle's executeBatch() returns negative counts whenever autoCommit is set to false",
  "Oracle ojdbc returns Statement.SUCCESS_NO_INFO (-2) for successful batched rows",
  "PreparedStatement.addBatch() was called without clearing parameters between rows",
  "A -2 return code means two constraints were violated and deferred until commit"
 ],ans:1,
 exp:`Oracle executes PreparedStatement batches as Array DML and fills the returned int[] with Statement.SUCCESS_NO_INFO (-2). Treat c >= 0 || c == Statement.SUCCESS_NO_INFO as success and read ps.getUpdateCount() for the total.`}
];
