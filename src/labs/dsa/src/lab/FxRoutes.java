package lab;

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
}
