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
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Model the events with records and a sealed interface`,
 what:`Build a concurrent order and ledger processor in pure Java with no dependencies. The code is compiled with [[--release 17]], so the compiler enforces Java 17 language and API rules. The programs run on a real JDK 17 (Temurin 17.0.21, kept in a git-ignored folder), so the compiler rules and the runtime match; the first line of output says which JDK ran, and the GC and jlink results are from it. The project is in [[src/labs/java17]].`,
 files:[{name:`build`,lang:`sh`,code:`cd src/labs/java17
javac --release 17 -Xlint:all -d out/mods/ledger.app $(find ledger.app -name '*.java')
java --module-path out/mods -m ledger.app/ledger.Main events`},
  {name:`ledger.app/ledger/domain/LedgerEvent.java`,lang:`java`,code:`package ledger.domain;

import java.time.Instant;

/** A closed set of events: the compiler knows every case (sealed, Java 17). */
public sealed interface LedgerEvent permits LedgerEvent.Deposit, LedgerEvent.Withdrawal, LedgerEvent.Transfer, LedgerEvent.Rejected {
    String id();
    Instant at();

    record Deposit(String id, Instant at, String account, long cents, String currency) implements LedgerEvent {
        public Deposit {                                   // compact constructor: validate at construction
            if (cents <= 0) throw new IllegalArgumentException("deposit must be positive: " + cents);
        }
    }
    record Withdrawal(String id, Instant at, String account, long cents, String currency) implements LedgerEvent { }
    record Transfer(String id, Instant at, String from, String to, long cents, String currency) implements LedgerEvent { }
    record Rejected(String id, Instant at, String reason) implements LedgerEvent { }
}`}],
 hood:`The interface is sealed, so the compiler knows the four possible event types and rejects any other implementation. Each event is a record: the compiler generates the constructor, accessors, equals, hashCode and toString, and the compact constructor in [[Deposit]] validates the amount, so an invalid deposit can never exist. [[isRecord()]], [[isSealed()]] and [[getPermittedSubclasses()]] report this at run time. Pattern matching in switch is not part of Java 17, so later steps branch with [[instanceof]].`,
 run:{cmd:`$ java -version
openjdk version "17.0.21.1" 2026-11-17

$ java --module-path out/mods -m ledger.app/ledger.Main events
Deposit[id=e1, at=2026-11-20T09:00:00Z, account=ACC-1, cents=10000, currency=EUR]
Withdrawal[id=e2, at=2026-11-20T09:00:00Z, account=ACC-1, cents=2500, currency=EUR]
Transfer[id=e3, at=2026-11-20T09:00:00Z, from=ACC-1, to=ACC-2, cents=1000, currency=EUR]
Rejected[id=e4, at=2026-11-20T09:00:00Z, reason=example]
compact constructor rejects: deposit must be positive: -5
Deposit is a record: true, LedgerEvent is sealed: true, permitted subclasses: [Deposit, Withdrawal, Transfer, Rejected]`}},

{title:`Validate with Optional and an injected Clock`,
 what:`Validation returns [[Optional<Rejected>]]: empty means the event is valid. The current time comes from a [[Clock]] passed to the constructor, so the tests can fix it.`,
 files:[{name:`ledger.app/ledger/service/Validator.java`,lang:`java`,code:`package ledger.service;

import ledger.domain.LedgerEvent;
import ledger.domain.LedgerEvent.*;

import java.time.Clock;
import java.time.Duration;
import java.util.Optional;

/** Validation returns Optional<Rejected>: empty means valid. The Clock is injected so tests can fix the time. */
public final class Validator {
    private static final Duration MAX_SKEW = Duration.ofMinutes(5);
    private final Clock clock;

    public Validator(Clock clock) { this.clock = clock; }

    public Optional<Rejected> check(LedgerEvent e) {
        if (e.at().isAfter(clock.instant().plus(MAX_SKEW))) return Optional.of(new Rejected(e.id(), e.at(), "timestamp in the future"));
        if (e instanceof Transfer t && t.from().equals(t.to())) return Optional.of(new Rejected(e.id(), e.at(), "transfer to the same account"));
        if (e instanceof Withdrawal w && w.cents() <= 0) return Optional.of(new Rejected(e.id(), e.at(), "non-positive withdrawal"));
        return Optional.empty();
    }
}`}],
 hood:`Because the clock is injected, the result never depends on when the test runs: the lab fixes it at 2026-11-20T09:00:00Z and an event one hour later is always "in the future". Returning an Optional makes the possibility of rejection part of the signature, and keeps a rejection from being an exception, since rejecting bad input is expected, not exceptional.`,
 run:{cmd:`$ java --module-path out/mods -m ledger.app/ledger.Main validate
a -> valid
b -> REJECTED: timestamp in the future
c -> REJECTED: transfer to the same account
the clock is fixed at 2026-11-20T09:00:00Z, so the result never depends on when the test runs`}},

{title:`Process concurrently on a bounded pool with CompletableFuture`,
 what:`Run 2,000 events through a pipeline: validate on a pool thread, look up an FX rate, apply to the ledger on a pool thread. The pool is a [[ThreadPoolExecutor]] with 4 core threads, a maximum of 8 and a queue of 200. Run it twice with different rejection policies: [[CallerRunsPolicy]], which slows the submitter, and [[AbortPolicy]], which throws.`,
 files:[{name:`ledger.app/ledger/service/Processor.java`,lang:`java`,code:`package ledger.service;

import ledger.domain.LedgerEvent;
import ledger.domain.LedgerEvent.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;

