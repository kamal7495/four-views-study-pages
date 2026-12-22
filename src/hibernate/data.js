/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'lifecycle',short:'Entity lifecycle',title:`Entity lifecycle: Transient, Managed, Detached, and Removed`,
 body:[
  `Every JPA entity lives in one of four lifecycle states relative to a [[PersistenceContext]]: [[Transient]] (plain Java object allocated with [[new]], unknown to Hibernate and not yet in the database), [[Managed]] (tracked by the active [[EntityManager]] via [[persist()]], [[find()]], JPQL queries, or the return value of [[merge()]]), [[Detached]] (once had a database identity, but its [[EntityManager]] closed or [[detach()]]/[[clear()]] was called), and [[Removed]] (scheduled for SQL [[DELETE]] at flush time via [[remove()]]).`,
  `Two traps catch engineers constantly. First, calling [[repository.save()]] on an already-[[Managed]] entity inside [[@Transactional]] is redundant—Hibernate tracks every field mutation automatically via dirty checking. Second, [[em.merge(detached)]] does not reattach the object you passed in: it loads or copies state into a separate [[Managed]] instance and returns that new reference. Any further edits made to the original detached reference are silently ignored at commit.`],
 analogy:`Think of a managed entity like a Google Doc open in a live browser tab: edits sync automatically. A detached entity is an offline downloaded copy—uploading it via merge() creates a synced tab, while typing in your old offline file never reaches the server.`,
 codes:[
  {file:'Instead of: mutating the detached argument after merge() and calling redundant save()',lang:'java',code:`@Transactional
public void applyDiscount(Order detachedOrder) {
    em.merge(detachedOrder);                // returns the managed copy, ignored here!
    detachedOrder.setStatus(Status.PAID);   // mutates the STILL-detached object -> lost!
    orderRepo.save(managedOrder);           // redundant on already-managed entities
}`},
  {file:'Try: capture the managed instance returned by merge() and let dirty checking flush it',lang:'java',code:`@Transactional
public Order applyDiscount(Order detachedOrder) {
    Order managed = em.merge(detachedOrder); // capture the managed instance
    managed.setStatus(Status.PAID);          // tracked by dirty checking; flushed on commit
    return managed;
}`}],
 say:`JPA entities move across Transient, Managed, Detached, and Removed; managed edits flush automatically without calling save(), and merge() returns a new managed instance rather than reattaching the argument.`},

{id:'context',short:'Persistence context',title:`Persistence Context: L1 cache, dirty checking, flush modes, and write-behind`,
 body:[
  `The [[PersistenceContext]] (Hibernate's [[Session]] / JPA's [[EntityManager]]) is a mandatory, transaction-scoped first-level (L1) cache that maps [[(EntityClass, PrimaryKey) -> ManagedInstance]]. It guarantees repeatable Java object identity inside a transaction: calling [[em.find(Order.class, 42L)]] twice issues one [[SELECT]] and returns the exact same reference ([[o1 == o2]]). When loading each entity, Hibernate also stores a snapshot array of its initial column values so it can run automatic [[dirty checking]] at flush time.`,
  `Because of transactional [[write-behind]], calling [[persist()]] or mutating fields does not immediately execute SQL—Hibernate defers [[INSERT]], [[UPDATE]], and [[DELETE]] until a [[flush]] so it can coalesce edits and order foreign keys safely. Under the default [[FlushModeType.AUTO]], Hibernate flushes not only on transaction commit, but also right before executing a JPQL or Criteria query that overlaps pending changes, ensuring queries never see stale database rows. The hidden cost: every managed entity stays pinned in heap until the transaction ends or you explicitly call [[flush()]] and [[clear()]].`],
 analogy:`The persistence context is a chef's order rail inside one dinner service: it remembers every ticket already pulled, tracks which dishes were modified, and batches plates to the pass at the right moment—unless you never clear the rail and run out of counter space.`,
 codes:[
  {file:'Instead of: loading thousands of entities in one transaction without clearing the L1 cache',lang:'java',code:`@Transactional
public void backfillFlags() {
    List<Order> all = orderRepo.findAll();   // 100k entities + 100k snapshots pinned in heap
    for (Order o : all) {
        o.setAudited(true);                  // dirty-checks all 100k entities on every flush!
    }
}`},
  {file:'Try: chunked paging with periodic flush() and clear(), or a bulk JPQL UPDATE',lang:'java',code:`@Transactional
public int backfillFlags() {
    // One SQL statement; clears persistence context automatically with clearAutomatically
    return em.createQuery("UPDATE Order o SET o.audited = true WHERE o.audited = false")
             .executeUpdate();
}`}],
 say:`The Persistence Context is a mandatory transaction-scoped L1 cache providing object identity, snapshot-based dirty checking, and write-behind flushing; under FlushModeType.AUTO it flushes before overlapping JPQL queries and at commit.`},

{id:'fetching',short:'LAZY vs EAGER',title:`Fetching strategies and the N+1 query problem`,
 body:[
  `JPA defines two association fetch strategies: [[FetchType.LAZY]] (load a proxy or uninitialized collection placeholder, fetching from SQL only when accessed) and [[FetchType.EAGER]] (load the association immediately whenever the parent is loaded). A notorious JPA specification default sets [[@ManyToOne]] and [[@OneToOne]] to [[EAGER]], while [[@OneToMany]] and [[@ManyToMany]] default to [[LAZY]]. Leaving [[@ManyToOne]] as [[EAGER]] silently forces extra joins or secondary selects on every single query—even when the caller never touches the parent field.`,
  `Conversely, iterating over a [[LAZY]] collection across [[N]] parent rows triggers the [[N+1 query problem]]: 1 query loads the [[N]] parents, and each loop iteration fires a separate [[SELECT]] for that parent's children. The mistake teams make is flipping [[@OneToMany]] to [[FetchType.EAGER]] to silence N+1—that globally breaks every other use case, explodes row counts via Cartesian products, and cannot be overridden to lazy per query. The golden rule: mark EVERY association [[FetchType.LAZY]] in the entity mapping, and specify eager fetching per query only where needed.`],
 analogy:`Marking an association EAGER globally is like packing your entire closet into your backpack for every walk to the corner shop just because you needed a raincoat once.`,
 codes:[
  {file:'Instead of: relying on default EAGER @ManyToOne or switching @OneToMany to EAGER',lang:'java',code:`@Entity
public class OrderLine {
    @ManyToOne                              // JPA default is EAGER! Loads Order on every query
    private Order order;
}
@Entity
public class Order {
    @OneToMany(mappedBy = "order", fetch = FetchType.EAGER) // global over-fetch + Cartesian risk
    private List<OrderLine> lines = new ArrayList<>();
}`},
  {file:'Try: declare every association LAZY on the entity and fetch explicitly per query',lang:'java',code:`@Entity
public class OrderLine {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;
}
@Entity
public class Order {
    @OneToMany(mappedBy = "order", fetch = FetchType.LAZY)
    private List<OrderLine> lines = new ArrayList<>();
}`}],
 say:`I mark all JPA associations FetchType.LAZY—especially @ManyToOne and @OneToOne which default to EAGER—and resolve N+1 per use case in the query layer rather than globally.`},

{id:'join-fetch',short:'JOIN FETCH, Graph',title:`Fixing N+1 cleanly: JOIN FETCH, @EntityGraph, and @BatchSize`,
 body:[
  `To load an entity alongside the exact associations a use case needs in one round-trip, use JPQL [[LEFT JOIN FETCH]] or JPA [[@EntityGraph(attributePaths = ...)]]. Both generate a single SQL [[LEFT JOIN]] and hydrate the target associations immediately without changing the entity's default [[LAZY]] mapping. In Hibernate 6, [[JOIN FETCH]] automatically deduplicates parent entity references in Java without needing JPQL [[DISTINCT]] (though [[DISTINCT]] still affects SQL if you explicitly want it).`,
  `Three sharp edges require discipline. First, never combine a collection [[JOIN FETCH]] with [[Pageable]]/[[setMaxResults]]: SQL [[LIMIT]] limits joined child rows, not parent entities, so Hibernate drops [[LIMIT/OFFSET]], logs [[HHH90003004]], and loads the whole table into memory—paginate IDs first, then [[JOIN FETCH]] with [[WHERE o.id IN (:ids)]]. Second, fetching two [[List]] (bag) collections in one query throws [[MultipleBagFetchException]]—split into two queries within the same persistence context so L1 identity stitches them together. Third, when joins are awkward, [[@BatchSize(size = 50)]] turns N queries into [[ceil(N / 50)]] [[WHERE parent_id IN (?, ...)]] queries.`],
 analogy:`Paginating a JOIN FETCH in SQL is like asking for the first 10 lines of an itemized receipt book when you wanted the first 10 customers—you must pick the 10 customer IDs first, then pull their line items.`,
 codes:[
  {file:'Instead of: paginating directly on a collection JOIN FETCH (triggers HHH90003004 OOM)',lang:'java',code:`@Query("SELECT o FROM Order o LEFT JOIN FETCH o.lines WHERE o.status = :status")
Page<Order> findByStatusWithLines(Status status, Pageable pageable);
// WARN HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`},
  {file:'Try: two-step pagination (paged IDs first, then JOIN FETCH by IN clause)',lang:'java',code:`@Query("SELECT o.id FROM Order o WHERE o.status = :status ORDER BY o.createdAt DESC")
Page<Long> findIdsByStatus(Status status, Pageable pageable);

@Query("SELECT o FROM Order o LEFT JOIN FETCH o.lines WHERE o.id IN :ids")
List<Order> findAllWithLinesByIdIn(@Param("ids") List<Long> ids);`}],
 say:`I eliminate N+1 with JOIN FETCH or @EntityGraph per query, split multi-bag fetches into sequential queries in the same persistence context, and use two-step ID pagination to avoid HHH90003004 in-memory slicing.`},

