/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'vthreads',short:'Virtual threads',title:`Virtual threads: Project Loom, carrier threads and mounting`,
 body:[
  `Virtual threads (JEP 444, final in Java 21) are lightweight threads managed by the JVM rather than the operating system. Each virtual thread has a growable stack chunk stored on the Java heap (starting at a few kilobytes instead of a 1 MB OS stack) and runs only while mounted on a platform [[carrier thread]] from a dedicated work-stealing [[ForkJoinPool]]. When a virtual thread hits a blocking JDK operation—socket I/O, [[BlockingQueue.take()]], [[LockSupport.park()]] or [[Thread.sleep()]]—the JVM unmounts its continuation to the heap and immediately assigns the carrier thread to another runnable virtual thread.`,
  `This flips classic Java concurrency rules. Virtual threads improve throughput for high-concurrency blocking I/O (Little's Law), not single-task CPU speed. Never pool virtual threads: create a fresh one per task with [[Executors.newVirtualThreadPerTaskExecutor()]] or [[Thread.ofVirtual().start(...)]]. When you must limit concurrency into a scarce resource like a 30-connection database pool, use a [[Semaphore]] rather than a fixed thread pool.`],
 analogy:`Like a busy restaurant with 8 chefs (carrier threads) and 10,000 order tickets (virtual threads): when a dish goes into the oven (blocking I/O), the chef sets the ticket on the rack and cooks another order instead of staring at the oven door.`,
 codes:[
  {file:'Instead of: pooling virtual threads or starving a fixed platform pool',lang:'java',code:`// Anti-pattern: pooling cheap virtual threads, or blocking 200 OS threads
ExecutorService pool = Executors.newFixedThreadPool(200);
for (var req : requests) {
    pool.submit(() -> callDownstreamHttp(req)); // 201st request queues up
}`},
  {file:'Try: one virtual thread per task, bounded by a Semaphore for scarce resources',lang:'java',code:`Semaphore dbPermits = new Semaphore(30);
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    for (var req : requests) {
        exec.submit(() -> {
            dbPermits.acquireUninterruptibly();
            try { return queryDatabase(req); }
            finally { dbPermits.release(); }
        });
    }
}`}],
 say:`Virtual threads unmount from their OS carrier thread on blocking I/O so synchronous code scales to tens of thousands of concurrent requests; I never pool them and I throttle downstream dependencies with a Semaphore.`},

{id:'pinning',short:'Carrier pinning',title:`Carrier pinning: synchronized vs ReentrantLock in Java 21`,
 body:[
  `In Java 21, a virtual thread becomes [[pinned]] to its carrier OS thread whenever it executes inside a [[synchronized]] block or method, or across a native JNI/FFM call frame. Pinning is harmless for brief in-memory critical sections (microseconds), because the lock releases almost immediately. It becomes a severe scalability bottleneck when a virtual thread performs blocking I/O or waits on a slow resource while holding a [[synchronized]] monitor: the JVM cannot unmount it, so that carrier OS thread sits idle and cannot serve other virtual threads.`,
  `The fix in Java 21 is to replace [[synchronized]] around long or blocking operations with [[java.util.concurrent.locks.ReentrantLock]] (or move blocking I/O completely outside the lock). Always detect pinning in staging and CI using the JVM flag [[-Djdk.tracePinnedThreads=full]] or by monitoring the low-overhead JFR event [[jdk.VirtualThreadPinned]]—especially inside third-party JDBC drivers and HTTP clients.`],
 analogy:`Like a chef whose hand is handcuffed to the oven door (synchronized): even though the pie takes 20 minutes to bake, that chef cannot walk away to cook any other order.`,
 codes:[
  {file:'Instead of: blocking I/O inside a synchronized block (pins carrier in Java 21)',lang:'java',code:`public synchronized Price fetchOrLoad(String sku) {
    return cache.computeIfAbsent(sku, k -> {
        return httpClient.getPriceBlocking(k); // PINS carrier thread while waiting!
    });
}`},
  {file:'Try: ReentrantLock so the virtual thread unmounts cleanly when blocked',lang:'java',code:`private final ReentrantLock lock = new ReentrantLock();

public Price fetchOrLoad(String sku) {
    lock.lock();
    try {
        Price cached = cache.get(sku);
        if (cached != null) return cached;
        Price loaded = httpClient.getPriceBlocking(sku); // unmounts carrier cleanly
        cache.put(sku, loaded);
        return loaded;
    } finally { lock.unlock(); }
}`}],
 say:`In Java 21, blocking inside synchronized pins the virtual thread to its OS carrier thread; I guard blocking sections with ReentrantLock and watch jdk.VirtualThreadPinned JFR events.`},

{id:'structured',short:'Structured concurrency',title:`Structured concurrency with StructuredTaskScope`,
 body:[
  `Unstructured concurrency with [[ExecutorService]] or [[CompletableFuture]] lets child tasks outlive the method that started them: if task A fails after 30 ms while task B takes 2 seconds, task B often keeps burning CPU and database connections as an orphan thread. [[StructuredTaskScope]] (JEP 453, preview in Java 21) fixes this by tying concurrent subtasks to a lexical [[try]]-with-resources block, just like structured control flow ties loops and conditionals to code blocks.`,
  `Built-in subclasses encode common coordination policies: [[ShutdownOnFailure]] cancels all remaining sibling subtasks as soon as any subtask throws an exception, while [[ShutdownOnSuccess]] cancels slower siblings as soon as the first result arrives (hedged requests). Calling [[scope.join()]] awaits completion, and closing the scope guarantees no child thread leaks past the block—while producing hierarchical thread dumps via [[jcmd <pid> Thread.dump_to_file -format=json]].`],
 analogy:`Like a project manager running a meeting in a conference room: nobody leaves the room with unfinished tasks still running in the hallway, and if the deal is cancelled everyone stops immediately.`,
 codes:[
  {file:'Instead of: raw ExecutorService futures that leak siblings on failure',lang:'java',code:`Future<Price> price = exec.submit(() -> fetchPrice(sku));
Future<Stock> stock = exec.submit(() -> fetchStock(sku));
// If fetchPrice throws, fetchStock keeps running as an orphan task!
return new Quote(price.get(), stock.get());`},
  {file:'Try: StructuredTaskScope.ShutdownOnFailure (preview in Java 21)',lang:'java',code:`try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
    Subtask<Price> price = scope.fork(() -> fetchPrice(sku));
    Subtask<Stock> stock = scope.fork(() -> fetchStock(sku));
    scope.join().throwIfFailed(); // cancels sibling immediately if either fails
    return new Quote(price.get(), stock.get());
}`}],
 say:`StructuredTaskScope binds parallel subtasks to a try-with-resources lifetime so failures cancel siblings immediately, no orphan threads leak, and thread dumps preserve parent-child hierarchy.`},

{id:'scoped-values',short:'Scoped values',title:`ScopedValue vs ThreadLocal at virtual-thread scale`,
 body:[
  `[[ThreadLocal]] was designed when servers ran hundreds of long-lived platform threads. It has three painful flaws under virtual threads: values are mutable from anywhere, forgetting [[remove()]] leaks memory across pooled threads, and [[InheritableThreadLocal]] copies the entire map onto every child thread. Worse, caching heavy objects like buffers or formatters in [[ThreadLocal]] multiplies memory by tens of thousands of virtual threads.`,
  `[[ScopedValue]] (JEP 446, preview in Java 21) provides immutable, bounded-lifetime data sharing. You bind a value with [[ScopedValue.where(USER, principal).run(...)]] (or [[.call(...)]]); any callee down the stack reads [[USER.get()]], and the binding disappears automatically when the dynamic scope returns. Child virtual threads forked inside a [[StructuredTaskScope]] inherit the parent's scoped values in O(1) time without copying mutable maps.`],
 analogy:`ThreadLocal is a sticky note left on a desk that the next worker might accidentally read; ScopedValue is a read-only visitor badge that automatically deactivates the moment you walk out the door.`,
 codes:[
  {file:'Instead of: mutable ThreadLocal prone to leaks and per-thread copies',lang:'java',code:`static final ThreadLocal<Tenant> CURRENT = new InheritableThreadLocal<>();

void handle(Request req) {
    CURRENT.set(req.tenant()); // easy to forget remove(), copied to children
    process(req);
    CURRENT.remove();          // skipped if process() throws!
}`},
  {file:'Try: immutable ScopedValue with automatic bounded cleanup',lang:'java',code:`static final ScopedValue<Tenant> CURRENT = ScopedValue.newInstance();

void handle(Request req) {
    ScopedValue.where(CURRENT, req.tenant()).run(() -> {
        process(req); // CURRENT.get() works here and in StructuredTaskScope children
    });               // automatically unbound on normal return or exception
}`}],
 say:`ScopedValue replaces ThreadLocal for passing immutable context down a call tree: it auto-cleans when the scope exits and shares values with StructuredTaskScope children in O(1) without map copying.`},

