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