/** Processes events on a bounded pool: validate, look up an FX rate over HTTP (with timeout and fallback), apply to the ledger. */
public final class Processor implements AutoCloseable {
    private final ThreadPoolExecutor pool;
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofMillis(300)).build();
    private final Validator validator;
    private final int port;
    public final Map<String, Long> balances = new ConcurrentHashMap<>();         // account -> cents in EUR
    public final AtomicInteger applied = new AtomicInteger(), rejected = new AtomicInteger(), fallbacks = new AtomicInteger();
    public final ConcurrentHashMap<String, String> poolByThread = new ConcurrentHashMap<>();

    public Processor(Clock clock, int port, int core, int max, int queue, java.util.concurrent.RejectedExecutionHandler policy) {
        this.validator = new Validator(clock); this.port = port;
        var counter = new AtomicInteger();
        pool = new ThreadPoolExecutor(core, max, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(queue),
                r -> { var t = new Thread(r, "ledger-" + counter.incrementAndGet()); t.setDaemon(true); return t; },
                policy);                                                        // AbortPolicy rejects loudly; CallerRunsPolicy pushes back on the submitter
    }

    private final ConcurrentHashMap<String, CompletableFuture<Double>> rateCache = new ConcurrentHashMap<>();

    /** One in-flight lookup per currency: concurrent callers share the same future (a tiny request-coalescing cache). */
    private CompletableFuture<Double> rate(String currency) {
        if (currency.equals("EUR")) return CompletableFuture.completedFuture(1.0);
        return rateCache.computeIfAbsent(currency, c -> {
            var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/rate?cur=" + c)).timeout(Duration.ofMillis(250)).GET().build();
            return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                    .thenApply(r -> Double.parseDouble(r.body()))
                    .whenComplete((v, ex) -> { if (ex != null) rateCache.remove(c); })      // do not cache a failure
                    .exceptionally(ex -> { fallbacks.incrementAndGet(); return 1.0; });   // fallback: assume 1.0 and flag for review
        });
    }

    public CompletableFuture<LedgerEvent> process(LedgerEvent e) {
        return CompletableFuture.supplyAsync(() -> validator.check(e), pool)
                .thenCompose(bad -> {
                    if (bad.isPresent()) { rejected.incrementAndGet(); return CompletableFuture.completedFuture((LedgerEvent) bad.get()); }
                    String cur = e instanceof Deposit d ? d.currency() : "EUR";      // instanceof pattern (Java 16)
                    return rate(cur).thenApplyAsync(rate -> { apply(e, rate); applied.incrementAndGet(); return e; }, pool);
                });
    }

    private void apply(LedgerEvent e, double rate) {
        if (e instanceof Deposit d) balances.merge(d.account(), Math.round(d.cents() / rate), Long::sum);
        else if (e instanceof Withdrawal w) balances.merge(w.account(), -w.cents(), Long::sum);
        else if (e instanceof Transfer t) { balances.merge(t.from(), -t.cents(), Long::sum); balances.merge(t.to(), t.cents(), Long::sum); }
    }

    public ThreadPoolExecutor pool() { return pool; }
    @Override public void close() { pool.shutdown(); }
}`}],
 hood:`With CallerRunsPolicy all 2,000 events were accepted: when the pool and queue were full the submitting thread did the work itself, which is back-pressure. With a pool of 2 threads, a queue of 10 and AbortPolicy, most events were refused at submit (1,849 of 2,000 in the recorded run, and 1,800 to 1,900 in repeats) and 25 more failed inside the pipeline because a later stage could not be handed to the full pool. The counts depend on timing: an earlier run on JDK 25 refused only 442. Every stage that may block is given the pool explicitly, so none of them runs on [[ForkJoinPool.commonPool()]].`,
 run:{cmd:`$ java --module-path out/mods -m ledger.app/ledger.Main run
CallerRunsPolicy: pool core=4 max=8 queue=200: submitted 2000, refused by the pool 0, applied 1770, rejected by validation 230, rate lookups that fell back 1, failed inside the pipeline 0
ledger accounts 20, net balance 4172132 cents, finished in 262 ms, largest pool size 8

$ java --module-path out/mods -m ledger.app/ledger.Main saturate
AbortPolicy: pool core=2 max=2 queue=10: submitted 151, refused by the pool 1849, applied 111, rejected by validation 15, rate lookups that fell back 1, failed inside the pipeline 25
ledger accounts 20, net balance 268753 cents, finished in 264 ms, largest pool size 2`}},

{title:`Query rates with HttpClient, a timeout and a fallback`,
 what:`The rate lookup uses the standard [[java.net.http.HttpClient]] against a local server started inside the same program. The SGD endpoint sleeps 800 ms, longer than the request timeout of 250 ms, so the timeout and the fallback get used. Lookups are coalesced per currency.`,
 files:[{name:`ledger.app/ledger/rates/RatesServer.java`,lang:`java`,code:`package ledger.rates;

import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.Executors;

/** A local FX rates endpoint. SGD is deliberately slow, so the client's timeout and fallback have something to do. */
public final class RatesServer implements AutoCloseable {
    private static final Map<String, String> RATES = Map.of("EUR", "1.0000", "USD", "1.0850", "GBP", "0.8540", "SGD", "1.4600");
    private final HttpServer server;
    private java.util.concurrent.ExecutorService pool;

    public RatesServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/rate", ex -> {
            String cur = ex.getRequestURI().getQuery().split("=")[1];
            try { if (cur.equals("SGD")) Thread.sleep(800); else Thread.sleep(15); } catch (InterruptedException ignored) { }
            byte[] body = RATES.getOrDefault(cur, "0").getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, body.length);
            try (var os = ex.getResponseBody()) { os.write(body); }
        });
        pool = Executors.newFixedThreadPool(8, r -> { var t = new Thread(r, "rates-http"); t.setDaemon(true); return t; });
        server.setExecutor(pool);
        server.start();
    }

    public int port() { return server.getAddress().getPort(); }
    @Override public void close() { server.stop(0); pool.shutdownNow(); }
}`},
  {name:`Processor.java, the rate method`,lang:`java`,code:`    private final ConcurrentHashMap<String, CompletableFuture<Double>> rateCache = new ConcurrentHashMap<>();

    /** One in-flight lookup per currency: concurrent callers share the same future (a tiny request-coalescing cache). */
    private CompletableFuture<Double> rate(String currency) {
        if (currency.equals("EUR")) return CompletableFuture.completedFuture(1.0);
        return rateCache.computeIfAbsent(currency, c -> {
            var req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/rate?cur=" + c)).timeout(Duration.ofMillis(250)).GET().build();
            return http.sendAsync(req, HttpResponse.BodyHandlers.ofString())
                    .thenApply(r -> Double.parseDouble(r.body()))
                    .whenComplete((v, ex) -> { if (ex != null) rateCache.remove(c); })      // do not cache a failure
                    .exceptionally(ex -> { fallbacks.incrementAndGet(); return 1.0; });   // fallback: assume 1.0 and flag for review
        });
    }`}],
 hood:`[[sendAsync]] returns at once and no pool thread waits for the network. When the SGD request exceeded 250 ms, [[exceptionally]] supplied a rate of 1.0 and counted the fallback (the "fell back 1" in the previous run). The cache stores one in-flight future per currency, so a thousand concurrent deposits share a single request, and [[whenComplete]] removes a failed entry so the next caller retries. A fallback without a counter would hide bad data, so this one increments a metric that someone can alert on.`,
 run:{cmd:`$ java --module-path out/mods -m ledger.app/ledger.Main run
