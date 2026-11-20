/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'complexity',short:'Complexity',title:`Big-O, amortised cost and cache locality`,
 body:[
  `Big-O describes how the work grows as the input grows, ignoring constant factors. Use it to rule out algorithms before you write them: at 1,000,000 items an O(n log n) sort needs about 20 million steps and an O(n^2) one needs a trillion. Amortised cost averages over a sequence of operations: [[ArrayList.add]] is O(1) amortised because the occasional resize (the array grows by about 1.5 times) is spread over many cheap adds. Space complexity counts extra memory, including the recursion stack.`,
  `Big-O hides the constant, and memory layout changes the constant a lot. An [[int[]]] is contiguous, so each cache line brings in 16 ints and the prefetcher runs ahead; a [[LinkedList]] scatters nodes, so each hop can stall. In the lab, summing 5,000,000 ints took 1.2 ms from an array and 9.3 ms from a LinkedList, and 1,000 lookups in a 1,000,000-element [[ArrayList.indexOf]] took 185 ms against 0.047 ms for a [[HashSet]].`],
 analogy:`Big-O is the shape of a road's gradient; the cache is whether the road is paved. Two routes can climb at the same rate and still differ several-fold in speed.`,
 codes:[
  {file:'Complexity of the structures you use every day',lang:'log',code:`                      access    search    insert        delete       space
int[] / ArrayList     O(1)      O(n)      O(1)* end     O(n)         O(n)
LinkedList            O(n)      O(n)      O(1) at node  O(1) at node O(n) + pointers
HashMap               -         O(1)*     O(1)*         O(1)*        O(n)
TreeMap               -         O(log n)  O(log n)      O(log n)     O(n)
PriorityQueue         peek O(1) O(n)      O(log n)      poll O(log n) O(n)
ArrayDeque            ends O(1) O(n)      O(1)* ends    O(1) ends    O(n)
* amortised, assuming a good hash function / spare capacity`},
  {file:'Instead of: list.contains in a loop',lang:'java',code:`for (long id : incomingIds) {
    if (knownIds.contains(id)) hits++;      // knownIds is an ArrayList: O(n) each, O(n*m) overall
}`},
  {file:'Try: a HashSet for membership',lang:'java',code:`var known = new HashSet<>(knownIds);     // build once, O(n)
for (long id : incomingIds) {
    if (known.contains(id)) hits++;          // O(1) each, O(n + m) overall
}`}],
 say:`Before choosing an algorithm I write the input size next to the time budget, rule out anything whose growth exceeds it, and then check the memory layout.`},

{id:'arrays',short:'Arrays',title:`Arrays, prefix sums, difference arrays and two pointers`,
 body:[
  `A [[prefix sum]] array turns any range-sum query into one subtraction: build [[prefix[i+1] = prefix[i] + a[i]]] once in O(n), then [[sum(l, r) = prefix[r+1] - prefix[l]]] in O(1). A [[difference array]] does the reverse for range updates: add to [[diff[l]]], subtract at [[diff[r+1]]], and one pass of running sums yields the final values, so m range updates cost O(m + n) instead of O(m n).`,
  `[[Two pointers]] scan a sorted array (or two arrays) from both ends or at different speeds, so a search that looks quadratic becomes linear: a pair that sums to a target, removing duplicates in place, merging two sorted lists. The invariant to state is what the region between or behind the pointers is known to satisfy.`],
 analogy:`A prefix sum is a running odometer: the distance between two mile markers is the difference of two readings, not a new drive.`,
 codes:[
  {file:'Instead of: summing every query range',lang:'java',code:`long rangeSum(int[] a, int l, int r) {
    long s = 0;
    for (int i = l; i <= r; i++) s += a[i];     // O(n) per query
    return s;
}`},
  {file:'Try: prefix sums, and a pair-sum with two pointers',lang:'java',code:`long[] prefix = new long[a.length + 1];
for (int i = 0; i < a.length; i++) prefix[i + 1] = prefix[i] + a[i];
long rangeSum(int l, int r) { return prefix[r + 1] - prefix[l]; }   // O(1)

// sorted array: does any pair sum to target?
int lo = 0, hi = a.length - 1;
while (lo < hi) {
    long s = (long) a[lo] + a[hi];
    if (s == target) return true;
    if (s < target) lo++; else hi--;            // O(n): each step discards one element for good
}`}],
 say:`Repeated range queries mean prefix sums; repeated range updates mean a difference array; a sorted array and a pair condition mean two pointers.`},

{id:'window',short:'Sliding window',title:`Sliding window: fixed and dynamic`,
 body:[
  `A sliding window keeps a contiguous range [[left..right]] and updates a running value (sum, count, set of characters) as the range moves, so each element enters and leaves the window once: O(n) instead of O(n k). A fixed window has constant size k. A dynamic window grows by moving [[right]] and shrinks by moving [[left]] while an invariant is broken.`,
  `Write the invariant before the loop. For "longest substring without repeating characters" it is "no character appears twice in the window"; when adding [[s[right]]] breaks it, move [[left]] until it holds again. Windows work when removing an element from the left can only help the invariant, which is true for non-negative sums and counts but not for sums that can be negative.`],
 analogy:`A moving window on a conveyor belt: you update what you see as items enter on one side and leave on the other, instead of re-reading the belt.`,
 codes:[
  {file:'Instead of: recompute every window',lang:'java',code:`int best = 0;
for (int i = 0; i < s.length(); i++)
    for (int j = i; j < s.length(); j++)
        if (allDistinct(s, i, j)) best = Math.max(best, j - i + 1);   // O(n^3)`},
  {file:'Try: dynamic window with an invariant',lang:'java',code:`int longestDistinct(String s) {
    var lastSeen = new HashMap<Character, Integer>();
    int left = 0, best = 0;
    for (int right = 0; right < s.length(); right++) {
        Integer prev = lastSeen.put(s.charAt(right), right);
        if (prev != null && prev >= left) left = prev + 1;     // restore "no duplicates"
        best = Math.max(best, right - left + 1);
    }
    return best;                                                // O(n) time, O(alphabet) space
}`}],
 say:`When the question is "longest/shortest contiguous range satisfying a condition", I reach for a window and state its invariant first.`},

