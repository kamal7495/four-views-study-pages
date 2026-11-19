package lab;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Queue;
import java.util.Random;

public final class Main {
    public static void main(String[] args) {
        switch (args.length == 0 ? "all" : args[0]) {
            case "book" -> book();
            case "vwap" -> vwap();
            case "topk" -> topk();
            case "trie" -> trie();
            case "route" -> route();
            case "deps" -> deps();
            case "dsu" -> dsu();
            case "dp" -> dp();
            case "growth" -> Growth.run();
            case "bench" -> Bench.run();
            default -> System.out.println("usage: growth|book|vwap|topk|trie|route|deps|dsu|dp|bench");
        }
    }

    static void book() {
        var b = new OrderBook();
        b.submit(1, OrderBook.Side.SELL, 10_050, 300);
        b.submit(2, OrderBook.Side.SELL, 10_050, 200);     // same price, later: behind #1
        b.submit(3, OrderBook.Side.SELL, 10_060, 500);
        b.submit(4, OrderBook.Side.BUY, 10_000, 400);
        b.submit(5, OrderBook.Side.BUY, 9_990, 250);
        System.out.print("book:\n" + b.depth());
        var fills = b.submit(6, OrderBook.Side.BUY, 10_055, 450);   // crosses 10_050 only
        System.out.println("buy #6 450@10055 fills: " + fills);
        System.out.println("cancel #2 -> " + b.cancel(2) + ", cancel #2 again -> " + b.cancel(2));
        System.out.println("best bid=" + b.bestBid() + " best ask=" + b.bestAsk() + " resting=" + b.resting());
        // scale test
        var big = new OrderBook(); var r = new Random(7); long t0 = System.nanoTime(); int n = 1_000_000, fillCount = 0;
        for (int i = 0; i < n; i++) {
            var side = r.nextBoolean() ? OrderBook.Side.BUY : OrderBook.Side.SELL;
            long px = 10_000 + r.nextInt(200) - 100 + (side == OrderBook.Side.BUY ? 5 : -5);   // buyers lean high, sellers low, so many orders cross
            fillCount += big.submit(i, side, px, 1 + r.nextInt(100)).size();
            if (i % 3 == 0) big.cancel(r.nextInt(i + 1));
        }
        System.out.printf("1,000,000 orders + ~333,000 cancels: %d fills, %d resting, %.0f ms%n", fillCount, big.resting(), (System.nanoTime() - t0) / 1e6);
    }

    static void vwap() {
        var v = new Vwap(4);
        long[][] trades = {{100, 10}, {102, 20}, {101, 30}, {105, 10}, {99, 40}, {98, 20}, {97, 10}, {96, 30}};
        for (var t : trades) {
            v.add(new Vwap.Trade(t[0], (int) t[1]));
            System.out.printf("trade %d x %-2d  window vwap=%.3f  max=%d%n", t[0], t[1], v.vwap(), v.max());
        }
    }

    static void topk() {
        var counts = TopK.sample(100_000, 42);
        long t0 = System.nanoTime();
        var top = TopK.topK(counts, 5);
        double heapMs = (System.nanoTime() - t0) / 1e6;
        t0 = System.nanoTime();
        var sorted = new ArrayList<>(counts.entrySet());
        sorted.sort((a, b) -> b.getValue() - a.getValue());
        double sortMs = (System.nanoTime() - t0) / 1e6;
        System.out.println("top 5 of 100,000 symbols: " + top);
        System.out.printf("bounded heap %.1f ms vs full sort %.1f ms (one run each, includes warm-up)%n", heapMs, sortMs);
    }

    static void trie() {
        var t = new Trie();
        for (var s : List.of("AAPL", "AMD", "AMZN", "AMAT", "MSFT", "MS", "META", "NVDA", "NFLX", "TSLA", "TSM")) t.insert(s);
        for (var p : List.of("AM", "M", "TS", "X")) System.out.println("complete(" + p + ") = " + t.complete(p, 5));
        System.out.println("symbols: " + t.size());
    }

    static void route() {
        var g = new FxRoutes();
        g.addRoute("USD", "EUR", 4.0); g.addRoute("USD", "GBP", 1.5); g.addRoute("GBP", "EUR", 1.0);
        g.addRoute("EUR", "CHF", 2.5); g.addRoute("GBP", "CHF", 5.0); g.addRoute("USD", "JPY", 3.0);
        g.addRoute("JPY", "CHF", 4.0); g.addRoute("EUR", "SGD", 3.0); g.addRoute("CHF", "SGD", 1.0);
        System.out.println("USD -> SGD: " + g.cheapest("USD", "SGD"));
        System.out.println("heap pops=" + g.pops + " stale (skipped)=" + g.stale + " edge relaxations=" + g.relaxations);
    }

    static void deps() {
        var jobs = List.of("load-trades", "load-prices", "value", "margin", "report", "archive");
        var deps = List.of(new Settlement.Dep("load-trades", "value"), new Settlement.Dep("load-prices", "value"), new Settlement.Dep("value", "margin"),
                new Settlement.Dep("margin", "report"), new Settlement.Dep("report", "archive"));
        System.out.println("order: " + Settlement.order(jobs, deps));
        var cyclic = new ArrayList<>(deps); cyclic.add(new Settlement.Dep("archive", "value"));
        try { Settlement.order(jobs, cyclic); } catch (IllegalStateException e) { System.out.println("with archive -> value: " + e.getMessage()); }
    }

    static void dsu() {
        var names = new String[]{"A", "B", "C", "D", "E", "F", "G", "H"};
        var c = new Clusters(names.length);
        int[][] links = {{0, 1}, {1, 2}, {3, 4}, {5, 6}, {6, 7}, {2, 0}, {4, 5}};
        for (var l : links) System.out.printf("link %s-%s: merged=%-5b components=%d%n", names[l[0]], names[l[1]], c.union(l[0], l[1]), c.components);
        var groups = new HashMap<Integer, List<String>>();
        for (int i = 0; i < names.length; i++) groups.computeIfAbsent(c.find(i), k -> new ArrayList<>()).add(names[i]);
        System.out.println("clusters: " + groups.values());
    }

    static void dp() {
        var venues = new Execution.Venue[]{new Execution.Venue("LIT", 0.0, 4.0, 6), new Execution.Venue("DARK", 6.0, 1.5, 8), new Execution.Venue("MIDPT", 2.0, 2.5, 5)};
        for (int blocks : new int[]{3, 8, 14}) {
            System.out.println(blocks + " blocks");
            System.out.println("  greedy: " + Execution.greedy(blocks, venues));
            System.out.println("  dp:     " + Execution.plan(blocks, venues));
        }
    }
}
