package lab;

import java.util.*;

/** Reproductions of ten classic algorithm and collection bugs. Each prints the symptom exactly as it appears. */
public final class Debug {
    record Acct(String id, int score) { }
    static final class Key { int id; Key(int id) { this.id = id; } @Override public boolean equals(Object o) { return o instanceof Key k && k.id == id; } @Override public int hashCode() { return id; } }

    public static void main(String[] a) throws Exception {
        d01(); d02(); d03(); d04(); d05(); d06(); d07(); d08(); d09(); d10();
    }

    static void d01() {
        System.out.println("### d01 binary search overflow");
        int low = 1_500_000_000, high = 2_000_000_000;
        int bad = (low + high) / 2, good = low + (high - low) / 2;
        System.out.println("(low + high) / 2 = " + bad + "   low + (high - low) / 2 = " + good);
        try { int[] arr = new int[10]; System.out.println(arr[bad]); } catch (ArrayIndexOutOfBoundsException e) { System.out.println(e.getClass().getSimpleName() + ": " + e.getMessage()); }
    }

    static void d02() {
        System.out.println("### d02 mutated key in a HashSet");
        var set = new HashSet<Key>(); var k = new Key(7); set.add(k);
        k.id = 8;
        System.out.println("contains(k) = " + set.contains(k) + ", size = " + set.size() + ", contains(new Key(7)) = " + set.contains(new Key(7)) + ", contains(new Key(8)) = " + set.contains(new Key(8)));
    }

    static void d03() {
        System.out.println("### d03 comparator subtraction overflow");
        var q = new PriorityQueue<Acct>((x, y) -> x.score() - y.score());
        q.add(new Acct("a", Integer.MIN_VALUE + 5)); q.add(new Acct("b", 100)); q.add(new Acct("c", -50)); q.add(new Acct("d", Integer.MAX_VALUE - 1));
        var order = new ArrayList<String>(); while (!q.isEmpty()) order.add(q.poll().id() + "(" + q.size() + ")");
        System.out.println("poll order (expected ascending a, c, b, d): " + order);
        System.out.println("MIN_VALUE+5 - 100 = " + ((Integer.MIN_VALUE + 5) - 100));
    }

    static void d04() throws Exception {
        System.out.println("### d04 while (low < high) never ends");
        var t = new Thread(() -> {
            int[] a = {1, 3, 5, 7, 9}; int low = 0, high = 4, steps = 0, target = 9;
            while (low < high) {
                int mid = (low + high) / 2;
                if (a[mid] < target) low = mid; else high = mid;   // low = mid, not mid + 1
                if (++steps > 1_000_000) { System.out.println("still looping after " + steps + " iterations: low=" + low + " high=" + high + " mid=" + mid); return; }
            }
        });
        t.start(); t.join();
    }