{id:'projections',short:'DTO projections',title:`DTO projections vs entity loading for read paths`,
 body:[
  `Loading a full [[@Entity]] is designed for state mutations: Hibernate reads every column, instantiates entity objects and lazy proxies, and copies every property into a loaded-state snapshot array in the [[PersistenceContext]] so dirty checking can run at commit. On read-only endpoints—order listings, dashboards, search results, CSV exports—all of that machinery is pure overhead in network I/O, CPU, and garbage-collection pressure.`,
  `For read paths, project directly into immutable Java records or Spring Data interface projections via JPQL constructor expressions ([[SELECT new com.acme.OrderSummaryDto(o.id, c.email, o.total) FROM Order o JOIN o.customer c]]). Pair read-only queries with [[@Transactional(readOnly = true)]]: Spring hints Hibernate to set [[FlushMode.MANUAL]] and skip snapshot creation even if entities are loaded, and lets routing datasources send traffic to read replicas.`],
 analogy:`Loading full managed entities for a read-only summary table is like checking out 500 library books and signing out liability forms when you only needed to read the titles off the shelf.`,
 codes:[
  {file:'Instead of: fetching full entities in a default read-write transaction just to map 3 fields',lang:'java',code:`@Transactional
public List<OrderSummary> listRecent() {
    return orderRepo.findTop500ByOrderByCreatedAtDesc().stream()
        .map(o -> new OrderSummary(o.getId(), o.getCustomer().getEmail(), o.getTotal()))
        .toList(); // loads 30+ columns, N+1 on customer, and dirty-check snapshots
}`},
  {file:'Try: JPQL constructor DTO projection inside @Transactional(readOnly = true)',lang:'java',code:`@Transactional(readOnly = true)
public List<OrderSummary> listRecent() {
    return orderRepo.findRecentSummaries(PageRequest.of(0, 500));
}
// @Query("SELECT new com.acme.OrderSummary(o.id, c.email, o.total) "
//      + "FROM Order o JOIN o.customer c ORDER BY o.createdAt DESC")`}],
 say:`I load managed entities only for write workflows; for read-heavy endpoints I use JPQL DTO constructor projections inside @Transactional(readOnly = true) to cut column transfer, skip dirty-check snapshots, and prevent lazy leaks.`},

{id:'relationships',short:'Relationship mapping',title:`Bidirectional relationships, mappedBy, cascades, and orphanRemoval`,
 body:[
  `In every bidirectional JPA association, exactly one side is the [[owning side]] (the entity whose table holds the foreign key, annotated with [[@JoinColumn]]) and the other is the [[inverse side]] (annotated with [[mappedBy]]). Hibernate only inspects the owning side when generating [[INSERT]] or [[UPDATE]] statements for the foreign key. If you call [[order.getLines().add(line)]] without also calling [[line.setOrder(order)]], the foreign key stays [[NULL]] in SQL and your in-memory graph drifts out of sync. Always expose domain helper methods ([[addLine]] / [[removeLine]]) that update both sides atomically.`,
  `Be equally cautious with cascades. [[CascadeType.ALL]] and [[orphanRemoval = true]] belong strictly on true parent-to-child aggregate compositions ([[Order -> OrderLine]]). Never put [[CascadeType.ALL]] or [[CascadeType.REMOVE]] on a [[@ManyToOne]] (deleting one child deletes the shared parent!) or on a [[@ManyToMany]] (deleting one article deletes shared [[Tag]] rows referenced by other articles—use [[PERSIST]] and [[MERGE]] only). Note the difference: [[CascadeType.REMOVE]] deletes children when the parent is deleted, whereas [[orphanRemoval = true]] also deletes a child when it is simply removed from the parent's collection.`],
 analogy:`The owning side is the single source of truth on a shipping manifest; scribbling an item on the warehouse whiteboard (the inverse side) without updating the manifest means the truck leaves without it.`,
 codes:[
  {file:'Instead of: mutating only the inverse list or putting CascadeType.ALL on @ManyToOne/@ManyToMany',lang:'java',code:`@ManyToOne(cascade = CascadeType.ALL)           // BUG: deleting one line deletes the Order!
private Order order;

// Elsewhere: only updates inverse side -> order_id is NULL in PostgreSQL!
order.getLines().add(new OrderLine("SKU-1", 2));`},
  {file:'Try: owning side without REMOVE cascade, plus parent helper methods that sync both sides',lang:'java',code:`@OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
private List<OrderLine> lines = new ArrayList<>();

public void addLine(OrderLine line) {
    lines.add(line);
    line.setOrder(this);                        // sets owning side FK
}
public void removeLine(OrderLine line) {
    lines.remove(line);
    line.setOrder(null);                        // triggers orphanRemoval DELETE on flush
}`}],
 say:`The owning side (@JoinColumn) drives all foreign-key writes, so I always synchronize bidirectional links through helper methods and restrict CascadeType.REMOVE and orphanRemoval to strict parent-child compositions.`},

{id:'proxies',short:'Proxies, equals()',title:`Proxies, getReference(), and equals()/hashCode() pitfalls`,
 body:[
  `For [[LAZY]] [[@ManyToOne]]/[[@OneToOne]] associations and [[em.getReference(Order.class, id)]], Hibernate does not load the row immediately—it hands you a runtime-generated ByteBuddy subclass (a [[proxy]]) holding only the primary key. Calling [[getReference()]] is a powerful optimization when you only need a foreign-key reference to attach a new child without running an extra [[SELECT]]. However, touching any non-ID getter initializes the proxy via SQL, and [[entity.getClass() == other.getClass()]] returns [[false]] when comparing a real entity to its proxy subclass.`,
  `Writing [[equals()]] and [[hashCode()]] on JPA entities is another classic trap. If [[hashCode()]] hashes a database-generated [[@Id]], then putting a [[Transient]] entity ([[id == null]], hash 0) into a [[HashSet]] and calling [[em.persist()]] changes its [[id]] and hash code—making [[set.contains(entity)]] return [[false]]! Avoid Lombok [[@Data]] on entities too (it includes mutable fields and lazy relationships, triggering N+1 or [[StackOverflowError]]). Either hash an immutable [[@NaturalId]] business key (like an ISBN or UUID generated before persist), or return a constant class-based [[hashCode()]] with null-safe ID comparison using [[Hibernate.getClass()]] / [[HibernateProxy]] unwrapping.`],
 analogy:`Using a database-assigned ID inside hashCode() is like filing a folder under drawer #0 and then re-labeling it drawer #482 after the clerk stamps it—anyone searching drawer #482 finds nothing because the folder is still sitting in drawer #0.`,
 codes:[
  {file:'Instead of: @Data or hashing a mutable generated @Id with strict getClass() equality',lang:'java',code:`@Data                                          // BUG: touches lazy fields + mutable hashCode
@Entity
public class OrderLine {
    @Id @GeneratedValue private Long id;
    @ManyToOne(fetch = FetchType.LAZY) private Order order;
}`},
  {file:'Try: proxy-safe equals() with null-safe ID check and stable constant hashCode()',lang:'java',code:`@Override
public boolean equals(Object o) {
    if (this == o) return true;
    if (o == null) return false;
    Class<?> oClass = (o instanceof HibernateProxy p)
        ? p.getHibernateLazyInitializer().getPersistentClass() : o.getClass();
    Class<?> thisClass = (this instanceof HibernateProxy p)
        ? p.getHibernateLazyInitializer().getPersistentClass() : this.getClass();
    if (thisClass != oClass) return false;
    OrderLine other = (OrderLine) o;
    return id != null && Objects.equals(id, other.id);
}
@Override
public int hashCode() { return getClass().hashCode(); }`}],
 say:`Entity hashCode() must stay invariant across Transient-to-Managed transitions and proxy subclasses, so I avoid Lombok @Data and use either an immutable @NaturalId or a constant hashCode() with proxy-safe ID equality.`},

{id:'osiv',short:'OSIV anti-pattern',title:`LazyInitializationException and why Open Session in View (OSIV) is an anti-pattern`,
 body:[
  `A [[LazyInitializationException]] occurs when code accesses an uninitialized lazy proxy or collection after the [[PersistenceContext]] has closed—most often when a controller returns a JPA entity directly and Jackson calls every getter during JSON serialization. To prevent beginners from hitting this error, Spring Boot enables [[spring.jpa.open-in-view=true]] (Open Session in View) by default, keeping the Hibernate [[Session]] open across the entire HTTP request lifecycle from controller entry until the final response byte is written.`,
  `In production, OSIV is a severe anti-pattern for two reasons. First, once a request triggers any SQL inside the service or controller, the borrowed HikariCP JDBC connection can remain pinned while the thread performs slow downstream REST calls or streams JSON to slow mobile clients—exhausting the connection pool while database CPU sits idle. Second, OSIV silently executes hidden N+1 queries inside Jackson serializers or Thymeleaf templates outside any transaction (auto-commit mode). Always set [[spring.jpa.open-in-view: false]], fetch everything required inside [[@Transactional]], and return DTOs from the service layer.`],
 analogy:`Open Session in View is like keeping a restaurant kitchen's only chef waiting at your table while you chat for forty minutes after dinner, just in case you decide to order an extra side of fries.`,
 codes:[
  {file:'Instead of: relying on Spring Boot default OSIV and returning @Entity from controllers',lang:'yaml',code:`spring:
  jpa:
    open-in-view: true   # Spring Boot default: holds Session/JDBC conn during HTTP I/O
# Controller returns Order entity -> Jackson silently fires N+1 SQL outside any transaction`},
  {file:'Try: disable OSIV explicitly and map to DTOs inside the transactional service',lang:'yaml',code:`spring:
  jpa:
    open-in-view: false  # fail fast in tests if any view/controller touches lazy state
# Service runs @Transactional(readOnly = true), JOIN FETCHes needed data, returns OrderDto`}],
 say:`I always set spring.jpa.open-in-view=false because OSIV pins HikariCP connections across view rendering and external I/O and hides N+1 queries during serialization; the real fix for LazyInitializationException is fetching inside the transaction and returning DTOs.`},

