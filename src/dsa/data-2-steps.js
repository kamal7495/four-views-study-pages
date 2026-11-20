/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Set up the project and feel the growth rates`,
 what:`Build a low-latency order book and route optimiser in pure Java 17 with no dependencies. The project is in [[src/labs/dsa]]; compile with [[--release 17]] so nothing newer slips in. Start by measuring what Big-O means: 1,000 lookups in a list, a sorted array and a hash set at four sizes, then the same O(n) sum over an array and a linked list.`,
 files:[{name:`build and run`,lang:`sh`,code:`cd src/labs/dsa
mkdir -p out/classes
javac --release 17 -Xlint:all -d out/classes src/lab/*.java
java -cp out/classes lab.Main growth`},
  {name:`Growth.java`,lang:`java`,code:`package lab;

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
}`}],
 hood:`The list scan grows ten-fold with n (0.18 ms to 185 ms over three decades), binary search barely moves, and the hash set stays flat. The array against linked list line is the cache effect: both are O(n), and the contiguous one was 7 times faster. Timings are medians of five rounds after two warm-up rounds on one laptop (Apple M4, Temurin JDK 17.0.21); your numbers will differ, the shape will not.`,
 run:{cmd:`$ java -cp out/classes lab.Main growth
1,000 lookups of random keys, median of 5 (ms)
           n    ArrayList binarySearch      HashSet
       1,000        0.181        0.046        0.038
      10,000        2.781        0.058        0.032
     100,000       27.697        0.064        0.053
   1,000,000      184.851        0.217        0.047
sum of 5,000,000 ints, both O(n): int[] 1.2 ms, LinkedList<Integer> 9.3 ms (7x)`}},

{title:`A price-time priority limit order book`,
 what:`Match orders by price first, then arrival time. Each side is a [[TreeMap<Long, ArrayDeque<Order>>]]: the key is a price level, the queue holds that level's orders oldest first. A [[HashMap<Long, Order>]] finds an order by id for cancellation.`,
 files:[{name:`OrderBook.java`,lang:`java`,code:`package lab;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Price-time priority limit order book: O(log P) to find a price level, O(1) to cancel by id. */
public final class OrderBook {
    public enum Side { BUY, SELL }

    public static final class Order {
        final long id; final Side side; final long price; int qty;
        Order(long id, Side side, long price, int qty) { this.id = id; this.side = side; this.price = price; this.qty = qty; }
        @Override public String toString() { return side + " #" + id + " " + qty + "@" + price; }
    }

    public record Fill(long takerId, long makerId, long price, int qty) { }

    // best bid = highest key, best ask = lowest key; each level is a FIFO queue (time priority)
    private final TreeMap<Long, ArrayDeque<Order>> bids = new TreeMap<>();
    private final TreeMap<Long, ArrayDeque<Order>> asks = new TreeMap<>();
    private final Map<Long, Order> byId = new HashMap<>();   // O(1) cancel lookup

    public List<Fill> submit(long id, Side side, long price, int qty) {
        var fills = new ArrayList<Fill>();
        var o = new Order(id, side, price, qty);
        var book = side == Side.BUY ? asks : bids;           // the opposite side
        while (o.qty > 0 && !book.isEmpty()) {
            var best = side == Side.BUY ? book.firstEntry() : book.lastEntry();
            boolean crosses = side == Side.BUY ? best.getKey() <= price : best.getKey() >= price;
            if (!crosses) break;
            var queue = best.getValue();
            while (o.qty > 0 && !queue.isEmpty()) {
                var maker = queue.peekFirst();               // oldest order at this price first
                int traded = Math.min(o.qty, maker.qty);
                o.qty -= traded; maker.qty -= traded;
                fills.add(new Fill(id, maker.id, best.getKey(), traded));
                if (maker.qty == 0) { queue.pollFirst(); byId.remove(maker.id); }
            }
            if (queue.isEmpty()) book.remove(best.getKey());
        }
        if (o.qty > 0) {                                     // rest the remainder on our own side
            (side == Side.BUY ? bids : asks).computeIfAbsent(price, p -> new ArrayDeque<>()).addLast(o);
            byId.put(id, o);
        }
        return fills;
    }