{id:'stacks',short:'Stacks & queues',title:`Stacks, queues and monotonic structures`,
 body:[
  `Use [[ArrayDeque]] for both stacks ([[push]], [[pop]]) and queues ([[offer]], [[poll]]). It is a circular array: no per-node allocation, good cache behaviour, and O(1) at both ends, which is why it beat [[LinkedList]] about 2.8 times in the lab (45.7 ms against 126.3 ms for 5,000,000 add and poll pairs). Do not use [[Stack]] (a synchronized [[Vector]]), and remember [[ArrayDeque]] rejects null.`,
  `A monotonic stack keeps its elements in sorted order by popping those that can never be the answer. "Next greater element": while the top is smaller than the new element, pop it and record the new element as its answer. Each element is pushed and popped once, so it is O(n), not O(n^2). A monotonic deque does the same for the maximum of a sliding window: drop smaller values from the back, drop expired indexes from the front. The lab's rolling VWAP used this for the window maximum.`],
 analogy:`A monotonic stack is a queue of people sorted by height at a concert: when a taller person arrives, everyone shorter in front of them can never see past, so they leave the line of candidates.`,
 codes:[
  {file:'Instead of: scan right for every element',lang:'java',code:`int[] nextGreater(int[] a) {
    int[] out = new int[a.length];
    for (int i = 0; i < a.length; i++) {
        out[i] = -1;
        for (int j = i + 1; j < a.length; j++) if (a[j] > a[i]) { out[i] = a[j]; break; }   // O(n^2)
    }
    return out;
}`},
  {file:'Try: monotonic stack',lang:'java',code:`int[] nextGreater(int[] a) {
    int[] out = new int[a.length];
    Arrays.fill(out, -1);
    Deque<Integer> stack = new ArrayDeque<>();            // indexes of elements waiting for an answer
    for (int i = 0; i < a.length; i++) {
        while (!stack.isEmpty() && a[stack.peek()] < a[i]) out[stack.pop()] = a[i];
        stack.push(i);
    }
    return out;                                            // each index pushed and popped once: O(n)
}`}],
 say:`"Next greater/smaller" or "maximum of every window" means a monotonic stack or deque; the amortised cost is O(n) because each element is pushed and popped once.`},

{id:'hash',short:'Hashing',title:`Hash tables, HashMap internals and LRU`,
 body:[
  `[[HashMap]] stores entries in an array of buckets. The key's [[hashCode]] (with high bits mixed into low ones) picks the bucket; entries that collide form a linked list (chaining). When a bucket's list reaches [[TREEIFY_THRESHOLD = 8]] and the table has at least 64 buckets, that bucket becomes a red-black tree, so a bad hash degrades to O(log n) instead of O(n). The table doubles when entries exceed capacity times the load factor (default 0.75). In the lab, putting 5,000,000 entries took 81.9 ms with default growth and 71.7 ms when presized.`,
  `The contract: equal objects must have equal hash codes, and a key must not change in a way that affects [[hashCode]] or [[equals]] while it is in a map. The debug case shows a mutated key: after the id changed, [[contains]] returned false for both the old and new value while [[size]] stayed 1. [[LinkedHashMap]] adds a linked list through the entries; with [[accessOrder = true]] and an overridden [[removeEldestEntry]] it is an LRU cache in a few lines.`],
 analogy:`A coat check with numbered hooks: the ticket (hash) tells you which hook to look at; if two coats share a hook you check them one by one, and a crowded hook gets reorganised.`,
 codes:[
  {file:'Instead of: a mutable key and default sizing',lang:'java',code:`record Acct(String id) { }
class Key { int id; /* hashCode uses id */ }
var m = new HashMap<Key, String>();             // grows 16 -> 32 -> ... for every million entries
m.put(k, "x");
k.id = 9;                                       // the entry is now in the wrong bucket`},
  {file:'Try: an immutable key, presized, and an LRU cache',lang:'java',code:`var m = new HashMap<Acct, String>((int) (expected / 0.75f) + 1);   // no resizes

class Lru<K, V> extends LinkedHashMap<K, V> {
    private final int max;
    Lru(int max) { super(16, 0.75f, true); this.max = max; }        // true = access order
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > max; }
}`}],
 say:`Keys must be immutable with a consistent equals and hashCode; I presize maps whose size I know, and I know treeification only rescues a bad hash, it does not excuse one.`},

{id:'bsearch',short:'Binary search',title:`Binary search beyond sorted arrays`,
 body:[
  `Binary search works on any monotonic predicate, not only a sorted array. If [[f(x)]] is false for small x and true from some point on, you can find the first true value in O(log range). "Binary search on the answer" uses this: instead of searching an array, search the answer space ("what is the smallest capacity that ships all packages in D days?") and test each candidate with a linear check.`,
  `Three bugs recur. The midpoint [[(low + high) / 2]] overflows for large indexes (the lab gave -397,483,648 for 1.5 billion and 2 billion); use [[low + (high - low) / 2]] or [[(low + high) >>> 1]]. The loop [[while (low < high)]] with [[low = mid]] never ends when mid equals low (it ran a million iterations); use [[low = mid + 1]]. And an off-by-one in the bounds returns the wrong boundary; decide whether you want the first true or the last false, then write the invariant.`],
 analogy:`Playing "higher or lower": each guess halves the possibilities, and the only requirement is that the answer to every guess is consistent.`,
 codes:[
  {file:'Instead of: the textbook midpoint and a loop that can stall',lang:'java',code:`int lo = 0, hi = a.length - 1;
while (lo < hi) {
    int mid = (lo + hi) / 2;                    // overflows for huge ranges
    if (a[mid] < target) lo = mid; else hi = mid;   // lo = mid can loop forever
}`},
  {file:'Try: first index where a predicate holds',lang:'java',code:`long firstTrue(long lo, long hi, LongPredicate ok) {     // ok is false...false true...true
    while (lo < hi) {
        long mid = lo + (hi - lo) / 2;
        if (ok.test(mid)) hi = mid; else lo = mid + 1;    // both branches shrink the range
    }
    return lo;
}
// smallest ship capacity: firstTrue(maxWeight, totalWeight, cap -> daysNeeded(weights, cap) <= days)`}],
 say:`When something is monotonic (more capacity, more time, larger x), I binary search the answer and write both branches so the range always shrinks.`},

{id:'trees',short:'Trees',title:`Binary trees: DFS, BFS, LCA and diameter`,
 body:[
  `Depth-first traversal (pre-order, in-order, post-order) uses the call stack or an explicit stack; breadth-first traversal uses a queue and visits level by level, which is what you want for shortest unweighted paths and level-order output. A recursive solution is shorter, but a deep or skewed tree can overflow the stack (the debug case failed at 200,000 nested calls); an iterative version with an [[ArrayDeque]] has no such limit.`,
  `Most tree problems are one recursive function that returns a value and updates a global answer. The lowest common ancestor of p and q: if the current node is p or q return it; combine the two sides; if both sides return non-null, the current node is the LCA. The diameter (longest path): at each node the best path through it is left height plus right height, and the function returns height for its parent.`],
 analogy:`Org-chart questions: "who is the lowest manager above both of these people?" is the LCA, and the longest chain of command in a department is its diameter.`,
 codes:[
  {file:'Instead of: recomputing height at every node',lang:'java',code:`int diameter(Node n) {
    if (n == null) return 0;
    int through = height(n.left) + height(n.right);                  // height is O(n)
    return Math.max(through, Math.max(diameter(n.left), diameter(n.right)));   // O(n^2) overall
}`},
  {file:'Try: return height, record the answer on the way',lang:'java',code:`record Node(int val, Node left, Node right) { }
int best;
int height(Node n) {                       // post-order: children first
    if (n == null) return 0;
    int l = height(n.left()), r = height(n.right());
    best = Math.max(best, l + r);          // longest path passing through n
    return 1 + Math.max(l, r);
}                                          // O(n) time, O(h) stack

List<List<Integer>> levels(Node root) {    // BFS, level by level
    var out = new ArrayList<List<Integer>>();
    var q = new ArrayDeque<Node>(); if (root != null) q.add(root);
    while (!q.isEmpty()) {
        var level = new ArrayList<Integer>();
        for (int i = q.size(); i > 0; i--) { var n = q.poll(); level.add(n.val()); if (n.left() != null) q.add(n.left()); if (n.right() != null) q.add(n.right()); }
        out.add(level);
    }
    return out;
}`}],
 say:`A tree problem is usually a post-order function that returns one thing to its parent and records another in a global; BFS when the answer is about levels or distance.`},