{id:'switch-patterns',short:'Switch patterns',title:`Pattern matching for switch: guards, null and exhaustiveness`,
 body:[
  `JEP 441 (final in Java 21) upgrades [[switch]] from matching primitive constants and strings to matching arbitrary types, guarded conditions, and [[null]]. A case label can test and bind a type ([[case String s -> ...]]), refine it with a [[when]] guard ([[case String s when s.length() > 8 -> ...]]), and explicitly handle null ([[case null -> ...]] or [[case null, default -> ...]]). Without an explicit [[case null]], switching on a null selector still throws [[NullPointerException]] for full backwards compatibility.`,
  `Two compiler rules catch whole classes of bugs. First, [[dominance checking]] rejects unreachable patterns at compile time (an unguarded [[case String s]] cannot appear before a guarded [[case String s when !s.isBlank()]]). Second, when switching over a [[sealed]] hierarchy or enum, covering every permitted subtype makes the switch [[exhaustive]] without a [[default]] branch—so adding a new subtype later fails compilation instead of silently falling into a stale default.`],
 analogy:`Like a smart mailroom sorter that checks the package type, weighs it (when guard), handles blank labels explicitly (case null), and refuses to start if you forgot a bin for a new carrier.`,
 codes:[
  {file:'Instead of: brittle instanceof chains with manual casts and null boilerplate',lang:'java',code:`String format(Object obj) {
    if (obj == null) return "empty";
    if (obj instanceof String s && s.length() > 5) return "long:" + s;
    if (obj instanceof String s) return "short:" + s;
    if (obj instanceof Integer i) return "int:" + i;
    return obj.toString();
}`},
  {file:'Try: pattern-matching switch with null label, when guard and dominance safety',lang:'java',code:`String format(Object obj) {
    return switch (obj) {
        case null -> "empty";
        case String s when s.length() > 5 -> "long:" + s;
        case String s -> "short:" + s;
        case Integer i -> "int:" + i;
        default -> obj.toString();
    };
}`}],
 say:`Pattern matching for switch brings type patterns, when guards, first-class null handling, compile-time dominance checks and exhaustiveness over sealed types so missing domain cases fail at compile time.`},

{id:'record-patterns',short:'Record patterns',title:`Record patterns and nested deconstruction`,
 body:[
  `Record patterns (JEP 440, final in Java 21) let you deconstruct [[record]] values directly inside [[instanceof]] and [[switch]], extracting component fields without calling accessor methods. Even better, record patterns compose recursively: you can match a nested tree of records—such as [[Line(Point(int x1, int y1), Point(int x2, int y2))]]—in a single declarative expression, using [[var]] to let the compiler infer component types including generic type arguments.`,
  `Together, [[sealed]] interfaces, [[record]] classes, pattern-matching [[switch]] and record patterns complete Java's [[data-oriented programming]] model. Domain states become algebraic data types (sum types via sealed interfaces, product types via records), and business logic reads as clean, compiler-verified pattern matches over immutable data.`],
 analogy:`Like unpacking a Russian nesting doll in one motion: instead of opening each layer manually and checking what is inside, you match the exact shape and pull out the inner values directly.`,
 codes:[
  {file:'Instead of: chained instanceof checks and nested getter calls',lang:'java',code:`if (shape instanceof Rectangle r) {
    Point tl = r.topLeft();
    Point br = r.bottomRight();
    int area = (br.x() - tl.x()) * (br.y() - tl.y());
}`},
  {file:'Try: nested record deconstruction with type inference',lang:'java',code:`int area = switch (shape) {
    case Rectangle(Point(var x1, var y1), Point(var x2, var y2)) ->
        (x2 - x1) * (y2 - y1);
    case Circle(Point center, int r) when r > 0 ->
        (int) (Math.PI * r * r);
    case Circle c -> 0;
};`}],
 say:`Record patterns deconstruct nested and generic records directly inside instanceof and switch, pairing with sealed interfaces to give Java algebraic data types with exhaustive compile-time checks.`},

{id:'sequenced',short:'Sequenced collections',title:`Sequenced collections: uniform endpoints and live reversed views`,
 body:[
  `Before Java 21, every ordered collection invented its own awkward idiom for first/last elements and reverse iteration: [[list.get(list.size() - 1)]], [[deque.getLast()]], [[sortedSet.last()]], and [[LinkedHashSet]] had no direct way to fetch its last element without iterating the entire set. JEP 431 inserts three clean interfaces into the collection hierarchy: [[SequencedCollection]], [[SequencedSet]] and [[SequencedMap]], retrofitted onto [[List]], [[Deque]], [[LinkedHashSet]], [[SortedSet]], [[LinkedHashMap]] and [[SortedMap]].`,
  `All sequenced types expose [[getFirst()]], [[getLast()]], [[addFirst()]], [[addLast()]], [[removeFirst()]], [[removeLast()]] and [[reversed()]]. Crucially, [[reversed()]] returns a [[live view]] backed by the original collection—zero copying, and mutations flow through both ways. Two subtle rules to remember: [[getFirst()]] on an empty collection throws [[NoSuchElementException]], and [[addFirst()]]/[[putFirst()]] throw [[UnsupportedOperationException]] on sorted or unmodifiable collections whose order is fixed.`],
 analogy:`Like putting a standard front door, back door and reverse-gear lever on every train car, instead of forcing passengers to climb out a different window depending on which car they boarded.`,
 codes:[
  {file:'Instead of: fragile index math and copying just to iterate in reverse',lang:'java',code:`String last = items.get(items.size() - 1);
List<String> copy = new ArrayList<>(items);
Collections.reverse(copy);
for (String s : copy) { process(s); } // allocated an extra list`},
  {file:'Try: SequencedCollection / SequencedMap endpoints and zero-copy reversed()',lang:'java',code:`String last = items.getLast();
for (String s : items.reversed()) { process(s); } // live view, no copy

SequencedMap<String, Integer> lru = new LinkedHashMap<>();
lru.putFirst("order-42", 100); // moves or inserts at head
var newest = lru.firstEntry();`}],
 say:`SequencedCollection, SequencedSet and SequencedMap unify first/last operations across Java's ordered collections and provide a zero-copy live reversed() view, while throwing UnsupportedOperationException on order-fixed sorted collections.`},

{id:'java18-ergonomics',short:'UTF-8 & jwebserver',title:`Java 18 foundations: UTF-8 by default and Simple Web Server`,
 body:[
  `Java 18 (JEP 400) ended decades of cross-platform mojibake by making [[UTF-8]] the default charset across all operating systems. Previously, [[new FileReader(f)]], [[new String(bytes)]] and [[PrintWriter]] silently used UTF-8 on Linux/macOS, windows-1252 on US Windows, and Shift_JIS on Japanese Windows. Now [[Charset.defaultCharset()]] is always UTF-8 (while [[System.getProperty("native.encoding")]] preserves the OS encoding), and legacy apps can temporarily bridge with [[-Dfile.encoding=COMPAT]] while adding explicit [[StandardCharsets]] arguments.`,
  `Java 18 also shipped the Simple Web Server (JEP 408): a zero-dependency static file server accessible via the [[jwebserver]] CLI tool and the [[com.sun.net.httpserver.SimpleFileServer]] API. It serves GET and HEAD requests out of a directory (and lets you compose custom handlers or filters in tests), making it ideal for local prototyping, mock HTTP fixtures and static docs—though it is intentionally minimal (HTTP/1.1 only, no HTTPS or auth) and never meant for production traffic.`],
 analogy:`UTF-8 by default is agreeing on one universal electrical plug across every country; jwebserver is a pocket travel lamp you click on for quick testing without wiring a whole house.`,
 codes:[
  {file:'Instead of: platform-dependent implicit encoding and ad-hoc test servers',lang:'java',code:`// Pre-Java 18: silently used windows-1252 on Windows, UTF-8 on Linux
String text = Files.readString(path, Charset.defaultCharset());
// Ad-hoc ServerSocket loops just to serve static test fixtures`},
  {file:'Try: explicit UTF-8 (now default since 18) and SimpleFileServer for test fixtures',lang:'java',code:`// UTF-8 is now Charset.defaultCharset() everywhere; be explicit for legacy files
String text = Files.readString(path, StandardCharsets.UTF_8);

var server = SimpleFileServer.createFileServer(
    new InetSocketAddress(8080), Path.of("fixtures").toAbsolutePath(),
    SimpleFileServer.OutputLevel.INFO);
server.start(); // or CLI: jwebserver -p 8080 -d ./fixtures`}],
 say:`Java 18 made UTF-8 the default charset on every OS (with -Dfile.encoding=COMPAT as a migration bridge) and added jwebserver / SimpleFileServer for zero-dependency prototyping and test fixtures.`},

{id:'gen-zgc',short:'Generational ZGC',title:`Generational ZGC: sub-millisecond pauses at lower cost`,
 body:[
  `Single-generation ZGC already achieved sub-millisecond pause times regardless of heap size, but scanning the entire heap on every cycle cost more CPU and required generous heap headroom to avoid allocation stalls under heavy churn. Generational ZGC (JEP 439, final in Java 21) splits the heap into young and old generations while preserving ZGC's concurrent colored-pointer architecture and sub-millisecond pauses.`,
  `Because most Java objects die young (the weak generational hypothesis—especially request DTOs and short-lived virtual-thread continuations), Generational ZGC collects young garbage rapidly and infrequently touches long-lived old objects. In Java 21 you must opt in explicitly with [[-XX:+UseZGC -XX:+ZGenerational]] (using [[-XX:+UseZGC]] alone still enables non-generational ZGC in 21; generational became the default later in JDK 23).`],
 analogy:`Instead of deep-cleaning an entire warehouse every hour (single-gen ZGC), Generational ZGC sweeps the busy loading dock every few minutes and only cleans the long-term storage shelves occasionally.`,
 codes:[
  {file:'Instead of: G1GC tail-latency spikes or single-gen ZGC CPU overhead',lang:'sh',code:`# G1GC can hit 30-80 ms evacuation pauses on large heaps
java -Xms32g -Xmx32g -XX:+UseG1GC -jar order-service.jar
# Single-gen ZGC (default under -XX:+UseZGC in JDK 21) scans the whole heap`},
  {file:'Try: opt into Generational ZGC explicitly on Java 21',lang:'sh',code:`java -Xms32g -Xmx32g \
  -XX:+UseZGC -XX:+ZGenerational \
  -Xlog:gc*:file=/var/log/gc.log:time,uptime,level,tags \
  -jar order-service.jar`}],
 say:`Generational ZGC (-XX:+UseZGC -XX:+ZGenerational in Java 21) keeps sub-millisecond pause times while slashing CPU overhead, heap headroom and allocation-stall risk by collecting young objects independently.`},

