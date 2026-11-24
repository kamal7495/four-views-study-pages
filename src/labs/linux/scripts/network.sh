echo "== names and addresses without any extra tools =="
echo "hostname: $(hostname); address: $(getent hosts $(hostname) | awk '{print $1}')"
echo "resolver: $(grep -m1 nameserver /etc/resolv.conf | awk '{print "nameserver " $2}')"
echo "service name 'web' resolves to: $(getent hosts web | awk '{print $1}')"
echo "unknown name: exit status $(getent hosts nosuchhost >/dev/null; echo $?) (2 means not found)"
echo "== an HTTP request by hand, with bash's /dev/tcp =="
exec 3<>/dev/tcp/web/80
printf 'GET / HTTP/1.0\r\nHost: web\r\n\r\n' >&3
head -1 <&3 | tr -d '\r'
exec 3>&-
echo "== a closed port =="
( exec 4<>/dev/tcp/web/81 ) 2>&1 | cut -c1-80 | head -1
echo "== what is listening, from /proc/net/tcp =="
echo "sockets in LISTEN state: $(awk 'NR>1 && $4=="0A"' /proc/net/tcp | wc -l) (only Docker's own DNS resolver on 127.0.0.11; this container runs no server)"
echo "== timeouts matter =="
start=$(date +%s%N); ( exec 5<>/dev/tcp/10.255.255.1/80 ) 2>/dev/null & P=$!; sleep 1; kill $P 2>/dev/null; wait $P 2>/dev/null; echo "a connection to an unreachable address was still hanging after 1 s (killed): always set a timeout"
timeout 1 bash -c 'exec 6<>/dev/tcp/10.255.255.1/80' 2>/dev/null; echo "with timeout 1: exit status $?"
