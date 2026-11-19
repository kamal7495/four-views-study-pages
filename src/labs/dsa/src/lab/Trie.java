package lab;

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
}