{id:'bst',short:'BST & TreeMap',title:`Balanced search trees and TreeMap`,
 body:[
  `A binary search tree keeps keys ordered: everything left of a node is smaller, everything right is larger. Unbalanced, it degrades to a list (O(n)). [[TreeMap]] and [[TreeSet]] are red-black trees, a self-balancing BST that rotates and recolours on insert and delete to keep the height within 2 log n, so [[put]], [[get]] and [[remove]] are O(log n) with sorted iteration.`,
  `The reason to choose a tree over a hash map is order: [[floorKey(x)]] (greatest key at most x), [[ceilingKey(x)]] (least key at least x), [[headMap]], [[subMap]], [[firstKey]]. That is how the lab's order book finds the best bid and best ask and how interval and "nearest value" queries work. The comparator defines equality: if it returns 0 for two different objects, the second silently replaces the first (the debug case lost a trade this way).`],
 analogy:`A sorted phone book that stays sorted as people move in and out, and can answer "who is the first listing at or after this name?"`,
 codes:[
  {file:'Instead of: scan or sort for every nearest-value query',lang:'java',code:`long nearestLower(List<Long> prices, long x) {
    long best = Long.MIN_VALUE;
    for (long p : prices) if (p <= x && p > best) best = p;     // O(n) per query
    return best;
}`},
  {file:'Try: TreeMap floorKey and ceilingKey',lang:'java',code:`var levels = new TreeMap<Long, Integer>();
levels.merge(10_050L, 300, Integer::sum);
levels.merge(10_060L, 500, Integer::sum);

Long below = levels.floorKey(10_055L);     // 10_050   O(log n)
Long above = levels.ceilingKey(10_055L);   // 10_060
var bestAsk = levels.firstEntry();         // lowest price, O(log n)

// a comparator that ignores part of the identity loses entries:
// new TreeMap<>(Comparator.comparingLong(Trade::ts)) treats two trades with equal ts as one key`}],
 say:`I use a TreeMap when I need order or nearest-key queries; I check that the comparator is consistent with equality, because a tie means overwrite.`},

{id:'heap',short:'Heaps',title:`Heaps, top-K and the two-heaps pattern`,
 body:[
  `[[PriorityQueue]] is a binary min-heap stored in an array: the children of index i are at 2i+1 and 2i+2, and every parent is at most its children, so [[peek]] is O(1) and [[offer]] and [[poll]] are O(log n). Building from a collection (the [[PriorityQueue(Collection)]] constructor) heapifies in O(n); adding n elements one by one costs O(n log n). It is not sorted when iterated, and it has no efficient arbitrary remove.`,
  `Top-K uses a bounded min-heap of size K: for each item, add it and, when the heap exceeds K, poll the smallest. The root is the weakest of the best K, so each step costs O(log K) and the total is O(n log K) with O(K) memory; in the lab it found the top 5 of 100,000 symbols in 11.2 ms against 24.1 ms for a full sort (one run each, includes warm-up). Two heaps (a max-heap for the lower half, a min-heap for the upper half) give a streaming median. K-way merge keeps one element per sorted list in a heap.`],
 analogy:`A leaderboard of the top K: you only need to know the lowest score on the board, because a new score either beats it or is ignored.`,
 codes:[
  {file:'Instead of: sort everything, and subtraction in the comparator',lang:'java',code:`list.sort((a, b) -> b.score() - a.score());          // O(n log n), and subtraction can overflow
var top = list.subList(0, k);

var q = new PriorityQueue<Acct>((a, b) -> a.score() - b.score());   // wrong order when scores are far apart`},
  {file:'Try: a bounded min-heap and Integer.compare',lang:'java',code:`List<Acct> topK(Iterable<Acct> items, int k) {
    var heap = new PriorityQueue<Acct>(Comparator.comparingInt(Acct::score));   // min-heap: root = weakest of the best K
    for (var a : items) {
        heap.offer(a);
        if (heap.size() > k) heap.poll();            // drop the smallest: O(log k)
    }
    var out = new ArrayList<>(heap);
    out.sort(Comparator.comparingInt(Acct::score).reversed());
    return out;
}

// streaming median: lower half in a max-heap, upper half in a min-heap, sizes differ by at most 1
var lower = new PriorityQueue<Integer>(Comparator.reverseOrder());
var upper = new PriorityQueue<Integer>();`}],
 say:`Top-K means a bounded heap of size K; the comparator must use Integer.compare or Comparator.comparingInt, never subtraction.`},

{id:'trie',short:'Tries & bits',title:`Tries and bit manipulation`,
 body:[
  `A trie (prefix tree) stores strings character by character so that all words sharing a prefix share a path. Lookup, insert and prefix search cost O(L) in the length of the word, independent of how many words are stored, and completions come out in sorted order if children are kept sorted. It trades memory for speed: use a [[TreeMap]] or a hash map per node for a large alphabet, or a 26-element array for lowercase letters. The lab's symbol autocomplete returned AMAT, AMD, AMZN for the prefix AM.`,
  `Bit manipulation makes some problems O(1) in space. XOR has three properties that matter: [[a ^ a = 0]], [[a ^ 0 = a]] and it is commutative, so XOR-ing a list where every value appears twice except one leaves the single value. Bitmasks represent subsets of up to about 30 items in one int: [[mask & (1 << i)]] tests membership and [[for (int m = 0; m < 1 << n; m++)]] enumerates all subsets. [[n & (n - 1)]] clears the lowest set bit, which gives a one-line power-of-two test.`],
 analogy:`A trie is a physical index with tabs: finding every word that starts with "AM" means opening one tab, not scanning the whole book.`,
 codes:[
  {file:'Instead of: filter every symbol for each keystroke',lang:'java',code:`List<String> complete(List<String> symbols, String prefix) {
    return symbols.stream().filter(s -> s.startsWith(prefix)).limit(5).toList();   // O(n * L) per keystroke
}`},
  {file:'Try: a trie, and XOR for the odd one out',lang:'java',code:`final class Trie {
    private static final class Node { final TreeMap<Character, Node> next = new TreeMap<>(); boolean end; }
    private final Node root = new Node();
    void insert(String w) { var n = root; for (char c : w.toCharArray()) n = n.next.computeIfAbsent(c, k -> new Node()); n.end = true; }
    // complete(prefix): walk the prefix in O(L), then collect words below that node
}

int single(int[] a) { int x = 0; for (int v : a) x ^= v; return x; }     // pairs cancel; O(n) time, O(1) space`}],
 say:`Prefix queries mean a trie; "every element appears twice except one" means XOR; small sets of choices mean bitmasks.`},