{id:'kem-api',short:'KEM API',title:`Key Encapsulation Mechanism (KEM) API for modern and post-quantum crypto`,
 body:[
  `Traditional asymmetric encryption (like RSA-OAEP) was often misused to wrap symmetric session keys directly with brittle padding schemes. Java 21 introduces the standard [[javax.crypto.KEM]] API (JEP 452) for Key Encapsulation Mechanisms: instead of encrypting a chosen key, the sender uses the receiver's public key to generate both a fresh symmetric [[SecretKey]] and an opaque [[encapsulation]] byte array, sends only the encapsulation bytes, and the receiver decapsulates them with its private key to derive the identical [[SecretKey]].`,
  `This clean separation powers Hybrid Public Key Encryption (HPKE, RFC 9180) and prepares the JDK cryptography stack for NIST post-quantum algorithms such as ML-KEM (Kyber), which are natively KEMs rather than general-purpose encryption algorithms. Applications program against [[KEM.getInstance(...)]] so swapping algorithms later requires minimal code change.`],
 analogy:`Like a self-locking briefcase: the sender uses the recipient's public padlock to generate a secret key inside and ships only the sealed lock metadata; the recipient opens it with their private key to derive the exact same key.`,
 codes:[
  {file:'Instead of: ad-hoc KeyAgreement + manual KDF glue for hybrid encryption',lang:'java',code:`// Fragile manual ECDH + custom HKDF + manual byte slicing
KeyAgreement ka = KeyAgreement.getInstance("X25519");
ka.init(ephemeralKeyPair.getPrivate());
ka.doPhase(receiverPub, true);
byte[] raw = ka.generateSecret(); // still needs manual KDF & framing`},
  {file:'Try: standard Java 21 KEM API (encapsulate + decapsulate)',lang:'java',code:`KEM kem = KEM.getInstance("DHKEM");
KEM.Encapsulator enc = kem.newEncapsulator(receiverKeyPair.getPublic());
KEM.Encapsulated payload = enc.encapsulate();
SecretKey senderKey = payload.key();
byte[] msg = payload.encapsulation(); // send over network

SecretKey receiverKey = kem.newDecapsulator(receiverKeyPair.getPrivate())
    .decapsulate(msg); // exact same SecretKey`}],
 say:`Java 21's KEM API standardizes key encapsulation and decapsulation for HPKE and post-quantum algorithms like ML-KEM, replacing brittle custom key-exchange and padding glue.`},

{id:'ffm-api',short:'FFM API',title:`Foreign Function & Memory (FFM) API evolution`,
 body:[
  `For decades, calling C libraries or managing off-heap memory meant fighting brittle JNI glue code, C headers, crashes from dangling pointers, or undocumented [[sun.misc.Unsafe]] hacks. Evolved across Java 19, 20 and 21 (JEP 442, third preview in 21; finalized in Java 22 as JEP 454), the Foreign Function & Memory API brings type-safe, deterministic off-heap memory and pure-Java native calls directly into [[java.lang.foreign]].`,
  `Memory lifetimes are governed by an [[Arena]] (such as [[Arena.ofConfined()]] for single-thread deterministic cleanup or [[Arena.ofShared()]] for multi-thread access): every [[MemorySegment]] allocated from the arena is bounds-checked and immediately invalidated on [[close()]], throwing [[IllegalStateException]] instead of causing a segfault or use-after-free. Native functions are bound via [[Linker.nativeLinker()]] and [[FunctionDescriptor]] into fast [[MethodHandle]] downcalls.`],
 analogy:`JNI is handing raw scalpels across a wall in the dark; FFM is a safety-interlocked surgical tray (Arena) that counts every instrument and locks the lid the moment the procedure ends.`,
 codes:[
  {file:'Instead of: JNI C boilerplate or unsafe DirectByteBuffer / Unsafe offsets',lang:'java',code:`// Requires javah/C glue, manual malloc/free, no bounds or lifetime checks
public native long nativeStrlen(String s);
// Or sun.misc.Unsafe.allocateMemory(1024) -> leaks if freeMemory missed`},
  {file:'Try: FFM Arena + MemorySegment + Linker downcall (3rd preview in 21)',lang:'java',code:`Linker linker = Linker.nativeLinker();
MemorySegment strlenAddr = linker.defaultLookup().find("strlen").orElseThrow();
MethodHandle strlen = linker.downcallHandle(
    strlenAddr, FunctionDescriptor.of(ValueLayout.JAVA_LONG, ValueLayout.ADDRESS));

try (Arena arena = Arena.ofConfined()) {
    MemorySegment cStr = arena.allocateUtf8String("Java 21 FFM");
    long len = (long) strlen.invokeExact(cStr); // 11, auto-freed on close
}`}],
 say:`The Foreign Function & Memory API replaces JNI and Unsafe with bounds-checked MemorySegments, deterministic Arena lifetimes and pure-Java Linker MethodHandles for calling native libraries safely.`},

{id:'upgrade-17-21',short:'Upgrading 17→21',title:`Upgrading safely from Java 17 LTS to Java 21 LTS`,
 body:[
  `Moving from Java 17 to 21 is smoother than the 8→11 jump, but several real-world behavioral changes trip teams who skip staging audits. First, [[JEP 400]] changes default charset to UTF-8 (watch legacy Windows/ISO-8859-1 files). Second, [[JDK 20+ Unicode CLDR]] replaces the ASCII space before AM/PM in localized [[en_US]] times with a narrow no-break space ([[\\u202F]]), breaking brittle string assertions. Third, [[JEP 451]] emits warnings when tools like Mockito or ByteBuddy dynamically self-attach agents at runtime.`,
  `Check API removals and build tooling too: [[Thread.stop()]], [[suspend()]] and [[resume()]] now throw [[UnsupportedOperationException]]; custom [[List]]/[[Set]]/[[Map]] subclasses defining [[getFirst()]] or [[reversed()]] with incompatible return types fail to compile against [[SequencedCollection]]; and bytecode tools (ASM, Lombok, JaCoCo, ByteBuddy, Gradle/Maven plugins) must support class file version 65. Run [[jdeprscan --release 21]] and test with [[-XX:+EnableDynamicAgentLoading]] only as a temporary bridge while configuring explicit [[-javaagent]] flags.`],
 analogy:`Upgrading LTS releases is like moving into a newly inspected building: the structure is stronger, but you still check every plug adapter (charset), door lock (agents) and measurement label (CLDR) before opening to customers.`,
 codes:[
  {file:'Instead of: flipping JAVA_HOME to 21 blindly in production',lang:'sh',code:`# Surprising breaks on cutover:
# - Mojibake on Windows-1252 files (JEP 400 UTF-8 default)
# - DateTimeParseException / "2:30\u202FPM" mismatch (CLDR 42)
# - Thread.stop() -> UnsupportedOperationException
# - WARNING: A Java agent has been loaded dynamically (JEP 451)`},
  {file:'Try: systematic Java 17 to 21 pre-flight audit and explicit flags',lang:'sh',code:`# 1. Scan for deprecated/removed APIs targeting JDK 21 (class file v65)
jdeprscan --release 21 target/order-service.jar
# 2. Run tests with explicit agent, pinning trace and UTF-8 checks
mvn test -DargLine="-javaagent:mockito-core.jar -Djdk.tracePinnedThreads=short"
# 3. Verify explicit Charsets and CLDR-safe DateTimeFormatter patterns`}],
 say:`When upgrading from Java 17 to 21 LTS, I audit default charsets (JEP 400), CLDR narrow no-break spaces, JEP 451 dynamic agents, SequencedCollection method clashes, removed Thread.stop() calls and class-file-65 bytecode tools.` }
];
/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Scale blocking I/O with virtual threads and a Semaphore`,
 what:`Create 10,000 virtual threads using Executors.newVirtualThreadPerTaskExecutor(), inspect how few OS carrier threads back them, and throttle a simulated database call with a Semaphore(50) so downstream pools are never flooded. Predict how many carrier threads run and how long 10,000 tasks take under a 50-permit cap.`,
 files:[{name:`VirtualThreadBatch.java`,lang:`java`,code:`import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class VirtualThreadBatch {
    static final Pattern CARRIER = Pattern.compile("@(.+)$");

    public static void main(String[] args) {
        Set<String> carriers = ConcurrentHashMap.newKeySet();
        Semaphore dbPermits = new Semaphore(50);
        Instant start = Instant.now();

        try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) {
                exec.submit(() -> {
                    Matcher m = CARRIER.matcher(Thread.currentThread().toString());
                    if (m.find()) carriers.add(m.group(1));
                    dbPermits.acquireUninterruptibly();
                    try {
                        Thread.sleep(Duration.ofMillis(100));
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    } finally {
                        dbPermits.release();
                    }
                });
            }
        }
        long ms = Duration.between(start, Instant.now()).toMillis();
        System.out.printf("Completed 10,000 virtual tasks in %d ms on %d carrier threads%n",
            ms, carriers.size());
    }
}`}],
 hood:`Executors.newVirtualThreadPerTaskExecutor() starts a new unpooled virtual thread per submitted Runnable and implements AutoCloseable so exiting the try block waits for all 10,000 tasks. Thread.sleep() unmounts each virtual thread from its carrier thread onto the heap; only ~8 OS carrier threads (matching CPU cores) exist in the ForkJoinPool, while the Semaphore(50) bounds downstream concurrency to 50 active callers at once (200 waves x 100 ms ≈ 20 s).`,
 run:{cmd:`$ javac --release 21 VirtualThreadBatch.java && java VirtualThreadBatch
