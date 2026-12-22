/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'bridge-loading',short:'Native & Loading',title:`Bridging JVM and C/C++: native methods, headers, and library loading`,
 body:[
  `JNI connects Java bytecode to compiled C or C++ functions in two steps: declare a method with the [[native]] keyword in Java, and provide a matching C symbol inside a shared library ([[.so]] on Linux, [[.dylib]] on macOS, [[.dll]] on Windows). Running [[javac -h include FastCodec.java]] (which replaced the removed [[javah]] tool in Java 10) emits a C header with the exact mangled symbol name, such as [[Java_com_acme_FastCodec_hashChunk]], and the exact JNI parameter signature taking [[JNIEnv*]] and [[jobject]] (or [[jclass]] for static methods). For large bindings or obfuscated Java names, native code can instead bind function pointers explicitly via [[RegisterNatives]] inside [[JNI_OnLoad]], skipping symbol-name lookup.`,
  `To load the library at runtime, [[System.loadLibrary("fastcodec")]] maps the short name to the platform convention ([[libfastcodec.so]] or [[libfastcodec.dylib]]) and searches [[java.library.path]] (plus OS loader paths like [[LD_LIBRARY_PATH]] or [[DYLD_LIBRARY_PATH]]). By contrast, [[System.load("/abs/path/libfastcodec.so")]] loads an exact file path directly, which is what self-extracting JARs use. One subtle JVM rule: a single native library file can only be loaded by one [[ClassLoader]] at a time; reloading it in a second classloader (for example during hot-redeploy in an app server) throws [[UnsatisfiedLinkError: Native Library ... already loaded in another classloader]].`],
 analogy:`Like a customs checkpoint with a manifest: javac -h prints the exact cargo form both sides must match, while System.loadLibrary checks the standard docks and System.load points straight to a specific warehouse door.`,
 codes:[
  {file:'Instead of: guessing C signatures and relying on cwd',lang:'java',code:`// Fragile: hand-typed C symbol name and relative path
static { System.load("./libfastcodec.so"); }
public native int hashChunk(byte[] data);
// In C: int hashChunk(char* data) { ... }  // UnsatisfiedLinkError or crash`},
  {file:'Try: javac -h generated header and System.loadLibrary',lang:'java',code:`package com.acme.codec;
public final class FastCodec {
    static { System.loadLibrary("fastcodec"); } // searches java.library.path
    public native int hashChunk(byte[] data);
}
// javac -h native/include FastCodec.java -> Java_com_acme_codec_FastCodec_hashChunk`}],
 say:`I generate JNI headers with javac -h (or bind via RegisterNatives in JNI_OnLoad), use System.loadLibrary for standard paths or System.load for extracted JAR binaries, and keep native loaders in a shared parent ClassLoader.`},

{id:'env-javavm',short:'JNIEnv & JavaVM',title:`JNIEnv per-thread pointer vs process-wide JavaVM`,
 body:[
  `Every JNI function receives a [[JNIEnv*]] as its first argument. That pointer is strictly thread-local: it points to a function table and thread-specific JVM bookkeeping (pending exception slot, local reference frame, safepoint state). Caching a [[JNIEnv*]] in a C global variable and using it from another Java thread or a C++ [[std::thread]] causes silent memory corruption or an immediate [[SIGSEGV]]. Even guarding a cached [[JNIEnv*]] with a mutex is completely invalid because the pointer belongs to one specific OS thread's JVM attachment.`,
  `The handle that IS safe to cache globally is [[JavaVM*]], which represents the whole JVM process. Capture [[JavaVM*]] once inside [[JNI_OnLoad(JavaVM *vm, void *reserved)]] (or via [[(*env)->GetJavaVM(env, &vm)]]). Whenever a native C++ worker thread needs to call back into Java, it calls [[(*vm)->AttachCurrentThread(vm, (void**)&env, NULL)]] (or [[AttachCurrentThreadAsDaemon]] so it does not block JVM shutdown), uses the returned thread-local [[JNIEnv*]], and calls [[DetachCurrentThread]] before the thread exits. Attach long-lived worker threads once at startup rather than per callback, because attaching allocates a Java [[Thread]] object each time.`],
 analogy:`JavaVM is the building's main switchboard (one shared number), while JNIEnv is your personal desk handset—handing your live handset across to someone in another room breaks the line.`,
 codes:[
  {file:'Instead of: caching JNIEnv* across threads',lang:'java',code:`static JNIEnv *g_env = NULL; // BUG: thread-local pointer saved globally
JNIEXPORT void JNICALL Java_com_acme_Bridge_init(JNIEnv *env, jobject self) {
    g_env = env;             // crashes when a C++ std::thread uses g_env
}`},
  {file:'Try: caching JavaVM* and attaching native worker threads',lang:'java',code:`static JavaVM *g_vm = NULL;
JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
    g_vm = vm; return JNI_VERSION_21;
}
void on_native_worker_start() {
    JNIEnv *env = NULL;
    (*g_vm)->AttachCurrentThreadAsDaemon(g_vm, (void **)&env, NULL);
    /* safe to use env on this thread; call DetachCurrentThread before exit */
}`}],
 say:`JNIEnv* is strictly thread-local and must never be cached across threads; I cache JavaVM* in JNI_OnLoad and attach native worker threads once via AttachCurrentThread, detaching cleanly on exit.`},

{id:'references',short:'Local & Global Refs',title:`Local, global, and weak global references (and table overflow)`,
 body:[
  `The JVM garbage collector moves objects in memory, so JNI never hands C code raw heap pointers; it hands out opaque handles ([[jobject]], [[jstring]], [[jbyteArray]]). By default, every handle returned by a JNI call is a [[local reference]] tied to the current native method invocation and freed automatically when that call returns. The JNI spec only guarantees capacity for 16 local references per frame unless you request more: creating thousands of strings or objects inside a C loop without releasing them leaks entries into the thread's local reference table until [[-Xcheck:jni]] warns or the JVM aborts with local reference table overflow.`,
  `In loops, either call [[DeleteLocalRef(env, obj)]] each iteration or wrap batches in [[PushLocalFrame(env, 32)]] / [[PopLocalFrame(env, result)]]. To keep a Java object (such as a callback listener or cached [[jclass]]) alive across JNI calls or threads, promote it with [[NewGlobalRef]] and always pair it with [[DeleteGlobalRef]] on teardown so it does not pin the Java heap forever. For caches that should not prevent GC, use [[NewWeakGlobalRef]]—but never pass a weak ref directly to JNI calls without first promoting it via [[NewLocalRef]] and checking for [[NULL]], because GC can collect the target right after [[IsSameObject(env, weak, NULL)]] returns false.`],
 analogy:`A local reference is a day-pass visitor badge that expires when you leave the meeting room; a global reference is a permanent keycard that you must remember to revoke when the contractor leaves.`,
 codes:[
  {file:'Instead of: accumulating local refs in a loop or caching a local jobject',lang:'java',code:`static jobject g_listener = NULL;
JNIEXPORT void JNICALL Java_com_acme_Batch_ingest(JNIEnv *env, jobject self, jobject cb, jint n) {
    g_listener = cb; // BUG: dangling local ref after this call returns
    for (int i = 0; i < n; i++) {
        jstring s = (*env)->NewStringUTF(env, "item"); // BUG: leaks n local refs
        (*env)->CallVoidMethod(env, cb, onItemId, s);
    }
}`},
  {file:'Try: NewGlobalRef for retained handles and PushLocalFrame in loops',lang:'java',code:`static jobject g_listener = NULL;
JNIEXPORT void JNICALL Java_com_acme_Batch_ingest(JNIEnv *env, jobject self, jobject cb, jint n) {
    g_listener = (*env)->NewGlobalRef(env, cb); // freed later via DeleteGlobalRef
    for (int i = 0; i < n; i++) {
        if ((*env)->PushLocalFrame(env, 16) != 0) return;
        jstring s = (*env)->NewStringUTF(env, "item");
        (*env)->CallVoidMethod(env, g_listener, onItemId, s);
        (*env)->PopLocalFrame(env, NULL); // frees s immediately
    }
}`}],
 say:`Local references expire on return and overflow if created in loops without DeleteLocalRef or PushLocalFrame; retained handles need NewGlobalRef paired with DeleteGlobalRef, and weak global refs must be promoted to local refs before use.`},

{id:'arrays-strings',short:'Pinning & Zero-Copy',title:`Arrays, strings, critical pinning, and Direct ByteBuffer zero-copy`,
 body:[
  `Moving bulk bytes across JNI forces a trade-off between copying overhead and GC pauses. [[GetByteArrayRegion]] / [[SetByteArrayRegion]] copy a bounded slice into a caller-supplied C buffer—predictable, safe, and ideal for small payloads. [[GetByteArrayElements]] may either pin the Java array in place or copy it (reported via [[isCopy]]); you must always pair it with [[ReleaseByteArrayElements]] using mode [[0]] (copy back and free), [[JNI_COMMIT]] (copy back without freeing), or [[JNI_ABORT]] (discard changes and free, saving a copy-back on read-only buffers). [[GetPrimitiveArrayCritical]] strongly hints to HotSpot to pin without copying, but it enters a GC critical region that can stall every thread waiting on a safepoint—never block on I/O, allocate memory, or invoke other JNI functions inside a critical region.`,
  `For large or high-throughput payloads (video frames, packets, tensors), skip Java arrays entirely and pass a [[ByteBuffer.allocateDirect(size)]]. Direct buffers live in off-heap memory at a stable native address that GC never relocates, so C/C++ reads [[GetDirectBufferAddress(env, buf)]] with zero copies and zero GC blocking (always validate [[ptr != NULL]] and [[GetDirectBufferCapacity]]). For strings, remember that [[GetStringUTFChars]] returns JNI's [[Modified UTF-8]] (null bytes encoded as [[0xC0 0x80]] and 4-byte emoji split into surrogate pairs), whereas [[GetStringChars]] exposes UTF-16 [[jchar]] units; always release both with their matching [[ReleaseString*]] call.`],
 analogy:`GetByteArrayRegion photocopies a page; GetPrimitiveArrayCritical freezes the whole library while you read the original; Direct ByteBuffer puts the file in a shared locker outside the library so both sides read it at once.`,
 codes:[
  {file:'Instead of: blocking or allocating inside GetPrimitiveArrayCritical',lang:'java',code:`jbyte *p = (*env)->GetPrimitiveArrayCritical(env, arr, NULL);
write(socket_fd, p, len);          // BUG: blocks I/O while GC safepoints stall!
(*env)->NewStringUTF(env, "done"); // BUG: illegal JNI call inside critical section
(*env)->ReleasePrimitiveArrayCritical(env, arr, p, JNI_ABORT);`},
  {file:'Try: zero-copy Direct ByteBuffer with bounds check',lang:'java',code:`uint8_t *ptr = (uint8_t *)(*env)->GetDirectBufferAddress(env, directBuf);
jlong cap = (*env)->GetDirectBufferCapacity(env, directBuf);
if (ptr == NULL || len < 0 || len > cap) {
    (*env)->ThrowNew(env, iaeClass, "Invalid direct buffer or length");
    return -1;
}
return (jint)fastcodec_process(ptr, (size_t)len); // zero-copy, GC runs freely`}],
 say:`I use GetByteArrayRegion for small copies, keep GetPrimitiveArrayCritical tiny and strictly non-blocking, and use pooled Direct ByteBuffers with GetDirectBufferAddress for large zero-copy native payloads.`},