{id:'locking',short:'Locking, @Version',title:`Optimistic locking (@Version) vs pessimistic locking (FOR UPDATE)`,
 body:[
  `When two transactions read the same row, compute an update, and commit, the second write silently overwrites the first (a lost update). [[Optimistic locking]] prevents this without holding database locks across read-modify cycles: adding [[@Version private long version]] causes Hibernate to generate [[UPDATE ... SET ..., version = version + 1 WHERE id = ? AND version = ?]]. If another transaction already modified the row, zero rows match, and Hibernate throws [[OptimisticLockException]] (Spring's [[ObjectOptimisticLockingFailureException]]), letting the caller re-read and retry. Optimistic locking shines for low-to-moderate contention and multi-request user edits.`,
  `Under extreme contention on a single hot row—such as a flash-sale SKU or an account balance—optimistic locking degrades into retry storms where dozens of threads roll back repeatedly. Here, [[pessimistic locking]] ([[LockModeType.PESSIMISTIC_WRITE]], emitting PostgreSQL [[SELECT ... FOR UPDATE]]) acquires an exclusive row lock up front so concurrent writers queue cleanly inside the database. Always pair pessimistic locks with a bounded lock timeout ([[jakarta.persistence.lock.timeout]]), keep the transaction tiny, lock rows in a consistent ID order to prevent deadlocks, and consider [[FOR UPDATE SKIP LOCKED]] for job queues.`],
 analogy:`Optimistic locking is like Git push rejecting a stale commit so you rebase; pessimistic locking is like a single-lane bridge with a traffic light so cars cross cleanly one at a time during rush hour.`,
 codes:[
  {file:'Instead of: updating shared stock without @Version or row locks (silent lost updates)',lang:'java',code:`@Transactional
public void reserve(Long skuId, int qty) {
    InventoryItem item = repo.findById(skuId).orElseThrow();
    item.decrease(qty);   // Two threads read qty=10, both write qty=9 -> 1 unit oversold!
}`},
  {file:'Try: @Version for normal contention, or PESSIMISTIC_WRITE for hot flash-sale rows',lang:'java',code:`// Low contention: @Version on InventoryItem -> WHERE id = ? AND version = ?
// High contention: explicit row lock with timeout
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
@Query("SELECT i FROM InventoryItem i WHERE i.id = :id")
Optional<InventoryItem> findByIdForUpdate(@Param("id") Long id);`}],
 say:`I default to @Version optimistic locking for low-contention entities and long user workflows, and switch to LockModeType.PESSIMISTIC_WRITE (FOR UPDATE with a timeout) or atomic conditional SQL updates for hot contended rows.`},

{id:'batching',short:'Batching, IDs',title:`Batch inserts/updates and why IDENTITY disables JDBC batching`,
 body:[
  `Sending 1,000 [[INSERT]] statements one by one wastes 1,000 network round-trips. Hibernate supports JDBC batching via [[hibernate.jdbc.batch_size=50]], [[hibernate.order_inserts=true]], and [[hibernate.order_updates=true]] (ordering groups statements by entity type so Hibernate does not break a batch whenever parent and child inserts interleave). On PostgreSQL, also enable [[reWriteBatchedInserts=true]] on the JDBC driver URL so multi-row [[VALUES (...), (...)]] payloads run in a single round-trip.`,
  `The single biggest gotcha in JPA is [[GenerationType.IDENTITY]]: because Hibernate must know every managed entity's primary key immediately to index it in the [[PersistenceContext]], an auto-increment [[IDENTITY]] column forces Hibernate to execute each [[INSERT]] immediately on [[persist()]]—silently disabling JDBC insert batching! Switching to [[GenerationType.SEQUENCE]] with [[@SequenceGenerator(allocationSize = 50)]] lets Hibernate pre-allocate 50 IDs in one [[nextval]] call using its pooled optimizer, keep writes buffered, and send true 50-row JDBC batches. Always pair batch loops with periodic [[em.flush()]] and [[em.clear()]] every batch size to prevent L1 cache OOM.`],
 analogy:`IDENTITY is like driving to the DMV after building each individual car to ask for one license plate; SEQUENCE with allocationSize=50 picks up a box of 50 plates up front and ships all 50 cars on one transporter.`,
 codes:[
  {file:'Instead of: GenerationType.IDENTITY (silently disables Hibernate insert batching)',lang:'java',code:`@Id
@GeneratedValue(strategy = GenerationType.IDENTITY) // forces immediate INSERT per persist()
private Long id;`},
  {file:'Try: GenerationType.SEQUENCE with allocationSize=50 + batch_size + chunked clear()',lang:'java',code:`@Id
@GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "order_seq")
@SequenceGenerator(name = "order_seq", sequenceName = "orders_seq", allocationSize = 50)
private Long id;
// In batch loop: if (i % 50 == 0) { em.flush(); em.clear(); }`}],
 say:`GenerationType.IDENTITY silently disables Hibernate insert batching because Hibernate needs the primary key immediately; I use SEQUENCE with allocationSize=50, order_inserts=true, and chunked flush()/clear() loops.`},

{id:'second-level-cache',short:'L2 cache',title:`Second-level (L2) cache and query cache tradeoffs`,
 body:[
  `Unlike the mandatory per-transaction L1 Persistence Context, Hibernate's [[second-level (L2) cache]] is optional and scoped to the entire [[SessionFactory]] (shared across all transactions and users, backed by Ehcache, Caffeine, Infinispan, or Redis). When an entity is marked [[@Cacheable]] with a concurrency strategy ([[READ_ONLY]], [[NONSTRICT_READ_WRITE]], or [[READ_WRITE]]), [[em.find()]] checks L1 first, then L2, and hits the database only on an L2 miss—storing disassembled column arrays rather than live entity objects to avoid cross-thread sharing bugs.`,
  `L2 caching is a scalpel, not a default. It works wonderfully for read-heavy, rarely-changed reference entities (countries, currencies, tax brackets, subscription tiers) owned exclusively by one JPA application. It causes serious bugs or regressions on write-heavy tables (invalidation churn), multi-service databases or ETL scripts that update rows via direct SQL (L2 never sees external writes and serves stale data), and the [[Query Cache]] (which stores only ID lists and invalidates entire regions on any table write, risking N+1 misses if the entities themselves are not cached in L2).`],
 analogy:`The L2 cache is a laminated price sheet taped to the front counter: great for items whose prices never change, disastrous if the warehouse manager quietly changes prices in the back room without telling the cashier.`,
 codes:[
  {file:'Instead of: blindly enabling L2 and query cache on frequently mutated tables',lang:'java',code:`@Entity
@Cacheable
@Cache(usage = CacheConcurrencyStrategy.READ_WRITE) // high churn on hot Order rows!
public class Order { ... }`},
  {file:'Try: cache read-mostly, JPA-exclusive reference entities with READ_ONLY or NONSTRICT_READ_WRITE',lang:'java',code:`@Entity
@Immutable
@Cacheable
@Cache(usage = CacheConcurrencyStrategy.READ_ONLY)  // zero lock overhead, safe for static data
public class ProductCategory {
    @Id private Long id;
    private String code;
}`}],
 say:`I restrict Hibernate's second-level cache to read-heavy, JPA-exclusively-written reference data like categories or countries, because external SQL bypasses L2 invalidation and write-heavy entities suffer cache churn.`},

{id:'observability',short:'SQL verification',title:`Verifying Hibernate SQL and statistics instead of guessing`,
 body:[
  `Never assume what SQL Hibernate generates—measure it. Beginners turn on [[spring.jpa.show-sql=true]], which dumps unformatted SQL to [[System.out]] without bind parameters, bypasses your logging framework, and hides whether statements were actually sent as a single JDBC batch or separate round-trips. In development, route SQL through SLF4J with [[org.hibernate.SQL: DEBUG]] and [[org.hibernate.orm.jdbc.bind: TRACE]], or wrap the [[DataSource]] with [[datasource-proxy]] / [[P6Spy]] to see exact bind values, batch execution counts, and execution times.`,
  `Even better, turn SQL visibility into automated CI guardrails. Enable [[hibernate.generate_statistics=true]] in integration tests (or use a [[QueryCountHolder]] via [[datasource-proxy]]) and assert the exact number of [[SELECT]], [[INSERT]], and [[UPDATE]] statements executed per repository or service method. A single [[assertEquals(1, stats.getPrepareStatementCount())]] catches an accidental N+1 query, an unintended [[EAGER]] fetch, or a broken JDBC batch before the pull request ever merges.`],
 analogy:`Enabling show_sql in dev and eyeballing console scrolling is like checking your car's speed by looking out the side window; automated SQL count assertions are a speed limiter wired into the dashboard.`,
 codes:[
  {file:'Instead of: spring.jpa.show-sql=true with manual console eyeballing',lang:'yaml',code:`spring:
  jpa:
    show-sql: true   # prints to stdout, hides bind params, hides JDBC batch grouping`},
  {file:'Try: structured logging in dev + automated SQL count assertions in integration tests',lang:'java',code:`Statistics stats = em.getEntityManagerFactory()
    .unwrap(SessionFactory.class).getStatistics();
stats.setStatisticsEnabled(true);
stats.clear();

List<OrderDto> page = orderService.listPage(0, 20);
assertEquals(2L, stats.getPrepareStatementCount()); // fails CI on any N+1 regression!`}],
 say:`I avoid show_sql in favor of datasource-proxy or org.hibernate.SQL plus jdbc.bind logging, and I enforce exact SQL statement count assertions in integration tests to catch N+1 and batching regressions in CI.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Map entities cleanly with SEQUENCE IDs and proxy-safe equals()`,
 what:`Define Order and OrderLine with explicit FetchType.LAZY on every association, a SEQUENCE generator with allocationSize=50 (ready for batching), bidirectional sync helpers (addLine/removeLine), and proxy-safe equals()/hashCode() that stay stable across Transient-to-Managed transitions.`,
 files:[
  {name:`Order.java`,lang:`java`,code:`@Entity
@Table(name = "orders")
public class Order {
    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "order_seq")
    @SequenceGenerator(name = "order_seq", sequenceName = "orders_seq", allocationSize = 50)
    private Long id;

    @Enumerated(EnumType.STRING)
    private OrderStatus status = OrderStatus.DRAFT;

    @Version
    private long version;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderLine> lines = new ArrayList<>();

    public void addLine(OrderLine line) {
        lines.add(line);
        line.setOrder(this);
    }

    public void removeLine(OrderLine line) {
        lines.remove(line);
        line.setOrder(null);
    }
}`},
  {name:`OrderLine.java`,lang:`java`,code:`@Entity
@Table(name = "order_lines")
public class OrderLine {
    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "line_seq")
    @SequenceGenerator(name = "line_seq", sequenceName = "order_lines_seq", allocationSize = 50)
    private Long id;

    private String sku;
    private int quantity;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null) return false;
        Class<?> oc = (o instanceof HibernateProxy p)
            ? p.getHibernateLazyInitializer().getPersistentClass() : o.getClass();
        Class<?> tc = (this instanceof HibernateProxy p)
            ? p.getHibernateLazyInitializer().getPersistentClass() : this.getClass();
        return tc == oc && id != null && Objects.equals(id, ((OrderLine) o).id);
    }

    @Override
    public int hashCode() { return getClass().hashCode(); }
}`}],
 hood:`Overriding @ManyToOne to FetchType.LAZY overrides JPA's EAGER default so loading an OrderLine never silently pulls its parent Order. Using SEQUENCE with allocationSize=50 allows Hibernate's pooled optimizer to pre-allocate 50 IDs per sequence call, and the constant class-based hashCode() ensures a Transient OrderLine stays findable in a HashSet after persist() assigns its database ID.`,
 run:{cmd:`$ ./mvnw test -Dtest=OrderMappingTest
[SQL] select nextval('orders_seq')                      -- pooled range [1..50]
[SQL] select nextval('order_lines_seq')                 -- pooled range [1..50]
[SQL] insert into orders (status, version, id) values ('DRAFT', 0, 1)
[SQL] insert into order_lines (order_id, quantity, sku, id) values (1, 2, 'SKU-10', 1)
[ASSERT] linesSet.contains(lineAfterPersist) == true
[ASSERT] proxyEqualsRealEntity == true
Tests run: 3, Failures: 0, SQL statements: 4`}},