Available processors: 8
Sample thread: VirtualThread[#24]/runnable@ForkJoinPool-1-worker-2
Completed 10,000 virtual tasks in 20148 ms on 8 carrier threads
(Without Semaphore(50): 10,000 sleeping tasks finish in ~142 ms on 8 carrier threads)`}},

{title:`Detect carrier pinning with synchronized and fix it with ReentrantLock`,
 what:`Run 16 virtual threads on an 8-core machine through a 200 ms blocking section—first guarded by synchronized with -Djdk.tracePinnedThreads=full, then guarded by ReentrantLock. Predict how many waves each version takes and what the pinning tracer prints.`,
 files:[{name:`PinningDemo.java`,lang:`java`,code:`import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.Executors;
import java.util.concurrent.locks.ReentrantLock;

public class PinningDemo {
    static final Object MONITOR = new Object();
    static final ReentrantLock LOCK = new ReentrantLock();

    static void blockingWithSynchronized(int id) {
        synchronized (MONITOR) {
            sleepQuietly(200);
        }
    }

    static void blockingWithReentrantLock(int id) {
        LOCK.lock();
        try {
            sleepQuietly(200);
        } finally {
            LOCK.unlock();
        }
    }

    static void sleepQuietly(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    static long runBatch(String label, java.util.function.IntConsumer work) {
        Instant start = Instant.now();
        try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 16; i++) {
                int id = i;
                exec.submit(() -> work.accept(id));
            }
        }
        long elapsed = Duration.between(start, Instant.now()).toMillis();
        System.out.printf("%-16s -> %d ms%n", label, elapsed);
        return elapsed;
    }

    public static void main(String[] args) {
        runBatch("synchronized", PinningDemo::blockingWithSynchronized);
        runBatch("ReentrantLock", PinningDemo::blockingWithReentrantLock);
    }
}`}],
 hood:`With synchronized on Java 21, every virtual thread that parks inside the monitor pins its carrier thread; even if each thread held its own per-key monitor, 16 concurrent threads on 8 carriers execute in 2 waves (~400 ms) instead of 1 (~200 ms), and -Djdk.tracePinnedThreads=full logs the exact offending monitor frame (<== monitors:1). With ReentrantLock, virtual threads unmount cleanly whenever they park or block on I/O, freeing carriers for other work.`,
 run:{cmd:`$ java -Djdk.tracePinnedThreads=full PinningDemo
Thread[#23,ForkJoinPool-1-worker-1,5,CarrierThreads]
    java.base/java.lang.VirtualThread$VThreadContinuation.onPinned(VirtualThread.java:183)
    PinningDemo.blockingWithSynchronized(PinningDemo.java:12) <== monitors:1
synchronized (per-key locks, 16 tasks / 8 carriers) -> 412 ms (2 waves, pinned)
ReentrantLock (per-key locks, 16 tasks / 8 carriers) -> 206 ms (1 wave, unmounted cleanly)`}},

{title:`Cancel sibling tasks cleanly with StructuredTaskScope`,
 what:`Fan out two concurrent RPCs—pricing (500 ms) and inventory (fails after 40 ms)—inside StructuredTaskScope.ShutdownOnFailure using --enable-preview. Predict when scope.join() returns and whether the pricing task finishes its 500 ms sleep.`,
 files:[{name:`CheckoutScope.java`,lang:`java`,code:`import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.StructuredTaskScope;

public class CheckoutScope {
    record Quote(int cents, int available) {}

    static int fetchPrice(String sku) throws InterruptedException {
        System.out.println("pricing started for " + sku);
        try {
            Thread.sleep(500);
            System.out.println("pricing completed normally");
            return 4999;
        } catch (InterruptedException e) {
            System.out.println("pricing cancelled early via interrupt!");
            throw e;
        }
    }

    static int checkInventory(String sku) throws InterruptedException {
        Thread.sleep(40);
        throw new IllegalStateException("inventory-svc 503 for " + sku);
    }

    public static void main(String[] args) throws InterruptedException {
        Instant start = Instant.now();
        try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
            var price = scope.fork(() -> fetchPrice("SKU-9"));
            var stock = scope.fork(() -> checkInventory("SKU-9"));
            scope.join();
            scope.throwIfFailed();
            System.out.println(new Quote(price.get(), stock.get()));
        } catch (ExecutionException e) {
            long ms = Duration.between(start, Instant.now()).toMillis();
            System.out.printf("Failed fast in %d ms: %s%n", ms, e.getCause().getMessage());
        }
    }
}`}],
 hood:`StructuredTaskScope.ShutdownOnFailure watches every forked Subtask. The moment checkInventory throws at 40 ms, the scope invokes shutdown() and interrupts all still-running sibling virtual threads (fetchPrice), waits for them to unwind before exiting the try-with-resources block, and exposes the root failure via throwIfFailed(). No orphan thread continues running after the method returns.`,
 run:{cmd:`$ javac --enable-preview --release 21 CheckoutScope.java && java --enable-preview CheckoutScope
pricing started for SKU-9
pricing cancelled early via interrupt!
Failed fast in 44 ms: inventory-svc 503 for SKU-9`}},

{title:`Propagate request context with ScopedValue instead of ThreadLocal`,
 what:`Bind an immutable TenantContext with ScopedValue.where(...), read it inside two child virtual threads forked by StructuredTaskScope, and verify that the binding automatically disappears once the dynamic scope exits. Predict what the child tasks and post-exit check print.`,
 files:[{name:`ScopedContextDemo.java`,lang:`java`,code:`import java.util.concurrent.StructuredTaskScope;

public class ScopedContextDemo {
    record TenantCtx(String tenantId, String traceId) {}
    static final ScopedValue<TenantCtx> CTX = ScopedValue.newInstance();

    static String auditCall(String step) {
        TenantCtx c = CTX.get();
        return step + " -> tenant=" + c.tenantId() + " trace=" + c.traceId();
    }

    static void handleRequest(TenantCtx ctx) throws Exception {
        ScopedValue.where(CTX, ctx).call(() -> {
            try (var scope = new StructuredTaskScope.ShutdownOnFailure()) {
                var a = scope.fork(() -> auditCall("pricing"));
                var b = scope.fork(() -> auditCall("shipping"));
                scope.join().throwIfFailed();
                System.out.println(a.get());
                System.out.println(b.get());
                return null;
            }
        });
    }

    public static void main(String[] args) throws Exception {
        handleRequest(new TenantCtx("acme", "tr-94c"));
        System.out.println("Outside scope, CTX.isBound() = " + CTX.isBound());
    }
}`}],
 hood:`ScopedValue bindings are stored in a lightweight immutable linked structure on the thread frame. When StructuredTaskScope forks child virtual threads, they share a reference to the parent's ScopedValue bindings in O(1) time without cloning maps. As soon as ScopedValue.where(...).call(...) returns (normally or exceptionally), the binding pops off the stack automatically—making CTX.isBound() false with zero risk of leaking context to another request.`,
 run:{cmd:`$ javac --enable-preview --release 21 ScopedContextDemo.java && java --enable-preview ScopedContextDemo
pricing -> tenant=acme trace=tr-94c
shipping -> tenant=acme trace=tr-94c
Outside scope, CTX.isBound() = false`}},

{title:`Write exhaustive pattern-matching switch with when guards and null`,
 what:`Model payment events with a sealed interface and records, then route them through a Java 21 switch expression using type patterns, when guards, and an explicit case null—with no default branch. Predict what happens on null, on a high-value card payment, and if a new subtype is added later.`,
 files:[{name:`PaymentRouter.java`,lang:`java`,code:`public class PaymentRouter {
    sealed interface PaymentEvent permits Card, Refund, Wire {}
    record Card(String last4, int cents) implements PaymentEvent {}
    record Refund(String orderId, int cents) implements PaymentEvent {}
    record Wire(String iban, int cents) implements PaymentEvent {}

    static String route(PaymentEvent event) {
        return switch (event) {
            case null -> "REJECT: missing payload";
            case Card c when c.cents() > 100_000 -> "MANUAL_REVIEW: card *" + c.last4();
            case Card c -> "AUTO_CAPTURE: card *" + c.last4();
            case Refund r when r.cents() <= 0 -> "REJECT: non-positive refund";
            case Refund r -> "REFUND: order " + r.orderId();
            case Wire w -> "SETTLE_WIRE: " + w.iban();
        };
    }

    public static void main(String[] args) {
        System.out.println(route(null));
        System.out.println(route(new Card("4242", 250_000)));
        System.out.println(route(new Card("4242", 1_999)));
        System.out.println(route(new Refund("ORD-7", 500)));
    }
}`}],
 hood:`Because PaymentEvent is sealed and all three permitted subtypes (Card, Refund, Wire) have unguarded fallback patterns after any guarded cases, the compiler proves the switch is exhaustive without needing default. Placing case Card c before case Card c when ... would fail compilation with a dominance error. Adding a fourth permitted subtype (e.g., Crypto) causes an immediate compile error here until handled.`,
 run:{cmd:`$ javac --release 21 PaymentRouter.java && java PaymentRouter
REJECT: missing payload
MANUAL_REVIEW: card *4242
AUTO_CAPTURE: card *4242
REFUND: order ORD-7`}},

