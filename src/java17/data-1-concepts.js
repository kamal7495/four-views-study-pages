/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'generics',short:'Generics',title:`Generics and type erasure (Java 5)`,
 body:[
  `Generics let a class or method work over types while the compiler checks them: [[List<String>]]. At run time the type arguments are erased: a [[List<String>]] and a [[List<Integer>]] are both just [[List]], and the compiler inserts casts where values come out. Erasure kept old bytecode compatible, and it explains the limits: no [[new T()]], no [[instanceof List<String>]], no arrays of generic type.`,
  `Wildcards express variance. [[? extends T]] is a producer you read from; [[? super T]] is a consumer you write to: PECS, "producer extends, consumer super". Where the compiler needs a bridge between an erased signature and an overriding method, it generates a bridge method. The danger is heap pollution: an unchecked cast puts a value of the wrong type in a typed collection and the error surfaces later, far from its cause. In the lab, a [[List<Integer>]] cast to [[List<String>]] printed its size happily, then threw [[ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String]] at the first [[get]]. Generic varargs can pollute too; [[@SafeVarargs]] (Java 7) asserts that a method does not.`],
 analogy:`Erasure is a sticky label that comes off in the post: the compiler checked the parcel at the sender's end, but the courier only sees an unlabelled box.`,
 codes:[
  {file:'Instead of: raw types and unchecked casts',lang:'java',code:`List raw = new ArrayList();
raw.add(42);
List<String> names = raw;          // unchecked warning, no error now
String s = names.get(0);           // ClassCastException here, far from the cause`},
  {file:'Try: PECS and a typed API',lang:'java',code:`static <T> void copy(List<? super T> dst, List<? extends T> src) {   // reads from src, writes to dst
    for (T t : src) dst.add(t);
}
@SafeVarargs static <T> List<T> listOf(T... items) { return List.of(items); }   // does not store or expose the array`}],
 say:`Generics are compile-time only, so I never silence an unchecked warning without a proof, and I use PECS: extends to read, super to write.`},

{id:'enums',short:'Enums & reflection',title:`Enums, annotations and reflection (Java 5 to 7)`,
 body:[
  `An [[enum]] is a class with a fixed set of instances. It gives type safety, [[switch]] support and can hold fields and abstract methods. A single-element enum is the safest singleton: the JVM guarantees one instance, even under serialization and reflection. [[EnumSet]] stores a set of enum values as a bit vector in one or two [[long]]s, and [[EnumMap]] stores values in an array indexed by ordinal, so both are far smaller and faster than [[HashSet]] and [[HashMap]] for enum keys.`,
  `Annotations attach metadata that tools read at compile time (annotation processors) or run time (reflection). Reflection inspects and invokes members by name at run time, which frameworks rely on, but it costs: access checks, no inlining and boxing of arguments. [[MethodHandle]] (Java 7) is a typed, faster-to-invoke alternative that the JIT can inline when the handle is constant. Since Java 16, strong encapsulation denies reflective access to JDK internals by default: in the lab, [[setAccessible(true)]] on [[String.value]] threw [[InaccessibleObjectException: ... module java.base does not "opens java.lang" to unnamed module]], and [[--add-opens java.base/java.lang=ALL-UNNAMED]] made it work.`],
 analogy:`An enum is a set of labelled buttons on a panel, with no way to add one. EnumSet is a row of switches, one per button.`,
 codes:[
  {file:'Instead of: integer constants and a HashSet of them',lang:'java',code:`static final int MON = 0, TUE = 1;
Set<Integer> days = new HashSet<>();         // boxing, no type safety`},
  {file:'Try: enum, EnumSet and an enum singleton',lang:'java',code:`enum Day { MON, TUE, WED, THU, FRI, SAT, SUN }
Set<Day> weekdays = EnumSet.range(Day.MON, Day.FRI);       // a bit vector
Map<Day, Integer> hours = new EnumMap<>(Day.class);          // an array by ordinal

enum Clock { INSTANCE; long now() { return System.nanoTime(); } }   // a safe singleton`}],
 say:`Enums for closed sets and EnumSet or EnumMap for collections of them; reflection works but is slower, and on 17 it cannot reach into JDK internals without --add-opens.`},

