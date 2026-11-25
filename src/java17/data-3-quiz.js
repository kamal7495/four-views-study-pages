/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'java-q-01',short:`Type erasure`,q:`What does a [[List<String>]] look like at run time?`,
 opts:["A plain List: the type argument is erased and casts are inserted","A List whose element type the JVM checks on every add call","A subclass of List generated for strings by the class loader at load","A List<Object> that stores each element's class right beside it"],ans:0,
 exp:`Generics are checked at compile time and erased. The compiler inserts casts on reads, which is why heap pollution surfaces later as a ClassCastException at the use site.`},
{id:'java-q-02',short:`PECS`,q:`A method copies from [[src]] into [[dst]] for any common type [[T]]. Which signature follows PECS?`,
 opts:["copy(List<? extends T> dst, List<? super T> src)","copy(List<? super T> dst, List<? extends T> src)","copy(List<T> dst, List<T> src) with no wildcards at all","copy(List<?> dst, List<?> src) with casts inside the body"],ans:1,
 exp:`Producer extends, consumer super: you read T values from src (? extends T) and write T values into dst (? super T). Wildcards on the wrong side would not compile for [[add]] or [[get]] respectively.`},
{id:'java-q-03',short:`Bridge methods`,q:`Why does the compiler generate bridge methods?`,
 opts:["To speed up calls to methods that are declared final in a class","To expose private methods to classes that live in other packages","To let a generic override keep a compatible erased signature","To connect two classes that are loaded by different loaders"],ans:2,
 exp:`After erasure an overriding method such as [[compareTo(Foo)]] no longer matches the erased [[compareTo(Object)]] of the interface, so the compiler adds a synthetic bridge that casts and delegates.`},
{id:'java-q-04',short:`Visibility`,q:`A worker loops on a plain [[boolean stop]] and never ends after another thread sets it to true. What fixes it?`,
 opts:["Call Thread.yield() inside the loop to let other threads run","Mark the worker thread as a daemon thread before it starts","Make the loop body longer so the JIT does not optimise it","Declare the field volatile, creating a happens-before edge"],ans:3,
 exp:`Without a happens-before edge the JIT may hoist the read out of the loop. In the lab the worker was still spinning 3 s later. [[volatile]] guarantees visibility and ordering; it does not make [[++]] atomic.`},
{id:'java-q-05',short:`volatile limits`,q:`Is [[volatile long count; count++;]] safe when called from many threads?`,
 opts:["No: count++ is a read, an add and a write, and can lose updates","Yes, but only on 64-bit JVMs where long writes are atomic anyway","Only when it is called from inside a synchronized block","Yes, since volatile makes every read-modify-write sequence atomic here"],ans:0,
 exp:`volatile gives visibility and ordering, not atomicity. Use [[AtomicLong]] (CAS), [[LongAdder]] for heavy contention, or a lock.`},
{id:'java-q-06',short:`happens-before`,q:`Which action does NOT by itself create a happens-before edge?`,
 opts:["Writing to a volatile field and later reading it in another thread","Reading a plain field twice in a row from the same thread","Calling Thread.start() and then running code in the new thread","Unlocking a monitor and later locking the same monitor"],ans:1,
 exp:`Volatile write-read, monitor unlock-lock and Thread.start are all happens-before edges. Two plain reads establish no ordering with other threads.`},
{id:'java-q-07',short:`ConcurrentHashMap`,q:`How does [[ConcurrentHashMap]] in Java 8 and later achieve thread safety, compared with Java 7?`,
 opts:["It locks the whole table for every write operation, as Hashtable does","Java 7 and 8 use the same sixteen segments, each with its own lock","CAS for an empty bin; synchronized on the first node of a used one","It copies the table on every write, like CopyOnWriteArrayList does"],ans:2,
 exp:`Java 7 used segments, each with its own lock. From Java 8 it locks per bin: an empty bin is filled by CAS, and a non-empty one is updated while synchronized on its head node; long chains become trees.`},
{id:'java-q-08',short:`merge`,q:`Why is [[map.merge(account, x, Long::sum)]] safer than [[get]] followed by [[put]] on a [[ConcurrentHashMap]]?`,
 opts:["merge copies the whole map first, so readers never see any change","merge avoids boxing the value, so it is always faster in every case","get and put are not allowed on a ConcurrentHashMap at all, in any version","merge is atomic for the key, so no concurrent update is lost"],ans:3,
 exp:`Two threads can both read 12300 and write back their own sums, dropping one deposit. merge, compute and putIfAbsent perform the whole read-modify-write atomically per key.`},
{id:'java-q-09',short:`Pool growth`,q:`A [[ThreadPoolExecutor]] has core 4, maximum 8 and a queue of 200. When does it create the fifth thread?`,
 opts:["When the queue is full and another task arrives","When the average queue wait passes the keep-alive time","As soon as a fifth task arrives while four threads are busy","When the number of idle threads falls below the core size"],ans:0,
 exp:`It starts threads up to the core size, then queues, and only creates threads beyond core when the queue is full. A large queue can therefore keep the extra threads from ever starting.`},
{id:'java-q-10',short:`Rejection`,q:`Which rejection policy slows the producer down instead of throwing or dropping work?`,
 opts:["AbortPolicy, which throws RejectedExecutionException to the submitter","CallerRunsPolicy, which runs the task on the submitting thread","DiscardPolicy, which silently drops the new task and moves on","DiscardOldestPolicy, which drops the oldest queued task"],ans:1,
 exp:`CallerRunsPolicy makes the submitter do the work, so it cannot submit more until it finishes: back-pressure. In the lab, 2,000 events were all accepted that way; with AbortPolicy and a small pool, most were refused (1,849 of 2,000 in the recorded run).`},
{id:'java-q-11',short:`Try-with-resources`,q:`The body of a try-with-resources block throws, and then [[close()]] throws too. Which exception propagates?`,
 opts:["The close exception, because it happened last","A new exception that wraps both of them as its cause","The body's exception, with the close exception suppressed","Neither: the runtime reports them only to the logging system"],ans:2,
 exp:`The body's exception is primary; close failures are attached with [[addSuppressed]] and readable through [[getSuppressed()]]. A [[finally]] that throws would replace the original.`},
{id:'java-q-12',short:`invokedynamic`,q:`How is a lambda expression compiled in Java 8 and later?`,
 opts:["Into an anonymous inner class that has its own separate class file","Into a reflective call that looks the method up again each time it runs","Into a method handle stored in a static field of the enclosing class itself","Into an invokedynamic call site linked on first use"],ans:3,
 exp:`The body becomes a private synthetic method and the lambda is an invokedynamic call site. The JVM spins a small class at run time on first use, so there is no class file per lambda and the strategy can change later.`},
{id:'java-q-13',short:`Captured locals`,q:`Which local variable may a lambda capture?`,
 opts:["Only one that is final or effectively final","Any local variable, because the lambda holds a reference to it","Only a local variable that is declared volatile","Only a local variable of a primitive type"],ans:0,
 exp:`The captured value is copied, so the variable must never change after initialisation (effectively final). Fields and [[this]] can be captured freely.`},
{id:'java-q-14',short:`Parallel streams`,q:`Why is [[parallelStream()]] a poor fit for blocking HTTP calls?`,
 opts:["Parallel streams cannot call methods that throw checked exceptions","It uses the shared common pool, which blocked tasks can starve","Parallel streams always run in the calling thread only","HTTP clients are not allowed to run on ForkJoin threads"],ans:1,
 exp:`It runs on [[ForkJoinPool.commonPool()]], sized to about the cores minus one and shared by everything else. In the lab an unrelated 1 ms task waited 1.5 s behind blocked tasks.`},
{id:'java-q-15',short:`Optional use`,q:`Which use of [[Optional]] is considered idiomatic?`,
 opts:["As a field of a class, so that nullable fields are explicit","As a method parameter, so callers can pass nothing","As a return type, composed with map and orElseThrow","Calling get() directly because the value is usually present"],ans:2,
 exp:`Optional is designed for return values. It is not Serializable, adds an allocation, and as a field or parameter adds noise; never call [[get()]] without a check.`},
{id:'java-q-16',short:`thenCompose`,q:`A step returns a [[CompletableFuture<Rate>]]. Which method chains it without nesting futures?`,
 opts:["thenApply(x -> lookup(x)), which flattens the result automatically","handle((v, ex) -> lookup(v)), which runs even after a failure","thenCombine(lookup(x), (a, b) -> b), which waits for both","thenCompose(x -> lookup(x)), which flattens the returned future"],ans:3,
 exp:`thenApply would give a [[CompletableFuture<CompletableFuture<Rate>>]]. thenCompose is the flatMap of futures; add [[orTimeout]] and [[exceptionally]] to bound and recover.`},
{id:'java-q-17',short:`java.time`,q:`Why inject a [[Clock]] instead of calling [[Instant.now()]]?`,
 opts:["A fixed Clock makes time-dependent code deterministic in tests","Instant.now() is not thread-safe, but Clock.instant() is","Clock is faster than Instant.now() for repeated calls","Clock converts time zones automatically before returning a value"],ans:0,
 exp:`With a fixed clock the lab's validator always judged the same event "in the future", whenever the test ran. Instant.now() is thread-safe; the benefit is testability.`},
{id:'java-q-18',short:`JPMS`,q:`A public class sits in a package that its module does not export. Another module imports it. What happens?`,
 opts:["It compiles, with a warning about the missing export","It fails to compile: the package is not visible","It compiles, but fails with IllegalAccessError at run time","It works, since public classes are always accessible"],ans:1,
 exp:`Only exported packages are accessible to other modules, even for public classes. The lab's second module failed with "package ledger.service is not visible".`},
{id:'java-q-19',short:`var`,q:`Which declaration is legal in Java 17?`,
 opts:["var x;  (declared now, assigned later in the method)","var x = null;  (a null initialiser)","var list = new ArrayList<String>();  (a local variable)","var f = this::process;  (a method reference initialiser)"],ans:2,
 exp:`var needs an initializer from which the type can be inferred, so a bare declaration, null and a method reference are all rejected. It also works only for local variables, not fields or parameters.`},
{id:'java-q-20',short:`Records & sealed`,q:`What does [[sealed interface Shape permits Circle, Square]] give you?`,
 opts:["Circle and Square become immutable data classes automatically, with no code","Circle and Square are loaded together by the very same class loader","Shape's methods can no longer be overridden by any of its implementers","Only the named classes can implement Shape, closing the set of cases"],ans:3,
 exp:`A sealed type names its permitted subtypes, each of which must be final, sealed or non-sealed. It closes the hierarchy for the compiler; records are a separate feature that is often combined with it.`},
{id:'java-q-21',short:`Pattern switch in 17`,q:`On JDK 17, you write a switch over Object with case Integer i && i > 40. What happens without --enable-preview?`,
 opts:["It compiles and runs, as pattern switch is final in 17", "It runs but prints a warning on each execution", "The compile fails: it is a preview in 17", "It compiles but throws an error at run time"],ans:2,
 exp:`The lab's compile failed with 'patterns in switch statements are a preview feature and are disabled by default'; later releases finalised it and use the when keyword.`},
{id:'java-q-22',short:`Strong encapsulation`,q:`On JDK 17, code calls setAccessible(true) on the private String.value field. What happens?`,
 opts:["It works, with a warning printed to the console", "InaccessibleObjectException: strong encapsulation", "It works only if the code runs as a module", "A NullPointerException, since the field is not found"],ans:1,
 exp:`JEP 403 removed --illegal-access: the lab got InaccessibleObjectException, and libraries need --add-opens or an update.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'java-d-01',title:`ClassCastException far from the cause`,
 symptom:`Exception in thread "main" java.lang.ClassCastException: class java.lang.Integer cannot be cast to class java.lang.String (java.lang.Integer and java.lang.String are in module java.base of loader 'bootstrap')
	at Report.print(Report.java:21)
the list was built three layers earlier; "size = 3" printed without error`,
 file:`Report.java`,lang:`java`,code:`List<Integer> ints = loadAmounts();
List<String> strings = (List<String>) (List) ints;     // look here
String first = strings.get(0);`,
 opts:["The unchecked cast polluted the heap; the compiler's cast failed on read","The list was modified by another thread between the add and the later read","Integer cannot be stored in any generic list in Java at run time at all","The class loader loaded two different versions of the Integer class in the JVM"],ans:0,
 exp:`The double cast hides the mismatch (an unchecked warning), and erasure means nothing checks the elements until [[get]] inserts the cast to String. Avoid raw and unchecked casts, or validate at the boundary.`},
{id:'java-d-02',title:`The worker never stops`,
 symptom:`worker is still spinning 3 s after stop = true (the write was never seen)
jstack: "worker" RUNNABLE at Worker.run(Worker.java:14), CPU 100% on one core
the same code stops immediately when run in a debugger`,
 file:`Worker.java`,lang:`java`,code:`static boolean stop;                          // look here
Runnable r = () -> { long n = 0; while (!stop) n++; };
...
stop = true;`,
 opts:["The thread priority of the worker is too high for the main thread to run","The plain-field write has no happens-before edge, so the loop never sees it","The loop is too short, so the JIT never compiles it into machine code at all","The stop field needs to be static final for the change to be visible"],ans:1,
 exp:`Without volatile or other synchronisation the JIT may read [[stop]] once and reuse it. A debugger disables the optimisation, which hides the bug. Declare the field volatile (or use an AtomicBoolean).`},
{id:'java-d-03',title:`UnsupportedOperationException on a list that looks normal`,
 symptom:`java.lang.UnsupportedOperationException
	at java.base/java.util.AbstractList.add(AbstractList.java:155)
	at Accounts.addDefault(Accounts.java:9)
a second bug: removing inside a for-each over an ArrayList sometimes throws ConcurrentModificationException, and sometimes just skips an element`,
 file:`Accounts.java`,lang:`java`,code:`List<String> ids = Arrays.asList("ACC-1", "ACC-2", "ACC-3");
ids.add("ACC-4");                                  // look here
for (String id : list) if (id.equals("b")) list.remove(id);`,
 opts:["ArrayList cannot be modified at all once it has been iterated over","The list was created with List.of, which is read-only by design in Java","Arrays.asList is fixed-size; removing during iteration fails unpredictably","The JVM was started with a flag that forces every list to be unmodifiable, always"],ans:2,
 exp:`[[Arrays.asList]] wraps the array: you can set elements but not add or remove. Removing during a for-each changes the modification count: the iterator throws, except when the removed element is the second to last, where the loop quietly ends early (the lab showed the result [a, b, d]). Copy into an [[ArrayList]] and use [[removeIf]] or an iterator.`},
{id:'java-d-04',title:`An unrelated task takes 1.5 seconds`,
 symptom:`common pool parallelism = 3
parallelStream with 4 blocking tasks of 1 s each: 1.0 s
an unrelated 1 ms task queued behind them took 1.5 s
p99 of the /health endpoint rises whenever the report job runs`,
 file:`Report.java`,lang:`java`,code:`accounts.parallelStream()
        .map(a -> remoteRate(a))              // look here: blocking HTTP call on the common pool
        .collect(Collectors.toList());
CompletableFuture.supplyAsync(() -> healthCheck());    // also uses the common pool`,
 opts:["The health check is slow because its own database call is slow too today","The JVM garbage collector paused all threads for a while when the job ran here","parallelStream creates a brand new thread for each element in the list","Blocking tasks fill the shared common pool, so others wait for a thread"],ans:3,
 exp:`Parallel streams and the default CompletableFuture executor share [[ForkJoinPool.commonPool()]]. Blocking calls hold its few threads. Use your own executor for I/O, and keep parallel streams to CPU-bound work.`},
{id:'java-d-05',title:`OutOfMemoryError with a nearly empty heap`,
 symptom:`java.lang.OutOfMemoryError: Cannot reserve 16777216 bytes of direct buffer memory (allocated: 67108864, limit: 67108864)
	at java.base/java.nio.Bits.reserveMemory(Bits.java:178)
heap usage at the time: 3% of -Xmx2g; started with -XX:MaxDirectMemorySize=64m`,
 file:`Uploader.java`,lang:`java`,code:`var buffers = new ArrayList<ByteBuffer>();
for (var chunk : chunks) buffers.add(ByteBuffer.allocateDirect(16 << 20));   // look here: retained, off-heap`,
 opts:["Direct buffers live off the heap and are limited by MaxDirectMemorySize","The heap is too small, so -Xmx must simply be increased to fix the problem","The garbage collector cannot run at all while direct buffers still exist","ByteBuffer.allocateDirect is not supported on any 64-bit JVM in practice"],ans:0,
 exp:`Direct buffers are allocated outside the Java heap and have their own limit. After 4 buffers of 16 MB the 64 MB limit was reached while the heap was almost empty. Reuse or pool buffers, release them promptly, and size the limit deliberately.`},
{id:'java-d-06',title:`Reflection fails after the upgrade to 17`,
 symptom:`java.lang.reflect.InaccessibleObjectException: Unable to make field private final byte[] java.lang.String.value accessible: module java.base does not "opens java.lang" to unnamed module @2b2fa4f7
	at java.base/java.lang.reflect.AccessibleObject.checkCanSetAccessible(AccessibleObject.java:354)
worked on Java 11 with a warning "Illegal reflective access"`,
 file:`Inspect.java`,lang:`java`,code:`Field f = String.class.getDeclaredField("value");
f.setAccessible(true);                    // look here: reaches into a JDK internal`,
 opts:["The class String was renamed in a recent JDK release, so the lookup fails now","Java 17 enforces strong encapsulation: JDK internals need --add-opens","The field is private, and setAccessible never works on private fields","The security manager blocks reflection on every standard library class"],ans:1,
 exp:`Java 16 made strong encapsulation the default and 17 removed [[--illegal-access]]. Use a supported API, or open the package explicitly with [[--add-opens java.base/java.lang=ALL-UNNAMED]] (the lab's run with that flag printed "accessible").`},
{id:'java-d-07',title:`NullPointerException from List.of`,
 symptom:`java.lang.NullPointerException
	at java.base/java.util.Objects.requireNonNull(Objects.java:208)
	at java.base/java.util.ImmutableCollections$ListN.<init>(ImmutableCollections.java:...)
	at Defaults.load(Defaults.java:6)
also: Map.of(...).get(null) throws NullPointerException`,
 file:`Defaults.java`,lang:`java`,code:`String region = System.getenv("REGION");              // may be null
var regions = List.of("EU", region);                   // look here
boolean known = Map.of("EU", 1).containsKey(region);   // also fails when region is null`,
 opts:["The environment variable does not exist on this machine, so it is empty","List.of requires at least three elements before it will accept one","The immutable factories reject null elements and null lookups","The JVM flag for null checks must be enabled for List.of to run"],ans:2,
 exp:`[[List.of]], [[Set.of]] and [[Map.of]] never accept null (and [[Map.of]] lookups with null throw). Filter or substitute the null first, or use a mutable collection or [[Arrays.asList]] if nulls are really required.`},
{id:'java-d-08',title:`toMap throws on duplicate and null`,
 symptom:`java.lang.IllegalStateException: Duplicate key a (attempted merging values apple and avocado)
	at java.base/java.util.stream.Collectors.duplicateKeyException(Collectors.java:135)
and, with a null value: java.lang.NullPointerException at java.util.HashMap.merge`,
 file:`Index.java`,lang:`java`,code:`Map<String, String> byInitial = words.stream()
        .collect(Collectors.toMap(w -> w.substring(0, 1), w -> w));   // look here`,
 opts:["The stream was run in parallel, which makes duplicate keys appear","The stream must be sorted before it can be collected into a map","HashMap does not allow strings as keys when they share a prefix","toMap has no merge function, and it rejects null values"],ans:3,
 exp:`Without a merge function, [[toMap]] fails on a repeated key; it also uses [[HashMap.merge]], which rejects null values. Pass a merge function, [[(a, b) -> a]] or similar, or use [[groupingBy]].`},
{id:'java-d-09',title:`Dates wrong under load`,
 symptom:`160,000 parses of one shared SimpleDateFormat across 8 threads: 29227 exceptions, 60644 wrong dates
exceptions: several kinds, thrown from inside the formatter
single-threaded tests pass`,
 file:`Dates.java`,lang:`java`,code:`private static final SimpleDateFormat FMT = new SimpleDateFormat("yyyy-MM-dd");    // look here
static Date parse(String s) throws ParseException { return FMT.parse(s); }         // called from 8 threads`,
 opts:["SimpleDateFormat is not thread-safe: it keeps parse state in the object","The JVM's default time zone differs between the eight worker threads","The date strings use the wrong pattern letters for the year in the format","The parse method must be declared synchronized static final instead"],ans:0,
 exp:`[[SimpleDateFormat]] stores intermediate state (a shared [[Calendar]]) in the object, so concurrent parses corrupt each other. Use the immutable, thread-safe [[DateTimeFormatter]]; the lab's same workload produced 0 wrong dates.`},
{id:'java-d-10',title:`Metaspace keeps growing`,
 symptom:`java.lang.OutOfMemoryError: Metaspace
after 3947 classloaders each holding a generated class (lab, -XX:MaxMetaspaceSize=24m)
heap usage normal; the problem appeared after a plugin reload feature shipped`,
 file:`PluginHost.java`,lang:`java`,code:`private final List<Object> loaded = new ArrayList<>();
void reload() {
    var loader = new URLClassLoader(urls);
    loaded.add(loader.loadClass("Plugin").getDeclaredConstructor().newInstance());   // look here: old loaders stay reachable
}`,
 opts:["Metaspace is limited to 24 MB on every JVM and can never be raised","Each reload leaks a classloader and all its classes in Metaspace","The plugin classes are too large to fit in any single class loader at all","The garbage collector does not support collecting class metadata at all"],ans:1,
 exp:`A class and its loader are collected together, so a retained loader keeps all its classes in Metaspace. Drop references to the old loader (and anything it created) on reload, and monitor Metaspace; Metaspace replaced PermGen in Java 8 and grows in native memory.`}
];
