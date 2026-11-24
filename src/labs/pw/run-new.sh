#!/bin/sh
# Checks the Playwright 1.62-1.65 features against the stand-in app. Needs: node from .tools, PLAYWRIGHT_BROWSERS_PATH=.tools/pw-browsers, `npx playwright install chromium`.
cd "$(dirname "$0")"; mkdir -p out
C="npx playwright test -c playwright.new.config.ts"
{
echo "== ariaSnapshotJSON"; $C features.spec.ts 2>&1 | grep -E "ARIA_JSON|^\[\{"
for s in immediate isolated; do echo "== retryStrategy: $s"; STRATEGY=$s $C order.spec.ts 2>&1 | grep -E "^\s+(✓|✘)|flaky|passed" | sed -E 's/ \([0-9.]+m?s\)//; s/\[chromium\] › new\/order.spec.ts:[0-9:]+ › //'; done
echo "== --shuffle with --fully-parallel (workers 1, retries 0, order of passing tests)"; for i in 1 2 3; do $C order.spec.ts --shuffle --fully-parallel --retries=0 2>&1 | grep -E "^\s+✓" | sed -E 's/.*› ([A-C])[^›]*$/\1/' | tr '\n' ' '; echo; done
echo "== default order without --shuffle"; $C order.spec.ts --retries=0 2>&1 | grep -E "^\s+✓" | sed -E 's/.*› ([A-C])[^›]*$/\1/' | tr '\n' ' '; echo
echo "== --shard=3/3 when only one test exists"; $C features.spec.ts --shard=3/3 >/tmp/pw-shard.txt 2>&1; echo "exit status: $?"; head -3 /tmp/pw-shard.txt
} > out/new.txt 2>&1
cat out/new.txt