{id:'jmm',short:'Memory model',title:`The Java Memory Model and concurrency primitives (JSR-133)`,
 body:[
  `Without synchronisation, a thread may not see another thread's writes, and the compiler and CPU may reorder operations. The Java Memory Model (JSR-133, Java 5) defines when a write is guaranteed visible through happens-before edges: unlocking a monitor happens-before a later lock of it; a write to a [[volatile]] field happens-before a later read of that field; [[Thread.start()]] and [[join()]] order the code before and after; and a constructor's writes to [[final]] fields are safely published even through a data race.`,
  `The lab's visibility bug: a worker looping on a plain [[boolean stop]] was still running 3 seconds after the main thread set [[stop = true]], because the JIT hoisted the read out of the loop. Declaring the field [[volatile]] fixes it. [[volatile]] gives visibility and ordering but not atomicity: [[count++]] on a volatile is still a race. [[synchronized]] gives mutual exclusion plus visibility; HotSpot uses a thin lightweight lock and inflates to a full monitor under contention (biased locking was disabled by default in Java 15 and removed in 18).`],
 analogy:`Each thread works from its own notebook copy; a happens-before edge is the moment two people agree to compare notebooks. Without it, nothing says they ever will.`,
 codes:[
  {file:'Instead of: a plain flag',lang:'java',code:`static boolean stop;
new Thread(() -> { while (!stop) { work(); } }).start();
stop = true;                       // the worker may never see this`},
  {file:'Try: volatile for the flag, an atomic for the count',lang:'java',code:`static volatile boolean stop;      // visibility and ordering
static final AtomicLong count = new AtomicLong();    // atomic read-modify-write
...
count.incrementAndGet();           // a plain volatile long ++ is still a race`}],
 say:`Without a happens-before edge there is no visibility guarantee: volatile for flags, atomics or locks for read-modify-write, and final fields for safe publication.`},

{id:'concurrent',short:'java.util.concurrent',title:`The java.util.concurrent toolkit`,
 body:[
  `Use executors, not raw threads. [[ThreadPoolExecutor]] takes a core size, a maximum, a work queue and a rejection policy; it grows to the core size, then queues, and only creates threads up to the maximum when the queue is full. [[Future]] represents a result; [[ReentrantLock]] and [[ReadWriteLock]] give explicit locking with try, timeout and fairness; [[Atomic*]] classes use compare-and-swap (CAS); [[CountDownLatch]], [[CyclicBarrier]] and [[Semaphore]] coordinate threads.`,
  `[[ConcurrentHashMap]] changed between versions. In Java 7 it was split into segments, each with its own lock (16 by default). From Java 8 it locks per bin: an empty bin is filled with a CAS, and a non-empty bin is updated while holding [[synchronized]] on its first node, with long chains converted to trees; size is kept in striped counters. [[merge]], [[compute]] and [[putIfAbsent]] are atomic per key. The lab's ledger relied on [[merge]]; the pool experiment showed that for tasks of 2 ms CPU and 20 ms wait on 10 cores, throughput rose from about 350 tasks a second at 10 threads to about 3,600 at 110 (cores x (1 + wait / CPU)).`],
 analogy:`A thread pool is a restaurant kitchen with a fixed number of cooks and an order rail: more orders wait on the rail, and only when the rail is full does the manager call in extra cooks.`,
 codes:[
  {file:'Instead of: a thread per task, and get-then-put',lang:'java',code:`for (Event e : events) new Thread(() -> process(e)).start();     // unbounded threads
Long cur = balances.get(acc); balances.put(acc, (cur == null ? 0 : cur) + x);   // lost updates`},
  {file:'Try: a bounded pool with a policy, and an atomic merge',lang:'java',code:`var pool = new ThreadPoolExecutor(4, 8, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(200),
        new ThreadPoolExecutor.CallerRunsPolicy());       // back-pressure when saturated
pool.execute(() -> process(e));
balances.merge(acc, x, Long::sum);                        // atomic per key`}],
 say:`I use a bounded executor with an explicit rejection policy, size it from the CPU-to-wait ratio, and update shared state with atomic operations like merge.`},