CallerRunsPolicy: pool core=4 max=8 queue=200: submitted 2000, refused by the pool 0, applied 1770, rejected by validation 230, rate lookups that fell back 1, failed inside the pipeline 0`}},

{title:`The memory model in practice: a flag that is never seen`,
 what:`A shared flag and an atomic ledger. First reproduce the classic visibility bug: a worker loops on a plain [[boolean]], and the main thread sets it to [[true]] after half a second.`,
 files:[{name:`Debug.java, the visibility case`,lang:`java`,code:`            case "visibility" -> {
                var t = new Thread(() -> { long n = 0; while (!stop) n++; System.out.println("worker saw stop after " + n + " iterations"); });
                t.setDaemon(true); t.start(); Thread.sleep(500); stop = true;
                t.join(3000);
                System.out.println(t.isAlive() ? "worker is still spinning 3 s after stop = true (the write was never seen)" : "worker stopped");
            }`},
  {name:`the fix`,lang:`java`,code:`static volatile boolean stop;      // a write is now visible to later reads of it

// the ledger itself never needed this: ConcurrentHashMap.merge is atomic per key
balances.merge(account, cents, Long::sum);`}],
 hood:`Nothing in the code says the worker must ever re-read [[stop]], so the JIT-compiled loop kept using a register copy and was still spinning 3 seconds later. [[volatile]] creates a happens-before edge between the write and any later read. It does not make [[count++]] atomic: that needs [[AtomicLong]] or a lock. This result depends on the JIT and the CPU, which is exactly why you cannot test your way to confidence: reason with happens-before.`,
 run:{cmd:`$ java -cp out/dbg Debug visibility
worker is still spinning 3 s after stop = true (the write was never seen)`}},

{title:`Size the pool from the CPU-to-wait ratio`,
 what:`Run the same 1,500 tasks (2 ms of CPU, then a 20 ms wait standing in for a remote call) on pools of different sizes, and compare with the rule of thumb threads = cores x (1 + wait / CPU).`,
 files:[{name:`Main.java, the sizing experiment`,lang:`java`,code:`    /** Same total work with different pool sizes: each task is 2 ms of CPU then a 20 ms wait (a remote call). */
    static void sizing() throws Exception {
        int cores = Runtime.getRuntime().availableProcessors();
        System.out.println("cores: " + cores + "   task = about 2 ms CPU + 20 ms wait   rule of thumb: threads = cores x (1 + wait/CPU) = " + cores * 11);
        System.out.println("threads   tasks/s   wall time for 1,500 tasks");
        for (int threads : new int[]{4, cores, 32, cores * 11, 400}) {
            var pool = java.util.concurrent.Executors.newFixedThreadPool(threads);
            var done = new java.util.concurrent.CountDownLatch(1500); long t0 = System.nanoTime();
            for (int i = 0; i < 1500; i++) pool.execute(() -> { spin(2_000_000L); try { Thread.sleep(20); } catch (InterruptedException e) { } done.countDown(); });
            done.await(); double s = (System.nanoTime() - t0) / 1e9; pool.shutdown();
            System.out.printf("%7d  %8.0f   %.1f s%n", threads, 1500 / s, s);
        }
    }
    static volatile long sinkL;
    static void spin(long nanos) { long end = System.nanoTime() + nanos, x = 0; while (System.nanoTime() < end) x++; sinkL = x; }`}],
 hood:`Throughput grows almost in proportion to the thread count until it nears the CPU ceiling: about 155 tasks a second with 4 threads, 390 with 10 (one per core), 1,200 with 32, 4,000 with 110 (the rule of thumb) and 5,100 with 400. Beyond the rule of thumb the cores are saturated and extra threads add memory and context switches, not work. The explorable in the next tab models this and the queue and rejection behaviour.`,
 run:{cmd:`$ java --module-path out/mods -m ledger.app/ledger.Main sizing
cores: 10   task = about 2 ms CPU + 20 ms wait   rule of thumb: threads = cores x (1 + wait/CPU) = 110
threads   tasks/s   wall time for 1,500 tasks
      4       155   9.7 s
     10       386   3.9 s
     32      1232   1.2 s
    110      4032   0.4 s
    400      5072   0.3 s`}},

{title:`Package it as a JPMS module`,
 what:`Describe the application with a [[module-info.java]] that requires the two JDK modules it uses and exports only the domain package. Run it on the module path and inspect the module at run time, then try to use an internal package from a second module.`,
 files:[{name:`ledger.app/module-info.java`,lang:`java`,code:`module ledger.app {
    requires java.net.http;     // HttpClient (Java 11)
    requires jdk.httpserver;    // the lab's local rates server
    exports ledger.domain;      // events are the public API
    // ledger.service and ledger.rates stay hidden from other modules
}`},
  {name:`report.app/report/Report.java`,lang:`java`,code:`package report;

import ledger.domain.LedgerEvent;       // exported: fine
import ledger.service.Processor;        // not exported by ledger.app

