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
  at java.base/java.util.HashMap$HashIterator.nextNode(HashMap.java:1606)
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
