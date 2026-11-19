package lab;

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
}