{id:'nio',short:'NIO.2 & resources',title:`Exceptions, try-with-resources and NIO.2 (Java 7)`,
 body:[
  `[[try-with-resources]] closes every [[AutoCloseable]] declared in the header in reverse order, even when the body throws. If the body and a [[close()]] both throw, the body's exception is the primary one and the close exceptions are attached as suppressed exceptions ([[getSuppressed()]]), instead of masking it as the old [[finally]] block did. Multi-catch ([[catch (A | B e)]]) and precise rethrow also arrived in Java 7.`,
  `NIO.2 added [[Path]] and [[Files]] ([[Files.readAllLines]], [[walk]], [[copy]], atomic move), file attributes and a watch service. Channels move data with [[ByteBuffer]]s: heap buffers live in the Java heap; direct buffers live outside it, which avoids a copy for I/O but is allocated and freed more slowly and is limited by [[-XX:MaxDirectMemorySize]]. In the lab, allocating 16 MB direct buffers under a 64 MB limit threw [[OutOfMemoryError: Cannot reserve 16777216 bytes of direct buffer memory (allocated: 67108864, limit: 67108864)]] after 4 buffers while the heap was almost empty. Selectors let one thread watch many non-blocking channels.`],
 analogy:`try-with-resources is a hotel that guarantees every room is locked on checkout, whatever happened during the stay, and reports every problem it found.`,
 codes:[
  {file:'Instead of: finally that can hide the real error',lang:'java',code:`BufferedReader r = null;
try { r = Files.newBufferedReader(p); return r.readLine(); }
finally { if (r != null) r.close(); }          // an exception here replaces the original one`},
  {file:'Try: try-with-resources and Files',lang:'java',code:`try (var r = Files.newBufferedReader(Path.of("ledger.csv"))) {
    return r.readLine();
}   // close() runs; a failure in it is added with e.addSuppressed(...)

var buf = ByteBuffer.allocateDirect(1 << 20);      // outside the heap: limited by MaxDirectMemorySize`}],
 say:`try-with-resources closes in reverse order and keeps the primary exception; for direct buffers I watch the separate off-heap limit.`},

{id:'lambdas',short:'Lambdas',title:`Lambdas, method references and invokedynamic (Java 8)`,
 body:[
  `A lambda is a short implementation of a functional interface (one abstract method): [[Function]], [[Predicate]], [[Supplier]], [[Consumer]], [[Runnable]] and the rest of [[java.util.function]]. A method reference ([[String::length]], [[this::validate]]) names an existing method. A lambda may capture local variables only if they are effectively final, because the captured value is copied; it can capture [[this]] and fields.`,
  `Lambdas are not anonymous inner classes. The compiler emits a private synthetic method for the body and an [[invokedynamic]] call site; the first time it runs, the JVM calls [[LambdaMetafactory]] to spin a small class at run time and links it. That avoids a class file per lambda, lets the JVM change the strategy later, and makes a non-capturing lambda a shared singleton. A capturing lambda allocates an instance each time it is evaluated.`],
 analogy:`An anonymous class is a hand-written note per request; a lambda is a stamp the clerk makes the first time it is needed and reuses afterwards.`,
 codes:[
  {file:'Instead of: an anonymous class for one method',lang:'java',code:`Collections.sort(accounts, new Comparator<Account>() {
    @Override public int compare(Account a, Account b) { return Long.compare(a.balance(), b.balance()); }
});`},
  {file:'Try: a lambda or a comparator factory',lang:'java',code:`accounts.sort(Comparator.comparingLong(Account::balance));
Predicate<Account> overdrawn = a -> a.balance() < 0;
int limit = 100;                       // effectively final: may be captured
Runnable r = () -> audit(limit);`}],
 say:`A lambda implements a functional interface through invokedynamic, captured locals must be effectively final, and method references are the tidiest form.`},