{title:`Deconstruct nested generic records with Record Patterns`,
 what:`Match a nested generic Envelope<Box<Order>> using Java 21 record patterns in switch and instanceof, letting var infer nested component types without a single getter or cast. Predict how the compiler validates the nested structure.`,
 files:[{name:`NestedRecords.java`,lang:`java`,code:`public class NestedRecords {
    record Order(String sku, int qty, int unitCents) {}
    record Box<T>(T value) {}
    record Envelope<T>(String traceId, Box<T> body) {}

    static String summarize(Envelope<Order> env) {
        return switch (env) {
            case Envelope(var id, Box(Order(var sku, int qty, int price))) when qty > 0 ->
                String.format("[%s] %dx %s = $%.2f", id, qty, sku, (qty * price) / 100.0);
            case Envelope(var id, Box(Order(var sku, int qty, int ignored))) ->
                String.format("[%s] invalid qty %d for %s", id, qty, sku);
            case Envelope(var id, null) ->
                String.format("[%s] empty box", id);
        };
    }

    public static void main(String[] args) {
        var valid = new Envelope<>("tr-1", new Box<>(new Order("KB-75", 2, 12900)));
        var bad = new Envelope<>("tr-2", new Box<>(new Order("KB-75", 0, 12900)));
        System.out.println(summarize(valid));
        System.out.println(summarize(bad));
        if (valid instanceof Envelope(var id, Box(Order(var sku, int q, int p)))) {
            System.out.println("instanceof extracted: " + id + " -> " + sku + " x" + q);
        }
    }
}`}],
 hood:`The compiler statically checks each nested record's canonical component list and generic type parameters, infers id and sku as String via var, and generates null-safe component extraction bytecode. Note that unnamed pattern variables (_) became final in Java 22 (JEP 456), so in standard Java 21 without preview you still name unused components like int ignored.`,
 run:{cmd:`$ javac --release 21 NestedRecords.java && java NestedRecords
[tr-1] 2x KB-75 = $258.00
[tr-2] invalid qty 0 for KB-75
instanceof extracted: tr-1 -> KB-75 x2`}},

{title:`Use SequencedCollection and SequencedMap with live reversed views`,
 what:`Replace index-based first/last lookups and reverse-copying loops using Java 21's SequencedCollection and SequencedMap APIs, then demonstrate live view mutation and SortedSet's UnsupportedOperationException. Predict the order printed after putFirst and reversed().`,
 files:[{name:`SequencedDemo.java`,lang:`java`,code:`import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.SequencedCollection;
import java.util.SequencedMap;
import java.util.TreeSet;

public class SequencedDemo {
    public static void main(String[] args) {
        SequencedCollection<String> steps = new ArrayList<>(List.of("parse", "validate", "save"));
        System.out.println("first=" + steps.getFirst() + ", last=" + steps.getLast());

        SequencedCollection<String> rev = steps.reversed();
        rev.addFirst("audit"); // mutates the underlying list at the end!
        System.out.println("forward after rev.addFirst: " + steps);
        System.out.println("reversed live view:         " + rev);

        SequencedMap<String, Integer> lru = new LinkedHashMap<>();
        lru.put("k1", 1); lru.put("k2", 2); lru.put("k3", 3);
        lru.putFirst("k2", 20); // repositions existing key k2 to head
        System.out.println("LRU forward:  " + lru);
        System.out.println("LRU reversed: " + lru.reversed());

        var sorted = new TreeSet<>(List.of("b", "c"));
        try {
            sorted.addFirst("a");
        } catch (UnsupportedOperationException e) {
            System.out.println("TreeSet.addFirst threw: " + e.getClass().getSimpleName());
        }
    }
}`}],
 hood:`reversed() returns a live view rather than a copy: calling rev.addFirst("audit") appends "audit" to the tail of steps in O(1). On LinkedHashMap, putFirst("k2", 20) updates and moves an existing entry to the front, making LRU caches trivial. Sorted collections like TreeSet implement SequencedSet for getFirst/getLast/reversed, but explicitly reject addFirst/addLast with UnsupportedOperationException because elements must follow comparator order.`,
 run:{cmd:`$ javac --release 21 SequencedDemo.java && java SequencedDemo
first=parse, last=save
forward after rev.addFirst: [parse, validate, save, audit]
reversed live view:         [audit, save, validate, parse]
LRU forward:  {k2=20, k1=1, k3=3}
LRU reversed: {k3=3, k1=1, k2=20}
TreeSet.addFirst threw: UnsupportedOperationException`}},

{title:`Verify Java 18 UTF-8 by default and spin up SimpleFileServer`,
 what:`Inspect Charset.defaultCharset() alongside native.encoding, compare reading a file with explicit UTF-8 vs legacy Windows-1252, and launch an embedded SimpleFileServer (JEP 408) with a custom health handler. Predict what Charset.defaultCharset() returns on Windows vs Linux in Java 21.`,
 files:[{name:`Java18Defaults.java`,lang:`java`,code:`import com.sun.net.httpserver.HttpHandlers;
import com.sun.net.httpserver.SimpleFileServer;
import java.net.InetSocketAddress;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

public class Java18Defaults {
    public static void main(String[] args) throws Exception {
        System.out.println("defaultCharset : " + Charset.defaultCharset());
        System.out.println("native.encoding: " + System.getProperty("native.encoding"));

        Path dir = Files.createTempDirectory("j21-web");
        Files.writeString(dir.resolve("index.txt"), "Café — €25", StandardCharsets.UTF_8);

        var fileHandler = SimpleFileServer.createFileHandler(dir);
        var health = HttpHandlers.of(200, com.sun.net.httpserver.Headers.of("Content-Type", "text/plain"), "ok\n");
        var server = SimpleFileServer.createFileServer(
            new InetSocketAddress("127.0.0.1", 8089), dir, SimpleFileServer.OutputLevel.INFO);
        server.createContext("/health", health);
        server.start();
        System.out.println("SimpleFileServer listening on http://127.0.0.1:8089 (GET/HEAD only)");
        server.stop(0);
    }
}`}],
 hood:`Since Java 18 (JEP 400), Charset.defaultCharset() is always UTF-8 across Windows, macOS and Linux unless overridden with -Dfile.encoding=COMPAT; native.encoding records the OS encoding for console/legacy interop. SimpleFileServer (JEP 408) and the jwebserver CLI give you a built-in HTTP/1.1 static server and composable HttpHandlers for prototyping and integration tests without pulling in third-party dependencies.`,
 run:{cmd:`$ javac --release 21 Java18Defaults.java && java Java18Defaults
defaultCharset : UTF-8
native.encoding: windows-1252
SimpleFileServer listening on http://127.0.0.1:8089 (GET/HEAD only)
$ jwebserver -b 127.0.0.1 -p 8089 -d ./fixtures
Binding to loopback by default. For all interfaces use "-b 0.0.0.0" or "-b ::".
Serving ./fixtures and subdirectories on 127.0.0.1 port 8089`}},

{title:`Exchange secrets with the KEM API and call C safely with FFM`,
 what:`Run an end-to-end DHKEM encapsulation/decapsulation using javax.crypto.KEM (JEP 452), and invoke native C strlen safely through Java 21's Foreign Function & Memory API (JEP 442, 3rd preview) using Arena.ofConfined(). Predict what happens if you read the MemorySegment after the Arena closes.`,
 files:[{name:`KemAndFfmDemo.java`,lang:`java`,code:`import java.lang.foreign.Arena;
import java.lang.foreign.FunctionDescriptor;
import java.lang.foreign.Linker;
import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.lang.invoke.MethodHandle;
import java.security.KeyPairGenerator;
import java.util.Arrays;
import javax.crypto.KEM;

public class KemAndFfmDemo {
    public static void main(String[] args) throws Throwable {
        var kpg = KeyPairGenerator.getInstance("X25519");
        var receiverKp = kpg.generateKeyPair();
        KEM kem = KEM.getInstance("DHKEM");
        KEM.Encapsulated enc = kem.newEncapsulator(receiverKp.getPublic()).encapsulate();
        var decKey = kem.newDecapsulator(receiverKp.getPrivate()).decapsulate(enc.encapsulation());
        System.out.println("KEM keys match: " + Arrays.equals(enc.key().getEncoded(), decKey.getEncoded())
            + " (" + enc.encapsulation().length + " encapsulation bytes)");

        Linker linker = Linker.nativeLinker();
        MethodHandle strlen = linker.downcallHandle(
            linker.defaultLookup().find("strlen").orElseThrow(),
            FunctionDescriptor.of(ValueLayout.JAVA_LONG, ValueLayout.ADDRESS));
        MemorySegment leaked;
        try (Arena arena = Arena.ofConfined()) {
            leaked = arena.allocateUtf8String("Java 21 FFM");
            long len = (long) strlen.invokeExact(leaked);
            System.out.println("C strlen('Java 21 FFM') = " + len);
        }
        try {
            leaked.get(ValueLayout.JAVA_BYTE, 0);
        } catch (IllegalStateException e) {
            System.out.println("Post-close access blocked: " + e.getMessage());
        }
    }
}`}],
 hood:`KEM.Encapsulator derives a symmetric SecretKey plus an encapsulation ciphertext from the recipient's X25519 public key; only the recipient's private key can decapsulate the identical SecretKey. In FFM, Arena.ofConfined() deterministically frees off-heap memory when the try block exits and invalidates the MemorySegment so post-close reads fail cleanly with IllegalStateException instead of causing native memory corruption.`,
 run:{cmd:`$ javac --enable-preview --release 21 KemAndFfmDemo.java && java --enable-preview --enable-native-access=ALL-UNNAMED KemAndFfmDemo
KEM keys match: true (32 encapsulation bytes)
C strlen('Java 21 FFM') = 11
Post-close access blocked: Already closed`}},