{title:`Observe lifecycle transitions, L1 cache, and FlushMode.AUTO`,
 what:`Inside one @Transactional method, persist a new Order, look it up via em.find(), mutate its status without calling save(), run an overlapping JPQL query, and test how em.merge() behaves on a detached entity.`,
 files:[
  {name:`OrderLifecycleService.java`,lang:`java`,code:`@Service
public class OrderLifecycleService {
    @PersistenceContext private EntityManager em;

    @Transactional
    public long demonstrateLifecycle() {
        Order order = new Order();                  // Transient
        order.addLine(new OrderLine("KB-01", 1));
        em.persist(order);                          // Managed (INSERT queued)

        Order same = em.find(Order.class, order.getId()); // L1 cache hit: 0 SELECTs
        assert same == order;

        order.setStatus(OrderStatus.CONFIRMED);     // dirty tracked, no save() needed

        // FlushModeType.AUTO flushes pending INSERT+UPDATE before overlapping JPQL
        return em.createQuery(
            "SELECT COUNT(o) FROM Order o WHERE o.status = :st", Long.class)
            .setParameter("st", OrderStatus.CONFIRMED)
            .getSingleResult();
    }

    @Transactional
    public Order safeMerge(Order detached) {
        Order managed = em.merge(detached);         // returns managed copy
        managed.setStatus(OrderStatus.SHIPPED);     // mutating managed works
        return managed;
    }
}`}],
 hood:`Because order is already in the Persistence Context, em.find() returns the exact same Java instance without touching PostgreSQL. Right before the JPQL COUNT query runs, FlushModeType.AUTO detects that the query reads the orders table and flushes the queued INSERT and UPDATE first so the COUNT returns 1 instead of 0. Calling merge() on a detached instance returns a brand-new managed copy; mutating the detached reference instead would lose the SHIPPED change.`,
 run:{cmd:`$ ./mvnw test -Dtest=OrderLifecycleServiceTest
[TRACE] em.persist(order)          -> state=MANAGED, SQL sent=0 (write-behind)
[TRACE] em.find(Order, 1)          -> L1 cache HIT (same == order: true), SQL sent=0
[TRACE] JPQL count(CONFIRMED)      -> FlushMode.AUTO triggers flush before query
[SQL]   insert into orders (status, version, id) values ('CONFIRMED', 0, 1)
[SQL]   insert into order_lines (order_id, quantity, sku, id) values (1, 1, 'KB-01', 1)
[SQL]   select count(o1_0.id) from orders o1_0 where o1_0.status='CONFIRMED'
[ASSERT] confirmedCount == 1
[TRACE] safeMerge(detached)        -> SELECT + UPDATE version=1, status='SHIPPED'
Tests run: 2, Failures: 0`}},

{title:`Reproduce and measure an N+1 query storm with SQL assertions`,
 what:`Load 20 Order rows with findAll() and touch order.getLines().size() inside a loop while measuring Hibernate Statistics. Watch 1 parent query fan out into 21 SQL queries.`,
 files:[
  {name:`OrderReportService.java`,lang:`java`,code:`@Service
public class OrderReportService {
    private final OrderRepository repo;

    public OrderReportService(OrderRepository repo) { this.repo = repo; }

    @Transactional(readOnly = true)
    public Map<Long, Integer> countLinesNaive() {
        List<Order> orders = repo.findAll();        // 1 SELECT for 20 orders
        Map<Long, Integer> counts = new LinkedHashMap<>();
        for (Order order : orders) {
            counts.put(order.getId(), order.getLines().size()); // +1 SELECT per order!
        }
        return counts;
    }
}`},
  {name:`OrderQueryCountTest.java`,lang:`java`,code:`@SpringBootTest
class OrderQueryCountTest {
    @Autowired OrderReportService reportService;
    @Autowired EntityManagerFactory emf;

    @Test
    void naiveLoopTriggersNPlusOne() {
        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        Map<Long, Integer> counts = reportService.countLinesNaive();
        assertEquals(20, counts.size());
        assertEquals(21L, stats.getPrepareStatementCount()); // 1 + 20 N+1 storm!
    }
}`}],
 hood:`Hibernate executes one SELECT to fetch all 20 Order rows with uninitialized PersistentBag proxies for lines. On every iteration of the loop, calling .size() forces Hibernate to initialize that order's bag with an individual SELECT ... WHERE order_id = ?, turning one logical read into 21 database round-trips.`,
 run:{cmd:`$ ./mvnw test -Dtest=OrderQueryCountTest#naiveLoopTriggersNPlusOne
[SQL] select o1_0.id, o1_0.status, o1_0.version from orders o1_0
[SQL] select l1_0.order_id, l1_0.id, l1_0.quantity, l1_0.sku from order_lines l1_0 where l1_0.order_id=1
[SQL] select l1_0.order_id, l1_0.id, l1_0.quantity, l1_0.sku from order_lines l1_0 where l1_0.order_id=2
... (18 more identical single-order SELECTs) ...
[SQL] select l1_0.order_id, l1_0.id, l1_0.quantity, l1_0.sku from order_lines l1_0 where l1_0.order_id=20
[STATS] prepareStatementCount=21, collectionFetchCount=20, entityLoadCount=20
Tests run: 1, Failures: 0`}},

{title:`Eliminate N+1 with two-step JOIN FETCH and @EntityGraph`,
 what:`Fix the paginated order list without triggering HHH90003004 in-memory pagination: query the bounded page of Order IDs first (pushing LIMIT/OFFSET into PostgreSQL), then fetch those IDs with LEFT JOIN FETCH o.lines (or @EntityGraph) in a second query.`,
 files:[
  {name:`OrderRepository.java`,lang:`java`,code:`public interface OrderRepository extends JpaRepository<Order, Long> {
    @Query("SELECT o.id FROM Order o WHERE o.status = :status ORDER BY o.id DESC")
    Page<Long> findPageIds(@Param("status") OrderStatus status, Pageable pageable);

    @Query("""
        SELECT o FROM Order o
        LEFT JOIN FETCH o.lines
        WHERE o.id IN :ids
        ORDER BY o.id DESC
        """)
    List<Order> findWithLinesByIdIn(@Param("ids") List<Long> ids);

    @EntityGraph(attributePaths = {"lines"})
    Optional<Order> findDetailedById(Long id);
}`},
  {name:`OrderReadService.java`,lang:`java`,code:`@Service
public class OrderReadService {
    private final OrderRepository repo;

    public OrderReadService(OrderRepository repo) { this.repo = repo; }

    @Transactional(readOnly = true)
    public Page<OrderDto> listConfirmedPage(Pageable pageable) {
        Page<Long> idPage = repo.findPageIds(OrderStatus.CONFIRMED, pageable);
        if (idPage.isEmpty()) {
            return Page.empty(pageable);
        }
        List<Order> orders = repo.findWithLinesByIdIn(idPage.getContent());
        List<OrderDto> dtos = orders.stream().map(OrderDto::from).toList();
        return new PageImpl<>(dtos, pageable, idPage.getTotalElements());
    }
}`}],
 hood:`Because findPageIds selects scalar IDs without a collection join, PostgreSQL applies LIMIT 20 OFFSET 0 cleanly on the index. The second query uses LEFT JOIN FETCH with WHERE o.id IN (...) to hydrate all 20 orders and their lines in one join—3 statements total including the Page count query (or 2 with Slice), zero HHH90003004 warnings, and zero N+1 queries.`,
 run:{cmd:`$ ./mvnw test -Dtest=OrderReadServiceTest#paginatedFetchRunsBoundedSql
[SQL] select o1_0.id from orders o1_0 where o1_0.status='CONFIRMED' order by o1_0.id desc offset 0 rows fetch first 20 rows only
[SQL] select count(o1_0.id) from orders o1_0 where o1_0.status='CONFIRMED'
[SQL] select o1_0.id, o1_0.status, o1_0.version, l1_0.order_id, l1_0.id, l1_0.quantity, l1_0.sku
      from orders o1_0 left join order_lines l1_0 on o1_0.id=l1_0.order_id
      where o1_0.id in (20,19,18,...,1) order by o1_0.id desc
[STATS] prepareStatementCount=3 (0 HHH90003004 warnings, 0 lazy collection fetches)
Tests run: 1, Failures: 0`}},

