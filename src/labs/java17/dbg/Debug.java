import java.lang.reflect.Proxy;
import java.nio.ByteBuffer;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/** Ten classic Java failures, each reproduced with the exact message the JVM prints. Run one case at a time: java Debug <name>. */
public final class Debug {
    static boolean stop;                       // not volatile

    @SuppressWarnings({"unchecked", "rawtypes"})
    public static void main(String[] a) throws Exception {
        switch (a[0]) {
            case "pollution" -> {
                List<Integer> ints = new ArrayList<>(List.of(1, 2, 3));
                List<String> strings = (List<String>) (List) ints;             // unchecked cast: heap pollution, no error here
                System.out.println("size = " + strings.size() + ", no exception yet");
                String s = strings.get(0);                                       // the compiler-inserted cast fails here
            }
            case "visibility" -> {
                var t = new Thread(() -> { long n = 0; while (!stop) n++; System.out.println("worker saw stop after " + n + " iterations"); });
                t.setDaemon(true); t.start(); Thread.sleep(500); stop = true;
                t.join(3000);
                System.out.println(t.isAlive() ? "worker is still spinning 3 s after stop = true (the write was never seen)" : "worker stopped");
            }
            case "aslist" -> {
                List<String> fixed = Arrays.asList("a", "b", "c");
                try { fixed.add("d"); } catch (UnsupportedOperationException e) { System.out.println("Arrays.asList add: " + e); }
                var list = new ArrayList<>(List.of("a", "b", "c", "d"));
                try { for (String s : list) if (s.equals("b")) list.remove(s); } catch (ConcurrentModificationException e) { System.out.println("remove in for-each: " + e); }
                var wrong = new ArrayList<>(List.of("a", "b", "c", "d"));
                for (String s : wrong) if (s.equals("c")) wrong.remove(s);
                System.out.println("remove the second-to-last element in for-each: no exception, result " + wrong + " (the loop ended early)");
            }
            case "commonpool" -> {
                System.out.println("common pool parallelism = " + ForkJoinPool.commonPool().getParallelism());
                long t0 = System.nanoTime();
                var blocked = IntStream.range(0, 4).parallel().mapToObj(i -> { try { Thread.sleep(1000); } catch (InterruptedException e) { } return i; }).collect(Collectors.toList());
                System.out.printf("parallelStream with 4 blocking tasks of 1 s each: %.1f s%n", (System.nanoTime() - t0) / 1e9);
                var hog = new ArrayList<CompletableFuture<Void>>();
                for (int i = 0; i < ForkJoinPool.commonPool().getParallelism(); i++) hog.add(CompletableFuture.runAsync(() -> { try { Thread.sleep(1500); } catch (InterruptedException e) { } }));
                t0 = System.nanoTime();
                String quick = CompletableFuture.supplyAsync(() -> "a 1 ms task").join();
                System.out.printf("an unrelated 1 ms task queued behind them took %.1f s%n", (System.nanoTime() - t0) / 1e9);
            }
            case "directbuffer" -> {
                var keep = new ArrayList<ByteBuffer>();
                try { for (int i = 0; i < 100; i++) { keep.add(ByteBuffer.allocateDirect(16 * 1024 * 1024)); } }
                catch (OutOfMemoryError e) { System.out.println("after " + keep.size() + " buffers of 16 MB: " + e); }
            }
            case "reflection" -> {
                try { var f = String.class.getDeclaredField("value"); f.setAccessible(true); System.out.println("accessible"); }
                catch (RuntimeException e) { System.out.println(e); }
            }
            case "listof" -> {
                try { List.of("a", null); } catch (NullPointerException e) { System.out.println("List.of(\"a\", null): " + e); }
                try { Map.of("k", "v").get(null); } catch (NullPointerException e) { System.out.println("Map.of(...).get(null): " + e); }
                var words = List.of("apple", "avocado", "banana");
                try { words.stream().collect(Collectors.toMap(w -> w.substring(0, 1), w -> w)); } catch (IllegalStateException e) { System.out.println("toMap duplicate key: " + e.getMessage()); }
                try { Stream_toMapNull(); } catch (NullPointerException e) { System.out.println("toMap with a null value: " + e); }
            }
            case "dateformat" -> {
                var fmt = new SimpleDateFormat("yyyy-MM-dd");
                var errors = new AtomicInteger(); var wrong = new AtomicInteger(); var pool = Executors.newFixedThreadPool(8);
                var latch = new CountDownLatch(8);
                for (int t = 0; t < 8; t++) { final int day = t + 1; pool.submit(() -> { for (int i = 0; i < 20_000; i++) { try { var d = fmt.parse("2026-11-" + String.format("%02d", day)); if (d.getTime() / 86_400_000L % 31 < 0) wrong.incrementAndGet(); var cal = new GregorianCalendar(); cal.setTime(d); if (cal.get(Calendar.DAY_OF_MONTH) != day) wrong.incrementAndGet(); } catch (Exception e) { errors.incrementAndGet(); } } latch.countDown(); }); }
                latch.await(); pool.shutdown();
                System.out.println("160,000 parses of one shared SimpleDateFormat across 8 threads: " + errors + " exceptions, " + wrong + " wrong dates");
                var good = java.time.format.DateTimeFormatter.ISO_LOCAL_DATE; var bad2 = new AtomicInteger(); var pool2 = Executors.newFixedThreadPool(8); var l2 = new CountDownLatch(8);
                for (int t = 0; t < 8; t++) { final int day = t + 1; pool2.submit(() -> { for (int i = 0; i < 20_000; i++) if (java.time.LocalDate.parse("2026-11-" + String.format("%02d", day), good).getDayOfMonth() != day) bad2.incrementAndGet(); l2.countDown(); }); }
                l2.await(); pool2.shutdown();
                System.out.println("the same with an immutable DateTimeFormatter: " + bad2 + " wrong dates");
            }
            case "metaspace" -> {
                var keep = new ArrayList<Object>(); int n = 0;
                try { while (true) { var loader = new ClassLoader() { }; keep.add(Proxy.newProxyInstance(loader, new Class<?>[]{Runnable.class}, (p, m, args) -> null)); n++; } }
                catch (OutOfMemoryError e) { keep.clear(); System.out.print("after "); System.out.print(n); System.out.print(" classloaders each holding a generated class: "); System.out.println(e); }
            }
            default -> System.out.println("unknown case");
        }
    }
    static void Stream_toMapNull() { List.of("x", "y").stream().collect(Collectors.toMap(s -> s, s -> s.equals("y") ? null : s)); }
}