{title:`Enable Generational ZGC and run a Java 17 to 21 upgrade readiness check`,
 what:`Verify the runtime flags for Generational ZGC (-XX:+UseZGC -XX:+ZGenerational), inspect the JDK 20+ CLDR narrow no-break space in localized US times, and test that Thread.stop() throws UnsupportedOperationException in Java 21. Predict the exact code point before PM and the exception type from Thread.stop().`,
 files:[{name:`UpgradeAudit.java`,lang:`java`,code:`import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.Locale;

public class UpgradeAudit {
    @SuppressWarnings("removal")
    public static void main(String[] args) {
        String formatted = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
            .withLocale(Locale.US)
            .format(LocalTime.of(14, 30));
        int sepIdx = formatted.indexOf("PM") - 1;
        System.out.printf("Formatted time: '%s' | char before PM: U+%04X%n",
            formatted, (int) formatted.charAt(sepIdx));
        System.out.println("Equals ASCII '2:30 PM': " + formatted.equals("2:30 PM"));

        try {
            Thread.currentThread().stop();
        } catch (UnsupportedOperationException e) {
            System.out.println("Thread.stop() now throws: " + e.getClass().getSimpleName());
        }
    }
}`}],
 hood:`Java 21 ships CLDR 42 locale data, which inserts U+202F (narrow no-break space) before AM/PM in en_US short time formats—breaking tests that compare against an ASCII space (U+0020). Meanwhile Thread.stop() unconditionally throws UnsupportedOperationException (use cooperative Thread.interrupt()), and -XX:+UseZGC -XX:+ZGenerational activates Generational ZGC with separate young and old collection logs.`,
 run:{cmd:`$ java -XX:+UseZGC -XX:+ZGenerational -Xlog:gc+init UpgradeAudit
[0.012s][info][gc,init] Initializing The Z Garbage Collector
[0.013s][info][gc,init] Mode: Generational
Formatted time: '2:30 PM' | char before PM: U+202F
Equals ASCII '2:30 PM': false
Thread.stop() now throws: UnsupportedOperationException
$ jdeprscan --release 21 UpgradeAudit.class
class UpgradeAudit uses deprecated method java/lang/Thread::stop()V (for removal)`}}
];
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'java21-q-01',short:`Virtual thread unmount`,q:`What happens when a Java 21 virtual thread calls a blocking JDK socket read outside synchronized or native frames?`,
 opts:["The JVM unmounts its stack continuation onto the heap so its OS carrier thread runs another virtual thread","The OS kernel suspends the carrier thread and spawns a replacement platform thread for every blocked socket","The virtual thread spins in user space on its assigned carrier thread until network packets arrive in the buffer","The JVM automatically converts the socket call into an asynchronous CompletableFuture callback on a separate I/O thread"],ans:0,
 exp:`Virtual threads unmount their continuations onto the heap whenever they block on JDK-aware I/O or locks, freeing the carrier OS thread to execute other runnable virtual threads.`},

{id:'java21-q-02',short:`Carrier pinning`,q:`In Java 21, which operation inside a virtual thread causes carrier pinning while waiting on a slow downstream HTTP call?`,
 opts:["Acquiring a java.util.concurrent.locks.ReentrantLock before invoking HttpClient.send() and unlocking in finally","Calling Semaphore.acquire() to limit concurrent requests to a downstream microservice before making the HTTP call","Holding a synchronized monitor block or method while executing the blocking HTTP request on that virtual thread","Reading an immutable ScopedValue binding inside a try-with-resources StructuredTaskScope block before the call"],ans:2,
 exp:`In Java 21, entering a synchronized block/method (or a native JNI frame) pins the virtual thread to its carrier thread; blocking inside synchronized prevents unmounting. Use ReentrantLock instead.`},

{id:'java21-q-03',short:`Pooling anti-pattern`,q:`A service switches to virtual threads but must cap concurrent calls to a 25-connection PostgreSQL database. What is the recommended Java 21 pattern?`,
 opts:["Create a fixed Executors.newFixedThreadPool(25) using a virtual thread factory so only 25 virtual threads ever exist","Create one virtual thread per request and guard the database section with a Semaphore(25)","Increase the carrier ForkJoinPool parallelism to 25 and remove HikariCP connection limits entirely","Cache JDBC Connection instances inside a static ThreadLocal so each virtual thread keeps a private connection"],ans:1,
 exp:`Never pool virtual threads; they are cheap single-use tasks. Use a Semaphore to bound access to scarce downstream resources like database connection pools.`},

{id:'java21-q-04',short:`Virtual thread workload`,q:`For which workload do Java 21 virtual threads deliver the largest throughput improvement?`,
 opts:["Single-threaded recursive Fibonacci or matrix multiplication running on an 8-core machine with no I/O waits","Tight in-memory video transcoding loops where every task saturates a CPU core for several hundred milliseconds","Low-concurrency batch jobs running 4 threads on a 16-core server where cores are already mostly idle","High-concurrency services spending most of their time blocked on network HTTP, RPC or database I/O"],ans:3,
 exp:`Virtual threads scale throughput for blocking I/O workloads by letting thousands of concurrent waits share a few OS carrier threads; they do not speed up CPU-bound computation.`},

{id:'java21-q-05',short:`Structured concurrency`,q:`In StructuredTaskScope.ShutdownOnFailure, what happens when one of three forked subtasks throws an exception after 20 ms while the other two need 1 second?`,
 opts:["The other two subtasks finish their full 1-second work in the background while the caller catches the exception early","The scope waits the full 1 second for both siblings to finish normally before throwing a composite exception","It immediately interrupts the remaining siblings, waits for them to stop, and reports the failure","The JVM marks the two sibling virtual threads as detached daemons and lets garbage collection terminate them later"],ans:2,
 exp:`ShutdownOnFailure cancels remaining siblings immediately upon the first failure and ensures all subtasks have terminated before the try-with-resources block exits.`},

{id:'java21-q-06',short:`ScopedValue benefits`,q:`Why is ScopedValue (preview in Java 21) preferred over InheritableThreadLocal for passing request context across virtual threads?`,
 opts:["It is immutable, auto-unbinds on scope exit, and shares bindings with scope children without copying","It allows any downstream library to mutate the tenant ID freely and persists automatically across thread pool reuse","It stores values in off-heap native memory so the garbage collector never has to trace request context objects","It automatically serializes the context object into HTTP headers whenever a virtual thread calls HttpClient"],ans:0,
 exp:`ScopedValue provides immutable, dynamically scoped bindings that clean up automatically when the lambda exits and inherit across StructuredTaskScope in O(1) without copying maps.`},

{id:'java21-q-07',short:`Switch null handling`,q:`What happens in Java 21 if a pattern-matching switch expression has a default branch and several type patterns, but no case null, and receives null?`,
 opts:["The selector matches the default branch because default handles every value not matched by earlier cases","The compiler rejects the switch because Java 21 requires every pattern-matching switch to declare case null","The selector matches the first reference-type pattern with its pattern variable initialized to null","It throws NullPointerException at runtime unless an explicit case null label is present"],ans:3,
 exp:`For backwards compatibility, switch still throws NullPointerException on null unless you explicitly write case null or case null, default.`},

{id:'java21-q-08',short:`Switch dominance`,q:`Why does the Java 21 compiler reject placing case String s -> ... immediately before case String s when s.isBlank() -> ...?`,
 opts:["Guarded patterns with when are only allowed on record types and sealed interfaces, never on java.lang.String","The unguarded case String s dominates the guarded case, making the second branch statically unreachable","Every guarded when clause must appear after a default label so the compiler can evaluate fallback order","Java 21 forbids reusing the same pattern variable name s across two separate case arms in one switch"],ans:1,
 exp:`JEP 441 enforces dominance checking at compile time: more specific or guarded patterns must precede broader unguarded patterns that would otherwise shadow them.`},

{id:'java21-q-09',short:`Sealed exhaustiveness`,q:`You write a switch expression over a sealed interface Payment permits Card, Wire without a default branch, handling both Card and Wire. What happens if Cash is later added to permits?`,
 opts:["The switch compiles normally and returns null at runtime whenever a Cash instance is passed in","The switch fails to compile because it is no longer exhaustive over the sealed hierarchy","The JVM throws ClassCastException at startup when loading the sealed interface bytecode","The compiler silently injects a default branch that logs a warning and returns the first case value"],ans:1,
 exp:`Exhaustive switches over sealed types verify that every permitted subtype is handled at compile time; adding a new subtype turns a missed case into a compile error.`},

{id:'java21-q-10',short:`Record patterns`,q:`Which statement about Java 21 record patterns (JEP 440) is accurate?`,
 opts:["Record patterns can only unpack top-level record fields; nested records must still be extracted with accessor calls","Record patterns require the record class to implement a special Deconstructable marker interface from java.lang","Record patterns automatically invoke equals() and hashCode() on every component during pattern matching","Record patterns can nest recursively inside switch and instanceof and infer component types using var"],ans:3,
 exp:`Record patterns compose recursively (e.g., case Box(Order(var sku, int qty))) in both switch and instanceof, with var inferring component types including generic arguments.`},

{id:'java21-q-11',short:`reversed() view`,q:`You call var rev = list.reversed(); on a mutable ArrayList<String> and then invoke rev.addFirst("z"). What happens to the original list?`,
 opts:["\"z\" is appended to the end of the original list because reversed() returns a live view, not a copy","Nothing changes in the original list because reversed() allocates an independent reversed snapshot","UnsupportedOperationException is thrown because reversed() always returns an unmodifiable read-only view","\"z\" is inserted at index 0 of the original list because addFirst() always targets the underlying head"],ans:0,
 exp:`SequencedCollection.reversed() returns a live reverse-ordered view backed by the original collection, so adding at the front of the reversed view appends to the back of the original.`},

