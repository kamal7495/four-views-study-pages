# Study pages

Self-contained HTML study pages, one subject each, in the "… in Four Views" format
(Learn, Build or Lab, Quiz, Debug), with extra tabs built from NthView views.

| Page | Extra tabs | Source |
| :- | :- | :- |
| `spring-in-four-views.html` | none | edited directly (no build step) |
| `angular-in-four-views.html` | Flow (Sequence) | `src/angular/` |
| `playwright-in-four-views.html` | Flow (Sequence) | `src/playwright/` |
| `git-and-gerrit-in-four-views.html` | Flow (Sequence) | `src/git/` |
| `better-english-in-four-views.html` | Town (Courier) | `src/english/` |
| `devops-in-four-views.html` | Flow (Sequence) | `src/devops/` |
| `aws-ai-practitioner-in-four-views.html` | Explore (Explorable) | `src/aif/` |
| `cyber-security-in-five-views.html` | Flow (Sequence), Roadmap | `src/cyber/` |
| `cucumber-bdd-in-four-views.html` | Flow (Sequence) | `src/cucumber/` |
| `system-design-in-four-views.html` | Explore (Explorable), Flow (Sequence) | `src/sysdesign/` |
| `software-architecture-in-four-views.html` | Map (Zoom Map), Decide (Scenario Quiz) | `src/architecture/` |

The NthView Spring lesson lives separately in `~/spring-and-spring-boot/`.

**Start at `index.html`**: the library of every page and the Spring lesson, plus a daily
spaced-repetition review of all quiz and debug questions (5 boxes: 1, 3, 7, 14 and 30 days;
progress is kept in the browser's localStorage). `src/hub/build.js` pulls the questions out of
each page, so rebuild after changing any page's quiz or debug data; `build-all.sh` does this last.
A question's review progress is keyed by a hash of its text, so editing a question starts it fresh.

## Published artifacts (private to you)

- Design Interview Coach: https://claude.ai/artifact/C9EjvK8G55hWy1uKi5Q5Xm (from `src/coach/design-interview-coach.html`; uses the `sample`, `db`, `user` and `dictation` capabilities, so it only gives feedback inside claude.ai)
- Library with synced review: https://claude.ai/artifact/T7BsVFcgcoBpcrfvRKpWhh (from `src/hub/out/four-views-library.html`)
- Page artifacts: listed in `src/hub/artifacts.json`. To update one, rebuild, then publish the page's HTML file to its URL.

The artifact library links to the page artifacts and keeps review progress in a private record
on your claude.ai account (the `db` capability, path `data/users/<you>/review`), so it follows you
across devices. The local `index.html` keeps progress in the browser only. The two are separate.

## Rebuild

```sh
./build-all.sh
```

Then open the HTML files in a browser. Never edit a generated page by hand; change its
source and rebuild. Each page's source is either:

- `data.js` (concepts, lab steps, quiz, debug cases) plus `build.js`, which drops the data
  into a shared engine template; or
- `<name>-base.html`, the page before any extra tab, for pages that are edited directly.

Extra tabs are NthView views: a JSON file (`sequence.json`, `explorable.json`,
`courier.json`) validated and embedded by `src/embed/embed.js`, which inlines the view's
`validate.js` and `view.js` from the NthView repository.

Validate a view's JSON before rebuilding, for example:

```sh
.tools/node/bin/node src/vendor/nthview/skills/nthview-sequence/scripts/validate.js src/devops/sequence.json
```

## Restoring the tools (not in git)

- **NthView** (`src/vendor/nthview`):
  `git clone https://github.com/patrickp1702/NthView.git src/vendor/nthview && git -C src/vendor/nthview checkout 7d393c3`
- **Node.js** (`.tools/node`): any Node 22 or newer works; `build-all.sh` falls back to `node`
  on the PATH. The copy here is Node 24.22.2 for macOS arm64 from nodejs.org.

## Labs

`src/labs/` holds the projects used to check the lab steps against real output:

- `spring/`: the Spring page lab (Spring Boot 4.1.2). `./mvnw test`
- `cucumber/`: the Cucumber page lab (Cucumber JVM 8.0.4). `./mvnw clean test`
- `book-tracker/`: the Angular page lab (Angular 22.2). `npm install`, then `npx ng test --watch=false`
- `sysdesign/`: the System Design lab (Postgres 17, Redis 7.4, Redpanda 26.2, Java 21). `./start.sh`, then `./mvnw -q exec:java -Dexec.args=seed` and each experiment (cache, stampede, idempotency, outbox, partitions, ratelimit, pool); `./stop.sh`. Recorded output: `RESULTS.txt`
- `architecture/`: the Architecture lab (Spring Boot 4.1, Spring Modulith 2.1). `./mvnw test`; C4 docs in `target/spring-modulith-docs`. Recorded output: `RESULTS.txt`
- `pw/`: the Playwright lab tests and a small stand-in app. `npm install`, `npx playwright install`, `npx playwright test`

## Checking a page

`src/harness/harness.js` clicks through every view in headless Chrome and reports counts,
scores and errors. Inject it into a copy of a page with
`<script src="harness.js"></script>` right after `<body>` and load it with
`--dump-dom`; the result appears in `<pre id="harness-result">`.
