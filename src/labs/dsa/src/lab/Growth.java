package lab;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedList;
import java.util.Random;

/** Step 1: what growth rates feel like, and why cache locality matters on top of Big-O. */
final class Growth {
    static volatile long sink;

    static void run() {
        var r = new Random(1);
        System.out.println("1,000 lookups of random keys, median of 5 (ms)");
        System.out.printf("%12s %12s %12s %12s%n", "n", "ArrayList", "binarySearch", "HashSet");
        for (int n : new int[]{1_000, 10_000, 100_000, 1_000_000}) {
            int[] a = new int[n]; for (int i = 0; i < n; i++) a[i] = i * 2;
            var list = new ArrayList<Integer>(); var set = new HashSet<Integer>(); for (int x : a) { list.add(x); set.add(x); }
            int[] keys = new int[1000]; for (int i = 0; i < keys.length; i++) keys[i] = r.nextInt(n) * 2;
            double[] t1 = new double[5], t2 = new double[5], t3 = new double[5];
            for (int round = -2; round < 5; round++) {          // two warm-up rounds
                long t0 = System.nanoTime(); long s = 0;
                for (int k : keys) s += list.indexOf(k);
                double d1 = (System.nanoTime() - t0) / 1e6;
                t0 = System.nanoTime(); for (int k : keys) s += Arrays.binarySearch(a, k);
                double d2 = (System.nanoTime() - t0) / 1e6;
                t0 = System.nanoTime(); for (int k : keys) s += set.contains(k) ? 1 : 0;
                double d3 = (System.nanoTime() - t0) / 1e6;
                sink = s;
                if (round >= 0) { t1[round] = d1; t2[round] = d2; t3[round] = d3; }
            }
            System.out.printf("%,12d %12.3f %12.3f %12.3f%n", n, Bench.median(t1), Bench.median(t2), Bench.median(t3));
        }
        // same O(n) work, different memory layout
        int n = 5_000_000; int[] arr = new int[n]; var linked = new LinkedList<Integer>();
        for (int i = 0; i < n; i++) { arr[i] = i; linked.add(i); }
        double[] ta = new double[7], tl = new double[7];
        for (int round = -2; round < 7; round++) {
            long t0 = System.nanoTime(); long s = 0; for (int x : arr) s += x; double da = (System.nanoTime() - t0) / 1e6;
            t0 = System.nanoTime(); for (int x : linked) s += x; double dl = (System.nanoTime() - t0) / 1e6;
            sink = s; if (round >= 0) { ta[round] = da; tl[round] = dl; }
        }
        System.out.printf("sum of %,d ints, both O(n): int[] %.1f ms, LinkedList<Integer> %.1f ms (%.0fx)%n", n, Bench.median(ta), Bench.median(tl), Bench.median(tl) / Bench.median(ta));
    }
}