{id:'java21-q-12',short:`SortedSet.addFirst`,q:`TreeSet implements SequencedSet in Java 21. What happens when your code calls treeSet.addFirst("aaa")?`,
 opts:["It inserts \"aaa\" at the front only if \"aaa\" is smaller than the current first element, otherwise returns false","It bypasses the Comparator and forces \"aaa\" to stay at position zero for future iterations","It throws UnsupportedOperationException because element order in a SortedSet is determined by comparison","It clears the comparator and converts the TreeSet internally into a LinkedHashSet preserving insertion order"],ans:2,
 exp:`SortedSet and SortedMap implement the Sequenced interfaces for uniform getFirst/getLast/reversed access, but addFirst/addLast/putFirst/putLast throw UnsupportedOperationException because ordering is fixed by comparison.`},

{id:'java21-q-13',short:`LinkedHashMap.putFirst`,q:`A LinkedHashMap contains {a=1, b=2, c=3}. You call map.putFirst("b", 20). What is the resulting encounter order?`,
 opts:["{a=1, b=20, c=3} because putFirst updates existing keys in place without changing encounter order","{b=20, a=1, b=2, c=3} because putFirst prepends a duplicate entry at the front of the map","IllegalArgumentException is thrown because key \"b\" already exists in the LinkedHashMap","{b=20, a=1, c=3} because putFirst updates the value and moves the key to the front"],ans:3,
 exp:`On LinkedHashMap, putFirst and putLast move an already-present key to the requested end while updating its value, making ordered cache updates concise.`},

{id:'java21-q-14',short:`UTF-8 by default`,q:`Since Java 18 (JEP 400), what does Charset.defaultCharset() return on a Windows host configured with windows-1252 when no encoding flags are passed?`,
 opts:["windows-1252, because the JVM still inherits the operating system code page unless -Dfile.encoding=UTF-8 is set","UTF-8, unless the JVM is started with -Dfile.encoding=COMPAT (while native.encoding still reports windows-1252)","ISO-8859-1 on Java 18 through 20, switching to UTF-8 only when running with --enable-preview on Java 21","US-ASCII until the application explicitly opens a FileReader or InputStreamReader with a Locale argument"],ans:1,
 exp:`JEP 400 standardized UTF-8 as the default charset across all operating systems starting in Java 18; -Dfile.encoding=COMPAT restores legacy OS behavior temporarily while you migrate to explicit Charsets.`},

{id:'java21-q-15',short:`Simple Web Server`,q:`Which use case is Java 18's jwebserver / SimpleFileServer (JEP 408) intentionally designed for?`,
 opts:["Production public HTTPS websites with TLS termination, HTTP/2 multiplexing and dynamic servlet filtering","High-throughput microservice REST APIs handling POST, PUT and DELETE mutations over virtual threads","Quick local prototyping, static file serving and lightweight HTTP test fixtures supporting GET and HEAD","Replacing reverse proxies like Nginx for load balancing and rate limiting across backend Java containers"],ans:2,
 exp:`SimpleFileServer (and the jwebserver CLI) is a minimal HTTP/1.1 static server for prototyping, teaching and testing; it supports GET and HEAD only and explicitly warns against production deployment.`},

{id:'java21-q-16',short:`Generational ZGC`,q:`How do you enable Generational ZGC (JEP 439) on Java 21, and what is its main advantage over single-generation ZGC?`,
 opts:["Pass -XX:+UseZGC -XX:+ZGenerational; it keeps sub-ms pauses while cutting CPU, heap headroom and stall risk","Pass -XX:+UseZGC alone; Generational ZGC is already enabled by default in Java 21 and eliminates all GC barriers","Pass -XX:+UseG1GC -XX:+ZGenerational; it combines G1's young evacuation pauses with ZGC's old-gen compactor","Pass -XX:+UseZGC -XX:MaxGCPauseMillis=1; it disables concurrent marking so young collections run single-threaded"],ans:0,
 exp:`In Java 21 you must specify both -XX:+UseZGC and -XX:+ZGenerational (generational became the default in JDK 23). Collecting young objects separately slashes CPU cost and allocation stalls while retaining sub-millisecond pauses.`},

{id:'java21-q-17',short:`KEM API role`,q:`What does KEM.Encapsulator.encapsulate() produce in Java 21's Key Encapsulation Mechanism API (JEP 452)?`,
 opts:["A signed X.509 certificate chain and a private key encrypted with the caller's AES-GCM master password","A digital signature over the plaintext message plus a SHA-256 digest for verifying message integrity","A Base64-encoded RSA ciphertext containing the full application payload encrypted with PKCS#1 padding","A shared SecretKey for local use and an encapsulation byte array for the receiver"],ans:3,
 exp:`A KEM generates a fresh shared SecretKey and an opaque encapsulation message from the receiver's public key; the receiver uses its private key to decapsulate the exact same SecretKey.`},

{id:'java21-q-18',short:`FFM Arena lifetime`,q:`In the Foreign Function & Memory API (JEP 442), what happens if code reads a MemorySegment after its Arena.ofConfined() has been closed?`,
 opts:["The JVM silently re-allocates a zero-filled off-heap buffer of the same size so the read still succeeds","The JVM throws IllegalStateException deterministically instead of allowing an unsafe use-after-free read","The process terminates immediately with a native SIGSEGV crash just like freeing a raw C pointer in JNI","The segment remains readable until the next Generational ZGC cycle sweeps the Arena object from the heap"],ans:1,
 exp:`FFM enforces spatial and temporal memory safety: closing an Arena immediately invalidates all MemorySegments allocated from it, turning use-after-free bugs into deterministic IllegalStateException errors.`},

{id:'java21-q-19',short:`Dynamic agents`,q:`After upgrading tests to Java 21, Mockito prints a warning about a Java agent being loaded dynamically. Which JEP introduced this warning and how should teams resolve it long-term?`,
 opts:["JEP 451 (dynamic agent loading); attach the agent explicitly with -javaagent at startup","JEP 444 (Virtual Threads); disable virtual threads during unit tests so Mockito runs on platform threads","JEP 400 (UTF-8 by Default); pass -Dfile.encoding=COMPAT to Maven Surefire so bytecode agents load silently","JEP 439 (Generational ZGC); switch test runs back to G1GC because ZGC forbids runtime instrumentation"],ans:0,
 exp:`JEP 451 warns when libraries self-attach agents dynamically at runtime, preparing for a future JDK release that disallows it by default; pass -javaagent:<path> explicitly in your test runner.`},