{id:'exceptions',short:'Boundary Exceptions',title:`Exception handling across the JNI boundary`,
 body:[
  `JNI exception handling is completely different from both Java and C++. When a JNI call such as [[CallObjectMethod]] or [[NewObject]] triggers a Java exception, control does NOT unwind the C stack; the function returns a sentinel (usually [[NULL]] or [[0]]) and sets a pending exception flag on the thread's [[JNIEnv]]. Calling almost any subsequent JNI function while an exception is pending is undefined behavior—it corrupts HotSpot state and triggers a fatal abort under [[-Xcheck:jni]]. Always call [[(*env)->ExceptionCheck(env)]] (faster than [[ExceptionOccurred]] because it creates no local ref), free any native C/C++ allocations or pinned arrays, and either return to Java immediately so the JVM throws it, or call [[ExceptionClear(env)]] to handle it natively.`,
  `The opposite direction is even more lethal: if C++ code throws [[std::runtime_error]] or [[std::bad_alloc]] and the exception unwinds out of an [[extern "C"]] JNI function into HotSpot stack frames, the C++ runtime calls [[std::terminate]] and kills the entire JVM process instantly. Every C++ JNI entry point must act as a firewall with [[try { ... } catch (const std::exception &e) { ... } catch (...) { ... }]], translating C++ failures into Java exceptions via [[(*env)->ThrowNew(env, exClass, e.what())]] and immediately returning a dummy value.`],
 analogy:`A Java exception across JNI is a fire alarm light on the dashboard rather than an ejector seat: you must notice the light, shut off your machinery safely, and exit before touching another control.`,
 codes:[
  {file:'Instead of: ignoring pending exceptions and letting C++ throw out',lang:'java',code:`JNIEXPORT jint JNICALL Java_com_acme_Engine_eval(JNIEnv *env, jobject self, jobject cb) {
    (*env)->CallVoidMethod(env, cb, validateId);     // may throw in Java!
    jclass c = (*env)->GetObjectClass(env, cb);      // BUG: illegal with pending exception
    return engine->computeOrThrow();                 // BUG: C++ exception aborts JVM
}`},
  {file:'Try: ExceptionCheck after callbacks and C++ try/catch firewall',lang:'java',code:`extern "C" JNIEXPORT jint JNICALL Java_com_acme_Engine_eval(JNIEnv *env, jobject self, jobject cb) {
    env->CallVoidMethod(cb, validateId);
    if (env->ExceptionCheck()) return 0; // clean up and return so JVM throws it
    try {
        return engine->computeOrThrow();
    } catch (const std::exception &e) {
        jclass ex = env->FindClass("java/lang/IllegalStateException");
        if (ex) env->ThrowNew(ex, e.what());
        return 0;
    } catch (...) {
        jclass ex = env->FindClass("java/lang/RuntimeException");
        if (ex) env->ThrowNew(ex, "Unknown native C++ exception");
        return 0;
    }
}`}],
 say:`I check ExceptionCheck() after every JNI call that can throw before calling any other JNI API, and I wrap every C++ entry point in try/catch(...) converting failures into ThrowNew so C++ unwinding never reaches the JVM.`},

{id:'swig-basics',short:'SWIG & Typemaps',title:`SWIG interface files (.i), typemaps, and wrapping C++`,
 body:[
  `Hand-writing JNI glue for dozens of C++ classes, templates, and overloaded methods is tedious and error-prone. [[SWIG]] (Simplified Wrapper and Interface Generator) reads an interface file ([[.i]]) and generates both the C++ JNI bridge ([[*_wrap.cxx]]) and idiomatic Java proxy classes. A SWIG [[.i]] file has two distinct sections: verbatim C++ code inside [[%{ ... %}]] (copied straight into [[*_wrap.cxx]] so the C++ compiler sees the real headers), and SWIG directives like [[%include "CodecEngine.hpp"]], [[%include "std_vector.i"]], and [[%template(ByteVec) std::vector<uint8_t>]] that tell SWIG which declarations to parse and expose to Java.`,
  `When default SWIG bindings do not fit—such as passing a [[Direct ByteBuffer]] into a C++ [[const uint8_t* data, size_t len]] pair, or mapping [[std::string_view]]—you write [[%typemap]] rules. Java typemaps control each layer of the bridge: [[jni]] (C JNI type like [[jobject]]), [[jtype]] (intermediate Java JNI type), [[jstype]] (public Java API type like [[java.nio.ByteBuffer]]), [[in]]/[[out]] (C++ marshaling code), and [[javain]]/[[javaout]]. Always pair SWIG C++ bindings with a global [[%exception]] directive that wraps [[$action]] in a C++ [[try/catch]] calling [[SWIG_JavaThrowException]], otherwise any C++ exception crashes the JVM.`],
 analogy:`SWIG is a bilingual court stenographer: %{ ... %} hands the stenographer the legal reference books, %include tells them which chapters to translate, and %typemap defines custom idioms for tricky phrases.`,
 codes:[
  {file:'Instead of: exposing raw C++ headers without %exception or typemaps',lang:'java',code:`%module fastcodec
%include "CodecEngine.hpp"
// BUG 1: missing %{ #include "CodecEngine.hpp" %} -> wrapper fails to compile
// BUG 2: no %exception -> C++ std::runtime_error terminates the JVM
// BUG 3: raw uint8_t* maps to unusable SWIGTYPE_p_unsigned_char pointer wrapper`},
  {file:'Try: complete SWIG .i with verbatim header, %exception, and DirectBuffer typemap',lang:'java',code:`%module fastcodec
%{ #include "CodecEngine.hpp" %}
%include "std_string.i"
%include "exception.i"
%exception {
    try { $action }
    catch (const std::invalid_argument &e) { SWIG_JavaThrowException(jenv, SWIG_JavaIllegalArgumentException, e.what()); return $null; }
    catch (const std::exception &e) { SWIG_JavaThrowException(jenv, SWIG_JavaRuntimeException, e.what()); return $null; }
}
%typemap(jni)    (const uint8_t *buf, size_t len) "jobject"
%typemap(jtype)  (const uint8_t *buf, size_t len) "java.nio.ByteBuffer"
%typemap(jstype) (const uint8_t *buf, size_t len) "java.nio.ByteBuffer"
%typemap(in)     (const uint8_t *buf, size_t len) {
    $1 = (uint8_t *)jenv->GetDirectBufferAddress($input);
    $2 = (size_t)jenv->GetDirectBufferCapacity($input);
}
%include "CodecEngine.hpp"`}],
 say:`In SWIG .i files I keep compilation headers in %{ ... %} and parsing in %include, wrap $action with %exception so C++ errors become Java exceptions, and write multi-arg typemaps for zero-copy Direct ByteBuffers.`},

{id:'swig-ownership',short:'Ownership & Directors',title:`SWIG directors, C++ object ownership, and deterministic cleanup`,
 body:[
  `Every SWIG-generated Java proxy stores two fields: [[private transient long swigCPtr]] (the raw C++ pointer address) and [[protected transient boolean swigCMemOwn]] (whether Java owns that C++ object and should [[delete]] it). By default, SWIG's generated [[delete()]] method frees the C++ object and zeroes [[swigCPtr]], while older SWIG versions relied on deprecated [[finalize()]]. Waiting for GC to reclaim a 32-byte Java proxy wrapping a 64 MB C++ decoder causes container OOM-kills because GC only sees Java heap pressure. Modern SWIG bindings customize [[javainterfaces]] and [[javacode]] to implement [[AutoCloseable]] (delegating [[close()]] to [[delete()]]) and optionally register a [[java.lang.ref.Cleaner]] as a safety net. When Java passes an object into a C++ container that takes ownership, apply a [[DISOWN]] typemap (calling [[swigRelease()]] to set [[swigCMemOwn = false]])—otherwise both Java and C++ call [[delete]] on the same pointer, triggering a fatal double-free.`,
  `SWIG [[directors]] ([[%module(directors="1")]] + [[%feature("director") ProgressListener;]]) enable cross-language polymorphism: a Java subclass overrides a C++ [[virtual]] method, and C++ code calling that virtual method invokes the Java override via JNI. Directors are powerful, but carry sharp edges: every virtual call crosses JNI, C++ threads invoking a director attach/detach dynamically (watch thread-attachment churn), and keeping a C++ pointer inside Java while C++ holds a global ref to the Java director creates a cross-heap reference cycle that neither GC nor C++ RAII can collect unless you explicitly disconnect it via [[swigReleaseOwnership()]] or [[close()]].`],
 analogy:`swigCMemOwn is the title deed to a car: if you hand the car to a C++ garage that plans to scrap it later, you must transfer the title deed (DISOWN), or both parties will try to crush the same vehicle.`,
 codes:[
  {file:'Instead of: relying on finalize() and ignoring ownership transfer',lang:'java',code:`Decoder dec = new Decoder(64 * 1024 * 1024); // 64 MB off-heap
pipeline.adoptDecoder(dec);                  // C++ stores raw pointer & owns it
// BUG 1: dec.swigCMemOwn is still true -> double-free when GC collects dec!
// BUG 2: no AutoCloseable -> 64 MB lingers off-heap until GC runs`},
  {file:'Try: AutoCloseable SWIG proxy and DISOWN typemap on ownership transfer',lang:'java',code:`// In SWIG .i:
%typemap(javainterfaces) Decoder "AutoCloseable"
%typemap(javacode) Decoder %{ public void close() { delete(); } %}
%apply SWIGTYPE *DISOWN { Decoder *owned }; // sets swigCMemOwn = false at call
// In Java:
try (Decoder dec = new Decoder(64 * 1024 * 1024)) {
    dec.decode(frameBuf);
} // deterministic C++ delete on scope exit`}],
 say:`I make SWIG proxies implement AutoCloseable for deterministic off-heap cleanup, use DISOWN typemaps whenever C++ takes pointer ownership to prevent double-frees, and carefully manage director reference cycles and thread attachment.`},

{id:'crashes-signals',short:'Crashes & Signals',title:`Native crashes, hs_err_pid forensics, and signal chaining`,
 body:[
  `A null dereference, buffer overflow, or use-after-free in native code sends a synchronous OS signal ([[SIGSEGV]], [[SIGBUS]], [[SIGABRT]], or [[SIGILL]]) that bypasses Java [[try/catch]] blocks and kills the entire JVM immediately. When HotSpot catches a fatal signal, it writes [[hs_err_pid<pid>.log]] (configurable via [[-XX:ErrorFile=/var/log/hs_err_%p.log]]). Reading that file top-to-bottom reveals the root cause fast: first inspect the header signal and faulting address ([[SIGSEGV (0xb), si_addr=0x0000000000000010]] screams NULL-struct dereference), next check [[Problematic frame: C [libfastcodec.so+0x14a8c]]] ([[C]] means native C/C++, [[V]] means HotSpot VM, [[J]] means JIT-compiled Java), then correlate the [[Native frames]] and [[Java frames]] stacks using [[addr2line -e libfastcodec.so -fCi 0x14a8c]] with debug symbols.`,
  `Two essential JVM safeguards prevent whole classes of native crashes. First, run tests and CI with [[-Xcheck:jni]]: it wraps every JNI function to validate thread ownership of [[JNIEnv*]], pending exceptions, local reference capacity, and array release mismatches immediately. Second, know about [[signal chaining]]: HotSpot relies on [[SIGSEGV]] internally for implicit null checks and safepoint polling. If a third-party native library installs its own [[SIGSEGV]] handler via [[sigaction()]], it overwrites HotSpot's handler and causes random crashes inside normal Java code. Preloading [[libjsig.so]] ([[LD_PRELOAD=$JAVA_HOME/lib/libjsig.so]]) intercepts native [[sigaction]] calls and chains them safely behind HotSpot.`],
 analogy:`hs_err_pid is the aircraft black box: Problematic frame tells you which wing failed, si_addr tells you whether it hit zero (null pointer), and libjsig is the shared intercom so native code does not unplug the pilot's radio.`,
 codes:[
  {file:'Instead of: running native CI blind without -Xcheck:jni or signal chaining',lang:'sh',code:`# Crashes intermittently in production with no symbols and overwrites HotSpot SIGSEGV
java -Djava.library.path=./native -jar ingest-service.jar`},
  {file:'Try: -Xcheck:jni in CI, preserved error log path, and libjsig chaining',lang:'sh',code:`# CI & staging validation + signal chaining for third-party native libraries
LD_PRELOAD="$JAVA_HOME/lib/libjsig.so" \\
java -Xcheck:jni -XX:ErrorFile=/var/log/jvm/hs_err_%p.log \\
     -Djava.library.path=./native -jar ingest-service.jar
# Resolve native offset from hs_err_pid:
addr2line -e ./native/libfastcodec.so -fCi 0x14a8c`}],
 say:`Native faults bypass Java catch blocks and emit hs_err_pid logs; I inspect Problematic frame and si_addr with addr2line, enforce -Xcheck:jni in CI, and preload libjsig when native libraries register signal handlers.`},

