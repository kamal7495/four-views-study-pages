# Rebuilding this lesson

Chapter sources are the `chapters/*.json` files and `lesson.json`. Rebuild with the NthView
copy kept in the study pages project:

```sh
N=~/four-views-study-pages  # the lesson now lives inside it
$N/.tools/node/bin/node $N/src/vendor/nthview/scripts/build-lesson.js $N/spring-and-spring-boot
# the build resets the gallery link; point it back at the hosted gallery:
sed -i '' 's#href="../../index.html"#href="https://patrickp1702.github.io/NthView/"#' index.html
```