{id:'streams',short:'Streams',title:`Streams and collectors (Java 8)`,
 body:[
  `A stream is a lazy pipeline over a source: intermediate operations ([[filter]], [[map]], [[sorted]]) build it and nothing runs until a terminal operation ([[collect]], [[forEach]], [[findFirst]], [[reduce]]) pulls elements through. Short-circuiting operations ([[findFirst]], [[limit]], [[anyMatch]]) stop early. Elements travel through the whole pipeline one at a time, not stage by stage. A [[Spliterator]] splits the source for parallel execution; [[Collector]]s ([[toList]], [[groupingBy]], [[joining]], or your own) fold results.`,
  `[[parallelStream()]] runs on the shared [[ForkJoinPool.commonPool()]], whose size is about the number of cores minus one. It suits CPU-bound work over large, cheaply split data. It is wrong for blocking I/O: in the lab, with a common pool of 3, an unrelated 1 ms task submitted behind blocked tasks took 1.5 s. Collector pitfalls: [[Collectors.toMap]] throws [[IllegalStateException: Duplicate key a (attempted merging values apple and avocado)]] on a repeated key, and [[NullPointerException]] on a null value; give it a merge function.`],
 analogy:`A stream is an assembly line that starts moving only when someone at the end asks for a finished product.`,
 codes:[
  {file:'Instead of: parallelStream with blocking calls',lang:'java',code:`accounts.parallelStream().map(a -> remoteRate(a)).toList();   // blocks common-pool threads
words.stream().collect(Collectors.toMap(w -> w.substring(0, 1), w -> w));   // duplicate key fails`},
  {file:'Try: a dedicated executor, and a merge function',lang:'java',code:`List<CompletableFuture<Rate>> fs = accounts.stream().map(a -> supplyAsync(() -> remoteRate(a), ioPool)).toList();
Map<String, String> byInitial = words.stream().collect(Collectors.toMap(
        w -> w.substring(0, 1), w -> w, (a, b) -> a + "," + b));      // merge duplicates on purpose`}],
 say:`Streams are lazy and pull-based; I use parallel streams only for CPU-bound work, never for blocking I/O, and I give toMap a merge function.`},

{id:'optional',short:'Optional & futures',title:`Optional and CompletableFuture (Java 8)`,
 body:[
  `[[Optional<T>]] makes "maybe absent" explicit in a return type. Use it as a return value, and compose it with [[map]], [[flatMap]], [[filter]], [[orElse]], [[orElseGet]] and [[orElseThrow]]. Avoid [[get()]] without a check, avoid Optional fields and parameters, and never wrap a collection in one (return an empty collection). The lab's validator returned [[Optional<Rejected>]]: empty meant valid.`,
  `[[CompletableFuture]] composes asynchronous steps. [[thenApply]] transforms a result, [[thenCompose]] chains a step that itself returns a future (flattening it), [[thenCombine]] joins two, [[allOf]] waits for many, [[exceptionally]] and [[handle]] recover, and [[orTimeout]] (Java 9) bounds the wait. The [[...Async]] variants run the stage on an executor; without one they use the common pool, so pass your own for blocking or slow stages. In the lab pipeline, an HTTP rate lookup that exceeded its 250 ms timeout fell back to a default rate through [[exceptionally]], and a rejected hand-off inside a stage failed the future instead of throwing at the caller.`],
 analogy:`Optional is a box that may be empty and says so on the label; CompletableFuture is an order ticket you can attach next steps to before the food arrives.`,
 codes:[
  {file:'Instead of: null checks and nested futures',lang:'java',code:`Rejected r = validator.check(e);        // null means valid?
if (r != null) { ... }
CompletableFuture<CompletableFuture<Rate>> nested = start.thenApply(x -> lookup(x));   // a future of a future`},
  {file:'Try: Optional and thenCompose',lang:'java',code:`Optional<Rejected> bad = validator.check(e);
bad.ifPresentOrElse(this::reject, () -> accept(e));

CompletableFuture<Rate> rate = start.thenCompose(x -> lookup(x))       // flattened
        .orTimeout(250, TimeUnit.MILLISECONDS)
        .exceptionally(ex -> DEFAULT_RATE);`}],
 say:`Optional as a return type, thenCompose for chained futures, my own executor on blocking stages, and a timeout and fallback on every remote call.`},