public class Report { }`}],
 hood:`The module exports [[ledger.domain]] to everyone and keeps [[ledger.service]] and [[ledger.rates]] hidden, even though their classes are public: the second module fails at compile time with "package ledger.service is not visible". Java 16 made the same kind of encapsulation the default for JDK internals, so reflective access that used to work with a warning now needs [[--add-opens]].`,
 run:{cmd:`$ java --module-path out/mods -m ledger.app/ledger.Main modules
module: ledger.app (named: true)
descriptor requires: [java.base, java.net.http, jdk.httpserver]
exports: [ledger.domain]
packages: [ledger, ledger.domain, ledger.rates, ledger.service]
ledger.domain exported to everyone: true; ledger.service exported to everyone: false

$ javac --release 17 --module-path out/mods -d out/mods/report.app report.app/report/Report.java report.app/module-info.java
report.app/report/Report.java:4: error: package ledger.service is not visible
import ledger.service.Processor;        // not exported by ledger.app
             ^
  (package ledger.service is declared in module ledger.app, which does not export it)
1 error`}},

{title:`Build a stripped runtime with jlink`,
 what:`Use [[jlink]] to build a runtime image that contains only the modules the application needs, then run the program on that image.`,
 files:[{name:`jlink`,lang:`sh`,code:`jlink --module-path out/mods --add-modules ledger.app --output out/runtime \\
      --strip-debug --no-header-files --no-man-pages --compress=2
out/runtime/bin/java --list-modules
out/runtime/bin/java -m ledger.app/ledger.Main validate`}],
 hood:`The image holds four modules ([[java.base]], [[java.net.http]], [[jdk.httpserver]] and the application) and is 28 MB, against 309 MB for the full JDK it was built from. It has no [[javac]], no other JDK tools and no unused modules, so there is less to patch and ship. On Java 17 the compression option is spelled [[--compress=2]]; JDK 21 and later also accept [[zip-6]].`,
 run:{cmd:`$ jlink ...
image size:  28M; full JDK: 309M
modules in the image:
java.base@17.0.21.1 java.net.http@17.0.21.1 jdk.httpserver@17.0.21.1 ledger.app 
run on the image:
a -> valid
b -> REJECTED: timestamp in the future
c -> REJECTED: transfer to the same account`}},

{title:`Read the garbage collector: -Xlog:gc* with G1, ZGC and Serial`,
 what:`Run a 4-second allocation churn with a 256 MB heap under three collectors, with unified GC logging on, and compare the number of cycles and the longest pause.`,
 files:[{name:`run`,lang:`sh`,code:`java -XX:+UseG1GC     -Xmx256m -Xlog:gc*:file=gc-G1.log     -cp out/mods/ledger.app ledger.Main alloc
java -XX:+UseZGC     -Xmx256m -Xlog:gc*:file=gc-ZGC.log    -cp out/mods/ledger.app ledger.Main alloc
java -XX:+UseSerialGC -Xmx256m -Xlog:gc*:file=gc-Serial.log -cp out/mods/ledger.app ledger.Main alloc`},
  {name:`Main.java, the allocation churn`,lang:`java`,code:`    /** Allocation churn with some retention, to give the garbage collector something to do. */
    static void alloc() {
        var keep = new java.util.ArrayDeque<byte[]>(); var r = new Random(1); long t0 = System.nanoTime(), bytes = 0;
        while (System.nanoTime() - t0 < 4_000_000_000L) {
            var b = new byte[512 + r.nextInt(8192)]; bytes += b.length;
            if (r.nextInt(20) == 0) { keep.add(b); if (keep.size() > 20_000) keep.poll(); }        // 5% survive for a while
        }
        System.out.printf("allocated %.1f GB in 4 s, retaining about %d MB at the end%n", bytes / 1e9, keep.stream().mapToLong(x -> x.length).sum() / 1_000_000);
    }`}],
 hood:`The workload allocated roughly 70 to 90 GB in 4 seconds and kept about 90 MB alive. In the recorded run G1 logged about 900 cycles with a longest pause of about 4 ms, Serial about 1,300 cycles with about 11 ms, and ZGC about 420 cycles with a longest pause of about 0.03 ms, because most of its work is concurrent. The first ZGC cycle in the log is an Allocation Stall: at 256 MB and this allocation rate the heap is tight, and JDK 17's ZGC is not generational. Repeat runs vary by a factor of two or so; the ordering is what matters. The log lines show the heap before and after each pause (for example [[48M->3M(256M)]]). These runs are on JDK 17, where G1 is the default and ZGC is production-ready (since 15).`,
 run:{cmd:`$ (three runs)
== G1GC  (-Xmx256m)
allocated 84.0 GB in 4 s, retaining about 91 MB at the end
GC cycles logged: 924   pause events: 2072
[0.018s][info][gc,start    ] GC(0) Pause Young (Normal) (G1 Evacuation Pause)
[0.019s][info][gc,phases   ] GC(0)   Pre Evacuate Collection Set: 0.04ms
longest pause: 4.020 ms
== ZGC  (-Xmx256m)
allocated 69.3 GB in 4 s, retaining about 92 MB at the end
GC cycles logged: 418   pause events: 1254
[0.059s][info][gc,start    ] GC(0) Garbage Collection (Allocation Stall)
[0.059s][info][gc,phases   ] GC(0) Pause Mark Start 0.004ms
longest pause: 0.025 ms
== SerialGC  (-Xmx256m)
allocated 87.6 GB in 4 s, retaining about 92 MB at the end
GC cycles logged: 1276   pause events: 2552
[0.021s][info][gc,start    ] GC(0) Pause Young (Allocation Failure)
[0.022s][info][gc          ] GC(0) Pause Young (Allocation Failure) 68M->3M(247M) 1.002ms
longest pause: 11.352 ms`}},