    /** O(1) lookup, O(level size) removal from the queue; empty levels are dropped. */
    public boolean cancel(long id) {
        var o = byId.remove(id);
        if (o == null) return false;
        var book = o.side == Side.BUY ? bids : asks;
        var q = book.get(o.price);
        q.remove(o);
        if (q.isEmpty()) book.remove(o.price);
        return true;
    }

    public Long bestBid() { return bids.isEmpty() ? null : bids.lastKey(); }
    public Long bestAsk() { return asks.isEmpty() ? null : asks.firstKey(); }
    public int resting() { return byId.size(); }
    public String depth() {
        var sb = new StringBuilder();
        asks.descendingMap().forEach((p, q) -> sb.append("  ASK ").append(p).append("  ").append(q.stream().mapToInt(x -> x.qty).sum()).append('\\n'));
        bids.descendingMap().forEach((p, q) -> sb.append("  BID ").append(p).append("  ").append(q.stream().mapToInt(x -> x.qty).sum()).append('\\n'));
        return sb.toString();
    }
}`}],
 hood:`Finding the best price is [[firstKey]] or [[lastKey]], O(log P) for P price levels. Matching walks the best level's queue from the front, so earlier orders fill first. Cancel looks the order up in O(1), then removes it from its level queue, which is O(level size); a production book would also keep a linked node per order to make that O(1). The scale test pushed 1,000,000 orders and about 333,000 cancels through in about 160 ms.`,
 run:{cmd:`$ java -cp out/classes lab.Main book
book:
  ASK 10060  500
  ASK 10050  500
  BID 10000  400
  BID 9990  250
buy #6 450@10055 fills: [Fill[takerId=6, makerId=1, price=10050, qty=300], Fill[takerId=6, makerId=2, price=10050, qty=150]]
cancel #2 -> true, cancel #2 again -> false
best bid=10000 best ask=10060 resting=3
1,000,000 orders + ~333,000 cancels: 812776 fills, 133840 resting, 161 ms`}},

{title:`Sliding-window VWAP and a rolling maximum`,
 what:`Track the volume-weighted average price over the last N trades, and the highest price in the window, in O(1) amortised per trade. The sums are updated as trades enter and leave; the maximum uses a monotonic deque.`,
 files:[{name:`Vwap.java`,lang:`java`,code:`package lab;

import java.util.ArrayDeque;

/** Sliding-window VWAP and rolling max price over the last N trades, O(1) amortised per trade. */
public final class Vwap {
    public record Trade(long price, int qty) { }

    private final int window;
    private final ArrayDeque<Trade> trades = new ArrayDeque<>();
    private final ArrayDeque<Long> maxDeque = new ArrayDeque<>();   // prices, strictly decreasing from front to back
    private long notional, volume;

    public Vwap(int window) { this.window = window; }

    public void add(Trade t) {
        trades.addLast(t);
        notional += t.price() * t.qty();
        volume += t.qty();
        while (!maxDeque.isEmpty() && maxDeque.peekLast() < t.price()) maxDeque.pollLast();   // smaller values can never be the max again
        maxDeque.addLast(t.price());
        if (trades.size() > window) {
            var old = trades.pollFirst();
            notional -= old.price() * old.qty();
            volume -= old.qty();
            if (maxDeque.peekFirst() == old.price()) maxDeque.pollFirst();                      // the expiring trade was the max
        }
    }

    public double vwap() { return volume == 0 ? 0 : (double) notional / volume; }
    public long max() { return maxDeque.peekFirst(); }
}`}],
 hood:`The deque holds prices in strictly decreasing order, so its front is always the window maximum. A new price removes every smaller price behind it, since those can never be the maximum again. When the oldest trade leaves, the front is dropped only if it is that trade's price. The last row shows the maximum fall from 105 to 99 when the 105 trade leaves the window.`,
 run:{cmd:`$ java -cp out/classes lab.Main vwap
trade 100 x 10  window vwap=100.000  max=100
trade 102 x 20  window vwap=101.333  max=102
trade 101 x 30  window vwap=101.167  max=102
trade 105 x 10  window vwap=101.714  max=105
trade 99 x 40  window vwap=100.800  max=105
trade 98 x 20  window vwap=100.000  max=105
trade 97 x 10  window vwap=99.250  max=105
trade 96 x 30  window vwap=97.700  max=99`}},