{id:'time',short:'java.time',title:`java.time (JSR-310, Java 8)`,
 body:[
  `The old [[Date]] and [[Calendar]] are mutable, confusingly indexed and, for [[SimpleDateFormat]], not thread-safe. [[java.time]] is immutable and clear: [[Instant]] (a point on the timeline), [[LocalDate]] and [[LocalDateTime]] (no zone), [[ZonedDateTime]] and [[OffsetDateTime]], [[Duration]] (time-based amount) and [[Period]] (date-based amount). [[DateTimeFormatter]] is immutable and thread-safe.`,
  `In the lab, eight threads parsing with one shared [[SimpleDateFormat]] produced 29,227 exceptions and 60,644 wrong dates out of 160,000 parses; the same work with a [[DateTimeFormatter]] produced none. For tests, inject a [[Clock]]: use [[clock.instant()]] instead of [[Instant.now()]], and a fixed clock makes results independent of when the test runs, as the lab's validator test showed.`],
 analogy:`Date objects are whiteboards anyone can scribble on; java.time values are printed receipts.`,
 codes:[
  {file:'Instead of: a shared SimpleDateFormat and now() everywhere',lang:'java',code:`static final SimpleDateFormat FMT = new SimpleDateFormat("yyyy-MM-dd");    // corrupts under threads
boolean future = e.at().isAfter(Instant.now());          // untestable`},
  {file:'Try: DateTimeFormatter and an injected Clock',lang:'java',code:`static final DateTimeFormatter F = DateTimeFormatter.ISO_LOCAL_DATE;   // immutable, thread-safe
LocalDate d = LocalDate.parse("2026-11-20", F);

final class Validator { private final Clock clock; ...
    boolean future(Instant at) { return at.isAfter(clock.instant().plus(MAX_SKEW)); } }
var v = new Validator(Clock.fixed(Instant.parse("2026-11-20T09:00:00Z"), ZoneOffset.UTC));`}],
 say:`I use java.time everywhere, DateTimeFormatter instead of SimpleDateFormat, and inject a Clock so time-dependent code is testable.`},

{id:'jpms',short:'Modules',title:`The Java Platform Module System (Java 9)`,
 body:[
  `A module has a [[module-info.java]] that declares what it [[requires]] and what it [[exports]]. Only exported packages are accessible to other modules, even their public classes: that is strong encapsulation. [[opens]] allows deep reflection into a package at run time (needed by serialization and injection frameworks). In the lab, a second module that imported [[ledger.service.Processor]] failed to compile: [[package ledger.service is not visible (package ledger.service is declared in module ledger.app, which does not export it)]].`,
  `The JDK itself is modular, which enables [[jlink]]: build a custom runtime image with only the modules you need. The lab's application image held four modules ([[java.base]], [[java.net.http]], [[jdk.httpserver]], [[ledger.app]]) and was 28 MB, against 309 MB for the full JDK on the same machine. Java 16 made strong encapsulation of JDK internals the default and Java 17 removed the [[--illegal-access]] flag, so reflective access to internals now needs [[--add-opens]]. [[sun.misc.Unsafe]] lives in [[jdk.unsupported]] and still works, but it is internal and discouraged. JDK 17 also made the encapsulation strong (JEP 403): the --illegal-access option is gone, and in the lab making the private String.value field accessible by reflection threw InaccessibleObjectException; libraries that reach into JDK internals need an explicit --add-opens or an update.`],
 analogy:`A building where each firm has a front desk: only the doors listed in the lobby directory open to visitors, however public the rooms behind them look.`,
 codes:[
  {file:'Instead of: classpath with everything visible',lang:'java',code:`// any class on the classpath can call any public class in any package
import ledger.service.Processor;     // an internal class, now part of the de facto API`},
  {file:'Try: module-info with a narrow API, and a jlink image',lang:'java',code:`module ledger.app {
    requires java.net.http;
    requires jdk.httpserver;
    exports ledger.domain;          // the only public API
}
// jlink --module-path out/mods --add-modules ledger.app --output out/runtime --strip-debug --compress=2`}],
 say:`Modules make the public API explicit and hide the rest; jlink then ships only the modules the app needs, and reflection into internals requires opens.`},