{id:'offheap-leaks',short:'Off-Heap Leaks',title:`Off-heap memory leaks: NMT, jemalloc, AddressSanitizer, and Valgrind`,
 body:[
  `The classic native memory incident looks eerie on dashboards: container RSS climbs steadily until the Linux OOM-killer sends [[SIGKILL]] (exit code 137), while Java heap usage in GC logs and [[jmap]] heap dumps stays flat at 25%. That happens because off-heap memory—JVM internals, [[Direct ByteBuffer]] allocations, and C/C++ [[malloc]]/[[new]]—lives outside the Java heap. Your first triage tool is JVM Native Memory Tracking: start with [[-XX:NativeMemoryTracking=summary]] (or [[detail]]), take a baseline with [[jcmd <pid> VM.native_memory baseline]], wait for RSS to grow, and run [[jcmd <pid> VM.native_memory summary.diff]].`,
  `NMT reveals whether the growth sits in JVM-tracked pools ([[Metaspace]], [[Thread]], [[Code]], [[Internal]]/[[Other]] Direct buffers). If RSS climbs by 1 GB while NMT's total diff stays near zero, the leak is inside raw C/C++ [[malloc]]/[[new]] in your shared library, invisible to NMT. To pinpoint the exact C++ call stack, swap in [[jemalloc]] with heap profiling ([[MALLOC_CONF=prof:true]]) to dump flamegraphs with [[jeprof]], or run staging tests compiled with [[AddressSanitizer]] ([[-fsanitize=address]]) preloading [[libasan.so]] with [[ASAN_OPTIONS=handle_segv=0:detect_leaks=1]] (disabling ASan's SIGSEGV handler is mandatory so HotSpot's implicit null checks keep working). For deep uninitialized-read or leak debugging without recompiling the JVM, [[Valgrind]] works with [[--trace-children=yes --smc-check=all]], though at 10-30x slowdown.`],
 analogy:`jmap checks the cargo inside the ship's hold; NMT checks the ship's fuel tanks and ballast; jemalloc and ASan find the stowaways hiding inside the native engine room.`,
 codes:[
  {file:'Instead of: taking repeated Java heap dumps when RSS grows',lang:'sh',code:`# Java heap is 240 MB while container RSS is 3.8 GB: jmap won't see C++ mallocs!
jmap -dump:live,format=b,file=heap.hprof 4821`},
  {file:'Try: NMT diff first, then ASan (handle_segv=0) or jemalloc profiling',lang:'sh',code:`# 1. Separate JVM off-heap from raw C/C++ mallocs with NMT
jcmd 4821 VM.native_memory baseline
sleep 600
jcmd 4821 VM.native_memory summary.diff

# 2. Catch native C/C++ leaks & buffer overflows under JVM with ASan
LD_PRELOAD=$(gcc -print-file-name=libasan.so) \\
ASAN_OPTIONS="handle_segv=0:allow_user_segv_handler=1:detect_leaks=1" \\
java -Djava.library.path=./native-asan -jar ingest-service.jar`}],
 say:`When RSS grows while Java heap is flat, I diff JVM Native Memory Tracking first; if NMT is also flat, the leak is in native C/C++ mallocs, which I isolate with jemalloc heap profiling or AddressSanitizer with handle_segv=0.`},

{id:'packaging-abi',short:'Packaging & ABI',title:`Cross-platform packaging (.so/.dylib/.dll), ABI compatibility, and symbols`,
 body:[
  `Shipping native libraries inside a Java ecosystem means supporting heterogeneous environments: Linux [[x86_64]] and [[aarch64]] (and both [[glibc]] and Alpine's [[musl]]!), macOS [[arm64]] (Apple Silicon) and [[x86_64]], and Windows [[x64]]. A common production pattern embeds platform binaries inside the JAR under [[META-INF/native/<os>-<arch>/]], detects [[os.name]] and [[os.arch]] (plus libc flavor if needed), extracts the matching binary to a content-hashed path (avoiding [[/tmp]] mounts with [[noexec]]!), and calls [[System.load(extractedPath)]]. Always set executable permissions cleanly and avoid leaving stale colliding filenames in shared temp folders.`,
  `Even on the same OS and CPU architecture, [[ABI compatibility]] trips teams up. Compiling a Linux [[.so]] on a bleeding-edge distro (e.g. Ubuntu 24.04 with glibc 2.39) binds symbols like [[memcpy@GLIBC_2.38]], which fail to load on RHEL 8 or Debian 11; always build release Linux binaries inside an older glibc baseline (such as a [[manylinux]] container) and statically link or ship compatible C++ runtimes carefully. On macOS, use [[@loader_path]] for sibling dylibs ([[$ORIGIN]] on Linux via [[-Wl,-rpath,'$ORIGIN']]). Finally, compile native libraries with [[-fvisibility=hidden]] so only [[JNIEXPORT]] functions are exported—otherwise internal symbols (like an embedded [[zlib]] or [[protobuf]]) collide with another native library loaded in the same JVM process.`],
 analogy:`Packaging native libraries is like shipping power adapters with an international appliance: the plug shape (OS/arch), voltage standard (glibc/musl ABI), and insulated casing (-fvisibility=hidden) all have to match the destination.`,
 codes:[
  {file:'Instead of: exporting every C++ symbol and building on the latest host OS',lang:'sh',code:`# Built on developer's Ubuntu 24.04 with default global visibility:
g++ -shared -fPIC codec.cpp jni_wrap.cpp -o libfastcodec.so
# Fails on RHEL 8 (GLIBC_2.38 not found) and clashes with other libs' zlib symbols`},
  {file:'Try: old glibc baseline, hidden visibility, and $ORIGIN rpath',lang:'sh',code:`# Built inside manylinux_2_28 container with hidden non-JNI symbols
g++ -O2 -shared -fPIC -fvisibility=hidden -fvisibility-inlines-hidden \\
    -Wl,-rpath,'$ORIGIN' -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux" \\
    codec.cpp jni_wrap.cpp -o META-INF/native/linux-x86_64/libfastcodec.so`}],
 say:`I build native libraries per OS, arch, and oldest target glibc (or musl), compile with -fvisibility=hidden so only JNIEXPORT symbols are visible, use $ORIGIN/@loader_path for sibling deps, and extract versioned binaries to an executable path.`},

{id:'jna-vs-jni',short:'JNA vs JNI',title:`JNA vs JNI: zero C glue against per-call overhead`,
 body:[
  `[[JNA]] (Java Native Access) lets you call shared C libraries purely from Java without writing a single line of C glue or running [[javac -h]]. You declare a Java interface extending [[com.sun.jna.Library]] with method signatures matching the C functions, call [[Native.load("fastcodec", FastCodecLib.class)]], and JNA uses [[libffi]] at runtime to marshal Java primitives, [[Structure]] subclasses, and pointers onto the native C stack. That makes JNA dramatically faster to develop and ship when calling OS APIs (like [[libc]], Windows Win32, or macOS CoreFoundation) or small C libraries infrequently.`,
  `The cost is per-call overhead and C ABI limits. Standard JNA interface mapping uses Java dynamic proxies and [[libffi]] argument marshaling on every invocation, making it significantly slower than JNI on tight loops (JNA's [[Direct Mapping]]—binding [[native]] methods via [[Native.register]]—cuts much of that overhead, though struct marshaling still adds cost). More importantly, JNA only speaks the flat C ABI: it cannot directly call C++ classes, templates, or mangled overloads without an [[extern "C"]] wrapper, subtle C struct alignment differences across platforms still cause silent memory corruption, and native faults still crash the JVM with [[SIGSEGV]].`],
 analogy:`JNA is a live interpreter translating each sentence on the fly (zero prep time, slower per sentence); JNI is a pre-translated script (more upfront work, faster on stage).`,
 codes:[
  {file:'Instead of: calling JNA interface proxy with heap Structure inside a 1M/sec hot loop',lang:'java',code:`public interface CodecLib extends Library {
    CodecLib INSTANCE = Native.load("fastcodec", CodecLib.class);
    int crc32_byte(byte b); // called 1,000,000x/sec -> libffi + proxy overhead dominates
}`},
  {file:'Try: JNA Direct Mapping for infrequent/batched C calls (or Panama FFM on Java 22+)',lang:'java',code:`public final class FastCodecJna {
    static { Native.register("fastcodec"); } // JNA Direct Mapping: faster than proxy
    public static native int compress_batch(ByteBuffer in, int inLen, ByteBuffer out, int outCap);
}
// Batching 64 KB per call amortizes boundary crossing; for Java 22+, prefer Panama FFM`}],
 say:`JNA eliminates C glue via libffi and shines for infrequent C/OS calls, especially with Direct Mapping, but it cannot bind C++ directly and incurs higher marshaling overhead than JNI or Panama FFM on hot paths.`},