{id:'graphs',short:'Graphs',title:`Graph representations, BFS and topological sort`,
 body:[
  `Store a sparse graph as adjacency lists: [[Map<Integer, List<Edge>>]] or an array of lists, using a [[record Edge(int to, int weight)]]. It takes O(V + E) space and lets you iterate a node's neighbours directly. An adjacency matrix costs O(V^2) space and only pays for dense graphs or constant-time edge checks. BFS finds the shortest path in an unweighted graph; DFS finds connectivity, cycles and orderings.`,
  `Mark nodes visited when you enqueue them, not when you pop them. Marking on pop lets the same node be queued many times: in the lab, 18 nodes with dense links caused 49 pops and a queue of 9, against 18 pops and a queue of 3 when marked on enqueue. Topological sort orders a directed acyclic graph so every edge goes forward. Kahn's algorithm repeatedly removes nodes with in-degree zero; if some nodes are never removed, there is a cycle, which is exactly how the lab detected a circular job dependency.`],
 analogy:`Build order in a project: a task can start only when everything it depends on is done, and a circular dependency means the project can never start.`,
 codes:[
  {file:'Instead of: visited on pop, and no cycle check',lang:'java',code:`q.add(start);
while (!q.isEmpty()) {
    int u = q.poll();
    if (seen[u]) continue;                 // the same node can sit in the queue many times
    seen[u] = true;
    for (int v : adj.get(u)) q.add(v);
}`},
  {file:'Try: visited on enqueue, and Kahn with a cycle check',lang:'java',code:`seen[start] = true; q.add(start);
while (!q.isEmpty()) {
    int u = q.poll();
    for (int v : adj.get(u)) if (!seen[v]) { seen[v] = true; q.add(v); }   // each node queued once
}

List<String> order(List<String> jobs, List<Dep> deps) {
    // build indegree and out-lists, start with indegree 0, then:
    while (!ready.isEmpty()) {
        var j = ready.poll(); order.add(j);
        for (var next : out.get(j)) if (indegree.merge(next, -1, Integer::sum) == 0) ready.add(next);
    }
    if (order.size() != jobs.size()) throw new IllegalStateException("dependency cycle");   // leftover = cycle
    return order;
}`}],
 say:`Sparse graph means adjacency lists, shortest unweighted path means BFS with visited-on-enqueue, and ordering with dependencies means Kahn, where leftover nodes prove a cycle.`},

{id:'shortest',short:'Shortest paths',title:`Dijkstra, Bellman-Ford, Union-Find and Kruskal`,
 body:[
  `Dijkstra finds shortest paths from one source when all weights are non-negative. Keep a [[PriorityQueue]] of (node, distance); pop the smallest, skip it if a better distance is already known (a stale entry, because Java's queue has no decrease-key), and relax its edges. With a binary heap it is O((V + E) log V). A negative edge breaks it: a popped node is assumed final, and the lab's debug case returned 4.0 where the true shortest path cost 2.0. Bellman-Ford handles negative edges in O(V E) by relaxing every edge V-1 times, and detects negative cycles.`,
  `Union-Find (disjoint set union) answers "are these two connected?" and merges sets in nearly constant time: path compression flattens trees during [[find]], and union by size attaches the smaller tree under the larger, giving O(alpha(n)) per operation, where alpha is the inverse Ackermann function (below 5 for any practical n). Kruskal's minimum spanning tree sorts edges by weight and adds each one that joins two different components, using Union-Find to check; it costs O(E log E). The lab used it to cluster counterparties into exposure groups.`],
 analogy:`Dijkstra is a flood spreading through a city: the water reaches the nearest places first, and once a place is wet you never need to revisit it. Union-Find is a ledger of which companies belong to the same group.`,
 codes:[
  {file:'Instead of: relax with no stale check',lang:'java',code:`while (!pq.isEmpty()) {
    var cur = pq.poll();
    for (var e : graph.get(cur.node())) { /* relax */ }     // expands outdated entries again
}`},
  {file:'Try: Dijkstra with lazy deletion, and Union-Find',lang:'java',code:`record Edge(String to, double cost) { }
record State(String node, double dist) { }

var pq = new PriorityQueue<State>(Comparator.comparingDouble(State::dist));
dist.put(src, 0.0); pq.add(new State(src, 0));
while (!pq.isEmpty()) {
    var cur = pq.poll();
    if (cur.dist() > dist.getOrDefault(cur.node(), Double.MAX_VALUE)) continue;   // stale
    for (var e : graph.getOrDefault(cur.node(), List.of())) {
        double nd = cur.dist() + e.cost();
        if (nd < dist.getOrDefault(e.to(), Double.MAX_VALUE)) { dist.put(e.to(), nd); pq.add(new State(e.to(), nd)); }
    }
}

int find(int x) { while (parent[x] != x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }   // path halving`}],
 say:`Non-negative weights mean Dijkstra with lazy deletion; negative weights mean Bellman-Ford; connectivity and spanning trees mean Union-Find.`},

{id:'backtrack',short:'Backtracking',title:`Backtracking and constraint pruning`,
 body:[
  `Backtracking builds a solution one choice at a time and undoes the choice when it leads nowhere: subsets, permutations, combinations, N-Queens, Sudoku. The template is choose, recurse, un-choose. The search tree is exponential in the worst case, so the whole game is pruning: stop a branch as soon as it cannot succeed.`,
  `Pruning is the difference between finishing and not finishing. In the lab, searching subsets of 24 items for an unreachable target made 33,554,431 recursive calls unpruned, and 1 call with a simple bound ("even taking every remaining item cannot reach the target"). Other prunes: sort first and stop when the remaining candidates exceed the target, skip duplicates at the same depth, track used columns and diagonals in sets so N-Queens checks a placement in O(1).`],
 analogy:`Solving a maze: you walk down a corridor, and when you hit a dead end you step back to the last junction. A good solver also recognises dead ends early, from a distance.`,
 codes:[
  {file:'Instead of: explore every subset',lang:'java',code:`void search(int[] c, int i, int sum, int target) {
    if (sum == target) { found++; return; }
    if (i == c.length) return;
    search(c, i + 1, sum + c[i], target);          // take
    search(c, i + 1, sum, target);                 // skip  -> 2^n calls
}`},
  {file:'Try: choose, recurse, un-choose, and a bound',lang:'java',code:`void search(int[] c, int[] suffix, int i, int sum, int target, Deque<Integer> chosen) {
    if (sum == target) { record(chosen); return; }
    if (i == c.length || sum > target || sum + suffix[i] < target) return;   // prune: overshoot or unreachable
    chosen.addLast(c[i]);                                  // choose
    search(c, suffix, i + 1, sum + c[i], target, chosen);  // recurse
    chosen.removeLast();                                   // un-choose
    search(c, suffix, i + 1, sum, target, chosen);         // skip
}`}],
 say:`For "list every arrangement" I use backtracking with a prune; if the question asks only for a count or a best value and subproblems repeat, I switch to dynamic programming.`},

