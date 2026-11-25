// Builds data-2-steps.js from the lab code and its recorded output (src/labs/restapi).
const fs = require('fs'), path = require('path');
const LAB = path.join(__dirname, '..', 'labs', 'restapi');
const rd = f => fs.readFileSync(path.join(LAB, f), 'utf8').replace(/\s+$/, '');
const out = {};
const NAMES = 'verbs|errors|idempotency|paging|caching|versioning|auth|ratelimit|contract|statuses|debug';
rd('out/all.txt').split(new RegExp('^## (' + NAMES + ')\\n', 'm')).slice(1).reduce((k, v, i, a) => { if (i % 2 === 0) out[v] = a[i + 1].replace(/\s+$/, ''); return k; }, 0);
const cut = (src, a, b) => { const i = src.indexOf(a), j = b ? src.indexOf(b, i + a.length) : src.length; if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j).replace(/\s+$/, ''); };
const esc = s => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/<\/script/gi, '<\\/script');
const f = (name, code, lang) => ({ name, lang: lang || 'py', code });
const cmdf = n => f('cmds/' + n + '.py', rd('cmds/' + n + '.py'));
const run = c => '$ python lab.py ' + c + '\n' + out[c];
const app = rd('app.py');
const steps = [
 { title: 'Call a real API: resources, verbs and what repeating them does',
   what: 'Start the lab\'s Orders API (a FastAPI service, in-memory, on port 8791) and send real HTTP requests: create, read, patch, delete and replace an order, then repeat requests to see which methods are safe and which are idempotent. Predict how many orders three identical POSTs create and what a second DELETE returns.',
   files: [f('app.py (the service, first half)', cut(app, 'SECRET =', '@app.get("/v1/orders")')), cmdf('verbs')],
   hood: 'POST returned 201 with a Location header, GET returned the order with an ETag, and the same PATCH twice left the status at "paid" and the version at 2. Three identical POSTs took the order count from 1 to 4, so POST is neither safe nor idempotent; three GETs returned identical bodies; DELETE returned 204 the first time and 404 the second, the same final state with a different status code. PUT replaced the items and returned a new ETag.',
   run: { cmd: run('verbs') } },
 { title: 'Return the right status and one error format',
   what: 'Trigger eight different failures (no token, a forged token, a missing scope, malformed JSON, invalid values, an unknown id, a wrong id type and an invalid enum) and look at the status code and the body of each. The service turns every error, including FastAPI\'s validation errors, into application/problem+json. Predict which failures are 401, 403, 404 and 422.',
   files: [f('app.py (error handling)', cut(app, 'def problem', 'class Item') + '\n...\n' + cut(app, 'class ApiError', 'def user')), cmdf('errors')],
   hood: 'A missing or forged token gave 401 with WWW-Authenticate: Bearer; a valid read-only token on POST gave 403; an unknown id gave 404; invalid values, an unsupported status value, a wrong id type and even malformed JSON gave 422 with an errors array naming the field (FastAPI treats malformed JSON as 422, where some APIs use 400). All bodies shared one shape with type, title, status, detail and instance.',
   run: { cmd: run('errors') } },
 { title: 'Make a retried POST safe with an idempotency key',
   what: 'Make the server answer slowly (1.0 s) while the client gives up after 0.3 s and retries, once without and once with an Idempotency-Key, then reuse a key with a different body and with a different caller. Predict how many orders each pair of attempts creates.',
   files: [f('app.py (create with an idempotency key)', cut(app, '@app.post("/v1/orders"', '@app.get("/v1/orders")')), cmdf('idempotency')],
   hood: 'Without a key both timed-out attempts reached the server, and 2 orders were created. With the key the first attempt created the order and the retry was answered from the stored key, so only 1 order existed, and a later request with the same key returned 200 with Idempotent-Replay: true and the same Location. The same key with a different body returned 422 "Idempotency key reused", and the same key from another caller (bob) created his own order, because keys are scoped to the caller.',
   run: { cmd: run('idempotency') } },
 { title: 'Page through data that changes',
   what: 'Create 12 orders, read them in pages of 5 with offset pagination while one order is deleted and one is added between requests, then repeat with cursor pagination, and test the page-size bound. Predict which method skips or repeats a row.',
   files: [f('app.py (offset and cursor lists)', cut(app, '@app.get("/v1/orders")', '@app.get("/v1/orders/{oid}")')), cmdf('paging')],
   hood: 'With offset pagination the pages were [1, 2, 3, 4, 5] and, after id 2 was deleted and a new order added, [7, 8, 9, 10, 11]: id 6 was never seen. With cursor pagination the pages were [1..5], [6..10] and [11, 12, 13] and every id appeared exactly once (no skips, no duplicates). A limit of 500 was rejected with 422 because page size is bounded to 1 to 50.',
   run: { cmd: run('paging') } },
 { title: 'Cache with ETags and stop lost updates with If-Match',
   what: 'Read an order with an ETag and repeat the read with If-None-Match, change the order and repeat, then let two clients read the same ETag and both try to PUT, and finally PUT with no precondition. Predict the status codes for the conditional GET and for the three writers.',
   files: [f('app.py (ETag, If-Match)', cut(app, '@app.get("/v1/orders/{oid}")', '@app.get("/v1/insecure/orders/{oid}")') + '\n...\n' + cut(app, '@app.put("/v1/orders/{oid}")', '@app.patch("/v1/orders/{oid}")')), cmdf('caching')],
   hood: 'The first GET returned 200 with an ETag and Cache-Control: private, max-age=0, must-revalidate; the repeat with If-None-Match returned 304 with no body (0 bytes against 88); after a PATCH the old validator no longer matched and a full 200 with a new ETag came back. Of two clients holding the same ETag, A\'s PUT returned 200, B\'s returned 412 Precondition Failed because the order had changed, and a PUT with no If-Match returned 428 Precondition Required.',
   run: { cmd: run('caching') } },
 { title: 'Evolve the API: additive changes and a breaking v2',
   what: 'Read the same order from /v1 and /v2 (v2 renames customer to customer_id and items to lines), read the deprecation headers, run a client written against v1 on both, and add a field to v1. Predict which change breaks the client.',
   files: [f('app.py (v2 and the deprecation header)', cut(app, '@app.middleware("http")', '@app.post("/v1/orders"') + '\n...\n' + cut(app, '@app.get("/v2/orders/{oid}")', 'BUCKETS = {}')), cmdf('versioning')],
   hood: 'v1 responses carried Deprecation: true, Sunset: Wed, 30 Jun 2027 00:00:00 GMT and Link: </v2/orders>; rel="successor-version". The v1 client worked on v1 (customer=Acme, 1 line), failed on v2 with KeyError: \'customer\', and still worked after a new gift_wrap field was added to v1. Fields only in v1: customer and items; only in v2: customer_id and lines.',
   run: { cmd: run('versioning') } },
 { title: 'Authenticate, authorise, and find a broken object-level check',
   what: 'Send requests with no token, a read-only token and a token whose claims were edited, then compare a secure endpoint with a deliberately insecure one (no ownership check) by having alice ask for bob\'s order and by walking ids. The tokens are a hand-made HMAC scheme that only shows the shape; real systems use OAuth 2.0 and a vetted JWT library. Predict what alice can read on each endpoint.',
   files: [f('app.py (token, scope and ownership checks)', cut(app, 'def token', 'def problem') + '\n...\n' + cut(app, 'def user(', 'def etag') + '\n...\n' + cut(app, '@app.get("/v1/insecure/orders/{oid}")', '@app.put("/v1/orders/{oid}")')), cmdf('auth')],
   hood: 'Edited claims with the old signature got 401 "Invalid token signature"; no token got 401 with WWW-Authenticate; a read-only token on POST got 403. On the insecure endpoint alice read bob\'s order (200), and walking ids 1 to 3 read two orders, one not hers; the secure endpoint checked ownership and answered 404 for the same ids (200, 404, 404 when walking), which does not confirm that the ids exist.',
   run: { cmd: run('auth') } },
 { title: 'Limit the rate, and retry the right way',
   what: 'Hit a rate-limited endpoint (a token bucket of 5 with a refill of 2 a second) with 8 immediate requests and look at 429 and Retry-After, check a second caller\'s own bucket, then compare a tight retry loop with a client that honours Retry-After with jitter. Counts depend on timing, so the recorded run is shown.',
   files: [f('app.py (token bucket)', cut(app, 'BUCKETS = {}', '@app.post("/admin/reset")')), cmdf('ratelimit')],
   hood: 'Eight immediate requests gave [200, 200, 200, 200, 200, 429, 429, 429] and a 429 with Retry-After: 1; another caller\'s first request was answered because buckets are per caller. A tight loop of 200 requests in 0.12 s got 5 answers and 195 rejections, every one of which the server still had to parse and answer; the client that honoured Retry-After with jitter got its 15 answers with 20 requests (5 rejected) in 5.6 s.',
   run: { cmd: run('ratelimit') } },
 { title: 'Read the contract, diff it and test against it',
   what: 'Fetch the OpenAPI document that FastAPI generates from the code, list its paths and schemas, make three breaking edits to a copy (a new required field, a lowered maximum, a removed operation) and detect them with a small diff, then run a contract test of real requests. Predict how many breaking changes the diff finds.',
   files: [cmdf('contract')],
   hood: 'The generated document is OpenAPI 3.1.0 with 7 paths and the Item and OrderIn schemas carrying their length and range limits (qty from 1 to 100). The diff reported three breaking changes: a removed PATCH operation, Item.qty\'s maximum lowered from 100 to 10 and a new required field "currency"; comparing the document with itself reported none. The contract test sent 4 requests (200, 404, 422, 204) and found 0 mismatches against the documented behaviour.',
   run: { cmd: run('contract') } },
 { title: 'Compare the status codes your framework returns with the RFC',
   what: 'Send a GET to a POST-only path, a text/plain body, valid JSON, a missing field, malformed JSON and a 308 redirect to a small FastAPI app. Predict which codes the RFC defines and which the framework returns.',
   files: [cmdf('statuses')],
   hood: 'A GET on a POST-only path gave 405 with Allow: POST, a valid create gave 201 with Location /items/1 and the 308 redirect kept its target in Location. The text/plain body, the missing field and the malformed JSON all gave 422, where RFC 9110 defines 415 for an unsupported media type and 400 for malformed syntax.',
   run: { cmd: run('statuses') } }
];
let js = '/* ---------- BUILD data ---------- */\nvar STEPS=[\n';
js += steps.map(s => '{title:`' + esc(s.title) + '`,\n what:`' + esc(s.what) + '`,\n files:[' + s.files.map(x => '{name:`' + esc(x.name) + '`,lang:`' + x.lang + '`,code:`' + esc(x.code) + '`}').join(',\n  ') + '],\n hood:`' + esc(s.hood) + '`,\n run:{cmd:`' + esc(s.run.cmd) + '`}}').join(',\n\n');
js += '\n];\n';
fs.writeFileSync(path.join(__dirname, 'data-2-steps.js'), js);
console.log('wrote data-2-steps.js', js.length, 'bytes,', steps.length, 'steps');
