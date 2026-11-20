package ledger.service;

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
}