{id:'dp',short:'Dynamic programming',title:`Dynamic programming`,
 body:[
  `Dynamic programming applies when a problem has overlapping subproblems and optimal substructure: the best answer is built from the best answers to smaller pieces. Define the state (what is enough to describe a subproblem), the transition (how a state follows from smaller ones), the base cases and the order. Memoisation is top-down recursion with a cache; tabulation fills a table bottom-up and can often drop to O(1) or O(n) space by keeping only the previous row.`,
  `Common shapes: 1D (climbing stairs, house robber), 2D (grid paths, longest common subsequence: [[dp[i][j]]] from [[dp[i-1][j-1]]], [[dp[i-1][j]]], [[dp[i][j-1]]]), knapsack and coin change (state is the remaining capacity or amount), longest increasing subsequence (O(n^2) with a table or O(n log n) with binary search over tails), interval DP and state-machine DP (buy/sell with a holding flag). In the lab, splitting a parent order across venues with an entry fee needed DP: a greedy "cheapest next block" choice cost 26.2 bps for 8 blocks while the optimum was 15.0.`],
 analogy:`A spreadsheet where each cell is computed from cells you already filled, so every value is computed once instead of repeatedly.`,
 codes:[
  {file:'Instead of: plain recursion (exponential)',lang:'java',code:`int coins(int[] c, int amount) {
    if (amount == 0) return 0;
    if (amount < 0) return Integer.MAX_VALUE;
    int best = Integer.MAX_VALUE;
    for (int coin : c) { int r = coins(c, amount - coin); if (r != Integer.MAX_VALUE) best = Math.min(best, r + 1); }
    return best;                                  // the same amounts are recomputed again and again
}`},
  {file:'Try: tabulation, O(amount * coins)',lang:'java',code:`int coinChange(int[] coins, int amount) {
    int[] dp = new int[amount + 1];
    Arrays.fill(dp, amount + 1);                  // "infinity" that cannot overflow
    dp[0] = 0;
    for (int a = 1; a <= amount; a++)
        for (int coin : coins)
            if (coin <= a) dp[a] = Math.min(dp[a], dp[a - coin] + 1);
    return dp[amount] > amount ? -1 : dp[amount];
}`}],
 say:`I define the state and transition in one sentence, check that subproblems overlap, then choose memoisation for sparse states or tabulation when I can shrink the memory.`},

