// Builds data-2-steps.js from the lab sources and their recorded output (src/labs/java17).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'java17');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
rd('out/all.txt').split(/^## /m).slice(1).forEach(b => { const i = b.indexOf('\n'); out[b.slice(0, i).trim()] = b.slice(i + 1).replace(/\s+$/, ''); });
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const j = (name, file) => ({ name, lang: 'java', code: rd(file) });
const jx = (name, code) => ({ name, lang: 'java', code });
const sh = (name, code) => ({ name, lang: 'sh', code });
const main = rd('ledger.app/ledger/Main.java'), proc = rd('ledger.app/ledger/service/Processor.java'), dbg = rd('dbg/Debug.java');
const jdk = out.jdk;
const cmd = m => '$ java --module-path out/mods -m ledger.app/ledger.Main ' + m + '\n' + out[m];
const steps = [
 { title: 'Model the events with records and a sealed interface',
   what: 'Build a concurrent order and ledger processor in pure Java with no dependencies. The code is compiled with [[--release 17]], so the compiler enforces Java 17 language and API rules. The programs run on a real JDK 17 (Temurin 17.0.21, kept in a git-ignored folder), so the compiler rules and the runtime match; the first line of output says which JDK ran, and the GC and jlink results are from it. The project is in [[src/labs/java17]].',
   files: [sh('build', 'cd src/labs/java17\njavac --release 17 -Xlint:all -d out/mods/ledger.app $(find ledger.app -name \'*.java\')\njava --module-path out/mods -m ledger.app/ledger.Main events'), j('ledger.app/ledger/domain/LedgerEvent.java', 'ledger.app/ledger/domain/LedgerEvent.java')],
   hood: 'The interface is sealed, so the compiler knows the four possible event types and rejects any other implementation. Each event is a record: the compiler generates the constructor, accessors, equals, hashCode and toString, and the compact constructor in [[Deposit]] validates the amount, so an invalid deposit can never exist. [[isRecord()]], [[isSealed()]] and [[getPermittedSubclasses()]] report this at run time. Pattern matching in switch is not part of Java 17, so later steps branch with [[instanceof]].',
   run: { cmd: '$ java -version\n' + jdk + '\n\n' + cmd('events') } },
 { title: 'Validate with Optional and an injected Clock',
   what: 'Validation returns [[Optional<Rejected>]]: empty means the event is valid. The current time comes from a [[Clock]] passed to the constructor, so the tests can fix it.',
   files: [j('ledger.app/ledger/service/Validator.java', 'ledger.app/ledger/service/Validator.java')],
   hood: 'Because the clock is injected, the result never depends on when the test runs: the lab fixes it at 2026-11-20T09:00:00Z and an event one hour later is always "in the future". Returning an Optional makes the possibility of rejection part of the signature, and keeps a rejection from being an exception, since rejecting bad input is expected, not exceptional.',
   run: { cmd: cmd('validate') } },
 { title: 'Process concurrently on a bounded pool with CompletableFuture',
   what: 'Run 2,000 events through a pipeline: validate on a pool thread, look up an FX rate, apply to the ledger on a pool thread. The pool is a [[ThreadPoolExecutor]] with 4 core threads, a maximum of 8 and a queue of 200. Run it twice with different rejection policies: [[CallerRunsPolicy]], which slows the submitter, and [[AbortPolicy]], which throws.',
   files: [j('ledger.app/ledger/service/Processor.java', 'ledger.app/ledger/service/Processor.java')],
   hood: 'With CallerRunsPolicy all 2,000 events were accepted: when the pool and queue were full the submitting thread did the work itself, which is back-pressure. With a pool of 2 threads, a queue of 10 and AbortPolicy, most events were refused at submit (1,849 of 2,000 in the recorded run, and 1,800 to 1,900 in repeats) and 25 more failed inside the pipeline because a later stage could not be handed to the full pool. The counts depend on timing: an earlier run on JDK 25 refused only 442. Every stage that may block is given the pool explicitly, so none of them runs on [[ForkJoinPool.commonPool()]].',
   run: { cmd: cmd('run') + '\n\n' + cmd('saturate') } },
 { title: 'Query rates with HttpClient, a timeout and a fallback',
   what: 'The rate lookup uses the standard [[java.net.http.HttpClient]] against a local server started inside the same program. The SGD endpoint sleeps 800 ms, longer than the request timeout of 250 ms, so the timeout and the fallback get used. Lookups are coalesced per currency.',
   files: [j('ledger.app/ledger/rates/RatesServer.java', 'ledger.app/ledger/rates/RatesServer.java'), jx('Processor.java, the rate method', cut(proc, '    private final ConcurrentHashMap<String, CompletableFuture<Double>> rateCache', '    public CompletableFuture<LedgerEvent> process'))],
   hood: '[[sendAsync]] returns at once and no pool thread waits for the network. When the SGD request exceeded 250 ms, [[exceptionally]] supplied a rate of 1.0 and counted the fallback (the "fell back 1" in the previous run). The cache stores one in-flight future per currency, so a thousand concurrent deposits share a single request, and [[whenComplete]] removes a failed entry so the next caller retries. A fallback without a counter would hide bad data, so this one increments a metric that someone can alert on.',
   run: { cmd: '$ java --module-path out/mods -m ledger.app/ledger.Main run\n' + out.run.split('\n')[0] } },
 { title: 'The memory model in practice: a flag that is never seen',
   what: 'A shared flag and an atomic ledger. First reproduce the classic visibility bug: a worker loops on a plain [[boolean]], and the main thread sets it to [[true]] after half a second.',
   files: [jx('Debug.java, the visibility case', cut(dbg, '            case "visibility" -> {', '            case "aslist" -> {')), jx('the fix', 'static volatile boolean stop;      // a write is now visible to later reads of it\n\n// the ledger itself never needed this: ConcurrentHashMap.merge is atomic per key\nbalances.merge(account, cents, Long::sum);')],
   hood: 'Nothing in the code says the worker must ever re-read [[stop]], so the JIT-compiled loop kept using a register copy and was still spinning 3 seconds later. [[volatile]] creates a happens-before edge between the write and any later read. It does not make [[count++]] atomic: that needs [[AtomicLong]] or a lock. This result depends on the JIT and the CPU, which is exactly why you cannot test your way to confidence: reason with happens-before.',
   run: { cmd: '$ java -cp out/dbg Debug visibility\n' + out['debug-visibility'] } },
 { title: 'Size the pool from the CPU-to-wait ratio',
   what: 'Run the same 1,500 tasks (2 ms of CPU, then a 20 ms wait standing in for a remote call) on pools of different sizes, and compare with the rule of thumb threads = cores x (1 + wait / CPU).',
   files: [jx('Main.java, the sizing experiment', cut(main, '    /** Same total work with different pool sizes', '    static void modules() {'))],
   hood: 'Throughput grows almost in proportion to the thread count until it nears the CPU ceiling: about 155 tasks a second with 4 threads, 390 with 10 (one per core), 1,200 with 32, 4,000 with 110 (the rule of thumb) and 5,100 with 400. Beyond the rule of thumb the cores are saturated and extra threads add memory and context switches, not work. The explorable in the next tab models this and the queue and rejection behaviour.',
   run: { cmd: cmd('sizing') } },
 { title: 'Package it as a JPMS module',
   what: 'Describe the application with a [[module-info.java]] that requires the two JDK modules it uses and exports only the domain package. Run it on the module path and inspect the module at run time, then try to use an internal package from a second module.',
   files: [j('ledger.app/module-info.java', 'ledger.app/module-info.java'), j('report.app/report/Report.java', 'report.app/report/Report.java')],
   hood: 'The module exports [[ledger.domain]] to everyone and keeps [[ledger.service]] and [[ledger.rates]] hidden, even though their classes are public: the second module fails at compile time with "package ledger.service is not visible". Java 16 made the same kind of encapsulation the default for JDK internals, so reflective access that used to work with a warning now needs [[--add-opens]].',
   run: { cmd: cmd('modules') + '\n\n$ javac --release 17 --module-path out/mods -d out/mods/report.app report.app/report/Report.java report.app/module-info.java\n' + out.encapsulation } },
 { title: 'Build a stripped runtime with jlink',
   what: 'Use [[jlink]] to build a runtime image that contains only the modules the application needs, then run the program on that image.',
   files: [sh('jlink', 'jlink --module-path out/mods --add-modules ledger.app --output out/runtime \\\n      --strip-debug --no-header-files --no-man-pages --compress=2\nout/runtime/bin/java --list-modules\nout/runtime/bin/java -m ledger.app/ledger.Main validate')],
   hood: 'The image holds four modules ([[java.base]], [[java.net.http]], [[jdk.httpserver]] and the application) and is 28 MB, against 309 MB for the full JDK it was built from. It has no [[javac]], no other JDK tools and no unused modules, so there is less to patch and ship. On Java 17 the compression option is spelled [[--compress=2]]; JDK 21 and later also accept [[zip-6]].',
   run: { cmd: '$ jlink ...\n' + out.jlink } },
 { title: 'Read the garbage collector: -Xlog:gc* with G1, ZGC and Serial',
   what: 'Run a 4-second allocation churn with a 256 MB heap under three collectors, with unified GC logging on, and compare the number of cycles and the longest pause.',
   files: [sh('run', 'java -XX:+UseG1GC     -Xmx256m -Xlog:gc*:file=gc-G1.log     -cp out/mods/ledger.app ledger.Main alloc\njava -XX:+UseZGC     -Xmx256m -Xlog:gc*:file=gc-ZGC.log    -cp out/mods/ledger.app ledger.Main alloc\njava -XX:+UseSerialGC -Xmx256m -Xlog:gc*:file=gc-Serial.log -cp out/mods/ledger.app ledger.Main alloc'), jx('Main.java, the allocation churn', cut(main, '    /** Allocation churn with some retention', '    /** Same total work'))],
   hood: 'The workload allocated roughly 70 to 90 GB in 4 seconds and kept about 90 MB alive. In the recorded run G1 logged about 900 cycles with a longest pause of about 4 ms, Serial about 1,300 cycles with about 11 ms, and ZGC about 420 cycles with a longest pause of about 0.03 ms, because most of its work is concurrent. The first ZGC cycle in the log is an Allocation Stall: at 256 MB and this allocation rate the heap is tight, and JDK 17\'s ZGC is not generational. Repeat runs vary by a factor of two or so; the ordering is what matters. The log lines show the heap before and after each pause (for example [[48M->3M(256M)]]). These runs are on JDK 17, where G1 is the default and ZGC is production-ready (since 15).',
   run: { cmd: '$ (three runs)\n' + out.gc } },
 { title: 'Record with Flight Recorder and inspect with jcmd',
   what: 'Record the same workload with JFR and summarise the events, then attach [[jcmd]] to a running JVM to read its heap and threads.',
   files: [sh('commands', 'java -Xmx256m -XX:StartFlightRecording=filename=alloc.jfr,settings=default -cp out/mods/ledger.app ledger.Main alloc\njfr summary alloc.jfr\njfr print --events jdk.GarbageCollection alloc.jfr | head\n\njava -Xmx256m -cp out/mods/ledger.app ledger.Main hold &\njcmd <pid> VM.version\njcmd <pid> GC.heap_info\njcmd <pid> Thread.print')],
   hood: 'JFR records events with very low overhead and is meant to be left on in production. The summary shows about 1,100 [[jdk.GarbageCollection]] events and 600 allocation samples for the 4-second run; [[jfr print]] gives each event\'s cause, duration and heap sizes, and JDK Mission Control draws them. [[jcmd]] needs no restart: [[GC.heap_info]] showed the garbage-first heap at 256 MB with about 2 MB used for the idle process, and the thread dump listed 19 threads. Together with the GC log, these are the first three things to collect for a memory or pause problem.',
   run: { cmd: '$ jfr summary alloc.jfr\n' + out.jfr.replace(/^allocated.*\n/, '') + '\n\n$ jcmd <pid> ...\n' + out.jcmd } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