{id:'panama-ffm',short:'Panama FFM (22+)',title:`Project Panama Foreign Function & Memory (FFM) API in Java 22+`,
 body:[
  `Finalized in Java 22 via [[JEP 454]], the [[Foreign Function & Memory (FFM) API]] ([[java.lang.foreign]]) is the modern successor to both JNI and JNA for C libraries. It solves JNI's two biggest pain points: unsafe off-heap memory and brittle C glue. [[MemorySegment]] models native (or heap) memory with built-in spatial bounds checks and temporal lifetime checks managed by an [[Arena]]. A confined arena ([[try (Arena arena = Arena.ofConfined())]]) restricts access to the creating thread and frees native memory deterministically when the try block closes—attempting to read after close throws [[IllegalStateException]] instead of causing a silent C use-after-free crash. [[Arena.ofShared()]] supports multi-threaded deterministic close, and [[Arena.ofAuto()]] delegates deallocation to GC.`,
  `To call native C functions without writing C code, [[Linker.nativeLinker().downcallHandle(symbol, FunctionDescriptor.of(...))]] produces a JIT-inlinable [[MethodHandle]] that approaches JNI performance (and even skips thread-state transitions for tiny leaf calls using [[Linker.Option.critical(false)]]). Callbacks from C into Java use [[upcallStub]] instead of manual [[JavaVM]]/[[JNIEnv]] plumbing, and the [[jextract]] tool generates Java bindings straight from C [[.h]] headers. Restricted native operations require explicit opt-in via [[--enable-native-access=ALL-UNNAMED]] (or a named module). FFM replaces JNI/JNA for almost all new Java 22+ C bindings, though JNI and SWIG remain relevant for pre-Java 22 runtimes and large C++ object hierarchies without a C facade.`],
 analogy:`JNI hands you raw scissors and asks you to run carefully; Panama FFM gives you safety-sheathed shears (MemorySegment + Arena) that automatically lock shut when you leave the room.`,
 codes:[
  {file:'Instead of: writing C JNI glue + manual malloc/free for a C library on Java 22+',lang:'java',code:`// Old JNI approach requires: FastCodec.java + javac -h + fastcodec_jni.c
// + platform C compiler + manual GetDirectBufferAddress + manual free()`},
  {file:'Try: pure-Java Panama FFM with confined Arena and Linker downcallHandle',lang:'java',code:`Linker linker = Linker.nativeLinker();
SymbolLookup lib = SymbolLookup.libraryLookup("libfastcodec.so", Arena.global());
MethodHandle crc32 = linker.downcallHandle(
    lib.find("fastcodec_crc32").orElseThrow(),
    FunctionDescriptor.of(ValueLayout.JAVA_INT, ValueLayout.ADDRESS, ValueLayout.JAVA_LONG));
try (Arena arena = Arena.ofConfined()) {
    MemorySegment seg = arena.allocateFrom(ValueLayout.JAVA_BYTE, payload);
    int sum = (int) crc32.invokeExact(seg, seg.byteSize()); // bounds-checked, auto-freed
}`}],
 say:`On Java 22+, I default to Project Panama FFM: Arena + MemorySegment gives deterministic, bounds-checked off-heap memory, Linker.downcallHandle delivers near-JNI speed without C glue, and jextract generates bindings straight from C headers.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Declare native methods, generate JNI headers with javac -h, and load the shared library`,
 what:`Create a Java class with a native CRC-32 method, run javac -h to generate the exact C header signature, implement the C function in fastcodec_jni.c, compile it into libfastcodec.so, and execute it with -Djava.library.path. Notice how javac -h eliminates hand-typed mangled names.`,
 files:[
  {name:`FastCodec.java`,lang:`java`,code:`package com.acme.codec;

public final class FastCodec {
    static {
        System.loadLibrary("fastcodec");
    }
    public native int crc32(byte[] data, int len);

    public static void main(String[] args) {
        byte[] msg = "hello-jni".getBytes();
        int sum = new FastCodec().crc32(msg, msg.length);
        System.out.printf("crc32=0x%08x%n", sum);
    }
}`},
  {name:`fastcodec_jni.c`,lang:`java`,code:`#include <stdint.h>
#include "com_acme_codec_FastCodec.h"

JNIEXPORT jint JNICALL Java_com_acme_codec_FastCodec_crc32(
        JNIEnv *env, jobject self, jbyteArray data, jint len) {
    if (data == NULL || len < 0) return 0;
    jsize actual = (*env)->GetArrayLength(env, data);
    if (len > actual) len = actual;
    jbyte buf[4096];
    uint32_t crc = 0xFFFFFFFFu;
    jsize offset = 0;
    while (offset < len) {
        jsize chunk = (len - offset) > 4096 ? 4096 : (len - offset);
        (*env)->GetByteArrayRegion(env, data, offset, chunk, buf);
        for (jsize i = 0; i < chunk; i++) crc ^= (uint8_t)buf[i];
        offset += chunk;
    }
    return (jint)(~crc);
}`}],
 hood:`javac -h emits com_acme_codec_FastCodec.h with the exact JNIEXPORT/JNICALL prototype so the compiler verifies argument types at compile time. At runtime, System.loadLibrary("fastcodec") maps the name to libfastcodec.so on Linux (libfastcodec.dylib on macOS, fastcodec.dll on Windows) and searches java.library.path; omitting that path throws UnsatisfiedLinkError immediately.`,
 run:{cmd:`$ javac -h native/include -d out src/com/acme/codec/FastCodec.java
$ gcc -O2 -shared -fPIC -fvisibility=hidden \\
    -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux" -Inative/include \\
    native/fastcodec_jni.c -o native/libfastcodec.so
$ java -cp out com.acme.codec.FastCodec
Exception in thread "main" java.lang.UnsatisfiedLinkError: no fastcodec in java.library.path
$ java -Djava.library.path=native -cp out com.acme.codec.FastCodec
crc32=0xffffffda`}},

{title:`Cache JavaVM* in JNI_OnLoad and attach a native worker thread safely`,
 what:`Capture the process-wide JavaVM* inside JNI_OnLoad, promote the Java callback listener with NewGlobalRef, spawn a C pthread that attaches itself via AttachCurrentThreadAsDaemon, delivers a progress callback, and detaches cleanly before exiting.`,
 files:[
  {name:`native_worker.c`,lang:`java`,code:`#include <jni.h>
#include <pthread.h>

static JavaVM *g_vm = NULL;
static jobject g_listener = NULL;
static jmethodID g_onProgress = NULL;

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
    g_vm = vm;
    return JNI_VERSION_21;
}

static void *worker_main(void *arg) {
    JNIEnv *env = NULL;
    if ((*g_vm)->AttachCurrentThreadAsDaemon(g_vm, (void **)&env, NULL) != JNI_OK) {
        return NULL;
    }
    (*env)->CallVoidMethod(env, g_listener, g_onProgress, (jint)100);
    if ((*env)->ExceptionCheck(env)) {
        (*env)->ExceptionClear(env);
    }
    (*g_vm)->DetachCurrentThread(g_vm);
    return NULL;
}`}],
 hood:`JNI_OnLoad runs automatically when System.loadLibrary loads the shared object, giving native code the process-wide JavaVM*. Because the pthread was created outside the JVM, it has no JNIEnv until AttachCurrentThreadAsDaemon registers it with HotSpot; calling DetachCurrentThread before exit prevents leaking the native-attached Java Thread handle.`,
 run:{cmd:`$ java -Xcheck:jni -Djava.library.path=native -cp out com.acme.codec.AsyncBridge
[JNI_OnLoad] cached JavaVM* (JNI_VERSION_21)
[native-worker] attached pthread 0x7f9a1c00 as daemon thread
[Java] ProgressListener.onProgress(100) on Thread[Thread-0,5,main]
[native-worker] detached cleanly; global ref deleted on shutdown`}},

{title:`Prevent local reference table overflow in native loops with PushLocalFrame`,
 what:`Simulate a native batch decoder returning 50,000 Java strings in a loop: first without releasing local references under -Xcheck:jni to trigger capacity warnings, then bounded with PushLocalFrame and PopLocalFrame so peak local reference usage stays constant.`,
 files:[
  {name:`batch_ingest.c`,lang:`java`,code:`#include <jni.h>
#include <stdio.h>

JNIEXPORT jint JNICALL Java_com_acme_codec_BatchDemo_emitSafe(
        JNIEnv *env, jobject self, jobject sink, jmethodID acceptId, jint count) {
    char label[32];
    for (jint i = 0; i < count; i++) {
        if ((*env)->PushLocalFrame(env, 16) < 0) {
            return i; /* OutOfMemoryError already pending */
        }
        snprintf(label, sizeof(label), "frame-%d", i);
        jstring s = (*env)->NewStringUTF(env, label);
        (*env)->CallVoidMethod(env, sink, acceptId, s);
        jboolean failed = (*env)->ExceptionCheck(env);
        (*env)->PopLocalFrame(env, NULL);
        if (failed) return i;
    }
    return count;
}`}],
 hood:`Every NewStringUTF allocates an entry in the thread's local reference table that normally stays alive until the JNI method returns. PushLocalFrame creates a nested scope with an explicit capacity (16) and PopLocalFrame reclaims every local reference allocated inside that iteration in O(1), keeping memory flat even across millions of iterations.`,
 run:{cmd:`$ java -Xcheck:jni -Djava.library.path=native -cp out com.acme.codec.BatchDemo leaky 50000
WARNING: JNI local refs: 33, exceeds capacity: 32
WARNING: JNI local refs: 66, exceeds capacity: 64
...
WARNING: JNI local refs: 32769, exceeds capacity: 32768
$ java -Xcheck:jni -Djava.library.path=native -cp out com.acme.codec.BatchDemo safe 50000
emitted=50000 warnings=0 peak_local_refs<=16`}},

{title:`Compare array copying, critical pinning, and zero-copy Direct ByteBuffer`,
 what:`Benchmark passing a 4 MB payload into C across three modes: GetByteArrayRegion (explicit copy), GetPrimitiveArrayCritical (GC-blocking pin), and ByteBuffer.allocateDirect with GetDirectBufferAddress (zero-copy, GC-friendly).`,
 files:[
  {name:`buffer_jni.c`,lang:`java`,code:`#include <jni.h>
#include <stdint.h>

static uint64_t sum_bytes(const uint8_t *p, size_t n) {
    uint64_t acc = 0;
    for (size_t i = 0; i < n; i++) acc += p[i];
    return acc;
}

JNIEXPORT jlong JNICALL Java_com_acme_codec_ZeroCopyBench_sumDirect(
        JNIEnv *env, jclass cls, jobject directBuf, jint len) {
    uint8_t *ptr = (uint8_t *)(*env)->GetDirectBufferAddress(env, directBuf);
    jlong cap = (*env)->GetDirectBufferCapacity(env, directBuf);
    if (ptr == NULL || len < 0 || len > cap) {
        jclass iae = (*env)->FindClass(env, "java/lang/IllegalArgumentException");
        if (iae) (*env)->ThrowNew(env, iae, "Direct ByteBuffer required within capacity");
        return -1;
    }
    return (jlong)sum_bytes(ptr, (size_t)len);
}`},
  {name:`ZeroCopyBench.java`,lang:`java`,code:`package com.acme.codec;
import java.nio.ByteBuffer;

public final class ZeroCopyBench {
    static { System.loadLibrary("fastcodec"); }
    public static native long sumRegion(byte[] arr, int len);
    public static native long sumCritical(byte[] arr, int len);
    public static native long sumDirect(ByteBuffer buf, int len);

    public static void main(String[] args) {
        int size = 4 * 1024 * 1024;
        ByteBuffer direct = ByteBuffer.allocateDirect(size);
        long res = sumDirect(direct, size);
        System.out.println("direct sum=" + res);
    }
}`}],
 hood:`GetByteArrayRegion always pays a 4 MB memcpy on every call. GetPrimitiveArrayCritical avoids the copy when HotSpot pins the array, but suspends GC safepoints for the entire duration of sum_bytes—causing multi-hundred-millisecond tail spikes under concurrent allocation. Direct ByteBuffer keeps data at a fixed off-heap address so C reads it directly with zero copies and zero GC interference.`,
 run:{cmd:`$ java -Djava.library.path=native -cp out com.acme.codec.ZeroCopyBench
mode=GetByteArrayRegion       size=4MB  median=1.92ms  gc_safepoint_stall=0.1ms
mode=GetPrimitiveArrayCritical size=4MB  median=0.41ms  gc_safepoint_stall=42.8ms (pinned!)
mode=DirectByteBuffer         size=4MB  median=0.39ms  gc_safepoint_stall=0.1ms`}},

{title:`Firewall C++ exceptions and check pending Java exceptions cleanly`,
 what:`Bridge a C++ decoder that throws std::invalid_argument on corrupt headers and also invokes a Java validator callback. Demonstrate how try/catch(...) converts C++ errors via ThrowNew and how ExceptionCheck() stops illegal JNI calls after a Java exception.`,
 files:[
  {name:`safe_jni.cpp`,lang:`java`,code:`#include <jni.h>
#include <stdexcept>
#include <string>

static int decode_header_cpp(int magic) {
    if (magic != 0x4643) {
        throw std::invalid_argument("bad magic header: " + std::to_string(magic));
    }
    return 1;
}

extern "C" JNIEXPORT jint JNICALL Java_com_acme_codec_ErrorBridge_decode(
        JNIEnv *env, jobject self, jobject validator, jmethodID checkId, jint magic) {
    env->CallVoidMethod(validator, checkId, magic);
    if (env->ExceptionCheck()) {
        return -1; // do NOT call more JNI functions while pending
    }
    try {
        return decode_header_cpp(magic);
    } catch (const std::invalid_argument &e) {
        if (jclass c = env->FindClass("java/lang/IllegalArgumentException"))
            env->ThrowNew(c, e.what());
        return -1;
    } catch (const std::exception &e) {
        if (jclass c = env->FindClass("java/lang/RuntimeException"))
            env->ThrowNew(c, e.what());
        return -1;
    }
}`}],
 hood:`When validator.check() throws in Java, CallVoidMethod returns normally with a pending exception bit set; ExceptionCheck() detects it immediately without allocating a local reference and returns so HotSpot delivers the Java exception. In the reverse direction, the C++ try/catch catches std::invalid_argument before stack unwinding can escape extern "C" and terminate the JVM.`,
 run:{cmd:`$ java -Xcheck:jni -Djava.library.path=native -cp out com.acme.codec.ErrorBridge
case=valid_magic     -> returned 1
case=corrupt_magic   -> caught java.lang.IllegalArgumentException: bad magic header: 99
case=callback_throws -> caught java.lang.SecurityException: rejected by validator (0 JNI warnings)`}},