{id:'factories',short:'var, factories, HTTP',title:`Collection factories, var and the HTTP client (Java 9 to 11)`,
 body:[
  `[[List.of]], [[Set.of]] and [[Map.of]] (Java 9) create compact immutable collections. They reject nulls: in the lab, [[List.of("a", null)]] threw [[NullPointerException]], and [[Map.of(...).get(null)]] threw one too, because the lookup itself does not accept null. [[Set.of]] and [[Map.of]] also reject duplicates. They are not the same as [[Collections.unmodifiableList]], which is a read-only view of a list others may still change; and [[Arrays.asList]] is fixed-size but writable ([[add]] throws [[UnsupportedOperationException]]).`,
  `[[var]] (Java 10) infers a local variable's type from its initializer; it is still statically typed, applies to locals only, and cannot be used with [[null]] or without an initializer. Java 11 added [[String]] helpers ([[isBlank]], [[strip]], [[lines]], [[repeat]]) and the standard [[java.net.http.HttpClient]]: HTTP/2 with fallback to 1.1, synchronous [[send]] and asynchronous [[sendAsync]] returning a [[CompletableFuture]], with connect and request timeouts. Java 17 added RandomGenerator (JEP 356), one interface for all random number generators with named algorithms: in the lab RandomGenerator.of("L64X128MixRandom") returned that generator, and java.util.Random itself implements the interface (checked on JDK 17.0.21.1).`],
 analogy:`List.of is a sealed jar: nothing goes in or out, and you may not put nothing (null) in it. A view is a window onto someone else's jar.`,
 codes:[
  {file:'Instead of: mutable setup code and a blocking third-party client',lang:'java',code:`List<String> cur = new ArrayList<>();
cur.add("EUR"); cur.add("USD");
cur = Collections.unmodifiableList(cur);             // a view: the original list can still change
// separate dependency, thread per request`},
  {file:'Try: factories, var and HttpClient',lang:'java',code:`var currencies = List.of("EUR", "USD", "GBP");       // immutable, no nulls
var client = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(300)).build();
var req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMillis(250)).GET().build();
CompletableFuture<String> body = client.sendAsync(req, HttpResponse.BodyHandlers.ofString()).thenApply(HttpResponse::body);`}],
 say:`Factories give real immutability but reject nulls, var keeps static typing, and the built-in HttpClient is async with timeouts.`},

{id:'switch',short:'Switch & patterns',title:`Switch expressions, text blocks and pattern matching for instanceof (Java 14 to 16)`,
 body:[
  `A switch expression (Java 14) produces a value, uses [[->]] arms with no fall-through, allows several labels per arm ([[case 1, 2, 3 ->]]), and must be exhaustive: the compiler rejects a missing case for an enum, and [[yield]] returns a value from a block arm. A text block (Java 15) is a multi-line string in triple quotes; the compiler strips the incidental indentation (the indent of the closing delimiter or the least-indented line) and normalises line endings.`,
  `Pattern matching for [[instanceof]] (Java 16) tests and binds in one step: [[if (o instanceof Deposit d && d.cents() > 0)]]. The binding is flow-scoped: it is in scope only where the compiler can prove the test succeeded (for example after [[if (!(o instanceof String s)) return;]]). Pattern matching in [[switch]] is not available in Java 17 (it was a preview), so a switch over a sealed type still needs [[instanceof]] chains or the visitor pattern. On JDK 17 itself, pattern matching for switch is only a preview feature (JEP 406): in the lab, a switch over Object with the case Integer i && i > 40 guard failed to compile with 'patterns in switch statements are a preview feature and are disabled by default', and ran (printing 'big 42') only with --enable-preview. Later releases finalised the feature and changed the guard to the when keyword, so code written for 17 preview needs updating.`],
 analogy:`An old switch is a row of doors with no walls between them, so you walk through to the next one; the new arrow form is a row of closed rooms.`,
 codes:[
  {file:'Instead of: a statement switch with fall-through and casts',lang:'java',code:`String label;
switch (type) { case DEPOSIT: label = "in"; break; case WITHDRAWAL: label = "out"; break; default: label = "?"; }
if (o instanceof Deposit) { Deposit d = (Deposit) o; use(d); }`},
  {file:'Try: expression, text block and instanceof pattern',lang:'java',code:`String label = switch (type) { case DEPOSIT -> "in"; case WITHDRAWAL -> "out"; case TRANSFER -> "move"; };   // exhaustive over the enum
String sql = """
        SELECT account, SUM(cents)
        FROM entries
        GROUP BY account""";
if (o instanceof Deposit d && d.cents() > 0) use(d);`}],
 say:`Switch expressions are exhaustive and return values, text blocks strip incidental indentation, and instanceof patterns bind in flow scope.`},