    static void d05() {
        System.out.println("### d05 BFS marks visited on pop");
        int n = 18; var adj = new ArrayList<List<Integer>>();
        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());
        for (int i = 0; i + 1 < n; i++) { for (int j = i + 1; j <= Math.min(n - 1, i + 3); j++) { adj.get(i).add(j); adj.get(j).add(i); } }   // dense local links
        for (boolean onEnqueue : new boolean[]{false, true}) {
            var seen = new boolean[n]; var q = new ArrayDeque<Integer>(); q.add(0); if (onEnqueue) seen[0] = true; int maxQ = 0, pops = 0;
            while (!q.isEmpty()) {
                int u = q.poll(); pops++;
                if (!onEnqueue) { if (seen[u]) continue; seen[u] = true; }
                for (int v : adj.get(u)) { if (!seen[v]) { if (onEnqueue) seen[v] = true; q.add(v); } }
                maxQ = Math.max(maxQ, q.size());
            }
            System.out.println((onEnqueue ? "visited on enqueue: " : "visited on pop:     ") + "pops=" + pops + " max queue size=" + maxQ + " for " + n + " nodes");
        }
    }

    static void d06() {
        System.out.println("### d06 Dijkstra with a negative edge");
        // A -> B (4), A -> C (5), C -> B (-3): true shortest A->B is 2
        var g = Map.of("A", List.of(new FxRoutes.Edge("B", 4), new FxRoutes.Edge("C", 5)), "B", List.<FxRoutes.Edge>of(), "C", List.of(new FxRoutes.Edge("B", -3)));
        var done = new HashSet<String>(); var dist = new HashMap<String, Double>(); dist.put("A", 0.0);
        var pq = new PriorityQueue<Map.Entry<String, Double>>(Map.Entry.comparingByValue()); pq.add(Map.entry("A", 0.0));
        while (!pq.isEmpty()) {
            var cur = pq.poll(); if (!done.add(cur.getKey())) continue;     // a settled node is never revisited
            for (var e : g.get(cur.getKey())) { double nd = cur.getValue() + e.cost(); if (!done.contains(e.to()) && nd < dist.getOrDefault(e.to(), 1e18)) { dist.put(e.to(), nd); pq.add(Map.entry(e.to(), nd)); } }
        }
        System.out.println("dijkstra says A->B = " + dist.get("B") + ", but A->C->B = " + (5 + -3.0));
    }

    static void d07() {
        System.out.println("### d07 TreeMap comparator returns 0 for distinct objects");
        record Trade(String id, long ts) { }
        var m = new TreeMap<Trade, String>(Comparator.comparingLong(Trade::ts));
        m.put(new Trade("T-1", 1000), "first"); m.put(new Trade("T-2", 1000), "second"); m.put(new Trade("T-3", 1001), "third");
        System.out.println("size = " + m.size() + " (expected 3); keys = " + m.keySet() + "; values = " + m.values());
    }

    static void d08() {
        System.out.println("### d08 ConcurrentModificationException");
        var m = new HashMap<String, Integer>(Map.of("a", 1, "b", 2, "c", 3, "d", 4));
        try { for (var k : m.keySet()) if (m.get(k) % 2 == 0) m.remove(k); } catch (ConcurrentModificationException e) { System.out.println(e.getClass().getName() + " at " + e.getStackTrace()[0]); }
        var m2 = new HashMap<>(Map.of("a", 1, "b", 2, "c", 3, "d", 4)); m2.entrySet().removeIf(e -> e.getValue() % 2 == 0);
        System.out.println("removeIf result: " + new TreeMap<>(m2));
    }

    static void d09() throws Exception {
        System.out.println("### d09 StackOverflowError on a deep DFS");
        int n = 200_000; var next = new int[n]; for (int i = 0; i < n - 1; i++) next[i] = i + 1; next[n - 1] = -1;
        var t = new Thread(() -> {
            try { System.out.println("depth reached: " + dfs(next, 0)); }
            catch (StackOverflowError e) { System.out.println("java.lang.StackOverflowError, stack depth about " + e.getStackTrace().length + " frames recorded (cap 1024)"); }
        });
        t.start(); t.join();
        int depth = 0; for (int u = 0; u != -1; u = next[u]) depth++;       // iterative: an explicit loop or stack
        System.out.println("iterative traversal depth: " + depth);
    }
    static int dfs(int[] next, int u) { return next[u] == -1 ? 1 : 1 + dfs(next, next[u]); }

    static void d10() {
        System.out.println("### d10 backtracking without pruning");
        int[] coins = new int[24]; Arrays.fill(coins, 3); int target = 1000;     // can never reach 1000: max sum is 72
        long[] calls = new long[2];
        subsets(coins, 0, 0, target, calls, false);
        subsets(coins, 0, 0, target, calls, true);
        System.out.println("unpruned calls = " + String.format("%,d", calls[0]) + ", pruned calls = " + String.format("%,d", calls[1]));
    }
    static void subsets(int[] c, int i, int sum, int target, long[] calls, boolean prune) {
        calls[prune ? 1 : 0]++;
        if (sum == target || i == c.length) return;
        if (prune) { int rest = 0; for (int j = i; j < c.length; j++) rest += c[j]; if (sum + rest < target) return; }   // even taking everything cannot reach it
        subsets(c, i + 1, sum + c[i], target, calls, prune); subsets(c, i + 1, sum, target, calls, prune);
    }
}