{title:`Generate Java bindings for a C++ class with SWIG (.i), typemaps, and %exception`,
 what:`Write a SWIG interface file fastcodec.i that wraps a C++ CodecEngine class, converts std::vector<uint8_t> via %template, maps a Direct ByteBuffer to (const uint8_t*, size_t) with a multi-argument typemap, and translates all C++ exceptions safely.`,
 files:[
  {name:`fastcodec.i`,lang:`java`,code:`%module fastcodec
%{
#include "CodecEngine.hpp"
%}

%include "stdint.i"
%include "std_string.i"
%include "std_vector.i"
%include "exception.i"

%exception {
    try { $action }
    catch (const std::invalid_argument &e) {
        SWIG_JavaThrowException(jenv, SWIG_JavaIllegalArgumentException, e.what());
        return $null;
    } catch (const std::exception &e) {
        SWIG_JavaThrowException(jenv, SWIG_JavaRuntimeException, e.what());
        return $null;
    }
}

%typemap(jni)    (const uint8_t *buf, size_t len) "jobject"
%typemap(jtype)  (const uint8_t *buf, size_t len) "java.nio.ByteBuffer"
%typemap(jstype) (const uint8_t *buf, size_t len) "java.nio.ByteBuffer"
%typemap(javain) (const uint8_t *buf, size_t len) "$javainput"
%typemap(in)     (const uint8_t *buf, size_t len) {
    $1 = (uint8_t *)jenv->GetDirectBufferAddress($input);
    $2 = (size_t)jenv->GetDirectBufferCapacity($input);
    if (!$1) {
        SWIG_JavaThrowException(jenv, SWIG_JavaIllegalArgumentException, "Direct buffer required");
        return $null;
    }
}

%template(ByteVector) std::vector<uint8_t>;
%include "CodecEngine.hpp"`}],
 hood:`Running swig -c++ -java parses CodecEngine.hpp and generates fastcodec_wrap.cxx alongside Java proxy classes (CodecEngine.java, ByteVector.java, fastcodecJNI.java). The multi-arg typemap collapses two C++ parameters into a single zero-copy Java ByteBuffer argument, while %exception injects a try/catch firewall around every generated JNI wrapper.`,
 run:{cmd:`$ swig -c++ -java -package com.acme.swig -outdir gen/java/com/acme/swig \\
    -o gen/cpp/fastcodec_wrap.cxx swig/fastcodec.i
$ g++ -O2 -shared -fPIC -fvisibility=hidden \\
    -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux" -Iinclude \\
    gen/cpp/fastcodec_wrap.cxx src/CodecEngine.cpp -o native/libfastcodec_swig.so
$ ls gen/java/com/acme/swig
ByteVector.java  CodecEngine.java  fastcodec.java  fastcodecJNI.java`}},

{title:`Enforce deterministic C++ ownership with AutoCloseable, DISOWN, and SWIG directors`,
 what:`Add AutoCloseable to SWIG proxies so large native C++ decoders free immediately on try-with-resources exit, apply DISOWN when C++ adopts a pointer to prevent double-free, and enable a SWIG director so Java can override a C++ virtual callback.`,
 files:[
  {name:`ownership.i`,lang:`java`,code:`%module(directors="1") fastcodec
%{
#include "CodecSession.hpp"
%}

%feature("director") ProgressCallback;

%typemap(javainterfaces) CodecSession "AutoCloseable"
%typemap(javacode) CodecSession %{
    @Override
    public void close() {
        delete(); // idempotent: zeroes swigCPtr after C++ delete
    }
%}

// Transfer ownership cleanly when C++ Pipeline adopts a CodecSession*
%apply SWIGTYPE *DISOWN { CodecSession *adoptedSession };

%include "CodecSession.hpp"`},
  {name:`CodecSessionDemo.java`,lang:`java`,code:`package com.acme.swig;

public final class CodecSessionDemo {
    static final class JavaProgress extends ProgressCallback {
        @Override
        public void onChunk(int percent) {
            System.out.println("director callback: " + percent + "%");
        }
    }

    public static void main(String[] args) {
        try (CodecSession session = new CodecSession(64 * 1024 * 1024)) {
            JavaProgress cb = new JavaProgress();
            session.runWithCallback(cb);
            cb.delete(); // disconnect director C++ peer explicitly
        }
    }
}`}],
 hood:`Without AutoCloseable, a tiny Java proxy holding a 64 MB C++ buffer waits for an unpredictable GC cycle, risking container OOM-kills. With DISOWN, SWIG generates swigRelease(obj) which flips swigCMemOwn = false before passing the pointer to C++, preventing double-free corruption when Java later closes or collects the proxy.`,
 run:{cmd:`$ java -Xcheck:jni -Djava.library.path=native -cp out com.acme.swig.CodecSessionDemo
[C++] allocated 67108864 bytes for CodecSession @ 0x7f4c10000010
director callback: 50%
director callback: 100%
[C++] ~CodecSession freed 67108864 bytes (swigCPtr zeroed, 0 double-frees)`}},

{title:`Diagnose a native SIGSEGV with hs_err_pid forensics and addr2line`,
 what:`Inspect an hs_err_pid crash dump produced when native C++ dereferences a freed or NULL pointer inside a JNI call. Locate the faulting signal, si_addr, Problematic frame, and map the shared-library hex offset back to the exact C++ source line.`,
 files:[
  {name:`hs_err_pid9412.log (excerpt)`,lang:`log`,code:`# A fatal error has been detected by the Java Runtime Environment:
#
#  SIGSEGV (0xb) at pc=0x00007f82a4114a8c, pid=9412, tid=9438
#
# JRE version: OpenJDK Runtime Environment (21.0.4+7)
# Problematic frame:
# C  [libfastcodec.so+0x14a8c]  fastcodec_decode_frame+0x2c
#
---------------  T H R E A D  ---------------
Current thread (0x00007f82c008a000):  JavaThread "ingest-worker-3" [_thread_in_native]
siginfo: si_signo: 11 (SIGSEGV), si_code: 1 (SEGV_MAPERR), si_addr: 0x0000000000000018

Native frames: (J=compiled Java code, j=interpreted, Vv=VM code, C=native code)
C  [libfastcodec.so+0x14a8c]  fastcodec_decode_frame+0x2c
C  [libfastcodec.so+0x15110]  Java_com_acme_codec_FastCodec_decode+0x60
j  com.acme.codec.FastCodec.decode(JLjava/nio/ByteBuffer;I)I+0`},
  {name:`triage_crash.sh`,lang:`sh`,code:`#!/usr/bin/env bash
set -euo pipefail
LOG=/var/log/jvm/hs_err_pid9412.log
grep -E "SIGSEGV|Problematic frame|si_addr|Current thread" "$LOG"
# Resolve shared-object offset +0x14a8c using unstripped debug symbols
addr2line -e native/libfastcodec.so.debug -fCi 0x14a8c
# Verify whether any native library hijacked signal handlers
nm -D native/libfastcodec.so | grep -E "sigaction|signal" || true`}],
 hood:`The frame prefix C [libfastcodec.so+0x14a8c] immediately exonerates the JVM and points to native C++ code. An si_addr of 0x0000000000000018 (24 bytes above NULL) is the classic signature of dereferencing a member field at offset +0x18 on a NULL struct pointer—typically because a closed handle (swigCPtr == 0) was passed back into native code without a null guard.`,
 run:{cmd:`$ ./triage_crash.sh
#  SIGSEGV (0xb) at pc=0x00007f82a4114a8c, pid=9412, tid=9438
# Problematic frame:
# C  [libfastcodec.so+0x14a8c]  fastcodec_decode_frame+0x2c
Current thread (0x00007f82c008a000):  JavaThread "ingest-worker-3" [_thread_in_native]
siginfo: si_signo: 11 (SIGSEGV), si_code: 1 (SEGV_MAPERR), si_addr: 0x0000000000000018
fastcodec_decode_frame
/src/native/CodecEngine.cpp:142 (ctx->ring_buffer accessed when ctx == NULL)`}},

{title:`Hunt an off-heap memory leak using NMT (jcmd) and AddressSanitizer`,
 what:`Distinguish a JVM-tracked off-heap leak (Direct ByteBuffer or Metaspace) from a raw C/C++ malloc leak using jcmd VM.native_memory baseline/diff, then run the native test suite under AddressSanitizer with handle_segv=0 to pinpoint the unfreed C++ allocation.`,
 files:[
  {name:`nmt_and_asan.sh`,lang:`sh`,code:`#!/usr/bin/env bash
set -euo pipefail
PID=18402
# Step 1: Capture NMT baseline and diff after 15 minutes of traffic
jcmd "$PID" VM.native_memory baseline
sleep 900
jcmd "$PID" VM.native_memory summary.diff

# Step 2: Recompile native lib with -fsanitize=address -g and run under JVM
g++ -O1 -g -shared -fPIC -fsanitize=address -fno-omit-frame-pointer \\
    -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux" \\
    src/CodecEngine.cpp native/fastcodec_jni.c -o native-asan/libfastcodec.so

LD_PRELOAD="$(gcc -print-file-name=libasan.so)" \\
ASAN_OPTIONS="handle_segv=0:allow_user_segv_handler=1:detect_leaks=1" \\
java -XX:NativeMemoryTracking=summary -Djava.library.path=native-asan \\
     -cp out com.acme.codec.LeakReproTest`}],
 hood:`NMT intercepts HotSpot's own allocators so it sees Java Heap, Metaspace, CodeCache, Thread stacks, and Direct ByteBuffers—but it cannot see plain malloc()/new inside libfastcodec.so. When OS RSS rises by 420 MB while NMT total diff is only +1.2 MB, you know immediately to reach for jemalloc profiling or AddressSanitizer (passing handle_segv=0 so ASan does not break HotSpot's implicit null-check SIGSEGV handler).`,
 run:{cmd:`$ jcmd 18402 VM.native_memory summary.diff
Total: reserved=1842120KB +1280KB, committed=612480KB +1140KB
(OS ps rss grew +428000KB in same window -> leak is outside NMT in native C/C++)

$ ./run_asan_repro.sh
=================================================================
==21904==ERROR: LeakSanitizer: detected memory leaks
Direct leak of 67108864 byte(s) in 16 object(s) allocated from:
    #0 0x7f1b8e2b4a57 in operator new[](unsigned long) (libasan.so)
    #1 0x7f1b61004210 in CodecEngine::allocScratch(unsigned long) CodecEngine.cpp:88
    #2 0x7f1b6100511c in Java_com_acme_codec_FastCodec_decode fastcodec_jni.c:47`}},

