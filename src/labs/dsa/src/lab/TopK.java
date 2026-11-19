package lab;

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
}
