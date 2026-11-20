package ledger;

import ledger.domain.LedgerEvent;
import ledger.domain.LedgerEvent.*;
import ledger.rates.RatesServer;
import ledger.service.Processor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.RejectedExecutionException;
import java.util.stream.IntStream;

public final class Main {
    public static void main(String[] args) throws Exception {
        String mode = args.length == 0 ? "run" : args[0];
        switch (mode) {
            case "events" -> events();
            case "validate" -> validate();
            case "run" -> run(4, 8, 200, new java.util.concurrent.ThreadPoolExecutor.CallerRunsPolicy());
            case "saturate" -> run(2, 2, 10, new java.util.concurrent.ThreadPoolExecutor.AbortPolicy());
            case "modules" -> modules();
            case "alloc" -> alloc();
            case "hold" -> Thread.sleep(25_000);
            case "sizing" -> sizing();
            default -> System.out.println("usage: events | validate | run | saturate | modules");
        }
    }

    static void events() {
        var now = Instant.parse("2026-11-20T09:00:00Z");
        List<LedgerEvent> es = List.of(new Deposit("e1", now, "ACC-1", 10_000, "EUR"), new Withdrawal("e2", now, "ACC-1", 2_500, "EUR"),
                new Transfer("e3", now, "ACC-1", "ACC-2", 1_000, "EUR"), new Rejected("e4", now, "example"));
        for (var e : es) System.out.println(e);
        try { new Deposit("bad", now, "ACC-1", -5, "EUR"); } catch (IllegalArgumentException ex) { System.out.println("compact constructor rejects: " + ex.getMessage()); }
        System.out.println("Deposit is a record: " + Deposit.class.isRecord() + ", LedgerEvent is sealed: " + LedgerEvent.class.isSealed()
                + ", permitted subclasses: " + java.util.Arrays.stream(LedgerEvent.class.getPermittedSubclasses()).map(Class::getSimpleName).toList());
    }

    static void validate() {
        var v = new ledger.service.Validator(Clock.fixed(Instant.parse("2026-11-20T09:00:00Z"), ZoneOffset.UTC));
        var ok = new Deposit("a", Instant.parse("2026-11-20T08:59:00Z"), "ACC-1", 100, "EUR");
        var future = new Deposit("b", Instant.parse("2026-11-20T10:00:00Z"), "ACC-1", 100, "EUR");
        var self = new Transfer("c", Instant.parse("2026-11-20T09:00:00Z"), "ACC-1", "ACC-1", 100, "EUR");
        for (var e : List.of(ok, future, self)) System.out.println(e.id() + " -> " + v.check(e).map(r -> "REJECTED: " + r.reason()).orElse("valid"));
        System.out.println("the clock is fixed at 2026-11-20T09:00:00Z, so the result never depends on when the test runs");
    }

    static void run(int core, int max, int queue, java.util.concurrent.RejectedExecutionHandler policy) throws Exception {
        var rnd = new Random(7);
        var clock = Clock.systemUTC();
        try (var rates = new RatesServer(); var p = new Processor(clock, rates.port(), core, max, queue, policy)) {
            var cur = new String[]{"EUR", "USD", "GBP", "SGD"};
            var futures = new ArrayList<CompletableFuture<LedgerEvent>>();
            int submitted = 0, refused = 0;
            long t0 = System.nanoTime();
            for (int i = 0; i < 2000; i++) {
                LedgerEvent e = switch (i % 10) {
                    case 0, 1, 2, 3 -> new Deposit("e" + i, Instant.now(), "ACC-" + rnd.nextInt(20), 1_000 + rnd.nextInt(9_000), cur[rnd.nextInt(cur.length)]);
                    case 4, 5, 6 -> new Withdrawal("e" + i, Instant.now(), "ACC-" + rnd.nextInt(20), 100 + rnd.nextInt(900), "EUR");
                    case 7, 8 -> new Transfer("e" + i, Instant.now(), "ACC-" + rnd.nextInt(20), "ACC-" + rnd.nextInt(20), 100 + rnd.nextInt(500), "EUR");
                    default -> new Deposit("e" + i, Instant.now().plusSeconds(3600), "ACC-1", 500, "EUR");     // a future timestamp: rejected
                };
                try { futures.add(p.process(e)); submitted++; } catch (RejectedExecutionException ex) { refused++; }
            }
            CompletableFuture.allOf(futures.stream().map(f -> f.handle((v, ex) -> null)).toArray(CompletableFuture[]::new)).orTimeout(30, java.util.concurrent.TimeUnit.SECONDS).join();
            long failed = futures.stream().filter(CompletableFuture::isCompletedExceptionally).count();
            double ms = (System.nanoTime() - t0) / 1e6;
            long total = p.balances.values().stream().mapToLong(Long::longValue).sum();
            System.out.printf(policy.getClass().getSimpleName() + ": pool core=%d max=%d queue=%d: submitted %d, refused by the pool %d, applied %d, rejected by validation %d, rate lookups that fell back %d, failed inside the pipeline %d%n", core, max, queue, submitted, refused, p.applied.get(), p.rejected.get(), p.fallbacks.get(), failed);
            System.out.printf("ledger accounts %d, net balance %d cents, finished in %.0f ms, largest pool size %d%n", p.balances.size(), total, ms, p.pool().getLargestPoolSize());
        }
    }

    /** Allocation churn with some retention, to give the garbage collector something to do. */
    static void alloc() {
        var keep = new java.util.ArrayDeque<byte[]>(); var r = new Random(1); long t0 = System.nanoTime(), bytes = 0;
        while (System.nanoTime() - t0 < 4_000_000_000L) {
            var b = new byte[512 + r.nextInt(8192)]; bytes += b.length;
            if (r.nextInt(20) == 0) { keep.add(b); if (keep.size() > 20_000) keep.poll(); }        // 5% survive for a while
        }
        System.out.printf("allocated %.1f GB in 4 s, retaining about %d MB at the end%n", bytes / 1e9, keep.stream().mapToLong(x -> x.length).sum() / 1_000_000);
    }

    /** Same total work with different pool sizes: each task is 2 ms of CPU then a 20 ms wait (a remote call). */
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
    static void spin(long nanos) { long end = System.nanoTime() + nanos, x = 0; while (System.nanoTime() < end) x++; sinkL = x; }

    static void modules() {
        var m = Main.class.getModule();
        System.out.println("module: " + m.getName() + " (named: " + m.isNamed() + ")");
        System.out.println("descriptor requires: " + m.getDescriptor().requires().stream().map(r -> r.name()).sorted().toList());
        System.out.println("exports: " + m.getDescriptor().exports().stream().map(e -> e.source()).toList());
        System.out.println("packages: " + m.getPackages().stream().sorted().toList());
        System.out.println("ledger.domain exported to everyone: " + m.isExported("ledger.domain") + "; ledger.service exported to everyone: " + m.isExported("ledger.service"));
    }
}