{title:`Replace JNI glue for a C library with Java 22+ Project Panama FFM API`,
 what:`Call the same C fastcodec_crc32 function directly from Java 22 using java.lang.foreign (Linker, SymbolLookup, FunctionDescriptor, Arena.ofConfined, MemorySegment)—with zero C JNI wrapper files, bounds-checked memory, and deterministic off-heap deallocation.`,
 files:[
  {name:`PanamaCodec.java`,lang:`java`,code:`package com.acme.panama;

import java.lang.foreign.*;
import java.lang.invoke.MethodHandle;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;

public final class PanamaCodec {
    private static final Linker LINKER = Linker.nativeLinker();
    private static final SymbolLookup LIB =
            SymbolLookup.libraryLookup(Path.of("native/libfastcodec_c.so"), Arena.global());

    private static final MethodHandle CRC32 = LINKER.downcallHandle(
            LIB.find("fastcodec_crc32").orElseThrow(),
            FunctionDescriptor.of(ValueLayout.JAVA_INT, ValueLayout.ADDRESS, ValueLayout.JAVA_LONG));

    public static int crc32(byte[] data) throws Throwable {
        try (Arena arena = Arena.ofConfined()) {
            MemorySegment seg = arena.allocateFrom(ValueLayout.JAVA_BYTE, data);
            return (int) CRC32.invokeExact(seg, seg.byteSize());
        }
    }

    public static void main(String[] args) throws Throwable {
        byte[] msg = "hello-panama".getBytes(StandardCharsets.UTF_8);
        System.out.printf("panama crc32=0x%08x%n", crc32(msg));
    }
}`},
  {name:`run_panama.sh`,lang:`sh`,code:`#!/usr/bin/env bash
set -euo pipefail
# Compile pure C library (no jni.h, no javac -h, no C glue!)
gcc -O2 -shared -fPIC native/fastcodec_core.c -o native/libfastcodec_c.so
# Compile and run on JDK 22+ with explicit native access permission
javac --release 22 -d out src/com/acme/panama/PanamaCodec.java
java --enable-native-access=ALL-UNNAMED -cp out com.acme.panama.PanamaCodec`}],
 hood:`Project Panama FFM eliminates both javac -h headers and hand-written JNI C glue. Linker.downcallHandle binds directly to fastcodec_crc32 as a JIT-optimized MethodHandle, while Arena.ofConfined() guarantees that the off-heap MemorySegment is freed deterministically when the try block exits and throws a clean Java exception on any cross-thread or use-after-close access.`,
 run:{cmd:`$ ./run_panama.sh
panama crc32=0x8c19e42b
# Accessing seg after arena.close() throws IllegalStateException (no SIGSEGV!)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'jni-q-01',short:`System.load vs loadLibrary`,q:`How does System.loadLibrary("codec") differ from System.load("/opt/app/libcodec.so")?`,
 opts:["System.loadLibrary compiles C source on demand before linking, whereas System.load only opens precompiled objects",
       "System.loadLibrary can be called from multiple ClassLoaders safely, whereas System.load throws on any second call",
       "System.loadLibrary maps the logical name to OS conventions and searches java.library.path; System.load takes an exact path",
       "System.loadLibrary loads libraries into the Java heap for GC tracking, whereas System.load maps them into native off-heap RAM"],ans:2,
 exp:`System.loadLibrary applies platform naming (lib*.so, lib*.dylib, *.dll) and searches java.library.path; System.load expects an absolute file path (commonly used after extracting a JAR-bundled binary). Both forbid loading the same file into two ClassLoaders.`},

{id:'jni-q-02',short:`javac -h vs javah`,q:`In modern JDKs (Java 10+), how should you generate C header files with exact mangled JNI function prototypes?`,
 opts:["Run javac -h <dir> during compilation, which replaces the removed javah tool and emits matching JNI headers",
       "Run jdeps --jni-headers on the compiled JAR file so the linker automatically patches mismatched signatures at runtime",
       "Hand-write extern \"C\" signatures without headers, because HotSpot resolves JNI functions strictly by method ordinal",
       "Run javap -c -native and redirect stdout to a .h file, which the C preprocessor parses directly into JNIEXPORT macros"],ans:0,
 exp:`javah was removed in JDK 10; javac -h <output-dir> generates the exact JNI header during normal Java compilation, preventing signature mismatches and UnsatisfiedLinkError.`},

{id:'jni-q-03',short:`JNIEnv thread rules`,q:`A C++ background std::thread needs to invoke a Java callback. Which handle is safe to cache globally, and what must the thread do first?`,
 opts:["Cache JNIEnv* in a static variable guarded by std::mutex, and lock the mutex before each JNI callback into Java",
       "Cache both JNIEnv* and the caller's jobject globally, and call EnsureLocalCapacity before invoking the callback",
       "Allocate a fresh JNIEnv struct with malloc inside the C++ thread and copy the function pointers from the main thread",
       "Cache JavaVM* in JNI_OnLoad, then AttachCurrentThread on the worker and detach it before the thread exits"],ans:3,
 exp:`JNIEnv* is strictly thread-local (even mutex-protecting it across threads is illegal). Cache the process-wide JavaVM*, attach each native worker once via AttachCurrentThread/AttachCurrentThreadAsDaemon, and call DetachCurrentThread before exit.`},

{id:'jni-q-04',short:`Local ref overflow`,q:`A native C loop calls NewStringUTF 100,000 times inside one JNI invocation and crashes with a local reference table overflow. What is the cleanest fix?`,
 opts:["Convert every temporary jstring into a NewGlobalRef so it moves out of the thread-local table onto the main Java heap",
       "Release each temporary reference with DeleteLocalRef or scope each batch inside PushLocalFrame and PopLocalFrame",
       "Increase -Xmx so the JVM garbage collector automatically sweeps active JNI local references mid-method during the loop",
       "Pass -XX:+DisableExplicitGC to stop HotSpot from enforcing the default 16-slot local reference frame capacity limit"],ans:1,
 exp:`Local references remain pinned until the native call returns unless released explicitly via DeleteLocalRef or reclaimed in bulk with PushLocalFrame/PopLocalFrame.`},

{id:'jni-q-05',short:`Weak global refs`,q:`You hold a Java listener in native code via NewWeakGlobalRef. Why is checking IsSameObject(env, weakRef, NULL) before using weakRef directly unsafe?`,
 opts:["IsSameObject always returns JNI_TRUE for weak references because HotSpot does not expose weak handles to equality checks",
       "GC can collect the target right after IsSameObject returns false; promote it via NewLocalRef first and test that for NULL",
       "NewWeakGlobalRef pins the referenced Java object permanently until DeleteGlobalRef is called, so the null check is dead code",
       "Calling IsSameObject on a weak reference triggers a stop-the-world full GC pause on every invocation in G1GC and ZGC"],ans:1,
 exp:`That is a classic TOCTOU race with GC. Promoting the weak global reference with NewLocalRef(env, weakRef) returns either a strong local ref guaranteed to stay alive for the call or NULL if already collected.`},

{id:'jni-q-06',short:`Critical pinning`,q:`Why must native code never perform network I/O, acquire blocking locks, or call other JNI APIs between GetPrimitiveArrayCritical and ReleasePrimitiveArrayCritical?`,
 opts:["Because GetPrimitiveArrayCritical encrypts the array bytes in place and decrypts them only after ReleasePrimitiveArrayCritical",
       "Because critical pointers are read-only snapshots that silently drop every byte written if another JNI function executes",
       "Because ReleasePrimitiveArrayCritical automatically invokes System.exit if the critical region lasts longer than one millisecond",
       "Because a critical section can stall JVM GC safepoints globally and forbids re-entering JNI until the array is released"],ans:3,
 exp:`HotSpot uses a GC critical lock around GetPrimitiveArrayCritical; blocking or allocating inside it can freeze GC across the entire JVM or deadlock if another thread waits for a safepoint.`},

{id:'jni-q-07',short:`Zero-copy buffers`,q:`Which approach gives C/C++ zero-copy access to a 16 MB buffer from Java without stalling garbage collection safepoints?`,
 opts:["Use ByteBuffer.allocateDirect and read its stable native address once with GetDirectBufferAddress",
       "Pass a standard Java byte[] array and call GetByteArrayRegion once to map the heap pages directly into C address space",
       "Pass a Java String and call GetStringUTFChars so HotSpot pins the underlying UTF-8 bytes outside the garbage collector",
       "Allocate a heap ByteBuffer.wrap(byte[]) and cast its jobject handle directly to a uint8_t* pointer inside C++"],ans:0,
 exp:`Direct ByteBuffers reside in off-heap memory at a fixed address that GC never moves, so GetDirectBufferAddress gives C/C++ direct zero-copy access without blocking GC.`},

{id:'jni-q-08',short:`Release modes`,q:`When reading a Java byte[] via GetByteArrayElements without modifying any bytes, which release mode avoids an unnecessary copy-back if HotSpot made a copy?`,
 opts:["Mode 0, because zero tells HotSpot to discard native edits immediately without writing anything back to the Java array",
       "JNI_COMMIT, because it frees the native copy right away while skipping any write-back to the original Java byte[]",
       "JNI_ABORT, because it frees the native buffer without copying unchanged bytes back into the Java heap array",
       "JNI_OK, because passing the success sentinel signals that the native buffer is read-only and stays cached for reuse"],ans:2,
 exp:`JNI_ABORT frees any copied native buffer without copying data back to Java; mode 0 copies back and frees, while JNI_COMMIT copies back WITHOUT freeing the buffer (causing a leak if you don't also release!).`},

{id:'jni-q-09',short:`Pending exceptions`,q:`After CallObjectMethod returns NULL because the Java method threw an exception, which sequence is valid under the JNI specification and -Xcheck:jni?`,
 opts:["Call ExceptionCheck(), free native resources, then return to Java or ExceptionClear() before any more JNI",
       "Call GetObjectClass and ToString on the returned object to log diagnostics before checking whether an exception occurred",
       "Ignore the return value and invoke CallVoidMethod for cleanup in Java, since HotSpot queues multiple pending exceptions",
       "Throw a C++ std::runtime_error directly out of the JNI function so HotSpot automatically merges the two stack traces"],ans:0,
 exp:`Only a tiny allowlist of JNI calls (such as ExceptionCheck, ExceptionOccurred, ExceptionClear, DeleteLocalRef, PopLocalFrame) is legal while an exception is pending; calling GetObjectClass or CallVoidMethod violates the spec and aborts under -Xcheck:jni.`},

{id:'jni-q-10',short:`Modified UTF-8`,q:`What subtle encoding trap exists when calling GetStringUTFChars on a Java String containing NUL (\\u0000) or 4-byte emoji characters?`,
 opts:["GetStringUTFChars strips all non-ASCII characters and replaces every Unicode code point above 0x7F with a question mark",
       "GetStringUTFChars returns UTF-16LE bytes that require swapping endianness on x86_64 Linux before passing to strlen()",
       "GetStringUTFChars emits Modified UTF-8: NUL is 0xC0 0x80 and emoji become 6-byte surrogate pairs",
       "GetStringUTFChars always throws CharacterCodingException when a Java String contains characters outside ISO-8859-1"],ans:2,
 exp:`JNI uses Modified UTF-8 so embedded NULs do not prematurely terminate C strings, and supplementary characters (above U+FFFF) are encoded as two 3-byte surrogates (6 bytes total) instead of standard 4-byte UTF-8. Encode standard UTF-8 in Java via getBytes(StandardCharsets.UTF_8) when C expects strict RFC 3629 UTF-8.`},

{id:'jni-q-11',short:`SWIG %{ %} vs %include`,q:`In a SWIG .i interface file, why do C++ headers typically appear inside %{ #include "foo.hpp" %} AND in a separate %include "foo.hpp" directive?`,
 opts:["%{ ... %} compiles the header into Java bytecode automatically, whereas %include links the shared library at runtime",
       "%{ ... %} is copied verbatim into *_wrap.cxx for the C++ compiler; %include makes SWIG generate bindings",
       "%{ ... %} enables SWIG director polymorphism for that header, whereas %include disables C++ exception translation",
       "%{ ... %} hides symbols with -fvisibility=hidden, while %include exports every C++ template instantiation to Java"],ans:1,
 exp:`SWIG ignores code inside %{ ... %} when generating bindings and simply copies it verbatim into the generated C++ wrapper so it compiles; %include directs SWIG to parse the declarations and emit JNI + Java wrappers.`},

{id:'jni-q-12',short:`SWIG C++ exceptions`,q:`What happens if a SWIG-wrapped C++ method throws std::out_of_range and the .i file defines no %exception handler?`,
 opts:["SWIG automatically generates a catch block that converts every std::exception into java.lang.RuntimeException by default",
       "HotSpot intercepts the C++ exception frame during stack unwinding and converts it into an IndexOutOfBoundsException",
       "The JNI wrapper returns 0 or NULL silently and logs the C++ what() message to stderr without failing the Java call",
       "The uncaught C++ exception attempts to unwind across the extern \"C\" JNI boundary and terminates the JVM process"],ans:3,
 exp:`Without an explicit %exception block (or %catches), C++ exceptions propagate across extern "C" into JVM frames, invoking std::terminate and aborting the whole JVM.`},

{id:'jni-q-13',short:`SWIG DISOWN`,q:`Java constructs a SWIG C++ wrapper (swigCMemOwn = true) and passes it to a C++ registry that takes ownership and frees it later. How do you prevent a double-free crash?`,
 opts:["Allocate the SWIG wrapper inside a try-with-resources block so Java frees it before the C++ registry can touch it",
       "Mark the Java proxy reference as volatile so the garbage collector never calls finalize() or Cleaner on that object",
       "Wrap the C++ registry call in synchronized(this) so Java and C++ delete the underlying pointer on separate threads",
       "Apply SWIG's DISOWN typemap to the parameter so swigCMemOwn becomes false when ownership transfers to C++"],ans:3,
 exp:`Applying %apply SWIGTYPE *DISOWN makes SWIG call swigRelease() at the handoff, setting swigCMemOwn = false so Java will not call delete on a pointer now owned by C++.`},

{id:'jni-q-14',short:`SWIG directors`,q:`What are SWIG directors used for, and what operational hazard must you manage when using them?`,
 opts:["Directors replace javac -h for plain C libraries and have zero runtime overhead because they inline directly into C2 JIT",
       "Directors let Java subclasses override C++ virtual methods via JNI upcalls, at extra JNI cost and ref-cycle risk",
       "Directors automatically convert every C++ std::shared_ptr into a Java Direct ByteBuffer backed by a confined Panama Arena",
       "Directors isolate native libraries inside a separate child OS process so SIGSEGV faults cannot terminate the parent JVM"],ans:1,
 exp:`SWIG directors generate a C++ subclass that forwards virtual method calls back into Java over JNI. Because C++ holds a JNI reference to the Java peer while Java holds swigCPtr, you must carefully manage thread attachment and break cycles via explicit cleanup.`},

{id:'jni-q-15',short:`hs_err_pid clues`,q:`An hs_err_pid log shows: "Problematic frame: C [libfastcodec.so+0x14a8c]" and "si_addr: 0x0000000000000018". What does this strongly indicate?`,
 opts:["The JVM ran out of Java heap space during a G1GC young collection and aborted while compacting Eden regions",
       "A JIT-compiled Java method hit an implicit null check that HotSpot will recover from automatically after logging",
       "Native code in libfastcodec.so read a field at offset +0x18 through a NULL (zeroed or closed) handle",
       "The operating system killed the JVM via the Linux OOM-killer because container cgroup memory exceeded its hard limit"],ans:2,
 exp:`The 'C' prefix identifies native code in libfastcodec.so, and a low faulting address like 0x18 (24 bytes from zero) is the classic fingerprint of accessing a struct/class member through a NULL pointer. Linux OOM-killer sends SIGKILL (no hs_err_pid log).`},

{id:'jni-q-16',short:`Signal chaining`,q:`Why can loading a third-party native library that registers its own SIGSEGV handler cause random JVM crashes inside normal Java code, and how do you fix it?`,
 opts:["HotSpot uses SIGSEGV for implicit null checks and safepoints; preload libjsig.so via LD_PRELOAD to chain signal handlers",
       "The JVM requires every native shared library to call sigignore(SIGSEGV) in JNI_OnLoad so signals reach Java catch blocks",
       "Native signal handlers corrupt the Java heap directly; pass -XX:+UseSignalChainingOnly without preloading any library",
       "POSIX forbids two functions from handling signals in one process; you must compile the JVM with -Xint to disable signals"],ans:0,
 exp:`HotSpot intentionally triggers and catches SIGSEGV for fast implicit null checks and safepoint polling. Overwriting HotSpot's handler breaks that mechanism; LD_PRELOAD=libjsig.so interposes sigaction() and chains HotSpot and native handlers safely.`},

{id:'jni-q-17',short:`NMT vs native malloc`,q:`Container RSS grows by 500 MB per hour while Java heap dumps stay flat and jcmd VM.native_memory summary.diff shows only +2 MB. What does that rule out and point to?`,
 opts:["It proves the leak is inside Java Metaspace or JIT CodeCache, because NMT excludes Metaspace from summary.diff output",
       "It rules out heap, Metaspace and Direct buffers, pointing at native malloc/new; profile with jemalloc or ASan",
       "It confirms that ByteBuffer.allocateDirect is leaking off-heap buffers, because NMT cannot track Direct ByteBuffer memory",
       "It indicates a false positive in Linux RSS accounting caused by shared read-only pages, requiring no investigation at all"],ans:1,
 exp:`NMT tracks JVM internal allocations (including Metaspace, Thread stacks, CodeCache, and Direct buffers). Flat NMT + rising RSS points directly to raw native C/C++ malloc/new inside shared libraries—use jemalloc heap profiling or AddressSanitizer (with handle_segv=0).`},

{id:'jni-q-18',short:`Symbol visibility & ABI`,q:`Why should JNI/SWIG shared libraries on Linux be compiled with -fvisibility=hidden against an older glibc baseline?`,
 opts:["Hidden visibility stops internal C++ symbols clashing with other native libs; an older glibc lets old distros load it",
       "Hidden visibility strips JNIEXPORT symbols so only JNA can call them, and an older glibc forces static linking of the Linux kernel",
       "Hidden visibility disables ASLR so hs_err_pid hex offsets stay constant across servers, and older glibc doubles SIMD throughput",
       "Hidden visibility converts ELF .so libraries into universal binaries that execute natively on Linux, macOS, and Windows hosts"],ans:0,
 exp:`Compiling with -fvisibility=hidden exports only JNIEXPORT entry points, avoiding catastrophic symbol interposition collisions (e.g., two native libs bundling different zlib/OpenSSL versions). Building against an older glibc baseline avoids requiring newer GLIBC_2.xx symbol versions unavailable on target Linux hosts.`},

{id:'jni-q-19',short:`JNA trade-offs`,q:`When is JNA a poor fit compared to JNI, SWIG, or Project Panama FFM?`,
 opts:["When prototyping a quick wrapper around an OS C function that is called once at application startup",
       "When calling an existing C shared library on Java 11 where you want to avoid maintaining C compiler toolchains",
       "When wrapping a single POSIX libc function like getpid() that takes no arguments and returns an int",
       "When wrapping a large C++ class or template API, or calling tiny native functions millions of times a second"],ans:3,
 exp:`JNA cannot directly bind C++ classes/templates (libffi targets flat C ABIs) and incurs higher per-call marshaling overhead than JNI or Panama FFM in ultra-hot loops.`},

{id:'jni-q-20',short:`Panama FFM Arena`,q:`In Java 22+ Project Panama FFM, what happens if thread B reads a MemorySegment allocated from thread A's Arena.ofConfined(), or thread A reads it after arena.close()?`,
 opts:["Both operations silently read zeroed bytes so native code never receives stale off-heap memory from prior allocations",
       "Both operations trigger a native SIGSEGV and produce an hs_err_pid log because off-heap memory has no Java safety checks",
       "Both fail safely with Java exceptions (WrongThreadException, IllegalStateException) instead of crashing the JVM",
       "The JVM automatically promotes the confined Arena into an Arena.ofShared() and defers freeing the segment until finalization"],ans:2,
 exp:`Project Panama FFM enforces temporal and thread-confinement safety in Java: cross-thread access on a confined Arena throws WrongThreadException and use-after-close throws IllegalStateException—eliminating whole classes of C use-after-free crashes.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'jni-d-01',title:`Works on Linux CI, crashes with UnsatisfiedLinkError on macOS developer laptops`,
 symptom:`Exception in thread "main" java.lang.UnsatisfiedLinkError:
  Can't load library: /app/native/libfastcodec.so
  (works on Ubuntu x86_64; fails on macOS Apple Silicon M3)`,
 file:`CodecLoader.java`,lang:`java`,code:`public final class CodecLoader {
    static {
        // look here: hardcoded Linux filename and architecture
        System.load(Path.of("native/libfastcodec.so").toAbsolutePath().toString());
    }
}`,
 opts:["macOS does not support JNI native libraries at all and requires switching the codebase to pure-Java JNA",
       "The hardcoded Linux .so ignores OS/arch naming and format; bundle .so/.dylib/.dll per platform and detect OS/arch",
       "System.load can only load libraries from /usr/lib; moving libfastcodec.so into /usr/lib will make it run on macOS ARM64",
       "The macOS JVM requires running javac -h on the developer laptop before System.load can open any shared object file"],ans:1,
 exp:`Linux ELF x86_64 .so files cannot load on macOS ARM64 (which requires Mach-O .dylib built for arm64). Either use System.loadLibrary("fastcodec") with platform-specific directories or bundle OS/arch binaries in the JAR and extract the matching one.`},

{id:'jni-d-02',title:`Random SIGSEGV inside native callbacks from a C++ thread pool`,
 symptom:`# SIGSEGV (0xb) at pc=0x00007f5a12304118
# Problematic frame: V [libjvm.so+0x8a4118]  jni_CallVoidMethod+0x48
# Current thread: native C++ std::thread "decoder-pool-2" (not attached!)`,
 file:`callback_bridge.cpp`,lang:`java`,code:`static JNIEnv *g_env = nullptr;   // look here: saved during init on Java main thread
static jobject g_cb = nullptr;

extern "C" JNIEXPORT void JNICALL Java_com_acme_Bridge_register(JNIEnv *env, jobject self, jobject cb) {
    g_env = env;
    g_cb = env->NewGlobalRef(cb);
}
void on_frame_decoded(int id) { g_env->CallVoidMethod(g_cb, onFrameId, id); }`,
 opts:["NewGlobalRef cannot be used with callback interfaces; store the raw local jobject directly instead",
       "CallVoidMethod requires -Xcheck:jni to be disabled in production because debug checks race on C++ threads",
       "The C++ std::thread needs a std::mutex around g_env so only one native worker invokes CallVoidMethod at a time",
       "JNIEnv* is thread-local; cache JavaVM* in JNI_OnLoad and AttachCurrentThread on each C++ worker"],ans:3,
 exp:`Using one thread's JNIEnv* from another OS thread (even under a mutex) corrupts HotSpot thread state and crashes inside libjvm.so. Cache JavaVM*, attach each worker thread once via AttachCurrentThread, and detach on thread exit.`},

{id:'jni-d-03',title:`Native batch parser aborts with local reference table overflow`,
 symptom:`JNI ERROR (app bug): local reference table overflow (max=512)
local reference table dump:
  Last 10 entries (of 512): java.lang.String "record-511" ...`,
 file:`record_parser.c`,lang:`java`,code:`JNIEXPORT void JNICALL Java_com_acme_Parser_parseAll(JNIEnv *env, jobject self, jobject list, jint count) {
    for (int i = 0; i < count; i++) {
        // look here: local ref allocated every iteration, never released until function returns
        jstring s = (*env)->NewStringUTF(env, next_record(i));
        (*env)->CallBooleanMethod(env, list, addId, s);
    }
}`,
 opts:["Each NewStringUTF holds a local ref until return; DeleteLocalRef each one or use PushLocalFrame/PopLocalFrame",
       "Java ArrayList.add cannot hold more than 512 strings created from native code unless -XX:MaxDirectMemorySize is increased",
       "NewStringUTF allocates permanent global references by default, so you must call DeleteGlobalRef on every returned jstring",
       "The JNI loop runs too fast for the garbage collector; inserting Thread.sleep(1) every 100 items drains the local reference table"],ans:0,
 exp:`JNI local references stay pinned in the frame's local ref table until the native call returns. Calling DeleteLocalRef(env, s) or bounding iterations with PushLocalFrame/PopLocalFrame keeps local reference usage at O(1).`},

{id:'jni-d-04',title:`800 ms GC pause spikes whenever native compression runs on 8 MB payloads`,
 symptom:`[gc,safepoint] Safepoint "G1CollectForAllocation", Time since last: 1200ms,
  Reaching safepoint: 794.321 ms, Cleanup: 0.042 ms, Total: 801.105 ms
  (all worker threads parked waiting on thread "compress-7" in native critical region)`,
 file:`compress_jni.c`,lang:`java`,code:`JNIEXPORT jint JNICALL Java_com_acme_Codec_compress(JNIEnv *env, jobject self, jbyteArray in, jint len) {
    // look here: slow 800 ms compression runs while holding a GC critical pin
    jbyte *ptr = (*env)->GetPrimitiveArrayCritical(env, in, NULL);
    int outLen = slow_zstd_compress_level19(ptr, len);
    (*env)->ReleasePrimitiveArrayCritical(env, in, ptr, JNI_ABORT);
    return outLen;
}`,
 opts:["Level-19 zstd compression overwrites the Java heap header because JNI_ABORT fails to unlock the pinned byte array",
       "G1GC cannot collect regions while any Java byte[] exists; switching from byte[] to short[] eliminates the safepoint wait",
       "GetPrimitiveArrayCritical blocks GC for the whole compression; use a Direct ByteBuffer or GetByteArrayRegion",
       "GetPrimitiveArrayCritical leaks 8 MB of off-heap RAM per call, forcing HotSpot into continuous full stop-the-world GC cycles"],ans:2,
 exp:`Holding GetPrimitiveArrayCritical across long-running work prevents the JVM from reaching a GC safepoint for the entire duration. Use a pooled Direct ByteBuffer (zero-copy, no GC pin) or copy with GetByteArrayRegion before running slow work.`},

{id:'jni-d-05',title:`JVM aborts with FATAL ERROR under -Xcheck:jni after a Java callback throws`,
 symptom:`FATAL ERROR in native method: JNI call made without checking exceptions when required to from CallObjectMethod
    at com.acme.codec.Bridge.transform(Native Method)
    at com.acme.codec.Service.handle(Service.java:64)`,
 file:`transform_jni.c`,lang:`java`,code:`JNIEXPORT jstring JNICALL Java_com_acme_codec_Bridge_transform(JNIEnv *env, jobject self, jobject fn, jstring in) {
    jobject res = (*env)->CallObjectMethod(env, fn, applyId, in);
    // look here: fn.apply() threw IllegalArgumentException, yet JNI calls continue!
    jclass cls = (*env)->GetObjectClass(env, res);
    return (*env)->NewStringUTF(env, "ok");
}`,
 opts:["CallObjectMethod left a pending exception; call ExceptionCheck() at once, clean up and return before more JNI",
       "CallObjectMethod does not support returning jstring instances; switch to CallStaticObjectMethod so exceptions clear automatically",
       "GetObjectClass cannot be invoked inside a native method that also returns a jstring unless -Xcheck:jni is turned off in production",
       "NewStringUTF is incompatible with IllegalArgumentException; catch the exception in C using try/catch(IllegalArgumentException)"],ans:0,
 exp:`JNI sets a pending exception flag rather than unwinding C. Calling GetObjectClass or NewStringUTF while an exception is pending is illegal and caught immediately by -Xcheck:jni. Always check ExceptionCheck() and exit (or ExceptionClear()) first.`},

{id:'jni-d-06',title:`Service crashes with "double free detected in tcache 2" under load`,
 symptom:`free(): double free detected in tcache 2
Aborted (core dumped)
Native frame: C [libfastcodec_swig.so+0x92f0] Java_com_acme_swig_fastcodecJNI_delete_1Filter+0x20`,
 file:`pipeline.i`,lang:`java`,code:`// C++ API: void Pipeline::addFilter(Filter *ownedFilter); // Pipeline deletes ownedFilter!
%include "Filter.hpp"
%include "Pipeline.hpp"
// look here: no ownership transfer typemap when Java passes Filter to Pipeline::addFilter`,
 opts:["SWIG's generated delete_Filter calls free() instead of C++ delete[], which triggers tcache corruption on every Linux allocator",
       "Pipeline::addFilter is missing %feature(\"director\"), causing SWIG to allocate two separate Java proxies for every Filter",
       "Both C++ Pipeline and Java's SWIG proxy (swigCMemOwn=true) delete the same Filter*; apply a DISOWN typemap to ownedFilter",
       "tcache corruption happens because glibc malloc is not thread-safe; wrap every SWIG delete() call in a Java synchronized block"],ans:2,
 exp:`When Java constructs Filter, swigCMemOwn is true. Passing it to Pipeline::addFilter without %apply SWIGTYPE *DISOWN { Filter *ownedFilter } leaves Java owning the pointer too, so both C++ and Java free the same memory.`},

{id:'jni-d-07',title:`JVM terminates silently with SIGABRT on malformed user input`,
 symptom:`terminate called after throwing an instance of 'std::length_error'
  what():  frame header length exceeds 16MB limit
Aborted (core dumped)   # Java try/catch(Exception e) never ran!`,
 file:`codec_jni.cpp`,lang:`java`,code:`extern "C" JNIEXPORT jint JNICALL Java_com_acme_Codec_parse(
        JNIEnv *env, jobject self, jlong ptr, jint len) {
    auto *engine = reinterpret_cast<CodecEngine *>(ptr);
    // look here: C++ throws std::length_error straight across extern "C"
    return engine->parseFrame(len);
}`,
 opts:["Java try/catch(Exception) missed std::length_error because it inherits from java.lang.Error and requires catch(Throwable)",
       "The C++ library was compiled without -fexceptions; adding -fexceptions lets HotSpot unwind std::length_error into Java automatically",
       "reinterpret_cast<CodecEngine*>(ptr) invalidates C++ RTTI tables, preventing the JVM from printing a Java stack trace",
       "Uncaught C++ exceptions cannot cross extern \"C\" into JVM frames; wrap the call in try/catch(...) and invoke env->ThrowNew"],ans:3,
 exp:`C++ stack unwinding across a JNI boundary calls std::terminate and aborts the JVM immediately. Every C++ JNI entry point (or SWIG %exception block) must catch all C++ exceptions and convert them with ThrowNew.`},

{id:'jni-d-08',title:`Container OOM-killed at 4 GB RSS while Java heap stays flat at 300 MB`,
 symptom:`dmesg: Out of memory: Killed process 4210 (java) total-vm:6120MB, anon-rss:3980MB
jstat -gc 4210: Heap used = 298 MB / 1024 MB (-Xmx1g)
jcmd 4210 VM.native_memory summary.diff: Total committed diff = +1.8 MB over 2 hours`,
 file:`decoder_jni.cpp`,lang:`java`,code:`extern "C" JNIEXPORT jint JNICALL Java_com_acme_Decoder_step(JNIEnv *env, jobject self, jint bytes) {
    // look here: allocated via C++ new[], never freed on early error returns
    uint8_t *scratch = new uint8_t[bytes];
    if (!decode_into(scratch, bytes)) return -1;
    delete[] scratch;
    return bytes;
}`,
 opts:["The JVM heap limit -Xmx1g is too small for the container, forcing HotSpot to spill Java objects into anonymous Linux swap",
       "A native C++ leak on the error path, invisible to NMT; use RAII (vector/unique_ptr) and confirm with ASan or jemalloc",
       "jcmd VM.native_memory only reports leaks after a Full GC, so adding -XX:+ExplicitGCInvokesConcurrent will release the 3.7 GB",
       "Direct ByteBuffers leaked inside java.nio; lowering -XX:MaxDirectMemorySize=256m will prevent the container OOM-kill"],ans:1,
 exp:`Flat Java heap plus flat NMT diff proves the 3.7 GB growth is raw C/C++ allocation outside JVM tracking. Replacing manual new[]/delete[] with RAII (std::vector or std::unique_ptr) guarantees cleanup on every return path.`},

{id:'jni-d-09',title:`HotSpot crashes in JIT-compiled Java code after adding a native crash-reporter SDK`,
 symptom:`# SIGSEGV (0xb) at pc=0x00007f90184420a0
# Problematic frame:
# J 4812 c2 com.acme.OrderService.findName(Lcom/acme/Order;)Ljava/lang/String;
# Note: libcrashsdk.so called sigaction(SIGSEGV, ...) during JNI_OnLoad`,
 file:`start.sh`,lang:`sh`,code:`#!/usr/bin/env bash
# look here: libcrashsdk.so overwrites HotSpot's SIGSEGV handler without signal chaining
java -Djava.library.path=/opt/app/native -jar /opt/app/order-service.jar`,
 opts:["The C2 JIT compiler generated invalid machine code for findName; exclude OrderService with -XX:CompileCommand=exclude",
       "OrderService.findName threw a NullPointerException inside a synchronized block, which HotSpot turns into SIGSEGV by design",
       "libcrashsdk.so replaced HotSpot's SIGSEGV handler for implicit null checks; LD_PRELOAD libjsig.so to chain signals",
       "JNI_OnLoad is not allowed to link against POSIX libc functions; move sigaction() into a background pthread instead"],ans:2,
 exp:`HotSpot uses SIGSEGV internally for fast implicit null checks in JIT-compiled code. When libcrashsdk.so overwrites the SIGSEGV handler, a normal null dereference in Java crashes the JVM. Preloading $JAVA_HOME/lib/libjsig.so chains both handlers safely.`},

{id:'jni-d-10',title:`Native library loads on Ubuntu 24.04 dev machines but fails on Alpine and RHEL 8 pods`,
 symptom:`java.lang.UnsatisfiedLinkError: /tmp/libfastcodec.so:
  /lib64/libc.so.6: version 'GLIBC_2.38' not found (required by /tmp/libfastcodec.so)
# On Alpine (musl): Error relocating /tmp/libfastcodec.so: __isoc23_strtol: symbol not found`,
 file:`build_native.sh`,lang:`sh`,code:`#!/usr/bin/env bash
# look here: built directly on Ubuntu 24.04 (glibc 2.39) and shipped to older glibc & musl pods
g++ -O2 -shared -fPIC src/codec.cpp src/jni_wrap.cpp -o dist/libfastcodec.so`,
 opts:["The .so needs glibc 2.38+ symbols missing on RHEL 8 and is not musl-compatible; build on an older glibc (plus musl)",
       "The JVM temp directory /tmp is missing execute permissions, causing glibc to report missing GLIBC_2.38 symbol versions",
       "Compiling with -O2 strips libc compatibility shims; switching to -O0 makes one .so compatible with both glibc and musl",
       "UnsatisfiedLinkError means System.loadLibrary could not locate dist/libfastcodec.so because -Djava.library.path was omitted"],ans:0,
 exp:`Shared libraries record minimum glibc symbol versions from the build host (GLIBC_2.38 on Ubuntu 24.04), breaking older Linux distros, and glibc binaries are ABI-incompatible with Alpine's musl libc. Build release binaries in an older manylinux/glibc baseline container and produce a separate musl build if supporting Alpine.`}
];
