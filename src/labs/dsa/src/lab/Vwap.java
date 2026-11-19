package lab;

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
}
