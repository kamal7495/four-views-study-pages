package lab;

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
}