{title:`Switch hot read paths to DTO projections and readOnly transactions`,
 what:`Replace full entity loading on a dashboard endpoint with a JPQL constructor projection into a Java record inside @Transactional(readOnly = true), eliminating unused columns and dirty-checking snapshots.`,
 files:[
  {name:`OrderSummaryDto.java`,lang:`java`,code:`public record OrderSummaryDto(
    Long orderId,
    String customerEmail,
    OrderStatus status,
    long lineCount
) {}`},
  {name:`OrderSummaryService.java`,lang:`java`,code:`public interface OrderSummaryRepository extends Repository<Order, Long> {
    @Query("""
        SELECT new com.acme.orders.OrderSummaryDto(
            o.id, c.email, o.status, COUNT(l.id)
        )
        FROM Order o
        JOIN o.customer c
        LEFT JOIN o.lines l
        WHERE o.status = :status
        GROUP BY o.id, c.email, o.status
        ORDER BY o.id DESC
        """)
    List<OrderSummaryDto> findSummaries(@Param("status") OrderStatus status, Pageable page);
}

@Service
public class OrderSummaryService {
    private final OrderSummaryRepository repo;
    public OrderSummaryService(OrderSummaryRepository repo) { this.repo = repo; }

    @Transactional(readOnly = true)
    public List<OrderSummaryDto> topSummaries(OrderStatus status, int limit) {
        return repo.findSummaries(status, PageRequest.of(0, limit));
    }
}`}],
 hood:`Hibernate executes a single SQL query selecting only the four projected columns and constructs OrderSummaryDto records directly from the JDBC ResultSet. Zero entities enter the Persistence Context, zero snapshot arrays are allocated, and @Transactional(readOnly = true) puts Hibernate into FlushMode.MANUAL so commit skips dirty checking completely.`,
 run:{cmd:`$ ./mvnw test -Dtest=OrderSummaryServiceTest
[SQL] select o1_0.id, c1_0.email, o1_0.status, count(l1_0.id)
      from orders o1_0
      join customers c1_0 on c1_0.id=o1_0.customer_id
      left join order_lines l1_0 on o1_0.id=l1_0.order_id
      where o1_0.status='CONFIRMED'
      group by o1_0.id, c1_0.email, o1_0.status
      order by o1_0.id desc fetch first 500 rows only
[STATS] prepareStatementCount=1, entityLoadCount=0, flushCount=0
[BENCH] Entity graph: 500 entities + 1,840 lines hydrated (42 ms) | DTO projection: 500 records (6 ms)`}},

{title:`Disable Open Session in View and fix LazyInitializationException cleanly`,
 what:`Set spring.jpa.open-in-view=false, observe how returning an entity with uninitialized lazy lines fails fast in the controller, and fix the boundary by fetching via @EntityGraph and mapping to an OrderDto inside the transactional service.`,
 files:[
  {name:`application.yaml`,lang:`yaml`,code:`spring:
  jpa:
    open-in-view: false
    properties:
      hibernate:
        jdbc.time_zone: UTC
  datasource:
    hikari:
      maximum-pool-size: 10
      connection-timeout: 5000`},
  {name:`OrderFacade.java`,lang:`java`,code:`@Service
public class OrderFacade {
    private final OrderRepository repo;
    public OrderFacade(OrderRepository repo) { this.repo = repo; }

    @Transactional(readOnly = true)
    public OrderDto getOrderDetails(Long id) {
        Order order = repo.findDetailedById(id)     // @EntityGraph loads lines in 1 JOIN
            .orElseThrow(() -> new OrderNotFoundException(id));
        return OrderDto.from(order);                // maps while Session is open
    }
}

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderFacade facade;
    public OrderController(OrderFacade facade) { this.facade = facade; }

    @GetMapping("/{id}")
    public OrderDto getOne(@PathVariable Long id) {
        return facade.getOrderDetails(id);          // JDBC connection already returned!
    }
}`}],
 hood:`With open-in-view=false, the Hibernate Session opens at OrderFacade.getOrderDetails() and closes the instant it returns—giving the JDBC connection straight back to HikariCP before Jackson writes JSON. Any endpoint that accidentally forgets to initialize a lazy field fails loudly with LazyInitializationException in tests rather than silently running N+1 queries in production.`,
 run:{cmd:`$ ./mvnw test -Dtest=OrderControllerWebTest
-- Before fix (controller returned Order entity directly with open-in-view=false):
[ERROR] org.hibernate.LazyInitializationException: failed to lazily initialize a collection of role: Order.lines: no Session

-- After fix (OrderFacade uses @EntityGraph + returns OrderDto):
[SQL] select o1_0.id, o1_0.status, o1_0.version, l1_0.order_id, l1_0.id, l1_0.quantity, l1_0.sku
      from orders o1_0 left join order_lines l1_0 on o1_0.id=l1_0.order_id where o1_0.id=42
[POOL] HikariPool active connections during JSON write: 0/10
HTTP/1.1 200 OK  {"id":42,"status":"CONFIRMED","lines":[{"sku":"KB-01","quantity":1}]}`}},

{title:`Prevent lost updates with @Version optimistic locking`,
 what:`Add a @Version column to InventoryItem, simulate two concurrent threads decrementing the same SKU, inspect the version-checked UPDATE statement, and add bounded retry logic on ObjectOptimisticLockingFailureException.`,
 files:[
  {name:`InventoryItem.java`,lang:`java`,code:`@Entity
@Table(name = "inventory_items")
public class InventoryItem {
    @Id private Long id;
    private String sku;
    private int availableQty;

    @Version
    private long version;

    public void reserve(int qty) {
        if (qty <= 0 || availableQty < qty) {
            throw new InsufficientStockException(sku);
        }
        this.availableQty -= qty;
    }
}`},
  {name:`InventoryReservationService.java`,lang:`java`,code:`@Service
public class InventoryReservationService {
    private final InventoryRepository repo;
    public InventoryReservationService(InventoryRepository repo) { this.repo = repo; }

    @Transactional
    public void reserveOnce(Long itemId, int qty) {
        InventoryItem item = repo.findById(itemId).orElseThrow();
        item.reserve(qty);                          // dirty check increments version on flush
    }

    public void reserveWithRetry(Long itemId, int qty) {
        for (int attempt = 1; attempt <= 3; attempt++) {
            try {
                reserveOnce(itemId, qty);
                return;
            } catch (ObjectOptimisticLockingFailureException ex) {
                if (attempt == 3) throw ex;
            }
        }
    }
}`}],
 hood:`Hibernate includes WHERE id = ? AND version = ? in the generated UPDATE and automatically increments version. When two transactions load version 3 simultaneously, the first commits version 4; the second executes the UPDATE, sees 0 rows affected, and Hibernate throws OptimisticLockException so the caller can re-read fresh state and retry cleanly.`,
 run:{cmd:`$ ./mvnw test -Dtest=OptimisticLockConcurrencyTest
[TX-1] select i.id, i.available_qty, i.sku, i.version from inventory_items i where i.id=42  -- qty=10, version=3
[TX-2] select i.id, i.available_qty, i.sku, i.version from inventory_items i where i.id=42  -- qty=10, version=3
[TX-1] update inventory_items set available_qty=9, sku='GPU-1', version=4 where id=42 and version=3  -- rows=1 (COMMIT)
[TX-2] update inventory_items set available_qty=9, sku='GPU-1', version=4 where id=42 and version=3  -- rows=0 (ROLLBACK)
[TX-2] Caught ObjectOptimisticLockingFailureException -> retry #2 reads qty=9, version=4
[TX-2] update inventory_items set available_qty=8, sku='GPU-1', version=5 where id=42 and version=4  -- rows=1 (COMMIT)
[ASSERT] final availableQty == 8, version == 5`}},

{title:`Serialize hot flash-sale rows with PESSIMISTIC_WRITE (FOR UPDATE)`,
 what:`Switch a high-contention flash-sale reservation path to LockModeType.PESSIMISTIC_WRITE with a 3-second lock timeout so PostgreSQL queues concurrent writers cleanly instead of triggering optimistic retry storms.`,
 files:[
  {name:`InventoryLockRepository.java`,lang:`java`,code:`public interface InventoryLockRepository extends JpaRepository<InventoryItem, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints({
        @QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000")
    })
    @Query("SELECT i FROM InventoryItem i WHERE i.id = :id")
    Optional<InventoryItem> findByIdForUpdate(@Param("id") Long id);
}`},
  {name:`FlashSaleService.java`,lang:`java`,code:`@Service
public class FlashSaleService {
    private final InventoryLockRepository repo;
    public FlashSaleService(InventoryLockRepository repo) { this.repo = repo; }

    @Transactional
    public int reserveFlashSale(Long itemId, int qty) {
        // Acquires PostgreSQL row-level FOR UPDATE lock; other callers wait in queue
        InventoryItem item = repo.findByIdForUpdate(itemId)
            .orElseThrow(() -> new IllegalArgumentException("Unknown SKU " + itemId));
        item.reserve(qty);
        // Keep transaction tiny: never call external payment APIs while holding FOR UPDATE!
        return item.getAvailableQty();
    }
}`}],
 hood:`LockModeType.PESSIMISTIC_WRITE appends FOR UPDATE to the PostgreSQL SELECT statement, acquiring an exclusive row lock until transaction commit. Under a 50-thread burst on one hot SKU, threads wait briefly in PostgreSQL's lock queue and succeed sequentially with zero OptimisticLockException rollbacks—provided the transaction stays fast and never performs remote HTTP calls while holding the lock.`,
 run:{cmd:`$ ./mvnw test -Dtest=FlashSaleLockTest
[TX-1] select i.id, i.available_qty, i.sku, i.version from inventory_items i where i.id=99 for update
[TX-2] select i.id, i.available_qty, i.sku, i.version from inventory_items i where i.id=99 for update  -- waits for TX-1
[TX-1] update inventory_items set available_qty=49, sku='FLASH', version=1 where id=99 and version=0   -- COMMIT (4 ms)
[TX-2] lock acquired -> reads available_qty=49, version=1
[TX-2] update inventory_items set available_qty=48, sku='FLASH', version=2 where id=99 and version=1   -- COMMIT (3 ms)
[BENCH] 50 concurrent threads on 1 hot SKU: 50 succeeded, 0 retries, 0 deadlocks (total 118 ms)`}},

