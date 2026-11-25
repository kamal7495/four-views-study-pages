#!/bin/sh
# Assembles a static site for hosting (for example on Vercel) in ./site: the library (index.html), every study page and the Spring lesson.
# Run ./build-all.sh first. The library keeps progress in each visitor's own browser (localStorage); there is no server and no account.
set -e
cd "$(dirname "$0")"
rm -rf site && mkdir -p site/spring-and-spring-boot
cp index.html site/
for f in *.html; do [ "$f" = index.html ] || cp "$f" site/; done
LESSON="${LESSON_DIR:-$HOME/spring-and-spring-boot}"
if [ -d "$LESSON/chapters" ]; then
  cp "$LESSON/index.html" site/spring-and-spring-boot/; cp -R "$LESSON/chapters" site/spring-and-spring-boot/
  sed -i.bak 's#\.\./spring-and-spring-boot/#spring-and-spring-boot/#g' site/index.html && rm -f site/index.html.bak
else
  echo "note: Spring lesson not found at $LESSON; its link will be broken"
fi
cat > site/vercel.json <<'JSON'
{
  "cleanUrls": true,
  "trailingSlash": false,
  "headers": [
    { "source": "/(.*)", "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Referrer-Policy", "value": "no-referrer" },
      { "key": "X-Frame-Options", "value": "SAMEORIGIN" }
    ] }
  ]
}
JSON
echo "site/: $(ls site/*.html | wc -l) pages, $(du -sh site | cut -f1)"