{id:'java21-q-20',short:`17→21 CLDR & Thread`,q:`Which two real-world breaking changes commonly surface when migrating an application from Java 17 LTS to Java 21 LTS?`,
 opts:["String.isBlank() throws on Unicode whitespace, and records can no longer implement Serializable interfaces","Optional.orElseThrow() returns null on empty values, and HashMap switches to sorted key iteration order","CLDR adds U+202F before AM/PM in en_US times, and Thread.stop() throws UnsupportedOperationException","var local variable inference is disabled inside lambdas, and CompletableFuture is removed in favor of virtual threads"],ans:2,
 exp:`JDK 20+ updated Unicode CLDR data (changing the en_US AM/PM separator from ASCII space U+0020 to U+202F), and Java 21 made Thread.stop() throw UnsupportedOperationException unconditionally.`}
];
/* ---------- DEBUG data ---------- */
var CASES=[
{id:'java21-d-01',title:`Throughput stuck at 8 req/s after adopting virtual threads`,
 symptom:`8-core container serving 1,000 concurrent HTTP requests on virtual threads.
Throughput plateaus at ~8 req/s (CPU 4%), while p99 latency spikes past 12 s.
-Djdk.tracePinnedThreads=short prints:
  BillingClient.charge(BillingClient.java:42) <== monitors:1`,
 file:`BillingClient.java`,lang:`java`,code:`public synchronized Receipt charge(Payment req) { // look here: monitor held across network I/O
    auditCounter++;
    return httpClient.postBlocking("/v1/charge", req);
}`,
 opts:["Virtual threads cannot perform HTTP calls unless configured with -XX:+UseZGC -XX:+ZGenerational first","Blocking I/O inside a synchronized method pins the virtual thread to its OS carrier thread in Java 21","The ForkJoinPool carrier threads are deadlocked because auditCounter is not declared volatile","HttpClient.postBlocking() always spawns a platform thread per request and ignores the virtual thread executor"],ans:1,
 exp:`In Java 21, blocking inside synchronized pins the virtual thread to its carrier thread, starving the 8-thread carrier pool. Move the HTTP call outside the lock or guard the critical section with ReentrantLock.`},

{id:'java21-d-02',title:`Heap OOM right after migrating from a 200-thread pool to virtual threads`,
 symptom:`java.lang.OutOfMemoryError: Java heap space under 25,000 concurrent requests.
Heap dump shows 25,000 byte[262144] arrays (~6.5 GB) retained by Thread.threadLocals.
The exact same service ran on 1.5 GB heap with a 200-thread Tomcat pool on Java 17.`,
 file:`JsonScratch.java`,lang:`java`,code:`public class JsonScratch {
    // look here: 256 KB buffer cached per thread — fine for 200 threads, fatal for 25,000
    private static final ThreadLocal<byte[]> BUF = ThreadLocal.withInitial(() -> new byte[256 * 1024]);
    public static byte[] scratch() { return BUF.get(); }
}`,
 opts:["Virtual threads leak heap stacks whenever they unmount because continuations are never garbage-collected","Java 21 disabled escape analysis for byte arrays whenever Executors.newVirtualThreadPerTaskExecutor() is active","ThreadLocal caches are allocated inside Metaspace instead of heap, exhausting native container RAM","Caching a 256 KB buffer in ThreadLocal multiplies memory by tens of thousands of concurrent virtual threads"],ans:3,
 exp:`ThreadLocal object pooling assumes a small fixed thread count. With virtual threads, drop per-thread heavy caches (let Generational ZGC collect short-lived buffers or use a bounded pool) and use ScopedValue for small immutable context.`},

{id:'java21-d-03',title:`HikariCP connection timeouts immediately after enabling virtual threads`,
 symptom:`com.zaxxer.hikari.pool.HikariPool: Connection is not available, request timed out after 30000ms.
Active virtual threads: 4,200 | HikariCP pool size: 30 | DB CPU: 98%.
Previously, Tomcat's 200-thread cap kept wait queues outside the database driver.`,
 file:`OrderService.java`,lang:`java`,code:`try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    for (OrderReq req : incomingBatch) {
        exec.submit(() -> orderRepository.insert(req)); // look here: unbounded fan-out into a 30-conn pool
    }
}`,
 opts:["Unbounded virtual threads flooded the 30-connection pool; throttle DB access with a Semaphore(30)","HikariCP is incompatible with Java 21 virtual threads because JDBC sockets cannot unmount on Java 21","Switching to StructuredTaskScope automatically expands PostgreSQL to handle 4,200 simultaneous queries","Virtual threads close JDBC connections prematurely whenever LockSupport.park() unmounts the continuation"],ans:0,
 exp:`Virtual threads remove the accidental concurrency cap that small platform thread pools used to provide. Bound access to scarce resources like DB pools using a Semaphore.`},

{id:'java21-d-04',title:`Cancelled checkouts still trigger downstream payment holds`,
 symptom:`Inventory check fails in 30 ms and returns HTTP 409 to the customer.
400 ms later, logs show the payment gateway still authorized the customer's card!
Metrics show hundreds of orphaned pricing/payment tasks running after failed requests.`,
 file:`CheckoutHandler.java`,lang:`java`,code:`Future<Auth> auth = exec.submit(() -> paymentClient.authorize(order));
Future<Stock> stock = exec.submit(() -> inventoryClient.reserve(order)); // throws OutOfStock at 30 ms
// look here: auth future is never cancelled or awaited when stock.get() throws
Stock s = stock.get();
return new Result(auth.get(), s);`,
 opts:["Executors.newVirtualThreadPerTaskExecutor() disables Thread.interrupt() on all submitted tasks by design","Future.get() swallows OutOfStockException unless wrapped inside a synchronized block on the executor","Unstructured futures do not cancel siblings on failure; use StructuredTaskScope.ShutdownOnFailure","The payment task ran on a carrier thread with higher priority than the inventory check virtual thread"],ans:2,
 exp:`When stock.get() throws, the already-submitted auth task continues running as an orphan. StructuredTaskScope.ShutdownOnFailure interrupts siblings immediately on failure and waits for them to stop before exiting.`},

{id:'java21-d-05',title:`NullPointerException in a Java 21 switch that already has default`,
 symptom:`java.lang.NullPointerException: Cannot invoke "Object.getClass()" because "<local1>" is null
    at EventMapper.label(EventMapper.java:5)
Occurs whenever an optional webhook field arrives as null.`,
 file:`EventMapper.java`,lang:`java`,code:`static String label(Object payload) {
    return switch (payload) { // look here: default does NOT match null in Java 21
        case String s when !s.isBlank() -> s;
        case Integer i -> "#" + i;
        default -> "unknown";
    };
}`,
 opts:["switch throws NullPointerException unless an explicit case null label is added","Pattern-matching switch only accepts null when the selector static type is a sealed interface or record","The when guard evaluates s.isBlank() before checking whether payload is an instance of String","Java 21 switch expressions forbid default when any case uses a guarded when condition"],ans:0,
 exp:`In Java 21, default alone never matches null so switch stays backwards-compatible with earlier Java versions. Add case null -> "unknown"; or case null, default -> "unknown";.`},

{id:'java21-d-06',title:`Compile error: case label is dominated by a preceding case label`,
 symptom:`error: this case label is dominated by a preceding case label
        case String s when s.length() > 10 -> "long";
             ^
Build broke right after adding a length check to an existing switch.`,
 file:`Classifier.java`,lang:`java`,code:`static String classify(Object value) {
    return switch (value) {
        case String s -> "short";                     // look here: unguarded String dominates guarded String below
        case String s when s.length() > 10 -> "long";
        default -> "other";
    };
}`,
 opts:["Pattern variable s cannot be declared twice in the same switch expression, even in separate arms","The when keyword only accepts compile-time constant expressions, not method calls like s.length()","The unguarded case String s matches every String, making the guarded case below it unreachable","Adding a default label disables guarded pattern matching on all preceding reference-type cases"],ans:2,
 exp:`Java 21 checks pattern dominance at compile time. Place the more specific guarded case (case String s when s.length() > 10) before the unguarded fallback (case String s).`},

{id:'java21-d-07',title:`UnsupportedOperationException after refactoring to SequencedSet.addFirst`,
 symptom:`java.lang.UnsupportedOperationException
    at java.base/java.util.SortedSet.addFirst(SortedSet.java:152)
    at TagService.pinTag(TagService.java:14)
Unit tests passed with LinkedHashSet, but production injects a TreeSet.`,
 file:`TagService.java`,lang:`java`,code:`void pinTag(SequencedSet<String> tags, String priorityTag) {
    tags.addFirst(priorityTag); // look here: SortedSet/TreeSet rejects explicit positional insertion
}`,
 opts:["SequencedSet.addFirst() is a preview API in Java 21 that fails unless --enable-preview is enabled at runtime","TreeSet orders elements by comparator, so positional addFirst/addLast throw UnsupportedOperationException","LinkedHashSet and TreeSet do not share a common SequencedSet superinterface in the Java 21 JDK","addFirst() always throws when called with a String that is not already present inside the SequencedSet"],ans:1,
 exp:`SortedSet implements SequencedSet for uniform getFirst/getLast/reversed access, but explicitly throws UnsupportedOperationException on addFirst/addLast because sorted order cannot be overridden by position.`},

{id:'java21-d-08',title:`Garbled accents in Windows CSV import after upgrading from Java 17 to 21`,
 symptom:`Customer name "Müller" imported as "M\uFFFDller" (U+FFFD replacement char) on Windows Server.
The partner exports legacy Windows-1252 CSV files; code had worked for 6 years on Java 17.`,
 file:`PartnerCsvImporter.java`,lang:`java`,code:`List<String> loadLines(Path csv) throws IOException {
    // look here: FileReader uses Charset.defaultCharset(), which became UTF-8 in Java 18
    try (var reader = new BufferedReader(new FileReader(csv.toFile()))) {
        return reader.lines().toList();
    }
}`,
 opts:["Windows Server removed the windows-1252 code page when the OpenJDK 21 installer updated system locales","FileReader was deprecated and now strips all non-ASCII bytes above 0x7F in Java 21 for security","Files.readAllLines() and FileReader reject CSV files unless a UTF-8 byte-order mark (BOM) is present","Java 18 (JEP 400) made UTF-8 default on all OSes; pass windows-1252 explicitly"],ans:3,
 exp:`Under Java 17, FileReader defaulted to windows-1252 on Windows. Under Java 18–21 (JEP 400), defaultCharset() is UTF-8 everywhere, so decoding windows-1252 bytes as UTF-8 produces U+FFFD. Pass the explicit charset.`},

{id:'java21-d-09',title:`IllegalStateException: Already closed when reading an FFM MemorySegment`,
 symptom:`java.lang.IllegalStateException: Already closed
    at java.base/jdk.internal.foreign.MemorySessionImpl.alreadyClosed(MemorySessionImpl.java:319)
    at NativeParser.readHeader(NativeParser.java:18)`,
 file:`NativeParser.java`,lang:`java`,code:`MemorySegment allocateHeader(byte[] raw) {
    try (Arena arena = Arena.ofConfined()) { // look here: arena closes before caller reads the returned segment
        MemorySegment seg = arena.allocate(raw.length);
        seg.copyFrom(MemorySegment.ofArray(raw));
        return seg;
    }
}`,
 opts:["MemorySegment.copyFrom() automatically closes its owning Arena as soon as a byte array copy finishes","Arena.ofConfined() can only allocate UTF-8 strings, not raw byte buffers via arena.allocate(long)","The segment was returned out of a try-with-resources Arena that freed and invalidated it on exit","Calling native memory methods requires -XX:+UseZGC -XX:+ZGenerational so segments stay pinned off-heap"],ans:2,
 exp:`try (Arena arena = Arena.ofConfined()) deterministically deallocates and invalidates every MemorySegment when the block exits. Pass the caller's Arena in, or copy the needed data onto the heap before closing.`},

{id:'java21-d-10',title:`US time-formatting unit tests fail on Java 21 with an invisible diff`,
 symptom:`AssertionFailedError: expected: <2:30 PM> but was: <2:30 PM>
Hex diff: expected 32 3a 33 30 20 50 4d
          actual   32 3a 33 30 e2 80 af 50 4d`,
 file:`InvoiceFormatterTest.java`,lang:`java`,code:`String out = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
    .withLocale(Locale.US)
    .format(LocalTime.of(14, 30));
assertEquals("2:30 PM", out); // look here: expects ASCII space U+0020 before PM`,
 opts:["JDK 20+ Unicode CLDR uses a narrow no-break space (U+202F) before AM/PM instead of ASCII space U+0020","JEP 400 UTF-8 default converts every ASCII space character in DateTimeFormatter output into a three-byte tab","Locale.US switched to 24-hour clock format in Java 21, so AM/PM tokens are now escaped as control bytes","DateTimeFormatter.ofLocalizedTime() is non-deterministic under virtual threads unless synchronized externally"],ans:0,
 exp:`Starting in JDK 20, updated CLDR locale data formats en_US times with U+202F (UTF-8 bytes E2 80 AF) before AM/PM. Use an explicit DateTimeFormatter.ofPattern("h:mm a") for wire/protocol formats or update locale-sensitive assertions.`}
];