{title:`Top-K active symbols with a bounded heap`,
 what:`Find the five most active of 100,000 symbols without sorting all of them. A min-heap of size K keeps the best K seen so far; its root is the weakest of them, so a new item only has to beat the root.`,
 files:[{name:`TopK.java`,lang:`java`,code:`package lab;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

/** Top-K most active symbols with a bounded min-heap: O(n log k) instead of sorting O(n log n). */
public final class TopK {
    public record Count(String symbol, int trades) { }

    public static List<Count> topK(Map<String, Integer> counts, int k) {
        // The heap holds the K best seen so far; its root is the weakest of them, so a new item only needs to beat the root.
        var heap = new PriorityQueue<Count>(Comparator.comparingInt(Count::trades).thenComparing(Count::symbol, Comparator.reverseOrder()));
        counts.forEach((s, n) -> {
            heap.offer(new Count(s, n));
            if (heap.size() > k) heap.poll();
        });
        var out = new java.util.ArrayList<>(heap);
        out.sort(Comparator.comparingInt(Count::trades).reversed().thenComparing(Count::symbol));
        return out;
    }

    public static Map<String, Integer> sample(int symbols, long seed) {
        var r = new java.util.Random(seed);
        var m = new HashMap<String, Integer>();
        for (int i = 0; i < symbols; i++) m.put("SYM" + i, (int) (r.nextGaussian() * 400 + 1000));
        return m;
    }
}`}],
 hood:`Each of n items costs O(log K) for an offer and possibly a poll, so the total is O(n log K) with O(K) memory, against O(n log n) for a full sort. The timing is one run each including JIT warm-up, so treat the ratio as indicative; the algorithmic gap grows with n and shrinks with K.`,
 run:{cmd:`$ java -cp out/classes lab.Main topk
top 5 of 100,000 symbols: [Count[symbol=SYM52720, trades=2770], Count[symbol=SYM82138, trades=2734], Count[symbol=SYM4790, trades=2575], Count[symbol=SYM77253, trades=2570], Count[symbol=SYM77021, trades=2536]]
bounded heap 11.2 ms vs full sort 24.1 ms (one run each, includes warm-up)`}},

{title:`Symbol autocomplete with a trie`,
 what:`Return up to five symbols for a typed prefix. A trie node keeps its children in a [[TreeMap]], so completions come out in alphabetical order.`,
 files:[{name:`Trie.java`,lang:`java`,code:`package lab;

import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;

/** Prefix tree for symbol autocomplete: lookup cost depends on the prefix length, not on how many symbols exist. */
public final class Trie {
    private static final class Node {
        final TreeMap<Character, Node> next = new TreeMap<>();   // sorted children give sorted completions
        boolean end;
    }

    private final Node root = new Node();
    private int size;

    public void insert(String word) {
        var n = root;
        for (char c : word.toCharArray()) n = n.next.computeIfAbsent(c, k -> new Node());
        if (!n.end) { n.end = true; size++; }
    }

    public List<String> complete(String prefix, int limit) {
        var n = root;
        for (char c : prefix.toCharArray()) {
            n = n.next.get(c);
            if (n == null) return List.of();
        }
        var out = new ArrayList<String>();
        collect(n, new StringBuilder(prefix), out, limit);
        return out;
    }

    private void collect(Node n, StringBuilder sb, List<String> out, int limit) {
        if (out.size() >= limit) return;
        if (n.end) out.add(sb.toString());
        for (var e : n.next.entrySet()) {
            sb.append(e.getKey());
            collect(e.getValue(), sb, out, limit);
            sb.deleteCharAt(sb.length() - 1);
        }
    }

    public int size() { return size; }
}`}],
 hood:`Walking the prefix costs O(L) in its length, whatever the number of symbols. Collecting completions then visits only the subtree under that prefix, and stops at the limit. A per-node [[TreeMap]] is flexible; a 26-slot array is faster and bigger for lowercase-only alphabets.`,
 run:{cmd:`$ java -cp out/classes lab.Main trie
complete(AM) = [AMAT, AMD, AMZN]
complete(M) = [META, MS, MSFT]
complete(TS) = [TSLA, TSM]
complete(X) = []
symbols: 11`}},