{title:`Record with Flight Recorder and inspect with jcmd`,
 what:`Record the same workload with JFR and summarise the events, then attach [[jcmd]] to a running JVM to read its heap and threads.`,
 files:[{name:`commands`,lang:`sh`,code:`java -Xmx256m -XX:StartFlightRecording=filename=alloc.jfr,settings=default -cp out/mods/ledger.app ledger.Main alloc
jfr summary alloc.jfr
jfr print --events jdk.GarbageCollection alloc.jfr | head

java -Xmx256m -cp out/mods/ledger.app ledger.Main hold &
jcmd <pid> VM.version
jcmd <pid> GC.heap_info
jcmd <pid> Thread.print`}],
 hood:`JFR records events with very low overhead and is meant to be left on in production. The summary shows about 1,100 [[jdk.GarbageCollection]] events and 600 allocation samples for the 4-second run; [[jfr print]] gives each event's cause, duration and heap sizes, and JDK Mission Control draws them. [[jcmd]] needs no restart: [[GC.heap_info]] showed the garbage-first heap at 256 MB with about 2 MB used for the idle process, and the thread dump listed 19 threads. Together with the GC log, these are the first three things to collect for a memory or pause problem.`,
 run:{cmd:`$ jfr summary alloc.jfr

 Version: 2.1
 Chunks: 1
 Start: 2026-11-20 09:52:11 (UTC)
 Duration: 4 s

 Event Type                                   Count  Size (bytes) 
==================================================================
 jdk.GCPhaseParallel                         324942       8329122
 jdk.TenuringDistribution                     14055        157729
 jdk.GCPhasePauseLevel1                        5772        226943
 jdk.MetaspaceChunkFreeListSummary             4484         84604
 jdk.GCReferenceStatistics                     4484         48733
 jdk.GCHeapSummary                             2242         91626
 jdk.GCPhasePause                              1305         31505
 jdk.GarbageCollection                         1121         22456
 jdk.ObjectAllocationSample                     607          9064

$ jcmd <pid> ...
17165:
OpenJDK 64-Bit Server VM version 17.0.21.1+2
JDK 17.0.21.1
17165:
 garbage-first heap   total 262144K, used 1952K [0x00000007f0000000, 0x0000000800000000)
  region size 1024K, 1 young (1024K), 0 survivors (0K)
 Metaspace       used 100K, committed 320K, reserved 1114112K
  class space    used 5K, committed 128K, reserved 1048576K
threads in the dump: 19`}}
];
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'java-q-01',short:`Type erasure`,q:`What does a [[List<String>]] look like at run time?`,
 opts:["A plain List: the type argument is erased and casts are inserted","A List whose element type the JVM checks on every add call","A subclass of List generated for strings by the class loader at load","A List<Object> that stores each element's class right beside it"],ans:0,
 exp:`Generics are checked at compile time and erased. The compiler inserts casts on reads, which is why heap pollution surfaces later as a ClassCastException at the use site.`},
{id:'java-q-02',short:`PECS`,q:`A method copies from [[src]] into [[dst]] for any common type [[T]]. Which signature follows PECS?`,
 opts:["copy(List<? extends T> dst, List<? super T> src)","copy(List<? super T> dst, List<? extends T> src)","copy(List<T> dst, List<T> src) with no wildcards at all","copy(List<?> dst, List<?> src) with casts inside the body"],ans:1,
 exp:`Producer extends, consumer super: you read T values from src (? extends T) and write T values into dst (? super T). Wildcards on the wrong side would not compile for [[add]] or [[get]] respectively.`},
{id:'java-q-03',short:`Bridge methods`,q:`Why does the compiler generate bridge methods?`,
 opts:["To speed up calls to methods that are declared final in a class","To expose private methods to classes that live in other packages","To let a generic override keep a compatible erased signature","To connect two classes that are loaded by different loaders"],ans:2,
 exp:`After erasure an overriding method such as [[compareTo(Foo)]] no longer matches the erased [[compareTo(Object)]] of the interface, so the compiler adds a synthetic bridge that casts and delegates.`},
{id:'java-q-04',short:`Visibility`,q:`A worker loops on a plain [[boolean stop]] and never ends after another thread sets it to true. What fixes it?`,
 opts:["Call Thread.yield() inside the loop to let other threads run","Mark the worker thread as a daemon thread before it starts","Make the loop body longer so the JIT does not optimise it","Declare the field volatile, creating a happens-before edge"],ans:3,
 exp:`Without a happens-before edge the JIT may hoist the read out of the loop. In the lab the worker was still spinning 3 s later. [[volatile]] guarantees visibility and ordering; it does not make [[++]] atomic.`},
{id:'java-q-05',short:`volatile limits`,q:`Is [[volatile long count; count++;]] safe when called from many threads?`,
 opts:["No: count++ is a read, an add and a write, and can lose updates","Yes, but only on 64-bit JVMs where long writes are atomic anyway","Only when it is called from inside a synchronized block","Yes, since volatile makes every read-modify-write sequence atomic here"],ans:0,
 exp:`volatile gives visibility and ordering, not atomicity. Use [[AtomicLong]] (CAS), [[LongAdder]] for heavy contention, or a lock.`},
{id:'java-q-06',short:`happens-before`,q:`Which action does NOT by itself create a happens-before edge?`,
 opts:["Writing to a volatile field and later reading it in another thread","Reading a plain field twice in a row from the same thread","Calling Thread.start() and then running code in the new thread","Unlocking a monitor and later locking the same monitor"],ans:1,
 exp:`Volatile write-read, monitor unlock-lock and Thread.start are all happens-before edges. Two plain reads establish no ordering with other threads.`},
{id:'java-q-07',short:`ConcurrentHashMap`,q:`How does [[ConcurrentHashMap]] in Java 8 and later achieve thread safety, compared with Java 7?`,
 opts:["It locks the whole table for every write operation, as Hashtable does","Java 7 and 8 use the same sixteen segments, each with its own lock","CAS for an empty bin; synchronized on the first node of a used one","It copies the table on every write, like CopyOnWriteArrayList does"],ans:2,
 exp:`Java 7 used segments, each with its own lock. From Java 8 it locks per bin: an empty bin is filled by CAS, and a non-empty one is updated while synchronized on its head node; long chains become trees.`},
{id:'java-q-08',short:`merge`,q:`Why is [[map.merge(account, x, Long::sum)]] safer than [[get]] followed by [[put]] on a [[ConcurrentHashMap]]?`,
 opts:["merge copies the whole map first, so readers never see any change","merge avoids boxing the value, so it is always faster in every case","get and put are not allowed on a ConcurrentHashMap at all, in any version","merge is atomic for the key, so no concurrent update is lost"],ans:3,
 exp:`Two threads can both read 12300 and write back their own sums, dropping one deposit. merge, compute and putIfAbsent perform the whole read-modify-write atomically per key.`},
{id:'java-q-09',short:`Pool growth`,q:`A [[ThreadPoolExecutor]] has core 4, maximum 8 and a queue of 200. When does it create the fifth thread?`,
 opts:["When the queue is full and another task arrives","When the average queue wait passes the keep-alive time","As soon as a fifth task arrives while four threads are busy","When the number of idle threads falls below the core size"],ans:0,
 exp:`It starts threads up to the core size, then queues, and only creates threads beyond core when the queue is full. A large queue can therefore keep the extra threads from ever starting.`},
{id:'java-q-10',short:`Rejection`,q:`Which rejection policy slows the producer down instead of throwing or dropping work?`,
 opts:["AbortPolicy, which throws RejectedExecutionException to the submitter","CallerRunsPolicy, which runs the task on the submitting thread","DiscardPolicy, which silently drops the new task and moves on","DiscardOldestPolicy, which drops the oldest queued task"],ans:1,
 exp:`CallerRunsPolicy makes the submitter do the work, so it cannot submit more until it finishes: back-pressure. In the lab, 2,000 events were all accepted that way; with AbortPolicy and a small pool, most were refused (1,849 of 2,000 in the recorded run).`},
{id:'java-q-11',short:`Try-with-resources`,q:`The body of a try-with-resources block throws, and then [[close()]] throws too. Which exception propagates?`,
 opts:["The close exception, because it happened last","A new exception that wraps both of them as its cause","The body's exception, with the close exception suppressed","Neither: the runtime reports them only to the logging system"],ans:2,
 exp:`The body's exception is primary; close failures are attached with [[addSuppressed]] and readable through [[getSuppressed()]]. A [[finally]] that throws would replace the original.`},
{id:'java-q-12',short:`invokedynamic`,q:`How is a lambda expression compiled in Java 8 and later?`,
 opts:["Into an anonymous inner class that has its own separate class file","Into a reflective call that looks the method up again each time it runs","Into a method handle stored in a static field of the enclosing class itself","Into an invokedynamic call site linked on first use"],ans:3,
 exp:`The body becomes a private synthetic method and the lambda is an invokedynamic call site. The JVM spins a small class at run time on first use, so there is no class file per lambda and the strategy can change later.`},
{id:'java-q-13',short:`Captured locals`,q:`Which local variable may a lambda capture?`,
 opts:["Only one that is final or effectively final","Any local variable, because the lambda holds a reference to it","Only a local variable that is declared volatile","Only a local variable of a primitive type"],ans:0,
 exp:`The captured value is copied, so the variable must never change after initialisation (effectively final). Fields and [[this]] can be captured freely.`},
{id:'java-q-14',short:`Parallel streams`,q:`Why is [[parallelStream()]] a poor fit for blocking HTTP calls?`,
 opts:["Parallel streams cannot call methods that throw checked exceptions","It uses the shared common pool, which blocked tasks can starve","Parallel streams always run in the calling thread only","HTTP clients are not allowed to run on ForkJoin threads"],ans:1,
 exp:`It runs on [[ForkJoinPool.commonPool()]], sized to about the cores minus one and shared by everything else. In the lab an unrelated 1 ms task waited 1.5 s behind blocked tasks.`},
{id:'java-q-15',short:`Optional use`,q:`Which use of [[Optional]] is considered idiomatic?`,
 opts:["As a field of a class, so that nullable fields are explicit","As a method parameter, so callers can pass nothing","As a return type, composed with map and orElseThrow","Calling get() directly because the value is usually present"],ans:2,
 exp:`Optional is designed for return values. It is not Serializable, adds an allocation, and as a field or parameter adds noise; never call [[get()]] without a check.`},
{id:'java-q-16',short:`thenCompose`,q:`A step returns a [[CompletableFuture<Rate>]]. Which method chains it without nesting futures?`,
 opts:["thenApply(x -> lookup(x)), which flattens the result automatically","handle((v, ex) -> lookup(v)), which runs even after a failure","thenCombine(lookup(x), (a, b) -> b), which waits for both","thenCompose(x -> lookup(x)), which flattens the returned future"],ans:3,
 exp:`thenApply would give a [[CompletableFuture<CompletableFuture<Rate>>]]. thenCompose is the flatMap of futures; add [[orTimeout]] and [[exceptionally]] to bound and recover.`},
{id:'java-q-17',short:`java.time`,q:`Why inject a [[Clock]] instead of calling [[Instant.now()]]?`,
 opts:["A fixed Clock makes time-dependent code deterministic in tests","Instant.now() is not thread-safe, but Clock.instant() is","Clock is faster than Instant.now() for repeated calls","Clock converts time zones automatically before returning a value"],ans:0,
 exp:`With a fixed clock the lab's validator always judged the same event "in the future", whenever the test ran. Instant.now() is thread-safe; the benefit is testability.`},
{id:'java-q-18',short:`JPMS`,q:`A public class sits in a package that its module does not export. Another module imports it. What happens?`,
 opts:["It compiles, with a warning about the missing export","It fails to compile: the package is not visible","It compiles, but fails with IllegalAccessError at run time","It works, since public classes are always accessible"],ans:1,
 exp:`Only exported packages are accessible to other modules, even for public classes. The lab's second module failed with "package ledger.service is not visible".`},
{id:'java-q-19',short:`var`,q:`Which declaration is legal in Java 17?`,
 opts:["var x;  (declared now, assigned later in the method)","var x = null;  (a null initialiser)","var list = new ArrayList<String>();  (a local variable)","var f = this::process;  (a method reference initialiser)"],ans:2,
 exp:`var needs an initializer from which the type can be inferred, so a bare declaration, null and a method reference are all rejected. It also works only for local variables, not fields or parameters.`},
{id:'java-q-20',short:`Records & sealed`,q:`What does [[sealed interface Shape permits Circle, Square]] give you?`,
 opts:["Circle and Square become immutable data classes automatically, with no code","Circle and Square are loaded together by the very same class loader","Shape's methods can no longer be overridden by any of its implementers","Only the named classes can implement Shape, closing the set of cases"],ans:3,
 exp:`A sealed type names its permitted subtypes, each of which must be final, sealed or non-sealed. It closes the hierarchy for the compiler; records are a separate feature that is often combined with it.`},
{id:'java-q-21',short:`Pattern switch in 17`,q:`On JDK 17, you write a switch over Object with case Integer i && i > 40. What happens without --enable-preview?`,
 opts:["It compiles and runs, as pattern switch is final in 17", "It runs but prints a warning on each execution", "The compile fails: it is a preview in 17", "It compiles but throws an error at run time"],ans:2,
 exp:`The lab's compile failed with 'patterns in switch statements are a preview feature and are disabled by default'; later releases finalised it and use the when keyword.`},
{id:'java-q-22',short:`Strong encapsulation`,q:`On JDK 17, code calls setAccessible(true) on the private String.value field. What happens?`,
 opts:["It works, with a warning printed to the console", "InaccessibleObjectException: strong encapsulation", "It works only if the code runs as a module", "A NullPointerException, since the field is not found"],ans:1,
 exp:`JEP 403 removed --illegal-access: the lab got InaccessibleObjectException, and libraries need --add-opens or an update.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'java-d-01',title:`ClassCastException far from the cause`,
 symptom:`Exception in thread "main" java.lang.ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String (java.lang.Integer and java.lang.String are in module java.base of loader 'bootstrap')
	at Report.print(Report.java:21)
the list was built three layers earlier; "size = 3" printed without error`,
 file:`Report.java`,lang:`java`,code:`List<Integer> ints = loadAmounts();
List<String> strings = (List<String>) (List) ints;     // look here
String first = strings.get(0);`,
 opts:["The unchecked cast polluted the heap; the compiler's cast failed on read","The list was modified by another thread between the add and the later read","Integer cannot be stored in any generic list in Java at run time at all","The class loader loaded two different versions of the Integer class in the JVM"],ans:0,
 exp:`The double cast hides the mismatch (an unchecked warning), and erasure means nothing checks the elements until [[get]] inserts the cast to String. Avoid raw and unchecked casts, or validate at the boundary.`},
{id:'java-d-02',title:`The worker never stops`,
 symptom:`worker is still spinning 3 s after stop = true (the write was never seen)
jstack: "worker" RUNNABLE at Worker.run(Worker.java:14), CPU 100% on one core
the same code stops immediately when run in a debugger`,
 file:`Worker.java`,lang:`java`,code:`static boolean stop;                          // look here
Runnable r = () -> { long n = 0; while (!stop) n++; };
...
stop = true;`,
 opts:["The thread priority of the worker is too high for the main thread to run","The plain-field write has no happens-before edge, so the loop never sees it","The loop is too short, so the JIT never compiles it into machine code at all","The stop field needs to be static final for the change to be visible"],ans:1,
 exp:`Without volatile or other synchronisation the JIT may read [[stop]] once and reuse it. A debugger disables the optimisation, which hides the bug. Declare the field volatile (or use an AtomicBoolean).`},
{id:'java-d-03',title:`UnsupportedOperationException on a list that looks normal`,
 symptom:`java.lang.UnsupportedOperationException
	at java.base/java.util.AbstractList.add(AbstractList.java:155)
	at Accounts.addDefault(Accounts.java:9)
a second bug: removing inside a for-each over an ArrayList sometimes throws ConcurrentModificationException, and sometimes just skips an element`,
 file:`Accounts.java`,lang:`java`,code:`List<String> ids = Arrays.asList("ACC-1", "ACC-2", "ACC-3");
ids.add("ACC-4");                                  // look here
for (String id : list) if (id.equals("b")) list.remove(id);`,
 opts:["ArrayList cannot be modified at all once it has been iterated over","The list was created with List.of, which is read-only by design in Java","Arrays.asList is fixed-size; removing during iteration fails unpredictably","The JVM was started with a flag that forces every list to be unmodifiable, always"],ans:2,
 exp:`[[Arrays.asList]] wraps the array: you can set elements but not add or remove. Removing during a for-each changes the modification count: the iterator throws, except when the removed element is the second to last, where the loop quietly ends early (the lab showed the result [a, b, d]). Copy into an [[ArrayList]] and use [[removeIf]] or an iterator.`},
{id:'java-d-04',title:`An unrelated task takes 1.5 seconds`,
 symptom:`common pool parallelism = 3
parallelStream with 4 blocking tasks of 1 s each: 1.0 s
an unrelated 1 ms task queued behind them took 1.5 s
p99 of the /health endpoint rises whenever the report job runs`,
 file:`Report.java`,lang:`java`,code:`accounts.parallelStream()
        .map(a -> remoteRate(a))              // look here: blocking HTTP call on the common pool
        .collect(Collectors.toList());
CompletableFuture.supplyAsync(() -> healthCheck());    // also uses the common pool`,
 opts:["The health check is slow because its own database call is slow too today","The JVM garbage collector paused all threads for a while when the job ran here","parallelStream creates a brand new thread for each element in the list","Blocking tasks fill the shared common pool, so others wait for a thread"],ans:3,
 exp:`Parallel streams and the default CompletableFuture executor share [[ForkJoinPool.commonPool()]]. Blocking calls hold its few threads. Use your own executor for I/O, and keep parallel streams to CPU-bound work.`},
{id:'java-d-05',title:`OutOfMemoryError with a nearly empty heap`,
 symptom:`java.lang.OutOfMemoryError: Cannot reserve 16777216 bytes of direct buffer memory (allocated: 67108864, limit: 67108864)
	at java.base/java.nio.Bits.reserveMemory(Bits.java:178)
heap usage at the time: 3% of -Xmx2g; started with -XX:MaxDirectMemorySize=64m`,
 file:`Uploader.java`,lang:`java`,code:`var buffers = new ArrayList<ByteBuffer>();
for (var chunk : chunks) buffers.add(ByteBuffer.allocateDirect(16 << 20));   // look here: retained, off-heap`,
 opts:["Direct buffers live off the heap and are limited by MaxDirectMemorySize","The heap is too small, so -Xmx must simply be increased to fix the problem","The garbage collector cannot run at all while direct buffers still exist","ByteBuffer.allocateDirect is not supported on any 64-bit JVM in practice"],ans:0,
 exp:`Direct buffers are allocated outside the Java heap and have their own limit. After 4 buffers of 16 MB the 64 MB limit was reached while the heap was almost empty. Reuse or pool buffers, release them promptly, and size the limit deliberately.`},
{id:'java-d-06',title:`Reflection fails after the upgrade to 17`,
 symptom:`java.lang.reflect.InaccessibleObjectException: Unable to make field private final byte[] java.lang.String.value accessible: module java.base does not "opens java.lang" to unnamed module @2b2fa4f7
	at java.base/java.lang.reflect.AccessibleObject.checkCanSetAccessible(AccessibleObject.java:354)
worked on Java 11 with a warning "Illegal reflective access"`,
 file:`Inspect.java`,lang:`java`,code:`Field f = String.class.getDeclaredField("value");
f.setAccessible(true);                    // look here: reaches into a JDK internal`,
 opts:["The class String was renamed in a recent JDK release, so the lookup fails now","Java 17 enforces strong encapsulation: JDK internals need --add-opens","The field is private, and setAccessible never works on private fields","The security manager blocks reflection on every standard library class"],ans:1,
 exp:`Java 16 made strong encapsulation the default and 17 removed [[--illegal-access]]. Use a supported API, or open the package explicitly with [[--add-opens java.base/java.lang=ALL-UNNAMED]] (the lab's run with that flag printed "accessible").`},
{id:'java-d-07',title:`NullPointerException from List.of`,
 symptom:`java.lang.NullPointerException
	at java.base/java.util.Objects.requireNonNull(Objects.java:208)
	at java.base/java.util.ImmutableCollections$ListN.<init>(ImmutableCollections.java:...)
	at Defaults.load(Defaults.java:6)
also: Map.of(...).get(null) throws NullPointerException`,
 file:`Defaults.java`,lang:`java`,code:`String region = System.getenv("REGION");              // may be null
var regions = List.of("EU", region);                   // look here
boolean known = Map.of("EU", 1).containsKey(region);   // also fails when region is null`,
 opts:["The environment variable does not exist on this machine, so it is empty","List.of requires at least three elements before it will accept one","The immutable factories reject null elements and null lookups","The JVM flag for null checks must be enabled for List.of to run"],ans:2,
 exp:`[[List.of]], [[Set.of]] and [[Map.of]] never accept null (and [[Map.of]] lookups with null throw). Filter or substitute the null first, or use a mutable collection or [[Arrays.asList]] if nulls are really required.`},
{id:'java-d-08',title:`toMap throws on duplicate and null`,
 symptom:`java.lang.IllegalStateException: Duplicate key a (attempted merging values apple and avocado)
	at java.base/java.util.stream.Collectors.duplicateKeyException(Collectors.java:135)
and, with a null value: java.lang.NullPointerException at java.util.HashMap.merge`,
 file:`Index.java`,lang:`java`,code:`Map<String, String> byInitial = words.stream()
        .collect(Collectors.toMap(w -> w.substring(0, 1), w -> w));   // look here`,
 opts:["The stream was run in parallel, which makes duplicate keys appear","The stream must be sorted before it can be collected into a map","HashMap does not allow strings as keys when they share a prefix","toMap has no merge function, and it rejects null values"],ans:3,
 exp:`Without a merge function, [[toMap]] fails on a repeated key; it also uses [[HashMap.merge]], which rejects null values. Pass a merge function, [[(a, b) -> a]] or similar, or use [[groupingBy]].`},
{id:'java-d-09',title:`Dates wrong under load`,
 symptom:`160,000 parses of one shared SimpleDateFormat across 8 threads: 29227 exceptions, 60644 wrong dates
exceptions: several kinds, thrown from inside the formatter
single-threaded tests pass`,
 file:`Dates.java`,lang:`java`,code:`private static final SimpleDateFormat FMT = new SimpleDateFormat("yyyy-MM-dd");    // look here
static Date parse(String s) throws ParseException { return FMT.parse(s); }         // called from 8 threads`,
 opts:["SimpleDateFormat is not thread-safe: it keeps parse state in the object","The JVM's default time zone differs between the eight worker threads","The date strings use the wrong pattern letters for the year in the format","The parse method must be declared synchronized static final instead"],ans:0,
 exp:`[[SimpleDateFormat]] stores intermediate state (a shared [[Calendar]]) in the object, so concurrent parses corrupt each other. Use the immutable, thread-safe [[DateTimeFormatter]]; the lab's same workload produced 0 wrong dates.`},
{id:'java-d-10',title:`Metaspace keeps growing`,
 symptom:`java.lang.OutOfMemoryError: Metaspace
after 3947 classloaders each holding a generated class (lab, -XX:MaxMetaspaceSize=24m)
heap usage normal; the problem appeared after a plugin reload feature shipped`,
 file:`PluginHost.java`,lang:`java`,code:`private final List<Object> loaded = new ArrayList<>();
void reload() {
    var loader = new URLClassLoader(urls);
    loaded.add(loader.loadClass("Plugin").getDeclaredConstructor().newInstance());   // look here: old loaders stay reachable
}`,
 opts:["Metaspace is limited to 24 MB on every JVM and can never be raised","Each reload leaks a classloader and all its classes in Metaspace","The plugin classes are too large to fit in any single class loader at all","The garbage collector does not support collecting class metadata at all"],ans:1,
 exp:`A class and its loader are collected together, so a retained loader keeps all its classes in Metaspace. Drop references to the old loader (and anything it created) on reload, and monitor Metaspace; Metaspace replaced PermGen in Java 8 and grows in native memory.`}
];
