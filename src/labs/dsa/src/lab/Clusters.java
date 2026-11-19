package lab;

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
}
