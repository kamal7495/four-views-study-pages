#!/bin/sh
# Compiles for Java 17 (--release 17) and records every output the page quotes into out/all.txt.
# Runs on the JDK in JAVA_HOME (the lab uses Temurin 17 from .tools/jdk17); the first output line records which.
set -e
cd "$(dirname "$0")"
JH="${JAVA_HOME:-$(/usr/libexec/java_home 2>/dev/null || dirname "$(dirname "$(command -v java)")")}"
rm -rf out; mkdir -p out/mods out/dbg
alarm() { perl -e 'alarm shift; exec @ARGV' "$@"; }
javac --release 17 -Xlint:all -d out/mods/ledger.app $(find ledger.app -name '*.java')
javac --release 17 -Xlint:none -d out/dbg dbg/Debug.java
{
echo "## jdk"; java -version 2>&1 | head -1
for m in events validate run saturate modules sizing; do echo "## $m"; alarm 120 java --module-path out/mods -m ledger.app/ledger.Main $m 2>&1; done
echo "## encapsulation"; javac --release 17 --module-path out/mods -d out/mods/report.app $(find report.app -name '*.java') 2>&1 | head -6 || true
echo "## jlink"
jlink --module-path out/mods --add-modules ledger.app --output out/runtime --strip-debug --no-header-files --no-man-pages --compress=2
echo "image size: $(du -sh out/runtime | cut -f1); full JDK: $(du -sh "$JH" | cut -f1)"
echo "modules in the image:"; out/runtime/bin/java --list-modules | tr '\n' ' '; echo
echo "run on the image:"; alarm 60 out/runtime/bin/java -m ledger.app/ledger.Main validate | head -3
echo "## gc"
for gc in "-XX:+UseG1GC" "-XX:+UseZGC" "-XX:+UseSerialGC"; do
  name=$(echo $gc | sed 's/-XX:+Use//'); echo "== $name  (-Xmx256m)"
  alarm 60 java $gc -Xmx256m -Xlog:gc*:file=out/gc-$name.log -cp out/mods/ledger.app ledger.Main alloc 2>&1
  echo "GC cycles logged: $(grep -o 'GC([0-9]*)' out/gc-$name.log | sort -u | wc -l | tr -d ' ')   pause events: $(grep -c 'Pause' out/gc-$name.log || true)"
  grep -m2 'Pause\|Collection' out/gc-$name.log || true
  awk '/Pause/ { v=$NF; if (v ~ /ms$/) { sub("ms","",v); x=v+0 } else if (v ~ /s$/) { sub("s","",v); x=v*1000 } else next; if (x>m) m=x } END { printf "longest pause: %.3f ms\n", m }' out/gc-$name.log
done
echo "## jfr"
alarm 60 java -Xmx256m -XX:StartFlightRecording=filename=out/alloc.jfr,settings=default -cp out/mods/ledger.app ledger.Main alloc 2>&1 | grep -v "^\[" | head -2
"$JH/bin/jfr" summary out/alloc.jfr | sed -n '1,14p'
"$JH/bin/jfr" summary out/alloc.jfr | grep -E "jdk.GarbageCollection |jdk.GCPhasePause |jdk.ObjectAllocationSample "
echo "## jcmd"
java -Xmx256m -cp out/mods/ledger.app ledger.Main hold & PID=$!
sleep 2
jcmd $PID VM.version | head -3; jcmd $PID GC.heap_info | head -6; echo "threads in the dump: $(jcmd $PID Thread.print | grep -c '^"')"
kill $PID 2>/dev/null || true
for c in pollution visibility aslist commonpool directbuffer reflection reflection-opens listof dateformat metaspace; do
  case $c in
    commonpool) flags="-Djava.util.concurrent.ForkJoinPool.common.parallelism=3"; arg=$c;;
    directbuffer) flags="-XX:MaxDirectMemorySize=64m"; arg=$c;;
    reflection-opens) flags="--add-opens java.base/java.lang=ALL-UNNAMED"; arg=reflection;;
    metaspace) flags="-XX:MaxMetaspaceSize=24m"; arg=$c;;
    *) flags=""; arg=$c;;
  esac
  echo "## debug-$c"; alarm 60 java $flags -cp out/dbg Debug $arg 2>&1 | head -8 || true
done
} > out/all.txt 2>&1
echo "wrote out/all.txt"
