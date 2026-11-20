// Builds data-2-steps.js from the real Java lab sources and their recorded output (src/labs/dsa).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'dsa');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
rd('out/all.txt').split(/^## /m).slice(1).forEach(b => { const i = b.indexOf('\n'); out[b.slice(0, i).trim()] = b.slice(i + 1).replace(/\s+$/, ''); });
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const j = (name, file) => ({ name, lang: 'java', code: rd(file) });
const sh = (name, code) => ({ name, lang: 'sh', code });
const run = (cls, key) => '$ java -cp out/classes lab.Main ' + key + '\n' + out[key];
const steps = [
 { title: 'Set up the project and feel the growth rates',
   what: 'Build a low-latency order book and route optimiser in pure Java 17 with no dependencies. The project is in [[src/labs/dsa]]; compile with [[--release 17]] so nothing newer slips in. Start by measuring what Big-O means: 1,000 lookups in a list, a sorted array and a hash set at four sizes, then the same O(n) sum over an array and a linked list.',
   files: [sh('build and run', 'cd src/labs/dsa\nmkdir -p out/classes\njavac --release 17 -Xlint:all -d out/classes src/lab/*.java\njava -cp out/classes lab.Main growth'), j('Growth.java', 'src/lab/Growth.java')],
   hood: 'The list scan grows ten-fold with n (0.18 ms to 185 ms over three decades), binary search barely moves, and the hash set stays flat. The array against linked list line is the cache effect: both are O(n), and the contiguous one was 7 times faster. Timings are medians of five rounds after two warm-up rounds on one laptop (Apple M4, Temurin JDK 17.0.21); your numbers will differ, the shape will not.',
   run: { cmd: run('Main', 'growth') } },
 { title: 'A price-time priority limit order book',
   what: 'Match orders by price first, then arrival time. Each side is a [[TreeMap<Long, ArrayDeque<Order>>]]: the key is a price level, the queue holds that level\'s orders oldest first. A [[HashMap<Long, Order>]] finds an order by id for cancellation.',
   files: [j('OrderBook.java', 'src/lab/OrderBook.java')],
   hood: 'Finding the best price is [[firstKey]] or [[lastKey]], O(log P) for P price levels. Matching walks the best level\'s queue from the front, so earlier orders fill first. Cancel looks the order up in O(1), then removes it from its level queue, which is O(level size); a production book would also keep a linked node per order to make that O(1). The scale test pushed 1,000,000 orders and about 333,000 cancels through in about 160 ms.',
   run: { cmd: run('Main', 'book') } },
 { title: 'Sliding-window VWAP and a rolling maximum',
   what: 'Track the volume-weighted average price over the last N trades, and the highest price in the window, in O(1) amortised per trade. The sums are updated as trades enter and leave; the maximum uses a monotonic deque.',
   files: [j('Vwap.java', 'src/lab/Vwap.java')],
   hood: 'The deque holds prices in strictly decreasing order, so its front is always the window maximum. A new price removes every smaller price behind it, since those can never be the maximum again. When the oldest trade leaves, the front is dropped only if it is that trade\'s price. The last row shows the maximum fall from 105 to 99 when the 105 trade leaves the window.',
   run: { cmd: run('Main', 'vwap') } },
 { title: 'Top-K active symbols with a bounded heap',
   what: 'Find the five most active of 100,000 symbols without sorting all of them. A min-heap of size K keeps the best K seen so far; its root is the weakest of them, so a new item only has to beat the root.',
   files: [j('TopK.java', 'src/lab/TopK.java')],
   hood: 'Each of n items costs O(log K) for an offer and possibly a poll, so the total is O(n log K) with O(K) memory, against O(n log n) for a full sort. The timing is one run each including JIT warm-up, so treat the ratio as indicative; the algorithmic gap grows with n and shrinks with K.',
   run: { cmd: run('Main', 'topk') } },
 { title: 'Symbol autocomplete with a trie',
   what: 'Return up to five symbols for a typed prefix. A trie node keeps its children in a [[TreeMap]], so completions come out in alphabetical order.',
   files: [j('Trie.java', 'src/lab/Trie.java')],
   hood: 'Walking the prefix costs O(L) in its length, whatever the number of symbols. Collecting completions then visits only the subtree under that prefix, and stops at the limit. A per-node [[TreeMap]] is flexible; a 26-slot array is faster and bigger for lowercase-only alphabets.',
   run: { cmd: run('Main', 'trie') } },
 { title: 'Multi-hop FX routing with Dijkstra',
   what: 'Find the cheapest way to settle USD into SGD through intermediate currencies. Edges are records with a cost in basis points; a [[PriorityQueue]] always yields the cheapest unexplored node.',
   files: [j('FxRoutes.java', 'src/lab/FxRoutes.java')],
   hood: 'The route [[USD, GBP, EUR, SGD]] at 5.5 bps beats the direct USD to EUR leg (4.0) because GBP then EUR costs 2.5. One heap entry went stale: EUR was first queued at 4.0, then improved to 2.5, and the old entry was skipped when popped (the counters show 7 pops, 1 stale). Java\'s [[PriorityQueue]] has no decrease-key, so you add a new entry and ignore the old one.',
   run: { cmd: run('Main', 'route') } },
 { title: 'Batch dependencies with Kahn\'s topological sort',
   what: 'Run settlement jobs in an order that respects dependencies, and fail loudly if the dependencies contain a cycle.',
   files: [j('Settlement.java', 'src/lab/Settlement.java')],
   hood: 'Kahn removes jobs with no unmet dependencies one by one, lowering the in-degree of their dependants. If the order ends shorter than the job list, the remaining jobs are on or behind a cycle; the lab names them. Time is O(V + E). A depth-first search with colours also detects cycles, but Kahn gives you the ordering and the check together.',
   run: { cmd: run('Main', 'deps') } },
 { title: 'Counterparty exposure clusters with Union-Find',
   what: 'Group counterparties that are linked by ownership or guarantees, so exposure can be summed per cluster. Union-Find merges groups and tells whether two parties are already in the same group.',
   files: [j('Clusters.java', 'src/lab/Clusters.java')],
   hood: 'The link C-A returned [[merged=false]] because A, B and C were already one cluster, which is how the structure detects a redundant edge (a cycle in Kruskal). [[find]] flattens paths as it goes and [[union]] attaches the smaller tree under the larger, so the amortised cost is the inverse Ackermann function, effectively constant.',
   run: { cmd: run('Main', 'dsu') } },
 { title: 'Optimal order splitting with dynamic programming',
   what: 'Split a parent order of N blocks across three venues. Each venue charges an entry fee once, a per-block fee, and gives a volume discount after three blocks, so cost is not linear. The table [[dp[q]]] holds the cheapest cost to execute q blocks using the venues considered so far.',
   files: [j('Execution.java', 'src/lab/Execution.java')],
   hood: 'The greedy rule (always take the cheapest next block) cannot see that paying an entry fee to a venue pays off later: for 8 blocks it spread orders and paid 26.2 bps where the DP put all 8 on DARK for 15.0. For 3 blocks the best choice was MIDPT (9.5 against greedy\'s 12.0). Complexity is O(venues x blocks x maxBlocks); the per-venue arrays are kept so the split can be reconstructed.',
   run: { cmd: run('Main', 'dp') } },
 { title: 'Micro-benchmark ArrayDeque, LinkedList and HashMap presizing',
   what: 'Measure the choices made earlier. The harness warms up the JIT, runs several rounds, reports the median, and stores results in a volatile field so the JIT cannot delete the work. It is not JMH, but it avoids the common traps.',
   files: [j('Bench.java', 'src/lab/Bench.java')],
   hood: 'ArrayDeque was about 2.8 times faster than LinkedList for 5,000,000 adds and polls: no node allocation, contiguous memory. Presizing the HashMap was about 1.1 times faster in this run, a small gain, because it avoids repeated resizes and rehashing. For serious measurements use JMH, which also handles forking, dead-code elimination and statistical reporting; a handwritten loop can only suggest.',
   run: { cmd: run('Main', 'bench') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