{title:`Multi-hop FX routing with Dijkstra`,
 what:`Find the cheapest way to settle USD into SGD through intermediate currencies. Edges are records with a cost in basis points; a [[PriorityQueue]] always yields the cheapest unexplored node.`,
 files:[{name:`FxRoutes.java`,lang:`java`,code:`package lab;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

/** Cheapest multi-hop settlement route: Dijkstra with a PriorityQueue (lazy deletion of stale entries). */
public final class FxRoutes {
    public record Edge(String to, double cost) { }
    private record State(String node, double dist) { }

    private final Map<String, List<Edge>> graph = new HashMap<>();
    public int pops, stale, relaxations;

    public void addRoute(String from, String to, double costBps) {
        graph.computeIfAbsent(from, k -> new ArrayList<>()).add(new Edge(to, costBps));
        graph.computeIfAbsent(to, k -> new ArrayList<>());
    }

    public List<String> cheapest(String src, String dst) {
        var dist = new HashMap<String, Double>();
        var prev = new HashMap<String, String>();
        var pq = new PriorityQueue<State>((a, b) -> Double.compare(a.dist(), b.dist()));
        dist.put(src, 0.0);
        pq.add(new State(src, 0));
        while (!pq.isEmpty()) {
            var cur = pq.poll();
            pops++;
            if (cur.dist() > dist.getOrDefault(cur.node(), Double.MAX_VALUE)) { stale++; continue; }   // an older, longer entry
            if (cur.node().equals(dst)) break;
            for (var e : graph.getOrDefault(cur.node(), List.of())) {
                double nd = cur.dist() + e.cost();
                if (nd < dist.getOrDefault(e.to(), Double.MAX_VALUE)) {
                    dist.put(e.to(), nd); prev.put(e.to(), cur.node()); relaxations++;
                    pq.add(new State(e.to(), nd));       // never decrease a key in place: add a new entry
                }
            }
        }
        if (!dist.containsKey(dst)) return List.of();
        var path = new ArrayList<String>();
        for (String at = dst; at != null; at = prev.get(at)) path.add(at);
        Collections.reverse(path);
        path.add("cost=" + String.format("%.1f", dist.get(dst)) + "bps");
        return path;
    }
}`}],
 hood:`The route [[USD, GBP, EUR, SGD]] at 5.5 bps beats the direct USD to EUR leg (4.0) because GBP then EUR costs 2.5. One heap entry went stale: EUR was first queued at 4.0, then improved to 2.5, and the old entry was skipped when popped (the counters show 7 pops, 1 stale). Java's [[PriorityQueue]] has no decrease-key, so you add a new entry and ignore the old one.`,
 run:{cmd:`$ java -cp out/classes lab.Main route
USD -> SGD: [USD, GBP, EUR, SGD, cost=5.5bps]
heap pops=7 stale (skipped)=1 edge relaxations=7`}},

{title:`Batch dependencies with Kahn's topological sort`,
 what:`Run settlement jobs in an order that respects dependencies, and fail loudly if the dependencies contain a cycle.`,
 files:[{name:`Settlement.java`,lang:`java`,code:`package lab;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Batch job ordering with Kahn's algorithm; leftover jobs mean a dependency cycle. */
public final class Settlement {
    public record Dep(String before, String after) { }

    public static List<String> order(List<String> jobs, List<Dep> deps) {
        var out = new HashMap<String, List<String>>();
        var indegree = new HashMap<String, Integer>();
        jobs.forEach(j -> { out.put(j, new ArrayList<>()); indegree.put(j, 0); });
        for (var d : deps) { out.get(d.before()).add(d.after()); indegree.merge(d.after(), 1, Integer::sum); }
        var ready = new ArrayDeque<String>();
        jobs.forEach(j -> { if (indegree.get(j) == 0) ready.add(j); });
        var order = new ArrayList<String>();
        while (!ready.isEmpty()) {
            var j = ready.poll();
            order.add(j);
            for (var next : out.get(j)) if (indegree.merge(next, -1, Integer::sum) == 0) ready.add(next);
        }
        if (order.size() != jobs.size()) {
            var stuck = new ArrayList<>(jobs); stuck.removeAll(order);
            throw new IllegalStateException("dependency cycle among " + stuck);
        }
        return order;
    }
}`}],
 hood:`Kahn removes jobs with no unmet dependencies one by one, lowering the in-degree of their dependants. If the order ends shorter than the job list, the remaining jobs are on or behind a cycle; the lab names them. Time is O(V + E). A depth-first search with colours also detects cycles, but Kahn gives you the ordering and the check together.`,
 run:{cmd:`$ java -cp out/classes lab.Main deps
order: [load-trades, load-prices, value, margin, report, archive]
with archive -> value: dependency cycle among [value, margin, report, archive]`}},

