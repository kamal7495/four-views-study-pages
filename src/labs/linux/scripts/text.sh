set -u
cd /tmp
# a synthetic access log: 2,000 lines, deterministic
awk 'BEGIN{srand(7); split("/home /api/orders /api/users /static/app.js /login /api/orders/42 /health",p," "); split("200 200 200 200 404 500 301",s," "); for(i=1;i<=2000;i++){ip="10.0." int(rand()*4) "." int(rand()*20); k=int(rand()*7)+1; st=s[int(rand()*7)+1]; if(p[k]=="/health") st=200; printf "%s - - [24/Nov/2026:10:%02d:%02d] \"GET %s HTTP/1.1\" %s %d\n", ip, int(i/34), i%60, p[k], st, int(rand()*5000)}}' > access.log
echo "log: $(wc -l < access.log) lines, first line:"; head -1 access.log
echo "== grep, counting and filtering =="
echo "lines with status 500: $(grep -c '" 500 ' access.log); not 200: $(grep -vc '" 200 ' access.log)"
echo "== the classic pipeline: top paths =="
awk '{print $6}' access.log | sort | uniq -c | sort -rn | head -4
echo "== status codes per path with awk =="
awk '{n[$6" "$8]++} END{for(k in n) print n[k], k}' access.log | sort -rn | head -4
echo "== cut and tr: unique client networks =="
cut -d. -f1-3 access.log | cut -d' ' -f1 | sort -u | wc -l
echo "== sed: rewrite and print ranges =="
sed -n '2,3p' access.log | cut -c1-60
sed 's/10\.0\./net-/' access.log | head -2 | cut -c1-40
echo "== bytes: sum, average, maximum =="
awk '{b=$NF; s+=b; if(b>m)m=b} END{printf "total %d bytes, mean %.0f, max %d\n", s, s/NR, m}' access.log
echo "== sort numerically, not alphabetically =="
printf '10\n9\n100\n' | sort | tr '\n' ' '; echo "<- text order"; printf '10\n9\n100\n' | sort -n | tr '\n' ' '; echo "<- numeric order"
echo "== pipelines and exit codes =="
grep -q ' 418 ' access.log; echo "grep -q for a missing code exits with status $?"