{title:`Enable real JDBC batch inserts with SEQUENCE pooling and chunked clear()`,
 what:`Configure hibernate.jdbc.batch_size=50, order_inserts=true, order_updates=true, and PostgreSQL reWriteBatchedInserts=true, then import 500 orders using chunked em.flush() and em.clear() to keep heap flat and round-trips minimal.`,
 files:[
  {name:`application-batch.yaml`,lang:`yaml`,code:`spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/orders?reWriteBatchedInserts=true
  jpa:
    properties:
      hibernate:
        jdbc:
          batch_size: 50
          batch_versioned_data: true
        order_inserts: true
        order_updates: true`},
  {name:`BulkOrderImporter.java`,lang:`java`,code:`@Service
public class BulkOrderImporter {
    private static final int BATCH_SIZE = 50;
    @PersistenceContext private EntityManager em;

    @Transactional
    public int importBatch(List<OrderImportRow> rows) {
        int count = 0;
        for (OrderImportRow row : rows) {
            Order order = new Order();
            order.addLine(new OrderLine(row.sku(), row.qty()));
            em.persist(order);
            count++;
            if (count % BATCH_SIZE == 0) {
                em.flush();                         // sends 50-row JDBC batch
                em.clear();                         // evicts L1 cache to keep heap flat
            }
        }
        em.flush();
        em.clear();
        return count;
    }
}`}],
 hood:`Because Order and OrderLine use GenerationType.SEQUENCE with allocationSize=50, Hibernate pre-allocates 50 IDs per sequence call instead of executing immediate single-row inserts. order_inserts=true groups all 50 Order inserts together followed by all 50 OrderLine inserts, and flush()+clear() caps L1 cache memory at 50 aggregates regardless of whether the file has 500 or 500,000 rows.`,
 run:{cmd:`$ ./mvnw test -Dtest=BulkOrderImporterTest
-- Baseline with GenerationType.IDENTITY (batching silently disabled):
[JDBC] 500 Orders + 500 Lines -> 1,000 individual INSERT round-trips | time=1,420 ms

-- With GenerationType.SEQUENCE (allocationSize=50) + batch_size=50 + order_inserts=true:
[SQL]  select nextval('orders_seq')       x 10 calls (500 IDs allocated)
[SQL]  select nextval('order_lines_seq')  x 10 calls (500 IDs allocated)
[JDBC] batch execute (size=50) INSERT INTO orders ...       x 10 batches
[JDBC] batch execute (size=50) INSERT INTO order_lines ...  x 10 batches
[MEM]  Max PersistenceContext entities in heap: 100 (flat) | time=94 ms (15x faster)`}},

