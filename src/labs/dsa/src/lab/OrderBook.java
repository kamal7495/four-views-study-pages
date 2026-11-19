package lab;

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
        asks.descendingMap().forEach((p, q) -> sb.append("  ASK ").append(p).append("  ").append(q.stream().mapToInt(x -> x.qty).sum()).append('\n'));
        bids.descendingMap().forEach((p, q) -> sb.append("  BID ").append(p).append("  ").append(q.stream().mapToInt(x -> x.qty).sum()).append('\n'));
        return sb.toString();
    }
}