{id:'greedy',short:'Greedy & intervals',title:`Greedy algorithms and interval scheduling`,
 body:[
  `A greedy algorithm makes the locally best choice at each step and never reconsiders. It is correct only when a proof says so, and the usual proof is an exchange argument: take any optimal solution, swap in the greedy choice, and show it is no worse. For interval scheduling (the most non-overlapping meetings), sort by end time and take each meeting that starts after the last chosen one ends; sorting by start time or by length fails on simple counterexamples.`,
  `Intervals are also a sweep-line problem. To merge overlapping intervals, sort by start and extend the current interval while the next one begins before it ends. To find the maximum number of simultaneous meetings, turn each interval into +1 at start and -1 at end events, sort the events, and track the running count (or use a min-heap of end times). The lab's DP example shows the limit of greedy: with an entry fee on each venue, taking the cheapest next block lost to the optimum.`],
 analogy:`Packing a calendar: ending the earliest-finishing meeting first leaves the most room for the next ones.`,
 codes:[
  {file:'Instead of: greedy with no proof (shortest meeting first)',lang:'java',code:`intervals.sort(Comparator.comparingInt(iv -> iv[1] - iv[0]));   // by length: fails e.g. [1,10], [9,12], [11,20]`},
  {file:'Try: sort by end time, and merge by start time',lang:'java',code:`int maxMeetings(int[][] iv) {
    Arrays.sort(iv, Comparator.comparingInt(a -> a[1]));       // earliest finish first
    int count = 0, end = Integer.MIN_VALUE;
    for (int[] m : iv) if (m[0] >= end) { count++; end = m[1]; }
    return count;
}

List<int[]> merge(int[][] iv) {
    Arrays.sort(iv, Comparator.comparingInt(a -> a[0]));
    var out = new ArrayList<int[]>();
    for (int[] m : iv) {
        if (out.isEmpty() || out.get(out.size() - 1)[1] < m[0]) out.add(m.clone());
        else out.get(out.size() - 1)[1] = Math.max(out.get(out.size() - 1)[1], m[1]);
    }
    return out;
}`}],
 say:`I use a greedy choice only if I can state the exchange argument; otherwise I test it against a small counterexample or switch to dynamic programming.`}
];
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
/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'dsa-q-01',short:`ArrayList growth`,q:`Calling [[ArrayList.add]] n times on an empty list costs how much in total, and why?`,
 opts:["O(n) overall: occasional resizes are spread across many cheap adds","O(n log n), because the capacity doubles about log n times","O(n^2), because every single add may copy the whole array again","O(1) per add in the worst case, since the array never needs copying"],ans:0,
 exp:`The backing array grows by about 1.5 times when full, so the copies form a geometric series whose total is proportional to n. Each add is O(1) amortised, though a single add that triggers a resize costs O(n).`},
{id:'dsa-q-02',short:`ArrayDeque vs LinkedList`,q:`For a queue of 5,000,000 ints, [[ArrayDeque]] beat [[LinkedList]] about 4.6 times in the lab. What is the main reason?`,
 opts:["ArrayDeque has a better Big-O for offer and poll than LinkedList","ArrayDeque is a contiguous circular array, with no node per element","LinkedList synchronises every call, which ArrayDeque avoids entirely","LinkedList cannot grow past a fixed maximum, so it must copy often"],ans:1,
 exp:`Both are O(1) at the ends. ArrayDeque stores elements in one array, so there is no allocation per element and the cache serves neighbours; LinkedList allocates a node for each value and chases pointers.`},
{id:'dsa-q-03',short:`Treeification`,q:`When does a [[HashMap]] bucket become a red-black tree?`,
 opts:["As soon as the map's load factor exceeds 0.75 for any bucket","Whenever two different keys with equal hash codes are inserted in a row","When a bucket holds 8 entries and the table has at least 64 buckets","After 8 resizes of the table, to speed up every later lookup"],ans:2,
 exp:`A bucket list that reaches [[TREEIFY_THRESHOLD]] (8) is converted only if the table is at least 64 buckets; otherwise the table resizes instead. Treeification keeps a bad hash at O(log n) per lookup instead of O(n).`},
{id:'dsa-q-04',short:`Midpoint overflow`,q:`With low = 1,500,000,000 and high = 2,000,000,000 as [[int]], what is wrong with [[(low + high) / 2]]?`,
 opts:["Integer division rounds the result down, so the search loses an index","It returns the upper middle instead of the lower one for even sizes","It is correct for ints; only long indexes can overflow in this way","The sum exceeds Integer.MAX_VALUE and wraps to a negative number"],ans:3,
 exp:`The sum is 3.5 billion, above 2,147,483,647, so it wraps negative and the lab got -397,483,648. Use [[low + (high - low) / 2]] or [[(low + high) >>> 1]].`},
{id:'dsa-q-05',short:`Predicate search`,q:`You want the smallest capacity for which [[canShip(capacity)]] is true, and it is false then true as capacity grows. Which search is correct?`,
 opts:["while (lo < hi) { mid = lo + (hi - lo) / 2; if (canShip(mid)) hi = mid; else lo = mid + 1; }","while (lo <= hi) { mid = (lo + hi) / 2; if (canShip(mid)) lo = mid; else hi = mid; }","while (lo <= hi) { mid = (lo + hi) / 2; if (canShip(mid)) return mid; lo = mid + 1; }","while (lo < hi) { mid = lo + (hi - lo) / 2; if (canShip(mid)) lo = mid + 1; else hi = mid; }"],ans:0,
 exp:`When the predicate is true at mid, the answer is mid or lower, so [[hi = mid]]; when false, it is above mid, so [[lo = mid + 1]]. Both branches shrink the range, and the loop ends with lo equal to the first true value.`},
{id:'dsa-q-06',short:`Monotonic stack`,q:`The next-greater-element algorithm with a monotonic stack runs in what time, and why is it not O(n^2)?`,
 opts:["O(n log n), because each push or pop does a binary search on the stack","O(n), because each element is pushed once and popped at most once","O(n^2) in the worst case, since the inner loop can pop many","O(n log n), because the stack is kept sorted by an insertion"],ans:1,
 exp:`The while loop looks nested, but every pop removes an element that was pushed exactly once, so the total number of pops is at most n. The cost is amortised O(1) per element.`},
{id:'dsa-q-07',short:`Heapify`,q:`What is the cost of building a [[PriorityQueue]] from n existing elements with [[new PriorityQueue<>(collection)]]?`,
 opts:["O(n log n), the same as n separate offers, since each offer sifts up","O(n log n), because heapify sorts the whole array before it starts","O(n): sifting down from the middle does a bounded amount of work","O(log n), since only the root has to be fixed after the copy is made"],ans:2,
 exp:`Bottom-up heapify sifts each internal node down; most nodes are near the leaves and move only a step or two, so the total is linear. Adding n elements one at a time is O(n log n).`},
{id:'dsa-q-08',short:`Top-K heap`,q:`To keep the 10 highest scores from a stream of n scores, which structure and cost are right?`,
 opts:["A max-heap of all n scores, polled ten times: O(n log n)","A sorted list with binary insertion, truncated to ten: O(n^2)","A TreeMap of all scores, reading the last ten keys back: O(n log n)","A min-heap bounded at 10; drop the root when it grows: O(n log 10)"],ans:3,
 exp:`The root of a bounded min-heap is the weakest of the best ten, so each new score either beats it (replace) or is ignored. Cost is O(n log K) with O(K) memory.`},
{id:'dsa-q-09',short:`Comparator overflow`,q:`Why is [[(a, b) -> a.score - b.score]] a risky [[PriorityQueue]] comparator?`,
 opts:["The subtraction can overflow for large values and flip the sign","It sorts in descending order, when ascending order was intended","It allocates a new object for each comparison, slowing the heap","PriorityQueue rejects any comparator that is written as a lambda"],ans:0,
 exp:`For scores near Integer.MIN_VALUE or MAX_VALUE the difference wraps, so the comparator says the opposite of the truth. The lab polled d, a, c, b instead of a, c, b, d. Use [[Integer.compare]] or [[Comparator.comparingInt]].`},
{id:'dsa-q-10',short:`Dijkstra limits`,q:`Why does Dijkstra's algorithm fail on a graph with a negative edge weight?`,
 opts:["The PriorityQueue cannot order negative distances consistently","A popped node is treated as final, yet a negative edge could still lower it","Negative weights make every graph contain a cycle, so the search never ends","Dijkstra supports negatives, but only on directed graphs with a sink"],ans:1,
 exp:`Dijkstra assumes later paths can only add cost, so the first time a node is popped it is settled. A negative edge breaks this: the lab returned A to B = 4.0 when A to C to B costs 2.0. Use Bellman-Ford.`},
{id:'dsa-q-11',short:`Stale entries`,q:`Java's [[PriorityQueue]] has no decrease-key. How does a standard Dijkstra implementation cope?`,
 opts:["It removes the old entry with remove(Object) before adding the better one","It rebuilds the whole heap whenever a distance improves","It adds a new entry and skips outdated ones when they are popped","It stores each node once and mutates the distance inside the entry"],ans:2,
 exp:`Removal from a binary heap by value is O(n), and mutating an entry in place breaks heap order. Adding duplicates and skipping any entry worse than the recorded distance keeps the cost at O((V + E) log V).`},
{id:'dsa-q-12',short:`BFS visited`,q:`A BFS marks nodes visited when it pops them. What can go wrong in a dense graph?`,
 opts:["It returns paths that are not the shortest in an unweighted graph","It never terminates on graphs that contain a cycle of three nodes","It skips nodes whose neighbours were already enqueued by another node","The same node can be enqueued many times, inflating work and memory"],ans:3,
 exp:`A node reachable from several already-popped neighbours is added to the queue each time until it is finally popped. In the lab, 18 nodes caused 49 pops and a queue of 9 instead of 18 pops and a queue of 3 when marked on enqueue.`},
{id:'dsa-q-13',short:`Kahn cycle check`,q:`Kahn's algorithm finishes with fewer nodes in its order than the graph has. What does that show?`,
 opts:["The graph has a cycle among the nodes that were left out","The graph is disconnected, so some nodes were never reached","Some nodes had in-degree zero and were removed twice","The adjacency list contains duplicate edges between two nodes"],ans:0,
 exp:`Nodes on a cycle (or depending on one) never reach in-degree zero, so they are never removed. A shorter order is therefore proof of a cycle; a disconnected graph is still fully ordered.`},
{id:'dsa-q-14',short:`Union-Find cost`,q:`With path compression and union by size, what is the amortised cost of a Union-Find operation?`,
 opts:["O(log n), the height of the balanced tree","O(alpha(n)), the inverse Ackermann function","O(1) exactly, since a find follows one pointer","O(n) for the first union and constant afterwards"],ans:1,
 exp:`Together the two optimisations give the inverse Ackermann function, below 5 for any input that fits in memory, so each operation is effectively constant. Either optimisation alone gives O(log n).`},
{id:'dsa-q-15',short:`Prefix sums`,q:`A service answers 10,000 range-sum queries on a fixed array of 1,000,000 numbers. Which approach fits?`,
 opts:["Sum the range directly for each query, an O(n) loop per query","Keep a TreeMap of values and call subMap for each query","Build a prefix-sum array once, then answer each query in O(1)","Sort the array first, so every range becomes contiguous in memory"],ans:2,
 exp:`One O(n) pass builds [[prefix]], and [[prefix[r+1] - prefix[l]]] answers any query in constant time: about a million operations instead of ten billion.`},
{id:'dsa-q-16',short:`Sliding window`,q:`Which problem is the best fit for a dynamic sliding window?`,
 opts:["Count how many pairs in a sorted array sum to a target","Check whether a binary tree is balanced at every node","Find the k-th smallest value in an unsorted array","Find the longest substring with no repeated characters"],ans:3,
 exp:`A window with a restorable invariant (no duplicates) expands on the right and shrinks on the left, so each character enters and leaves once: O(n). The pair-sum on a sorted array uses two pointers from the ends.`},
{id:'dsa-q-17',short:`TreeMap queries`,q:`You must find the highest order price at or below a given price, many times. Which structure suits?`,
 opts:["A TreeMap, using floorKey(price) in O(log n)","An ArrayList kept in insertion order, scanned each time","A PriorityQueue, since its root is always the best price","A HashMap from price to order, looked up by exact key"],ans:0,
 exp:`Hashing gives exact matches only. A red-black tree keeps keys ordered, so [[floorKey]] and [[ceilingKey]] answer "nearest at or below/above" in logarithmic time.`},
{id:'dsa-q-18',short:`Greedy proof`,q:`To schedule the maximum number of non-overlapping meetings, what do you sort by?`,
 opts:["Start time, taking each meeting that starts earliest","End time, taking each meeting that finishes earliest","Duration, taking the shortest meetings first","Room preference, then by the number of attendees"],ans:1,
 exp:`Exchange argument: replacing the first meeting of any optimal schedule with the one that ends earliest never makes it worse, so earliest-finish is safe. Shortest-first and earliest-start both have counterexamples.`},
{id:'dsa-q-19',short:`DP or greedy`,q:`A cost has an entry fee per venue plus a per-block fee. Why did a greedy "cheapest next block" split lose to dynamic programming?`,
 opts:["Greedy sorts the venues by name, which orders them in the wrong way","Dynamic programming always finds a lower cost than greedy, on any input","Greedy cannot see that an entry fee now makes later blocks cheaper","Greedy ignores venue capacity limits when it adds a block"],ans:2,
 exp:`The marginal cost of the first block at a venue includes the entry fee, so greedy avoids it and spreads orders. DP compares complete allocations, so it sees the fee pays off over many blocks (26.2 against 15.0 bps for 8 blocks).`},
{id:'dsa-q-20',short:`Backtracking prune`,q:`A subset search over 24 items made 33,554,431 calls looking for a target no subset can reach. What prune fixes it?`,
 opts:["Memoise the result of each call by its index alone, ignoring the running sum","Reorder the items so that the largest ones are tried first each time","Run the search on two threads, one for each half of the items","Stop when the sum so far plus all remaining items is below the target"],ans:3,
 exp:`If even taking everything left cannot reach the target, the branch is dead. In the lab that single check cut 33,554,431 calls to 1. Threads only divide a constant factor of an exponential search.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'dsa-d-01',title:`Index out of bounds in a huge binary search`,
 symptom:`java.lang.ArrayIndexOutOfBoundsException: Index -397483648 out of bounds for length 10
  at Search.find(Search.java:14)
inputs: low = 1500000000, high = 2000000000 (lab run)`,
 file:`Search.java`,lang:`java`,code:`int mid = (low + high) / 2;      // look here
if (data.at(mid) < target) low = mid + 1; else high = mid;`,
 opts:["The sum low + high overflows int and turns negative before the division","The array was allocated with the wrong length for the target value","Integer division rounds toward zero, which moves mid below the lower bound","The comparison data.at(mid) < target is reversed and walks off the array"],ans:0,
 exp:`3,500,000,000 does not fit in an int, so it wraps to a negative number. Use [[low + (high - low) / 2]] or [[(low + high) >>> 1]]; the difference form never exceeds high.`},
{id:'dsa-d-02',title:`The key is in the set but the set cannot find it`,
 symptom:`contains(k) = false, size = 1, contains(new Key(7)) = false, contains(new Key(8)) = false
Support: "The account exists in the cache dump, but lookups say no."`,
 file:`Registry.java`,lang:`java`,code:`var set = new HashSet<Key>();
var k = new Key(7);
set.add(k);
k.id = 8;                          // look here
set.contains(k);                   // false`,
 opts:["HashSet compares keys by reference, so a copy can never match the original","The key changed after insertion, so its entry is in the wrong bucket","hashCode() is not overridden, so every key lands in bucket zero","The set was resized during the add and lost the first entry"],ans:1,
 exp:`The entry was filed under the hash of id 7. After the change, a lookup with id 8 searches another bucket, and a lookup with a fresh id-7 key finds the entry but [[equals]] fails against the mutated one. Keep keys immutable, or remove and re-add around a change.`},
{id:'dsa-d-03',title:`Priority queue returns accounts in the wrong order`,
 symptom:`expected poll order (ascending): a, c, b, d
actual poll order:                d, a, c, b
scores: a = -2147483643, c = -50, b = 100, d = 2147483646`,
 file:`RiskQueue.java`,lang:`java`,code:`var q = new PriorityQueue<Acct>((x, y) -> x.score() - y.score());   // look here
q.add(a); q.add(b); q.add(c); q.add(d);`,
 opts:["PriorityQueue is a max-heap by default, so the order is reversed","The comparator ignores ties, so equal scores come out unordered","The subtraction overflows for scores far apart and flips the sign","The queue was not fully built, so poll reads the array in storage order"],ans:2,
 exp:`d - a = 2147483646 - (-2147483643) overflows an int and goes negative, so d appears smaller than a. Use [[Integer.compare(x.score(), y.score())]] or [[Comparator.comparingInt(Acct::score)]].`},
{id:'dsa-d-04',title:`The binary search never returns`,
 symptom:`thread "search" still running after 1,000,001 iterations
state: low=3 high=4 mid=3 (data = [1,3,5,7,9], target = 9)
CPU 100% on one core; the request times out`,
 file:`Search.java`,lang:`java`,code:`while (low < high) {
    int mid = (low + high) / 2;
    if (a[mid] < target) low = mid;       // look here
    else high = mid;
}`,
 opts:["The array is not sorted, so the comparison never settles on an answer","The target is missing from the array, and a missing value always loops","The loop condition should be low <= high, which stops at the equal case there","low = mid does not shrink the range when mid equals low, so it loops forever"],ans:3,
 exp:`With low = 3 and high = 4, mid is 3, and [[low = mid]] sets low to 3 again. Use [[low = mid + 1]] when the answer is above mid, so both branches shrink the range.`},
{id:'dsa-d-05',title:`BFS memory grows with every extra link`,
 symptom:`heap dump: ArrayDeque holds 1.8 million entries for a graph of 40,000 nodes
lab run, 18 nodes with dense links:
  visited on pop:     pops=49 max queue size=9
  visited on enqueue: pops=18 max queue size=3`,
 file:`Reach.java`,lang:`java`,code:`while (!q.isEmpty()) {
    int u = q.poll();
    if (seen[u]) continue;
    seen[u] = true;                          // look here
    for (int v : adj.get(u)) q.add(v);
}`,
 opts:["Nodes are marked visited when popped, so the same node is queued repeatedly","ArrayDeque grows its array too eagerly when it holds many entries at once","The graph has a cycle, which makes BFS enqueue nodes without any bound at all","The adjacency list contains duplicate edges that should be removed first"],ans:0,
 exp:`A node with many already-popped neighbours is added once per neighbour before it is finally popped. Mark it in [[seen]] when it is added: [[if (!seen[v]) { seen[v] = true; q.add(v); }]].`},
{id:'dsa-d-06',title:`Cheapest route is not the cheapest`,
 symptom:`dijkstra says A->B = 4.0, but A->C->B = 2.0
edges: A->B 4, A->C 5, C->B -3 (a rebate leg added last week)
route cost reports have been wrong since the rebate edge was added`,
 file:`Routes.java`,lang:`java`,code:`if (!done.add(cur.getKey())) continue;     // look here: a settled node is final
for (var e : graph.get(cur.getKey())) relax(e);`,
 opts:["The PriorityQueue breaks ties randomly, which hides the cheaper path","Dijkstra assumes non-negative weights, so B was already final","The edge C->B is stored backwards, so it is never relaxed at all","The distances should be stored as long instead of double to stay exact"],ans:1,
 exp:`B is popped at 4.0 and marked final, but the path through C with a negative edge is cheaper. Negative weights need Bellman-Ford (O(V E)), or you must remove or re-model the negative leg.`},
{id:'dsa-d-07',title:`A trade vanished from the TreeMap`,
 symptom:`size = 2 (expected 3)
keys = [Trade[id=T-1, ts=1000], Trade[id=T-3, ts=1001]]
values = [second, third]       // T-2 replaced T-1's value; no error`,
 file:`TradeIndex.java`,lang:`java`,code:`var m = new TreeMap<Trade, String>(Comparator.comparingLong(Trade::ts));   // look here
m.put(new Trade("T-1", 1000), "first");
m.put(new Trade("T-2", 1000), "second");`,
 opts:["TreeMap rejects keys that are records, so it kept only some of them","The third put triggered a rebalance that removed the oldest entry","The comparator returns 0 for equal timestamps, so they count as one key","TreeMap keeps only the newest entry for every distinct timestamp by design"],ans:2,
 exp:`A TreeMap decides equality by the comparator, not [[equals]]. Two trades with the same [[ts]] compare equal, so the second put replaces the first value. Add a tiebreaker: [[.thenComparing(Trade::id)]].`},
{id:'dsa-d-08',title:`ConcurrentModificationException while cleaning a map`,
 symptom:`Exception in thread "main" java.util.ConcurrentModificationException
  at java.base/java.util.HashMap$HashIterator.nextNode(HashMap.java:1597)
  at Cleanup.purgeEven(Cleanup.java:9)`,
 file:`Cleanup.java`,lang:`java`,code:`for (var k : m.keySet()) {
    if (m.get(k) % 2 == 0) m.remove(k);      // look here
}`,
 opts:["The map is shared with another thread that is writing to it at the same time","HashMap does not allow null values, and one of the values was null","keySet() returns a copy, so the loop removes from the wrong collection","Removing through the map while iterating invalidates the iterator"],ans:3,
 exp:`The iterator checks a modification counter; a structural change made outside the iterator makes its next call throw, even in a single thread. Use [[m.entrySet().removeIf(e -> e.getValue() % 2 == 0)]] or the iterator's own [[remove]].`},
{id:'dsa-d-09',title:`StackOverflowError on a long dependency chain`,
 symptom:`java.lang.StackOverflowError
  at Walker.dfs(Walker.java:6)   (repeated 1024 frames shown)
input: a chain of 200,000 nested dependencies
the same code passed all tests, which used chains of fewer than 5,000`,
 file:`Walker.java`,lang:`java`,code:`static int dfs(int[] next, int u) {
    return next[u] == -1 ? 1 : 1 + dfs(next, next[u]);      // look here
}`,
 opts:["Each recursion level adds a stack frame, and 200,000 exceed the stack size","next is too large to fit in the heap, which shows up as a stack error here","The input contains a cycle, so the recursion can never terminate","dfs should be declared synchronized, since the stack is shared per class"],ans:0,
 exp:`The default thread stack holds roughly ten to twenty thousand frames of this size. Iterate with a loop or an explicit [[ArrayDeque]] stack, which lives on the heap, or run deep recursion in a thread created with a larger stack as a stopgap.`},
{id:'dsa-d-10',title:`Subset search times out`,
 symptom:`request timeout after 30 s; thread dump shows 100% CPU in Subsets.search
lab run, 24 items, unreachable target:
  unpruned calls = 33,554,431
  pruned calls   = 1`,
 file:`Subsets.java`,lang:`java`,code:`void search(int[] c, int i, int sum, int target) {
    if (sum == target || i == c.length) return;      // look here: no bound check
    search(c, i + 1, sum + c[i], target);
    search(c, i + 1, sum, target);
}`,
 opts:["The recursion should be replaced by a thread pool with one task per branch","The method visits every subset because no branch is ever cut short","The int sum overflows after many additions and keeps the recursion going","The array c is copied at every call, which dominates the running time"],ans:1,
 exp:`Without a bound the search visits all 2^24 branches. Stop when even taking everything remaining cannot reach the target ([[sum + suffix[i] < target]]) or when the sum already overshoots. Pruning, not parallelism, changes the growth.`}
];