{title:`Counterparty exposure clusters with Union-Find`,
 what:`Group counterparties that are linked by ownership or guarantees, so exposure can be summed per cluster. Union-Find merges groups and tells whether two parties are already in the same group.`,
 files:[{name:`Clusters.java`,lang:`java`,code:`package lab;

import java.util.HashMap;
import java.util.Map;

/** Union-Find with path compression and union by size: near-constant time per operation (inverse Ackermann). */
public final class Clusters {
    private final int[] parent, size;
    public int components;

    public Clusters(int n) {
        parent = new int[n]; size = new int[n]; components = n;
        for (int i = 0; i < n; i++) { parent[i] = i; size[i] = 1; }
    }

    public int find(int x) {
        while (parent[x] != x) { parent[x] = parent[parent[x]]; x = parent[x]; }   // path halving
        return x;
    }

    public boolean union(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return false;
        if (size[ra] < size[rb]) { int t = ra; ra = rb; rb = t; }
        parent[rb] = ra; size[ra] += size[rb]; components--;
        return true;
    }

    public Map<Integer, Integer> sizes() {
        var m = new HashMap<Integer, Integer>();
        for (int i = 0; i < parent.length; i++) m.merge(find(i), 1, Integer::sum);
        return m;
    }
}`}],
 hood:`The link C-A returned [[merged=false]] because A, B and C were already one cluster, which is how the structure detects a redundant edge (a cycle in Kruskal). [[find]] flattens paths as it goes and [[union]] attaches the smaller tree under the larger, so the amortised cost is the inverse Ackermann function, effectively constant.`,
 run:{cmd:`$ java -cp out/classes lab.Main dsu
link A-B: merged=true  components=7
link B-C: merged=true  components=6
link D-E: merged=true  components=5
link F-G: merged=true  components=4
link G-H: merged=true  components=3
link C-A: merged=false components=3
link E-F: merged=true  components=2
clusters: [[A, B, C], [D, E, F, G, H]]`}},