{title:`Configure L2 caching for read-heavy reference data and verify hit ratios`,
 what:`Annotate a static ProductCategory reference table with @Immutable, @Cacheable, and @Cache(usage = READ_ONLY), run two separate transactions calling em.find(), and verify via Hibernate Statistics that the second transaction hits L2 with zero SQL.`,
 files:[
  {name:`ProductCategory.java`,lang:`java`,code:`@Entity
@Table(name = "product_categories")
@Immutable
@Cacheable
@Cache(usage = CacheConcurrencyStrategy.READ_ONLY)
public class ProductCategory {
    @Id
    private Long id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(nullable = false)
    private String displayName;

    protected ProductCategory() {}
    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getDisplayName() { return displayName; }
}`},
  {name:`CacheVerificationTest.java`,lang:`java`,code:`@SpringBootTest
class CacheVerificationTest {
    @Autowired TransactionTemplate tx;
    @Autowired EntityManager em;
    @Autowired EntityManagerFactory emf;

    @Test
    void secondTransactionHitsL2CacheWithoutSql() {
        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        tx.executeWithoutResult(s -> em.find(ProductCategory.class, 7L)); // TX 1: DB + L2 put
        tx.executeWithoutResult(s -> em.find(ProductCategory.class, 7L)); // TX 2: L2 hit, 0 SQL

        assertEquals(1L, stats.getPrepareStatementCount());
        assertEquals(1L, stats.getSecondLevelCacheMissCount());
        assertEquals(1L, stats.getSecondLevelCachePutCount());
        assertEquals(1L, stats.getSecondLevelCacheHitCount());
    }
}`}],
 hood:`The first transaction misses both L1 and L2, runs one SQL SELECT, and stores the disassembled column state of ProductCategory#7 in the SessionFactory-scoped L2 cache. When the second transaction starts with an empty L1 cache, em.find() locates entry #7 in L2 and hydrates a fresh entity in memory with zero database round-trips.`,
 run:{cmd:`$ ./mvnw test -Dtest=CacheVerificationTest
[TX-1] L1 miss -> L2 miss -> [SQL] select p.id, p.code, p.display_name from product_categories p where p.id=7
[TX-1] L2 put: com.acme.orders.ProductCategory#7
[TX-2] L1 miss -> L2 HIT: com.acme.orders.ProductCategory#7 (0 SQL statements!)
[STATS] prepareStatementCount=1, L2 hits=1, L2 misses=1, L2 puts=1
Tests run: 1, Failures: 0`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'hibernate-q-01',short:`merge() return`,q:`A service calls em.merge(detachedOrder) without assigning its return value, then calls detachedOrder.setStatus(PAID) before the transaction commits. What happens?`,
 opts:[
  "The PAID update is lost because detachedOrder stays detached",
  "Hibernate automatically reattaches detachedOrder inside merge() and persists PAID",
  "Hibernate throws DetachedEntityException when setStatus(PAID) runs on the object",
  "Hibernate issues two UPDATE statements: one during merge() and a second at commit"
 ],ans:0,
 exp:`em.merge() copies state into a separate managed instance and returns it; the original argument remains detached, so subsequent mutations on it are invisible to dirty checking.`},

{id:'hibernate-q-02',short:`L1 identity`,q:`Inside one @Transactional method, code calls em.find(Order.class, 42L) twice without calling clear() or refresh(). What does Hibernate do on the second call?`,
 opts:[
  "Runs a lightweight SQL check comparing the row's @Version before returning a fresh copy",
  "Returns the exact same Java instance from the L1 cache with zero SQL",
  "Executes a second SELECT statement and merges any concurrent database changes into memory",
  "Checks the second-level cache first and falls back to PostgreSQL only on a cache miss"
 ],ans:1,
 exp:`The Persistence Context is a mandatory L1 cache keyed by (Class, ID) that guarantees o1 == o2 inside a transaction and answers repeated find() calls without hitting the database.`},

{id:'hibernate-q-03',short:`FlushMode.AUTO`,q:`With the default FlushModeType.AUTO, you mutate a managed Order's status to PAID inside a transaction and immediately run a JPQL query filtering WHERE o.status = 'PAID' before commit. What happens?`,
 opts:[
  "The JPQL query returns empty results because Hibernate never flushes before commit",
  "Hibernate evaluates the JPQL WHERE clause purely in Java memory without running SQL",
  "Hibernate flushes pending changes for Order first so the query sees PAID",
  "Hibernate throws TransactionRequiredException because reads cannot follow writes"
 ],ans:2,
 exp:`Under FlushModeType.AUTO, Hibernate detects that the JPQL query touches a table with pending dirty changes and flushes those SQL changes before executing the query.`},

{id:'hibernate-q-04',short:`Default FetchType`,q:`According to the JPA specification, which annotations default to FetchType.EAGER unless you explicitly override them?`,
 opts:[
  "Only @OneToMany and @ManyToMany default to FetchType.EAGER in JPA",
  "All four relationship annotations default to FetchType.LAZY in JPA 3.1",
  "Only @OneToOne defaults to FetchType.EAGER while @ManyToOne defaults to LAZY",
  "@ManyToOne and @OneToOne default to EAGER while collections default to LAZY"
 ],ans:3,
 exp:`JPA defaults single-valued associations (@ManyToOne, @OneToOne) to EAGER and collection-valued associations (@OneToMany, @ManyToMany) to LAZY. Always override single-valued ones to LAZY.`},

{id:'hibernate-q-05',short:`N+1 cause`,q:`A method loads 30 Order entities via findAll() and loops over each order calling order.getLines().size() where lines is LAZY. How many SQL SELECTs execute?`,
 opts:[
  "31 SELECTs: 1 for the orders plus 30 lazy collection fetches",
  "2 SELECTs: 1 for the orders plus 1 automatic IN-clause fetch for all lines",
  "1 SELECT because Hibernate rewrites findAll() into a LEFT JOIN at startup",
  "60 SELECTs: 30 for the orders individually plus 30 for each order's lines"
 ],ans:0,
 exp:`Without JOIN FETCH, @EntityGraph, or @BatchSize, initializing a lazy collection inside a loop executes 1 parent SELECT plus 1 SELECT per parent (N+1 = 31).`},

{id:'hibernate-q-06',short:`JOIN FETCH paging`,q:`You combine SELECT o FROM Order o LEFT JOIN FETCH o.lines with Spring Data's Pageable (page 0, size 20). What does Hibernate do?`,
 opts:[
  "Generates a SQL LATERAL JOIN so PostgreSQL limits exactly 20 parent orders",
  "Drops SQL LIMIT, loads all rows into heap, logs HHH90003004, and slices in memory",
  "Applies LIMIT 20 to the joined rows and silently returns fewer than 20 orders",
  "Rejects the query at application startup with an InvalidDataAccessApiUsageException"
 ],ans:1,
 exp:`SQL LIMIT limits joined child rows rather than distinct parents, so Hibernate refuses to push LIMIT/OFFSET to SQL, logs HHH90003004, and paginates the entire table in JVM memory. Paginate IDs first instead.`},

{id:'hibernate-q-07',short:`MultipleBagFetch`,q:`An Order has two List<...> collections (lines and payments). A single JPQL query tries to LEFT JOIN FETCH both collections at once. What happens?`,
 opts:[
  "Hibernate automatically splits the JPQL into two separate SQL queries at runtime",
  "PostgreSQL rejects the query with a syntax error on duplicate LEFT JOIN clauses",
  "Hibernate throws MultipleBagFetchException because two bags create a Cartesian product",
  "Hibernate fetches the first List eagerly and leaves the second List lazily uninitialized"
 ],ans:2,
 exp:`Joining two List (bag) collections creates an N x M Cartesian product with ambiguous duplicate rows, so Hibernate throws MultipleBagFetchException. Fetch them in two sequential queries inside the same transaction.`},

{id:'hibernate-q-08',short:`DTO + readOnly`,q:`Why is a JPQL DTO constructor projection inside @Transactional(readOnly = true) substantially faster and lighter than loading entities for a read-only dashboard?`,
 opts:[
  "DTO projections bypass JDBC completely and read rows straight from the L2 cache",
  "readOnly = true disables PostgreSQL MVCC snapshots and removes all network latency",
  "Hibernate automatically caches every DTO projection in Redis for five minutes",
  "It selects only needed columns and skips hydration and snapshots"
 ],ans:3,
 exp:`DTO projections select only the exact columns requested without instantiating managed entities or snapshot arrays, and readOnly = true sets FlushMode.MANUAL to skip dirty checking.`},

{id:'hibernate-q-09',short:`Owning side FK`,q:`Order has @OneToMany(mappedBy = "order") List<OrderLine> lines, and OrderLine has @ManyToOne @JoinColumn(name = "order_id") Order order. Code calls order.getLines().add(line) without calling line.setOrder(order). What happens on flush?`,
 opts:[
  "order_id is written as NULL because Hibernate reads only the owning side",
  "Hibernate automatically inspects order.getLines() and populates order_id before insert",
  "Hibernate creates a hidden orders_order_lines join table to store the relationship",
  "Hibernate throws MappingException because inverse collections are read-only in Java"
 ],ans:0,
 exp:`The entity with @JoinColumn (OrderLine.order) is the owning side. Changes made exclusively to the mappedBy inverse collection are ignored for foreign-key SQL.`},

{id:'hibernate-q-10',short:`Cascade danger`,q:`Why is placing CascadeType.REMOVE (or CascadeType.ALL) on a @ManyToMany or child-side @ManyToOne association dangerous?`,
 opts:[
  "Hibernate forbids CascadeType.REMOVE on @ManyToOne and refuses to boot the application",
  "Deleting one entity can cascade-delete shared parent or tag rows used elsewhere",
  "CascadeType.ALL disables lazy loading and turns every association into FetchType.EAGER",
  "It prevents Hibernate from using foreign-key indexes during DELETE execution"
 ],ans:1,
 exp:`CascadeType.REMOVE propagates deletions across the link: on @ManyToOne it deletes the parent Order when removing one OrderLine; on @ManyToMany it deletes shared Tags still referenced by other entities.`},

{id:'hibernate-q-11',short:`orphanRemoval`,q:`How does orphanRemoval = true on @OneToMany differ from CascadeType.REMOVE?`,
 opts:[
  "orphanRemoval = true deletes rows using a native TRUNCATE instead of DELETE",
  "CascadeType.REMOVE deletes detached entities while orphanRemoval only affects transient ones",
  "orphanRemoval also deletes a child when it is removed from the parent's collection",
  "They are exact aliases in JPA 3.1 with no behavioral difference at flush time"
 ],ans:2,
 exp:`CascadeType.REMOVE fires only when em.remove(parent) is called; orphanRemoval = true additionally issues a DELETE when a child is disconnected from the parent collection (e.g., order.removeLine(line)).`},

{id:'hibernate-q-12',short:`Proxy equals()`,q:`Why does entity.getClass() == other.getClass() inside equals() frequently break in Hibernate applications?`,
 opts:[
  "Hibernate replaces every entity class with java.lang.Object after a transaction commits",
  "Java's == operator cannot compare Class objects loaded inside a Spring Boot application",
  "Lazy fields always return null from getClass() until Hibernate.initialize() is called",
  "A lazy association is a ByteBuddy subclass whose runtime class differs from the entity"
 ],ans:3,
 exp:`Hibernate creates runtime subclasses for lazy proxies (e.g., Order$HibernateProxy), so strict getClass() == fails when comparing a proxy to a real entity; unwrap the persistent class via HibernateProxy instead.`},

{id:'hibernate-q-13',short:`HashSet ID bug`,q:`An entity's hashCode() hashes its database-generated @Id. You add a new Transient entity to a HashSet, call em.persist(), and flush. Why does set.contains(entity) now return false?`,
 opts:[
  "The entity's hashCode changed when the DB assigned its ID, moving its lookup bucket",
  "em.persist() clones the entity into a new Java object with a different memory address",
  "Flush automatically clears all HashSet fields on entities that use SEQUENCE generators",
  "HashSet rejects any object whose equals() returns true for two non-null primary keys"
 ],ans:0,
 exp:`Before persist(), id was null so the entity was filed in bucket 0. After persist() sets id, hashCode() returns a different value and contains() searches a different bucket.`},

{id:'hibernate-q-14',short:`OSIV problem`,q:`Why is Spring Boot's default spring.jpa.open-in-view=true considered a production anti-pattern?`,
 opts:[
  "It prevents Jackson from serializing any DTO records returned from REST controllers",
  "It holds Sessions/connections across view rendering and I/O and hides N+1 queries",
  "It turns off Hibernate's first-level cache so every find() hits PostgreSQL directly",
  "It forces every HTTP GET endpoint to acquire a PostgreSQL table-level write lock"
 ],ans:1,
 exp:`OSIV keeps the Persistence Context open for the full HTTP request lifecycle, risking HikariCP pool exhaustion during slow downstream calls or client I/O and masking lazy N+1 SQL during serialization.`},

{id:'hibernate-q-15',short:`@Version SQL`,q:`An InventoryItem has @Version private long version currently equal to 5. What SQL does Hibernate generate when flushing an update to availableQty?`,
 opts:[
  "SELECT ... FOR UPDATE followed by UPDATE inventory_items SET available_qty = ? WHERE id = ?",
  "UPDATE inventory_items SET available_qty = ? WHERE id = ? AND available_qty = ?",
  "UPDATE inventory_items SET available_qty = ?, version = 6 WHERE id = ? AND version = 5",
  "MERGE INTO inventory_items USING version = 5 ON CONFLICT RETRY AUTOMATICALLY"
 ],ans:2,
 exp:`Optimistic locking increments the version column and checks the previously read version in the WHERE clause; if 0 rows are affected, Hibernate throws OptimisticLockException.`},

{id:'hibernate-q-16',short:`Pessimistic use`,q:`When is LockModeType.PESSIMISTIC_WRITE (SELECT ... FOR UPDATE) a better fit than @Version optimistic locking?`,
 opts:[
  "When a user opens an edit form in a browser and thinks for ten minutes before saving",
  "When an endpoint only reads reference data and never modifies any database rows",
  "When you want to avoid acquiring any locks inside PostgreSQL during write transactions",
  "When many writers contend on one hot row and retries thrash"
 ],ans:3,
 exp:`Optimistic locking excels under low contention and long user think-time, whereas PESSIMISTIC_WRITE prevents rollback/retry storms when dozens of writers hit one hot row simultaneously.`},

{id:'hibernate-q-17',short:`IDENTITY batch`,q:`You set hibernate.jdbc.batch_size=50 and order_inserts=true, yet inserting 500 entities still sends 500 individual INSERTs. Which mapping choice silently caused this?`,
 opts:[
  "Using GenerationType.IDENTITY, which forces an immediate INSERT to get each ID",
  "Using GenerationType.SEQUENCE with allocationSize=50 on a PostgreSQL database",
  "Annotating the entity with @Version alongside hibernate.jdbc.batch_versioned_data=true",
  "Calling em.flush() and em.clear() every 50 iterations inside the batch import loop"
 ],ans:0,
 exp:`Hibernate needs each entity's primary key before flush to register it in the Persistence Context; IDENTITY only produces keys upon INSERT, silently disabling insert batching. Switch to SEQUENCE.`},

{id:'hibernate-q-18',short:`L2 cache scope`,q:`How does Hibernate's second-level (L2) cache differ from the first-level (L1) cache, and when can L2 serve stale data?`,
 opts:[
  "L2 is per-request while L1 is shared globally across the entire JVM cluster",
  "L2 is SessionFactory-scoped and misses external SQL writes",
  "L2 automatically invalidates whenever any external Python script updates PostgreSQL",
  "L2 caches raw JDBC Connection objects so HikariCP never needs to open new sockets"
 ],ans:1,
 exp:`L1 is mandatory and scoped to one EntityManager/transaction; L2 is optional, shared across transactions in a SessionFactory, and blind to database updates performed outside that Hibernate instance.`},

{id:'hibernate-q-19',short:`getReference()`,q:`You need to create a new OrderLine linked to existing Order ID 42 without needing any other fields from Order. Why is em.getReference(Order.class, 42L) better than em.find(Order.class, 42L)?`,
 opts:[
  "getReference() loads the Order from PostgreSQL asynchronously on a background thread",
  "getReference() skips foreign-key constraint validation inside PostgreSQL at commit",
  "getReference() returns an uninitialized proxy holding ID 42 with zero SELECT queries",
  "getReference() automatically caches the Order in the second-level cache permanently"
 ],ans:2,
 exp:`em.getReference() creates a lazy proxy initialized only with the primary key, letting Hibernate write order_id = 42 in the INSERT statement without executing an unnecessary SELECT on orders.`},

{id:'hibernate-q-20',short:`SQL verification`,q:`Why is asserting Hibernate Statistics (or datasource-proxy query counts) in tests superior to setting spring.jpa.show-sql=true?`,
 opts:[
  "spring.jpa.show-sql=true cannot print SELECT statements generated by JPQL queries",
  "Hibernate Statistics automatically rewrites N+1 loops into JOIN FETCH at runtime",
  "show-sql=true disables PostgreSQL prepared statements and breaks @Version checks",
  "show-sql hides binds and batching; test count assertions fail CI"
 ],ans:3,
 exp:`show-sql bypasses logging, hides bind parameters and JDBC batch grouping, and relies on human eyes; programmatic query-count assertions fail CI automatically on any N+1 or batching regression.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'hibernate-d-01',title:`500 Internal Server Error during JSON serialization after disabling OSIV`,
 symptom:`After setting spring.jpa.open-in-view=false, GET /api/orders/42 fails with:
com.fasterxml.jackson.databind.JsonMappingException: failed to lazily initialize a collection of role:
  com.acme.Order.lines: could not initialize proxy - no Session (through reference chain: Order["lines"])`,
 file:`OrderController.java`,lang:`java`,code:`@GetMapping("/api/orders/{id}")
public Order getOrder(@PathVariable Long id) {
    return orderService.findById(id);  // look here: returns @Entity with uninitialized LAZY lines
}`,
 opts:[
  "Controller returned an entity whose lazy lines were read by Jackson after TX close",
  "Jackson cannot serialize Java List fields unless they are annotated with @JsonProperty",
  "PostgreSQL closed the connection early because connection-timeout was set too low",
  "Setting open-in-view=false disables @Transactional proxies on Spring @Service classes"
 ],ans:0,
 exp:`With OSIV disabled, the Persistence Context closes when the service method exits. Fetch needed associations inside @Transactional (via JOIN FETCH or @EntityGraph) and return a DTO.`},

{id:'hibernate-d-02',title:`Paginated order search caused OutOfMemoryError under load`,
 symptom:`WARN o.h.q.sqm.internal.QuerySqmImpl : HHH90003004: firstResult/maxResults specified with collection fetch.
In memory pagination was about to be applied. Performing this in memory can lead to memory issues.
Heap spiked by 1.4 GB during a single GET /api/orders?page=0&size=20 request.`,
 file:`OrderRepository.java`,lang:`java`,code:`@Query("SELECT o FROM Order o LEFT JOIN FETCH o.lines WHERE o.status = :st")
Page<Order> findPaged(@Param("st") OrderStatus st, Pageable page); // look here: collection fetch + Pageable`,
 opts:[
  "The page size of 20 exceeded PostgreSQL's maximum OFFSET limit for indexed queries",
  "Collection JOIN FETCH + Pageable dropped SQL LIMIT and paged in JVM heap",
  "LEFT JOIN FETCH automatically loads the entire PostgreSQL database across all tables",
  "Spring Data Page<Order> caches every previous page inside a static JVM HashMap"
 ],ans:1,
 exp:`SQL LIMIT would truncate joined OrderLine rows instead of Order parents, so Hibernate fetches the entire table into memory and slices it there. Fix with two-step pagination: page IDs first, then JOIN FETCH WHERE o.id IN (:ids).`},

{id:'hibernate-d-03',title:`Bulk import sends 5,000 separate INSERTs despite batch_size=50`,
 symptom:`application.yaml has hibernate.jdbc.batch_size=50 and order_inserts=true.
datasource-proxy metrics for importing 5,000 PriceUpdate rows:
  batchCount=0, singleExecuteCount=5000, elapsed=11,840 ms`,
 file:`PriceUpdate.java`,lang:`java`,code:`@Entity
public class PriceUpdate {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY) // look here: ID strategy vs JDBC batching
    private Long id;
    private BigDecimal amount;
}`,
 opts:[
  "PostgreSQL JDBC drivers do not support batched INSERT statements on BigDecimal columns",
  "order_inserts=true disables batching whenever only a single entity type is inserted",
  "GenerationType.IDENTITY forces immediate INSERTs for keys, silently disabling batching",
  "batch_size=50 only applies to UPDATE statements unless batch_inserts=true is also configured"
 ],ans:2,
 exp:`Hibernate requires each entity's primary key immediately on persist() to register it in the Persistence Context. IDENTITY forces an immediate INSERT; switch to GenerationType.SEQUENCE with allocationSize=50.`},

{id:'hibernate-d-04',title:`Startup or query crash when fetching order lines and payments together`,
 symptom:`org.hibernate.loader.MultipleBagFetchException: cannot simultaneously fetch multiple bags:
  [com.acme.Order.lines, com.acme.Order.payments]
Caused by: org.springframework.dao.InvalidDataAccessApiUsageException`,
 file:`OrderRepository.java`,lang:`java`,code:`@Query("""
    SELECT o FROM Order o
    LEFT JOIN FETCH o.lines
    LEFT JOIN FETCH o.payments       // look here: two List (bag) collections in one JOIN FETCH
    WHERE o.id = :id""")
Optional<Order> findFullOrder(@Param("id") Long id);`,
 opts:[
  "JPQL syntax only allows a single LEFT JOIN clause per repository method in Hibernate 6",
  "payments is missing @OrderColumn, which is required whenever an entity has two collections",
  "PostgreSQL refuses to join three tables when both child tables share an order_id column",
  "Joining two List (bag) collections creates an ambiguous Cartesian product in Hibernate"
 ],ans:3,
 exp:`Fetching two List (bag) collections in one SQL query causes an N x M Cartesian explosion that Hibernate cannot reliably deduplicate. Execute two sequential queries in the same @Transactional method so L1 cache merges them.`},

{id:'hibernate-d-05',title:`New OrderLines fail with NOT NULL violation on order_id`,
 symptom:`org.postgresql.util.PSQLException: ERROR: null value in column "order_id"
  of relation "order_lines" violates not-null constraint
  Detail: Failing row contains (104, null, 2, SKU-99).`,
 file:`CheckoutService.java`,lang:`java`,code:`Order order = new Order();
OrderLine line = new OrderLine("SKU-99", 2);
order.getLines().add(line);   // look here: inverse mappedBy collection updated, owning side still null
orderRepository.save(order);`,
 opts:[
  "Only the inverse mappedBy list was updated; the owning line.order field stayed null",
  "CascadeType.ALL only cascades UPDATE statements and ignores new transient OrderLine rows",
  "Hibernate cannot assign foreign keys when Order uses GenerationType.SEQUENCE for its ID",
  "orderRepository.save() must be called on OrderLine before adding it to Order.getLines()"
 ],ans:0,
 exp:`Hibernate reads foreign-key values exclusively from the owning side (OrderLine.order). Always use an order.addLine(line) helper that sets both lines.add(line) and line.setOrder(this).`},

{id:'hibernate-d-06',title:`Status update after merge() silently vanishes on commit`,
 symptom:`PATCH /api/orders/42/approve returns 200 OK with {"status":"APPROVED"}.
Immediate follow-up GET /api/orders/42 returns {"status":"PENDING"} from PostgreSQL.
SQL log shows only SELECT orders ... and zero UPDATE statements.`,
 file:`ApprovalService.java`,lang:`java`,code:`@Transactional
public Order approve(Order detachedOrder) {
    em.merge(detachedOrder);                  // look here: return value discarded
    detachedOrder.setStatus(Status.APPROVED);
    return detachedOrder;
}`,
 opts:[
  "em.merge() runs inside a read-only sub-transaction that suppresses all UPDATE statements",
  "merge() returned a managed copy; setStatus() edited the detached one",
  "Status is an enum mapped with @Enumerated(STRING), which dirty checking skips by default",
  "Returning an entity from a @Transactional method rolls back pending dirty checks"
 ],ans:1,
 exp:`em.merge() never reattaches its argument; it copies state into a managed instance and returns it. Capture Order managed = em.merge(detachedOrder) and mutate managed.`},

{id:'hibernate-d-07',title:`Entity disappears from HashSet right after em.persist() and flush()`,
 symptom:`OrderLine line = new OrderLine("SKU-7", 1);
Set<OrderLine> set = new HashSet<>();
set.add(line); em.persist(line); em.flush();
assertTrue(set.contains(line));  --> AssertionFailedError: expected: <true> but was: <false>`,
 file:`OrderLine.java`,lang:`java`,code:`@Override
public int hashCode() {
    return Objects.hashCode(this.id); // look here: id is null before persist, non-null after!
}`,
 opts:[
  "em.flush() wraps the local HashSet in a PersistentSet that rejects transient references",
  "Objects.hashCode() is incompatible with Long primary keys generated by PostgreSQL sequences",
  "hashCode() changed once the DB assigned id, so HashSet looked in the wrong bucket",
  "Hibernate overrides equals() on managed entities to always return false after flush()"
 ],ans:2,
 exp:`Adding a transient entity hashed id=null (bucket 0). Once persist() assigned an ID, hashCode() changed so HashSet.contains() hashed to a different bucket. Use an immutable @NaturalId or a constant class-based hashCode().`},

{id:'hibernate-d-08',title:`HikariCP pool exhaustion during external payment API slowdown`,
 symptom:`java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available,
  request timed out after 30000ms (active=20/20, idle=0, threadsAwaitingConnection=47).
PostgreSQL metrics show CPU at 6% and all 20 connections 'idle in transaction' or idle.`,
 file:`application.yaml`,lang:`yaml`,code:`spring:
  jpa:
    open-in-view: true   # look here: Session stays open across controller + slow HTTP calls
  datasource:
    hikari:
      maximum-pool-size: 20`,
 opts:[
  "HikariCP defaults to closing connections after 30 seconds even when PostgreSQL is healthy",
  "PostgreSQL limits each JVM process to 20 queries per minute unless pgBouncer is installed",
  "Spring Boot's REST controller threads deadlock whenever maximum-pool-size is below 50",
  "OSIV keeps Sessions and JDBC connections pinned during slow external calls and HTTP I/O"
 ],ans:3,
 exp:`With open-in-view=true (or long transactions wrapping remote HTTP calls), JDBC connections sit idle-but-checked-out for the entire slow downstream call. Disable OSIV and keep @Transactional strictly around database work.`},

{id:'hibernate-d-09',title:`Deleting one OrderLine wipes out the parent Order and sibling lines`,
 symptom:`DELETE /api/order-lines/88 succeeded with 204 No Content.
SQL log shows:
  delete from order_lines where id=88
  delete from order_lines where id=89
  delete from orders where id=42`,
 file:`OrderLine.java`,lang:`java`,code:`@ManyToOne(fetch = FetchType.LAZY, cascade = CascadeType.ALL) // look here: ALL on child -> parent!
@JoinColumn(name = "order_id", nullable = false)
private Order order;`,
 opts:[
  "CascadeType.ALL on @ManyToOne cascaded DELETE from the child line up to its parent Order",
  "PostgreSQL foreign keys always cascade deletes upward from child rows to parent rows",
  "orphanRemoval=true on Order.lines deletes the Order whenever any single line is removed",
  "FetchType.LAZY on @ManyToOne forces Hibernate to delete the proxy before deleting the child"
 ],ans:0,
 exp:`CascadeType.ALL includes CascadeType.REMOVE. Putting it on @ManyToOne propagates em.remove(line) upward to Order, which in turn cascades deletion to all sibling OrderLines. Never put REMOVE/ALL on @ManyToOne.`},

{id:'hibernate-d-10',title:`Nightly 100k-row migration job crashes with OutOfMemoryError`,
 symptom:`java.lang.OutOfMemoryError: Java heap space at row 68,400 of 100,000.
Heap dump shows 68,400 Order instances + 68,400 Object[] loadedState arrays
  retained by org.hibernate.engine.internal.StatefulPersistenceContext.`,
 file:`MigrationJob.java`,lang:`java`,code:`@Transactional
public void migrateAll(List<ImportDto> rows) {
    for (ImportDto r : rows) {
        em.persist(toEntity(r));   // look here: 100k managed entities accumulate with no clear()
    }
}`,
 opts:[
  "PostgreSQL buffers all 100,000 uncommitted rows inside the JVM's young generation heap",
  "Persisted entities stay pinned in the L1 cache without flush() and clear()",
  "em.persist() leaks memory whenever the method is annotated with Spring's @Transactional",
  "ImportDto records cannot be garbage-collected until the JDBC ResultSet cursor is closed"
 ],ans:1,
 exp:`Every managed entity and its dirty-checking snapshot remain strongly referenced by the Persistence Context until the transaction finishes. Call em.flush() and em.clear() every batch (e.g., 50 rows), or use a StatelessSession.`}
];