{id:'records',short:'Records & sealed',title:`Records and sealed classes (Java 16 and 17)`,
 body:[
  `A [[record]] (Java 16) is a transparent, immutable data carrier: the header lists the components, and the compiler generates the constructor, accessors, [[equals]], [[hashCode]] and [[toString]]. A compact constructor validates or normalises arguments without repeating the assignments (the lab's [[Deposit]] rejected a negative amount there). Records can implement interfaces and have static methods, but cannot extend classes or declare extra instance fields. Serialization of records is safe: they are rebuilt through the canonical constructor, so its checks always run.`,
  `A [[sealed]] class or interface (Java 17) names the classes that may extend it with [[permits]]; each subclass must be [[final]], [[sealed]] or [[non-sealed]]. Together, sealed interfaces and records give algebraic data types: a closed set of cases the compiler knows. The lab's [[LedgerEvent]] permits [[Deposit]], [[Withdrawal]], [[Transfer]] and [[Rejected]], and reflection reports [[isSealed()]] and [[getPermittedSubclasses()]]. In Java 17 you still branch with [[instanceof]]; exhaustive pattern switches arrive later.`],
 analogy:`A sealed interface is a guest list: only the named types may come in, so the doorman knows every possible visitor.`,
 codes:[
  {file:'Instead of: a hand-written value class and an open hierarchy',lang:'java',code:`public class Deposit {      // fields, constructor, getters, equals, hashCode, toString ... 40 lines
    private final String account; private final long cents; ...
}
interface LedgerEvent { }    // anyone, anywhere, can implement this`},
  {file:'Try: records in a sealed hierarchy',lang:'java',code:`public sealed interface LedgerEvent permits Deposit, Withdrawal, Transfer, Rejected { String id(); }
public record Deposit(String id, Instant at, String account, long cents, String currency) implements LedgerEvent {
    public Deposit { if (cents <= 0) throw new IllegalArgumentException("deposit must be positive: " + cents); }
}`}],
 say:`Records are immutable data with generated equality and validation in a compact constructor, and sealed hierarchies close the set of cases for the compiler.`},

{id:'jvm',short:'JVM & GC',title:`JVM memory, classloading and garbage collectors (Java 8 to 17)`,
 body:[
  `The heap is divided into a young generation (new objects, collected often and cheaply) and an old generation (survivors). Class metadata lives in Metaspace, which replaced PermGen in Java 8 and grows in native memory until [[-XX:MaxMetaspaceSize]]. A classloader and the classes it defined are freed together, so a leaked loader leaks all its classes: in the lab, retaining about 3,900 loaders that each defined a proxy class exhausted a 24 MB Metaspace with [[OutOfMemoryError: Metaspace]]. The JIT's escape analysis can remove an allocation entirely (scalar replacement) when an object never escapes its method.`,
  `Collectors trade throughput, pause time and footprint. G1 (default since Java 9) works in regions and aims at a pause target. ZGC (production-ready in Java 15) does most work concurrently with sub-millisecond pauses. Shenandoah (production in Java 15 in OpenJDK builds) also compacts concurrently. In the lab, a 4-second allocation churn with [[-Xmx256m]] on JDK 17 had a longest pause of about 4 ms under G1, 11 ms under Serial and 0.03 ms under ZGC (one run each; the numbers vary from run to run), with [[-Xlog:gc*]] showing every cycle; JFR and [[jcmd GC.heap_info]] gave the same story from outside. Pick by the requirement, and measure on your workload.`],
 analogy:`G1 is a housekeeping team that cleans one room at a time on a schedule; ZGC cleans while the guests stay in their rooms and asks only for a quick step aside.`,
 codes:[
  {file:'Instead of: guessing at GC behaviour',lang:'sh',code:`java -Xmx256m -jar app.jar          # no visibility into pauses or heap use`},
  {file:'Try: log, record and inspect',lang:'sh',code:`java -Xmx256m -Xlog:gc*:file=gc.log -XX:StartFlightRecording=filename=run.jfr -jar app.jar
jcmd <pid> GC.heap_info
jcmd <pid> VM.flags
jfr summary run.jfr
java -XX:+UseZGC -Xmx256m -jar app.jar      # compare pauses for the same workload`}],
 say:`I choose the collector from the pause and throughput requirement, always log GC, and treat leaked classloaders and direct buffers as separate memory limits.`}
];