{title:`Optimal order splitting with dynamic programming`,
 what:`Split a parent order of N blocks across three venues. Each venue charges an entry fee once, a per-block fee, and gives a volume discount after three blocks, so cost is not linear. The table [[dp[q]]] holds the cheapest cost to execute q blocks using the venues considered so far.`,
 files:[{name:`Execution.java`,lang:`java`,code:`package lab;

import java.util.Arrays;

/** Split a parent order across venues. A venue charges an entry fee once, a per-block fee, and a volume discount after 3 blocks. */
public final class Execution {
    public record Venue(String name, double entryBps, double blockBps, int maxBlocks) { }

    static double cost(Venue v, int blocks) {
        if (blocks == 0) return 0;
        double c = v.entryBps();
        for (int i = 0; i < blocks; i++) c += v.blockBps() * (i < 3 ? 1.0 : 0.6);
        return c;
    }

    /** dp[q] = least cost to execute q blocks using the venues considered so far: bounded knapsack, O(venues * Q * maxBlocks). */
    public static String plan(int totalBlocks, Venue[] venues) {
        double INF = Double.MAX_VALUE / 4;
        double[] dp = new double[totalBlocks + 1];
        Arrays.fill(dp, INF); dp[0] = 0;
        int[][] take = new int[venues.length][totalBlocks + 1];
        for (int v = 0; v < venues.length; v++) {
            double[] next = new double[totalBlocks + 1];
            Arrays.fill(next, INF);
            for (int q = 0; q <= totalBlocks; q++) {
                for (int k = 0; k <= Math.min(venues[v].maxBlocks(), q); k++) {
                    if (dp[q - k] >= INF) continue;
                    double c = dp[q - k] + cost(venues[v], k);
                    if (c < next[q]) { next[q] = c; take[v][q] = k; }
                }
            }
            dp = next;
        }
        if (dp[totalBlocks] >= INF) return "cannot fill " + totalBlocks + " blocks";
        var sb = new StringBuilder();
        int q = totalBlocks;
        for (int v = venues.length - 1; v >= 0; v--) { int k = take[v][q]; sb.insert(0, venues[v].name() + "=" + k + " "); q -= k; }
        return sb + "| cost=" + String.format("%.1f", dp[totalBlocks]) + " bps";
    }

    /** Greedy: always add the block with the lowest marginal cost right now. It cannot see that an entry fee pays off later. */
    public static String greedy(int totalBlocks, Venue[] venues) {
        int[] used = new int[venues.length];
        double total = 0;
        for (int b = 0; b < totalBlocks; b++) {
            int best = -1; double bestCost = Double.MAX_VALUE;
            for (int v = 0; v < venues.length; v++) {
                if (used[v] >= venues[v].maxBlocks()) continue;
                double c = cost(venues[v], used[v] + 1) - cost(venues[v], used[v]);
                if (c < bestCost) { bestCost = c; best = v; }
            }
            used[best]++; total += bestCost;
        }
        var sb = new StringBuilder();
        for (int v = 0; v < venues.length; v++) sb.append(venues[v].name()).append('=').append(used[v]).append(' ');
        return sb + "| cost=" + String.format("%.1f", total) + " bps";
    }
}`}],
 hood:`The greedy rule (always take the cheapest next block) cannot see that paying an entry fee to a venue pays off later: for 8 blocks it spread orders and paid 26.2 bps where the DP put all 8 on DARK for 15.0. For 3 blocks the best choice was MIDPT (9.5 against greedy's 12.0). Complexity is O(venues x blocks x maxBlocks); the per-venue arrays are kept so the split can be reconstructed.`,
 run:{cmd:`$ java -cp out/classes lab.Main dp
3 blocks
  greedy: LIT=3 DARK=0 MIDPT=0 | cost=12.0 bps
  dp:     LIT=0 DARK=0 MIDPT=3 | cost=9.5 bps
8 blocks
  greedy: LIT=6 DARK=0 MIDPT=2 | cost=26.2 bps
  dp:     LIT=0 DARK=8 MIDPT=0 | cost=15.0 bps
14 blocks
  greedy: LIT=6 DARK=3 MIDPT=5 | cost=42.2 bps
  dp:     LIT=1 DARK=8 MIDPT=5 | cost=31.5 bps`}},

{title:`Micro-benchmark ArrayDeque, LinkedList and HashMap presizing`,
 what:`Measure the choices made earlier. The harness warms up the JIT, runs several rounds, reports the median, and stores results in a volatile field so the JIT cannot delete the work. It is not JMH, but it avoids the common traps.`,
 files:[{name:`Bench.java`,lang:`java`,code:`package lab;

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
}`}],
 hood:`ArrayDeque was about 2.8 times faster than LinkedList for 5,000,000 adds and polls: no node allocation, contiguous memory. Presizing the HashMap was about 1.1 times faster in this run, a small gain, because it avoids repeated resizes and rehashing. For serious measurements use JMH, which also handles forking, dead-code elimination and statistical reporting; a handwritten loop can only suggest.`,
 run:{cmd:`$ java -cp out/classes lab.Main bench
queue of 5,000,000 ints (add all, poll all), median of 7 rounds
  ArrayDeque     45.7 ms
  LinkedList    126.3 ms   (2.8x slower)
HashMap put of 5,000,000 entries
  default capacity     81.9 ms
  presized            71.7 ms   (1.1x faster)`}}
];
