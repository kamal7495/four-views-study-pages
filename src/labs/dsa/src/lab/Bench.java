package lab;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.LinkedList;
import java.util.Queue;

/** A small timing harness: warm up, measure several rounds, report the median. Not JMH, but it avoids the worst traps. */
final class Bench {
    static volatile long sink;   // keeps the JIT from deleting the work

    static double median(double[] a) { java.util.Arrays.sort(a); return a[a.length / 2]; }

    static double queue(Queue<Integer> q, int n) {
        long t0 = System.nanoTime();
        long s = 0;
        for (int i = 0; i < n; i++) q.add(i);
        while (!q.isEmpty()) s += q.poll();
        sink = s;
        return (System.nanoTime() - t0) / 1e6;
    }

    static double map(int n, boolean presize) {
        long t0 = System.nanoTime();
        var m = presize ? new HashMap<Integer, Integer>((int) (n / 0.75f) + 1) : new HashMap<Integer, Integer>();
        for (int i = 0; i < n; i++) m.put(i, i);
        sink = m.size();
        return (System.nanoTime() - t0) / 1e6;
    }

    static void run() {
        int n = 5_000_000, rounds = 7;
        for (int i = 0; i < 3; i++) { queue(new ArrayDeque<>(), n); queue(new LinkedList<>(), n); map(n, false); map(n, true); }   // warm-up
        var d = new double[rounds]; var l = new double[rounds]; var p0 = new double[rounds]; var p1 = new double[rounds];
        for (int i = 0; i < rounds; i++) { d[i] = queue(new ArrayDeque<>(), n); l[i] = queue(new LinkedList<>(), n); p0[i] = map(n, false); p1[i] = map(n, true); }
        System.out.printf("queue of %,d ints (add all, poll all), median of %d rounds%n", n, rounds);
        System.out.printf("  ArrayDeque  %7.1f ms%n  LinkedList  %7.1f ms   (%.1fx slower)%n", median(d), median(l), median(l) / median(d));
        System.out.printf("HashMap put of %,d entries%n", n);
        System.out.printf("  default capacity  %7.1f ms%n  presized         %7.1f ms   (%.1fx faster)%n", median(p0), median(p1), median(p0) / median(p1));
    }
}
