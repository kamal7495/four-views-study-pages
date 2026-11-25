/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'why',short:'Why',title:`What Playwright is`,
 body:[
  `Playwright is a browser automation library with a built-in test runner, [[@playwright/test]]. One API drives Chromium, Firefox and WebKit, and the same model is available for TypeScript, Python, Java and .NET.`,
  `It talks to the browser over a persistent connection and waits for elements to be ready before acting. Tests run in parallel, record traces, and produce a report, with no extra libraries.`],
 analogy:`If you know Selenium and JUnit, think of one tool that bundles the driver, the runner, the waiting logic and the reporting. The built-in auto-waiting replaces most hand-written explicit waits.`,
 codes:[
  {file:'tests/example.spec.ts',code:`import { test, expect } from '@playwright/test';

test('has title', async ({ page }) => {
  await page.goto('https://playwright.dev/');
  await expect(page).toHaveTitle(/Playwright/);
});`},
  {file:'The same idea in Java (library API)',code:`try (Playwright playwright = Playwright.create()) {
    Browser browser = playwright.chromium().launch();
    Page page = browser.newPage();
    page.navigate("https://playwright.dev/");
    assertThat(page).hasTitle(Pattern.compile("Playwright"));
}`}],
 say:`Playwright gives me cross-browser automation, auto-waiting, isolation, parallelism and tracing in one package.`},

{id:'fixtures',short:'Fixtures',title:`Tests and fixtures`,
 body:[
  `A test is a function that receives fixtures. The [[page]] fixture is a fresh page in a fresh browser context, created for that test and thrown away afterwards. Other built-ins include [[context]], [[browser]], [[request]] and [[browserName]].`,
  `Group tests with [[test.describe]] and share setup with [[test.beforeEach]]. Define your own fixtures with [[test.extend]] and tests ask for them by name.`],
 analogy:`Fixtures are dependency injection for tests, like JUnit 5 parameter resolvers. The runner builds what the test asks for and cleans up afterwards.`,
 codes:[{file:'fixtures.ts',code:`import { test as base } from '@playwright/test';
import { TodoPage } from './todo-page';

export const test = base.extend<{ todoPage: TodoPage }>({
  todoPage: async ({ page }, use) => {
    const todoPage = new TodoPage(page);
    await todoPage.goto();
    await use(todoPage);              // the test runs here
    // teardown code goes after use()
  },
});`}],
 say:`Each test gets a fresh browser context, so tests are isolated. Custom fixtures replace beforeEach boilerplate and clean up after themselves.`},

{id:'locators',short:'Locators',title:`Locators`,
 body:[
  `A locator describes how to find an element. Prefer queries that match what a user sees: [[getByRole]], [[getByLabel]], [[getByText]], [[getByPlaceholder]]. Use [[getByTestId]] when there is no good accessible handle, and CSS or XPath as a last resort.`,
  `Locators are lazy. Nothing is looked up until you act, and every action re-queries the page. Locators are strict: if one matches several elements when you act on it, Playwright throws instead of picking one.`],
 analogy:`A locator is a Supplier of an element, not the element itself. It is re-evaluated on every use, so it cannot go stale the way a held DOM reference can.`,
 codes:[{file:'locators.spec.ts',code:`await page.getByRole('button', { name: 'Sign in' }).click();
await page.getByLabel('Email').fill('ada@example.com');

// narrow a list down to one row, then act inside it
const row = page.getByRole('row').filter({ hasText: 'Dune' });
await row.getByRole('button', { name: 'Delete' }).click();

await expect(page.getByTestId('cart-count')).toHaveText('3');   // data-testid="cart-count"`}],
 say:`I locate elements the way a user would, by role, label and text. Locators are lazy and strict, so they re-query each time and fail loudly on ambiguity.`},

{id:'actions',short:'Auto-wait',title:`Actions and auto-waiting`,
 body:[
  `Actions such as [[click]], [[fill]], [[check]], [[selectOption]], [[press]] and [[hover]] wait automatically. Before a click, Playwright checks that the element is:`],
 steps:[
  `attached to the DOM`,
  `visible`,
  `stable, meaning not still moving in an animation`,
  `enabled`,
  `receiving events at its click point, so not covered by another element`],
 after:[`If the checks do not pass before the timeout, the action fails with a log of what it was waiting for. You rarely need a manual sleep.`],
 analogy:`The difference between Thread.sleep and a polling wait like Awaitility. Playwright polls for the condition and continues the moment it holds.`,
 codes:[{file:'actions.spec.ts',code:`// avoid: a fixed sleep is either too slow or too short
await page.waitForTimeout(3000);
await page.locator('#save').click();

// prefer: the click waits until the button is actionable
await page.getByRole('button', { name: 'Save' }).click();`}],
 say:`Actions auto-wait for the element to be visible, stable, enabled and unobstructed, so I almost never write sleeps.`},

{id:'assertions',short:'Assertions',title:`Web-first assertions`,
 body:[
  `[[await expect(locator).toBeVisible()]] and its relatives retry until the condition holds or the assertion timeout (5 seconds by default) runs out. Use them for anything the page has to catch up to.`,
  `A plain [[expect(value).toBe(...)]] on an already-read value does not retry. Reading first and asserting afterwards is the classic source of flaky tests.`],
 analogy:`Web-first assertions are Awaitility's await().until(...). The plain form is assertEquals on a value you already read.`,
 codes:[{file:'assertions.spec.ts',code:`// flaky: isVisible() answers once, immediately
expect(await page.getByText('Saved').isVisible()).toBe(true);

// reliable: retries until visible or timeout
await expect(page.getByText('Saved')).toBeVisible();

await expect(page).toHaveURL(/dashboard/);
await expect(page.getByRole('listitem')).toHaveCount(3);
await expect(page.getByRole('heading')).toHaveText('My books');`}],
 say:`I use web-first assertions that retry, never a read followed by a plain expect, because the page needs time to catch up.`},

{id:'isolation',short:'Isolation',title:`Isolation and logging in once`,
 body:[
  `Every test gets its own browser context: separate cookies, storage and cache, like a fresh incognito profile. Tests cannot leak state into each other, which is what lets them run in parallel.`,
  `To avoid logging in before every test, log in once in a setup project, save the session with [[storageState]], and let the other projects start from it.`],
 analogy:`A fresh context per test is like a fresh test database per test. A saved storage state is a snapshot you restore instead of rebuilding the same state each time.`,
 codes:[
  {file:'auth.setup.ts',code:`import { test as setup, expect } from '@playwright/test';

const authFile = 'playwright/.auth/user.json';

setup('authenticate', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.TEST_USER!);
  await page.getByLabel('Password').fill(process.env.TEST_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/dashboard');

  await page.context().storageState({ path: authFile });
});`},
  {file:'playwright.config.ts (projects)',code:`projects: [
  { name: 'setup', testMatch: /.*\\.setup\\.ts/ },
  {
    name: 'chromium',
    use: { ...devices['Desktop Chrome'], storageState: 'playwright/.auth/user.json' },
    dependencies: ['setup'],
  },
],`}],
 say:`Tests are isolated by browser context. I log in once in a setup project and reuse the saved storage state.`},

{id:'config',short:'Config',title:`Configuration and projects`,
 body:[
  `[[playwright.config.ts]] sets the defaults. [[projects]] run the same tests across browsers and devices. [[webServer]] starts your app before the tests and stops it afterwards. [[use]] holds options such as [[baseURL]], tracing and screenshots.`,
  `Test files run in parallel across workers. Tests inside one file run in order in a single worker, unless you set [[fullyParallel]].`,
  `Release notes show how fast the tool moves, so pin the version and read them before upgrading. A run on Playwright 1.65 with Chromium (the lab's new-features check, against the stand-in app) confirmed three items. locator.ariaSnapshotJSON() returned an array of nodes with role, name, checked and children (a list holding two listitems, each with a checkbox named after its book). testConfig.retryStrategy: 'isolated' moved a failed test's retry to the end of the run (order A, B, C, A retry #1) where the default 'immediate' ran it straight away (A, A retry #1, B, C). And --shuffle only reordered tests together with --fully-parallel (three runs gave B C, C B, B C against B C by default). One claim I could not reproduce: the 1.65 notes say a sharded run that matches no tests fails with 'No tests found' unless --pass-with-no-tests is passed, but in the lab --shard=4/4 and 2/2 on projects with one test file, and an empty shard 3/3, all exited 0 with no output, while a filter that matches no file failed with exit 1 and 'No tests found', so check your own setup. Four more items were run on 1.65. locator.within() resolved relative locators inside each parent: the third cell within each row gave ["A3","B3"], where the plain nth(2) over the page gave ["A3"]. locator.visible() matched one of two buttons (the hidden one was ignored). page.screenshot({ type: 'webp' }) produced a RIFF/WEBP file of 2,000 bytes against 8,213 for the PNG of the same page. And test.describe.configure({ lock }) kept tests that share a lock name from running together: two 600 ms tests on two workers overlapped without a lock and ran one after the other (about 1.5 s in total) with one. Two more were checked on 1.65: a click on a button inside an inert element waited and succeeded 901 ms in, once the inert attribute was removed at about 800 ms, and with the element permanently inert the click failed at its 1,500 ms timeout with 'element is inert'; and the installed playwright-core 1.65.0 still declares engines node >=20, although the release notes say Node.js 20 is no longer supported, so treat that as a support statement, not a hard block. Only these come from the release notes and were not run: the change to cookie matching (RFC 6265), the note that test.skip, test.fixme, test.fail and test.slow changed in how they take a description (the current API reference still lists the test.skip(condition, description) form, which ran fine, so read the reference for your version) and the bundled Playwright MCP.`],
 analogy:`Projects are like a build matrix: the same suite against several browsers or device profiles.`,
 codes:[{file:'playwright.config.ts',code:`export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200',
    reuseExistingServer: !process.env.CI,
  },
});`}],
 say:`The config defines projects for browsers and devices, starts the app with webServer, and records a trace on the first retry.`},

{id:'network',short:'Network',title:`Network control and API tests`,
 body:[
  `[[page.route]] intercepts requests so a test can stub a response, simulate an error or block a resource. That removes the backend from UI tests and makes them fast and deterministic.`,
  `The [[request]] fixture sends HTTP calls directly, without a browser. Use it to set up data, check a backend, or test an API on its own. When several routes match, the one registered last wins.`],
 analogy:`[[page.route]] is a mock server living inside the browser session, like WireMock. The [[request]] fixture is a plain HTTP client.`,
 codes:[{file:'books.spec.ts',code:`test('shows books from the API', async ({ page }) => {
  await page.route('**/api/books', route =>
    route.fulfill({ json: [{ id: 1, title: 'Dune', author: 'Frank Herbert' }] }));

  await page.goto('/');
  await expect(page.getByText('Dune')).toBeVisible();
});

test('API creates a book', async ({ request }) => {
  const res = await request.post('/api/books', {
    data: { title: 'Emma', author: 'Jane Austen' },
  });
  expect(res.status()).toBe(201);
});`}],
 say:`I mock the network with page.route for deterministic UI tests, and use the request fixture to test or seed the API directly.`},

{id:'debug',short:'Debugging',title:`Debugging, traces and CI`,
 body:[`Playwright ships its debugging tools with the runner:`],
 items:[
  `[[--ui]]: UI mode, a watch-mode window with a timeline and DOM snapshots for every action.`,
  `[[--debug]]: opens the inspector and steps through the test. [[page.pause()]] stops at one line.`,
  `[[Trace viewer]]: a recording with DOM snapshots, network, console and source for each step. Record it on the first retry in CI.`,
  `[[codegen]]: records your clicks into test code. Good for finding locators, not for final tests.`],
 after:[`In CI, install browsers with [[npx playwright install --with-deps]], keep the HTML report as an artifact, and use [[--shard=1/4]] to split a large suite across machines.`],
 analogy:`The trace viewer is a flight recorder: you replay the failed run step by step instead of trying to reproduce it.`,
 codes:[{file:'Terminal',lang:'log',code:`npx playwright test --ui
npx playwright test --debug
npx playwright test tests/books.spec.ts -g "adds a book"
npx playwright codegen http://localhost:4200
npx playwright show-report
npx playwright show-trace test-results/books-adds-a-book/trace.zip`}],
 say:`When a test fails in CI I open its trace to see the DOM, network and console at each step, instead of guessing from a log.`},

{id:'visual',short:'Visual',title:`Visual comparisons`,
 body:[
  `[[await expect(page).toHaveScreenshot()]] compares the page, or a single locator, with a stored baseline image. The first run writes the baseline. Later runs fail when the pixels differ beyond a threshold, and the report shows the expected image, the actual one and a diff.`,
  `Rendering differs between operating systems and browsers, so baselines are stored per browser and platform. Create and compare them in the same environment, usually the Docker image your CI uses. Hide areas that change on every run with [[mask]], and accept intended changes with [[--update-snapshots]].`],
 analogy:`A golden-file test: the first output is approved, and every later run is diffed against it.`,
 codes:[
  {file:'tests/visual.spec.ts',code:`test('book list looks right', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveScreenshot('book-list.png', {
    mask: [page.getByTestId('last-updated')],   // hide content that changes every run
    maxDiffPixelRatio: 0.01,                    // allow 1% of pixels to differ
  });
});`},
  {file:'Terminal',lang:'log',code:`npx playwright test tests/visual.spec.ts                      # first run writes the baseline
npx playwright test tests/visual.spec.ts --update-snapshots   # accept an intended change`}],
 say:`I use toHaveScreenshot for layout regressions, mask dynamic areas, and create baselines in the same Docker image that CI uses.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Install and configure`,
 what:`Inside your web project, run the installer. Pick TypeScript, a [[tests]] folder, and install the browsers. Then point the config at your app. The examples below test the book tracker from the Angular page, but any web app works.`,
 files:[{name:'playwright.config.ts',code:`import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
  },
});`}],
 hood:`The installer adds [[@playwright/test]], downloads browser binaries, and creates a config, an example test and, optionally, a CI workflow. [[webServer]] starts your dev server and waits for the URL before any test runs. [[baseURL]] lets tests write [[page.goto('/')]]. The generated [[tests/example.spec.ts]] has two tests against playwright.dev; delete it once you have your own.`,
 run:{cmd:`$ npm init playwright@latest
$ npx playwright test
Running 2 tests using 2 workers
  2 passed (3.2s)`}},

{title:`Your first real test`,
 what:`Open the app and check that the list heading appears. The page fixture gives each test a clean browser.`,
 files:[{name:'tests/books.spec.ts',code:`import { test, expect } from '@playwright/test';

test('shows the book list heading', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: /My books/ })).toBeVisible();
});`}],
 hood:`[[page.goto]] waits for the page to load. [[getByRole('heading')]] uses the accessibility tree, the same information a screen reader sees. [[toBeVisible]] is a web-first assertion: it retries until the heading appears or 5 seconds pass.`,
 run:{cmd:`$ npx playwright test
Running 1 test using 1 worker
  1 passed (2.1s)`}},

{title:`Find elements and interact`,
 what:`Tick a book as read and check that the unread count changes.`,
 files:[{name:'tests/books.spec.ts',code:`test('marks a book as read', async ({ page }) => {
  await page.goto('/');
  const heading = page.getByRole('heading', { name: /My books/ });
  await expect(heading).toContainText('1 unread');

  await page.getByRole('checkbox', { name: 'Neuromancer' }).check();

  await expect(heading).toContainText('0 unread');
});`}],
 hood:`The checkbox's accessible name comes from its wrapping label, so [[getByRole('checkbox', { name: 'Neuromancer' })]] finds it without any CSS. [[check()]] clicks and then verifies that the box really is checked. The final assertion retries while the framework updates the count.`},

{title:`Forms and validation`,
 what:`Fill the add-book form, submit it, and check the result. A second test covers the validation message.`,
 files:[{name:'tests/add-book.spec.ts',code:`test('adds a book', async ({ page }) => {
  const title = 'Emma ' + crypto.randomUUID().slice(0, 8);   // unique on every run
  await page.goto('/add');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Author').fill('Jane Austen');
  await page.getByRole('button', { name: 'Add book' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('checkbox', { name: title })).toBeVisible();
});

test('rejects a short title', async ({ page }) => {
  await page.goto('/add');
  await page.getByLabel('Title').fill('E');
  await page.getByLabel('Author').click();            // moves focus away, so the field counts as touched

  await expect(page.getByText('Title needs at least 2 characters.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add book' })).toBeDisabled();
});`}],
 hood:`[[fill]] sets the value and fires the input events a real user would. [[toHaveURL('/')]] is resolved against [[baseURL]] and retries through the redirect. Each test starts on a new page, so with the in-memory app the list begins fresh. Once the app saves to a real API, data survives between tests, runs and parallel browsers: with a fixed title like 'Emma', [[getByRole]] soon matches several rows and fails with a strict mode violation. A unique title per run keeps each test independent; [[Date.now()]] alone is not enough, because parallel workers can share the same millisecond.`},

{title:`Mock the network`,
 what:`If the app loads from an API, stub it so the data is the same on every run. The most recently registered route wins, so one test can override the default.`,
 files:[{name:'tests/books.spec.ts',code:`const books = [
  { id: 1, title: 'Dune', author: 'Frank Herbert', read: true },
  { id: 2, title: 'Neuromancer', author: 'William Gibson', read: false },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/books', route => route.fulfill({ json: books }));
});

test('shows the empty state', async ({ page }) => {
  await page.route('**/api/books', route => route.fulfill({ json: [] }));  // overrides the default

  await page.goto('/');

  await expect(page.getByText('No books yet.')).toBeVisible();
});`}],
 hood:`Routes are matched in reverse order of registration. [[route.fulfill]] answers the request without it ever reaching the network. The test now has no backend dependency and can simulate states that are hard to produce for real, such as an empty list or a 500 error.`},

{title:`Page objects and fixtures`,
 what:`Move repeated page knowledge into a class and hand it to tests as a fixture.`,
 files:[
  {name:'pages/add-book-page.ts',code:`import type { Page, Locator } from '@playwright/test';

export class AddBookPage {
  readonly title: Locator;
  readonly author: Locator;
  readonly submit: Locator;

  constructor(private readonly page: Page) {
    this.title = page.getByLabel('Title');
    this.author = page.getByLabel('Author');
    this.submit = page.getByRole('button', { name: 'Add book' });
  }

  async goto() {
    await this.page.goto('/add');
  }

  async add(title: string, author: string) {
    await this.title.fill(title);
    await this.author.fill(author);
    await this.submit.click();
  }
}`},
  {name:'fixtures.ts',code:`import { test as base } from '@playwright/test';
import { AddBookPage } from './pages/add-book-page';

export const test = base.extend<{ addBookPage: AddBookPage }>({
  addBookPage: async ({ page }, use) => {
    const addBookPage = new AddBookPage(page);
    await addBookPage.goto();
    await use(addBookPage);
  },
});

export { expect } from '@playwright/test';`},
  {name:'tests/add-book.spec.ts',code:`import { test, expect } from '../fixtures';

test('adds a book', async ({ page, addBookPage }) => {
  const title = 'Emma ' + crypto.randomUUID().slice(0, 8);
  await addBookPage.add(title, 'Jane Austen');

  await expect(page.getByRole('checkbox', { name: title })).toBeVisible();
});`}],
 hood:`The page object holds locators, not elements, so it stays valid as the page changes. The fixture creates the object and navigates before each test that asks for it. If the form markup changes, you fix one class instead of every test.`},

{title:`Several browsers, traces and screenshots`,
 what:`Run the same tests in Chromium, Firefox, WebKit and an emulated phone. Keep a trace and a screenshot for failures.`,
 files:[{name:'playwright.config.ts',code:`export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npm start', url: 'http://localhost:4200', reuseExistingServer: !process.env.CI },
});`}],
 hood:`Every project runs every test file, so four projects multiply the run count by four. A trace is recorded only when a failed test is retried, which keeps passing runs fast. Run a single browser with [[--project=firefox]]. The default worker count is half your CPU cores, so yours may differ. Verified with Playwright 1.65 (November 2026) in all four projects, against the Angular 22 book tracker and the Spring Boot 4 API. The device profiles set viewport, user agent and touch support.`,
 run:{cmd:`$ npx playwright test
Running 16 tests using 4 workers
  16 passed (21.2s)

$ npx playwright test --project=webkit`}},

{title:`Debug, report and run in CI`,
 what:`Use the tools that make a failure easy to understand, then run the suite on every push.`,
 files:[
  {name:'Terminal',lang:'log',code:`npx playwright test --ui              # watch mode with a timeline
npx playwright test --debug           # step through with the inspector
npx playwright show-report            # open the HTML report
npx playwright show-trace test-results/<test>/trace.zip`},
  {name:'.github/workflows/e2e.yml',lang:'log',code:`name: e2e
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: lts/*
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npx playwright test
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 14`}],
 hood:`[[install --with-deps]] also installs the operating-system libraries browsers need on a clean CI machine. The HTML report and traces are uploaded even when the run fails, which is when you need them. For a large suite, split it with [[--shard=1/4]] across parallel jobs.`}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'playwright-q-01',short:`Auto-waiting before a click`,
 q:`The Save button is disabled for the first second and then becomes enabled. What does this line do?`,
 file:`save.spec.ts`,code:`await page.getByRole('button', { name: 'Save' }).click();`,
 opts:["It fails immediately, because a disabled button is not actionable","It waits until the button is enabled, then clicks, within the timeout","It clicks the disabled button anyway and the app ignores the event","It skips the click, logs a warning about the disabled button and continues with the next step"],ans:1,
 exp:`Actions auto-wait for the element to be attached, visible, stable, enabled and able to receive events. If that does not happen before the timeout, the action fails with a log of what it was waiting for.`},
{id:'playwright-q-02',short:`Reading then asserting`,
 q:`Why is this assertion flaky on a slow machine?`,
 file:`saved.spec.ts`,code:`await page.getByRole('button', { name: 'Save' }).click();
expect(await page.getByText('Saved').isVisible()).toBe(true);`,
 opts:["[[isVisible()]] answers once, immediately, and a plain [[expect]] never retries","[[getByText]] is case sensitive, so the text never matches once the page has re-rendered","[[toBe]] cannot compare booleans and always reports a failure","The click is not awaited, so the assertion runs before the request"],ans:0,
 exp:`[[isVisible()]] returns the current state without waiting, and a plain [[expect]] on that value cannot retry. Use [[await expect(page.getByText('Saved')).toBeVisible()]], which keeps checking until the timeout.`},
{id:'playwright-q-03',short:`Strict mode`,
 q:`The page has three Delete buttons. What does this do?`,
 file:`delete.spec.ts`,code:`await page.getByRole('button', { name: 'Delete' }).click();`,
 opts:["It clicks the first Delete button, in document order, and logs that others matched","It throws a strict mode violation because the locator matches three elements","It clicks all three buttons, one after another, in document order","It clicks the last Delete button, the most recently rendered one"],ans:1,
 exp:`Locators are strict for actions. If one resolves to several elements, Playwright throws and lists them instead of guessing. Narrow the locator, or use [[.first()]] or [[.nth()]] when you really mean one of many.`},
{id:'playwright-q-04',short:`Isolation between tests`,
 q:`Test A logs in. Test B is in the same file and runs next. Is B logged in?`,
 opts:["Yes: tests in one file share a browser context by default, so the session carries over","No: each test gets a fresh context; share the login with [[storageState]]","Yes, as long as [[workers]] is set to 1 so the tests run in order","Only in Chromium, which keeps cookies across contexts in one process"],ans:1,
 exp:`A new context is created for every test, with its own cookies and storage. This is what makes tests independent and parallel-safe. Log in once in a setup project and reuse the saved state.`},
{id:'playwright-q-05',short:`Route precedence`,
 q:`A test registers [[page.route('**/api/books', ...)]] in [[beforeEach]] and again inside the test body for the same URL. Which handler answers?`,
 opts:[`The first one registered`,`The one registered last`,`Both, in order`,`It throws a duplicate route error`],ans:1,
 exp:`Routes are matched in reverse order of registration, so the most recent matching route takes precedence. That is why a test can override a default mock from [[beforeEach]].`},
{id:'playwright-q-06',short:`trace: on-first-retry`,
 q:`The config has [[retries: 2]] and [[trace: 'on-first-retry']]. When is a trace recorded?`,
 opts:["For every test run, so a trace is always available in the report","Only when a failed test is retried, for that retry","Only when the whole suite fails, as a single trace for the run","Never in CI, because traces are only recorded in UI mode"],ans:1,
 exp:`Tracing everything slows runs and fills disks. [[on-first-retry]] records a trace only on the first retry of a failed test, which is exactly when you want to see what happened.`},
{id:'playwright-q-07',short:`Locators do not go stale`,
 q:`A locator is stored in a variable. The framework then re-renders and replaces the button. What happens on [[await addButton.click()]]?`,
 file:`add.spec.ts`,code:`const addButton = page.getByRole('button', { name: 'Add' });
// ...the app re-renders and replaces the button element...
await addButton.click();`,
 opts:["A stale element error, as with a held DOM reference in Selenium, because the node was replaced","It clicks the new button, because the locator re-queries on every action","It clicks the old, detached element, which has no effect on the page","It always times out, because the first element it found has gone"],ans:1,
 exp:`A locator is a recipe for finding an element, not a reference to one. Each action runs the query again, so replaced elements are not a problem.`},
{id:'playwright-q-08',short:`Default timeouts`,
 q:`What are the default timeouts for a test and for a single [[expect]] assertion?`,
 opts:[`30 seconds per test and 5 seconds per assertion`,`5 seconds per test and 30 seconds per assertion`,`60 seconds for both`,`No timeouts by default`],ans:0,
 exp:`The default test timeout is 30 seconds and the default [[expect]] timeout is 5 seconds. Both are configurable globally or per test. Raising them hides slow or broken behavior, so look at the trace before changing them.`},
{id:'playwright-q-09',short:`Parallelism defaults`,
 q:`Two spec files with ten tests each run with several workers and default settings. How are they scheduled?`,
 opts:["All 20 tests run in parallel, one worker per test","The files run in parallel; tests inside a file run in order in one worker","Everything runs one test at a time, in a single worker","Tests run in random order within a single worker, file by file, unless a seed is set"],ans:1,
 exp:`By default Playwright parallelizes across files. Set [[fullyParallel: true]] to also parallelize tests within a file, which is safe because each test has its own context and should own its data.`},
{id:'playwright-q-10',short:`Waiting for a toast`,
 q:`After clicking Save, which is the recommended way to wait for the "Saved" toast?`,
 opts:["[[await page.waitForTimeout(2000)]] after clicking Save","[[await page.waitForLoadState('networkidle')]] after clicking Save","[[await expect(page.getByText('Saved')).toBeVisible()]]","A [[while]] loop that polls [[isVisible()]] until it returns true"],ans:2,
 exp:`A web-first assertion waits for exactly the condition you care about. Fixed sleeps are either wasteful or flaky, and [[networkidle]] is discouraged because it depends on unrelated background traffic.`},
{id:'playwright-q-11',short:`Named steps`,
 q:`What does wrapping actions in [[await test.step('Log in', async () => { ... })]] give you?`,
 opts:["Faster execution, because the steps inside the block share one set of resolved locators","A named group in the report and trace, so a failure shows which step broke","Retries for that block only, independent of the test's retry setting","A new browser context for the block, isolating it from earlier steps"],ans:1,
 exp:`Steps are labels for reporting. The HTML report and the trace viewer show the step tree, which makes a long test's failure easy to place. They do not change timing, retries or isolation.`},
{id:'playwright-q-12',short:`Screenshot baselines`,
 q:`A [[toHaveScreenshot]] test passes on a Mac laptop but fails on Linux CI, with small differences everywhere. What is the most likely cause?`,
 opts:["A bug in the app that only shows up on the CI runner, where the layout differs from the laptop","Fonts and rendering differ between operating systems, so the baseline is from another platform","The test timeout is too short for the screenshot to be captured","A missing [[await]] before the screenshot assertion in the test"],ans:1,
 exp:`Baselines are platform-specific. Create and compare them in the same environment, usually the CI Docker image, rather than on a developer machine.`},
{id:'playwright-q-13',short:`Soft assertions`,
 q:`What does [[expect.soft(locator).toHaveText('Saved')]] do when it fails?`,
 opts:["It stops the test immediately, like a normal assertion, and reports the first failure","It records the failure, lets the test carry on, and fails it at the end","It retries the whole test once before reporting the failure","It ignores the failure and reports the test as passed with a warning"],ans:1,
 exp:`Soft assertions collect several failures in one run, which helps when checking many fields on a page. The test still fails. Use plain [[expect]] when later steps make no sense after a failure.`},
{id:'playwright-q-14',short:`Running tagged tests`,
 q:`Some tests are declared with [[{ tag: '@smoke' }]]. How do you run only those?`,
 opts:[`[[npx playwright test --grep @smoke]]`,`[[npx playwright test --project=smoke]]`,`[[npx playwright test --only smoke]]`,`Move them into a folder called smoke`],ans:0,
 exp:`[[--grep]] filters on test titles and tags, and [[--grep-invert]] excludes matches. Older suites put [[@smoke]] in the test title, which [[--grep]] matches the same way.`},
{id:'playwright-q-15',short:`Waiting for a response`,
 q:`You need the response of the POST that a click triggers. Is this pattern correct?`,
 file:`add-book.spec.ts`,code:`const responsePromise = page.waitForResponse(
  r => r.url().endsWith('/api/books') && r.request().method() === 'POST');
await page.getByRole('button', { name: 'Add book' }).click();
const response = await responsePromise;
expect(response.status()).toBe(201);`,
 opts:["Yes: start waiting before the click, then await after it","No: [[waitForResponse]] must be awaited before the click","No: use [[page.waitForTimeout]] instead and check afterwards","No: tests cannot read responses, only intercept requests"],ans:0,
 exp:`Awaiting [[waitForResponse]] before the click would wait forever, because the click never happens. Creating the promise first, acting, then awaiting means a fast response cannot slip past.`},
{id:'playwright-q-16',short:`Pause vs assertion`,q:`You wait for a Saved message after clicking Save. Compare a fixed 2-second pause with a web-first assertion.`,
 opts:["The pause is safer, because it never fails on slow machines or loaded CI runners","The assertion retries until the message shows, so it is quicker and steadier","They behave the same, because both wait for the same two seconds in the end","The pause is better, as assertions cannot see text rendered by scripts"],ans:1,
 exp:`[[expect(...).toBeVisible()]] retries until the condition holds or the timeout ends, so it returns as soon as the message appears. A fixed pause is always too long on a fast run and too short on a slow one.`},
{id:'playwright-q-17',short:`retryStrategy`,q:`With retries: 2 and retryStrategy: 'isolated', when does a failed test's retry run?`,
 opts:["Only on the next CI run, since retries are never in-process", "At the end, after the other tests, one at a time", "Immediately on the next free worker, as the default does", "Never, since isolated switches retries off for the run"],ans:2,
 exp:`In the lab the order was A (failed), B, C, then A retry #1 with 'isolated', against A, A retry #1, B, C with the default 'immediate'.`},
{id:'playwright-q-18',short:`locator.within`,q:`page.getByRole('cell').nth(2).within(page.getByRole('row')) on a table. What does it match?`,
 opts:["Only the third cell of the whole table", "Every cell in the first row of the table", "The third cell inside each row", "The third row of the table, as a whole"],ans:2,
 exp:`within() resolves nth() separately inside each parent: the lab returned ["A3","B3"] against ["A3"] for the plain locator.`},
{id:'playwright-q-19',short:`Test locks`,q:`Two tests in different files declare lock: 'user-settings' and run with two workers. How do they run?`,
 opts:["At the same time, since they are in different files", "One after the other, because they share a lock name", "In the same worker, but in an unpredictable order", "They are skipped, since a lock is only a label"],ans:1,
 exp:`Tests sharing a lock never run concurrently: two 600 ms tests overlapped without a lock and ran one after the other with it.`},
{id:'playwright-q-20',short:`ariaSnapshotJSON`,q:`What does locator.ariaSnapshotJSON() return for a list of two checkbox items?`,
 opts:["A string of YAML, the same as ariaSnapshot()", "A screenshot of the list, encoded as a base64 text", "A single number counting the matching elements", "An array of role/name nodes with children"],ans:3,
 exp:`The lab got [{"role":"list","children":[{"role":"listitem",...}]}] with checkbox names and checked flags: the same tree as the YAML snapshot, as JSON.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'playwright-d-01',title:`Strict mode violation`,
 symptom:`Error: locator.click: Error: strict mode violation:
getByRole('button', { name: 'Delete' }) resolved to 3 elements:
    1) <button>Delete</button>
    2) <button>Delete</button>
    3) <button>Delete</button>`,
 file:`books.spec.ts`,code:`test('deletes Dune', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Delete' }).click();   // look here
});`,
 opts:["The locator matches every row, so strict mode refuses to pick one","Add [[{ force: true }]] to the click so Playwright skips the actionability checks","Wrap the click in [[try/catch]] and retry it until one row accepts it","Increase the test timeout so the locator has time to settle on one element"],ans:0,
 exp:`Strictness is protecting you from clicking the wrong row. Scope the locator to the row you mean. Use [[.first()]] only when any match will do.`},
{id:'playwright-d-02',title:`Timeout on a click`,
 symptom:`Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Submit' })`,
 file:`contact.spec.ts`,code:`// page markup: <button type="submit">Save</button>

test('submits the form', async ({ page }) => {
  await page.goto('/contact');
  await page.getByRole('button', { name: 'Submit' }).click();   // look here
});`,
 opts:["No element has the accessible name \"Submit\"; the button says \"Save\"","Raise the test timeout to 120000 so slow rendering can finish","Use [[page.waitForTimeout(5000)]] first so the button has time to appear","Add [[{ force: true }]] so the click goes ahead without waiting for the button"],ans:0,
 exp:`The call log says what Playwright waited for: a button named Submit that never appeared. The fix is the locator, not the timeout. UI mode and the trace viewer show the page's real accessible names.`},
{id:'playwright-d-03',title:`Flaky on CI`,
 symptom:`Passes on a laptop. On CI it fails about one run in five:

Expected: true
Received: false`,
 file:`profile.spec.ts`,code:`test('saves the form', async ({ page }) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Save' }).click();
  expect(await page.getByText('Saved').isVisible()).toBe(true);   // look here
});`,
 opts:["[[isVisible()]] answers once, immediately, so it never sees the later update","Add [[waitForTimeout(5000)]] before the check so the save has time to finish","Set [[retries: 10]] in CI so one of the attempts catches the message","Add [[page.reload()]] after the click so the saved state is rendered"],ans:0,
 exp:`CI is slower, so the toast sometimes appears after the single check. A web-first assertion removes the timing guess. Retries and sleeps would only hide the race.`},
{id:'playwright-d-04',title:`Tests depend on each other`,
 symptom:`The suite passes in file order. Running one test alone fails:

npx playwright test -g "deletes the todo"
Error: ... waiting for getByRole('button', { name: 'Delete Buy milk' })`,
 file:`todos.spec.ts`,code:`test('creates a todo', async ({ page }) => {
  await page.goto('/');
  await page.getByPlaceholder('What needs to be done?').fill('Buy milk');
  await page.keyboard.press('Enter');
});

test('deletes the todo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Delete Buy milk' }).click();   // relies on the test above
});`,
 opts:["The second test relies on state that the first test created","Set [[workers: 1]] so the order is guaranteed and the state is there","Rename the tests so they sort correctly and run in the intended order","Share one page between the two tests so the state carries over"],ans:0,
 exp:`Every test gets a fresh context, and the runner may run tests alone, in parallel, or in another order. Independent tests that build their own data are reliable under all of those.`},
{id:'playwright-d-05',title:`Logged out in every test`,
 symptom:`The second test lands on the login page even though the first test logged in.`,
 file:`session.spec.ts`,code:`test('logs in', async ({ page }) => {
  await page.goto('/login');
  // ...fill the form and sign in...
});

test('opens the dashboard', async ({ page }) => {
  await page.goto('/dashboard');   // redirected to /login
});`,
 opts:["Each test has its own browser context, so the login does not carry over","Add [[test.describe.serial]] so the tests share the first test's session","Set [[workers: 1]] so all tests run in the same logged-in browser","Call [[page.context().clearCookies()]] before the login to reset the session"],ans:0,
 exp:`Cookies and storage live in the context, and each test gets a new one. The supported pattern is a setup project that saves a storage state file, which other projects load.`},
{id:'playwright-d-06',title:`Missing await`,
 symptom:`The test passes in under 100 ms, even when the Save button is broken.
Sometimes it fails with: Target page, context or browser has been closed.`,
 file:`save.spec.ts`,code:`test('saves the form', async ({ page }) => {
  await page.goto('/profile');
  page.getByRole('button', { name: 'Save' }).click();    // look here
  expect(page.getByText('Saved')).toBeVisible();          // and here
});`,
 opts:["The click and the assertion are not awaited, so the test ends before they run","[[toBeVisible]] must be replaced with [[isVisible]] for synchronous checks","The test needs [[test.slow()]] to triple the timeout for the assertion","Use [[page.waitForTimeout]] after the click so the assertion runs once the page has settled"],ans:0,
 exp:`Every Playwright action and web-first assertion returns a promise. Without [[await]] the test function ends first and the browser closes underneath them. A lint rule for missing awaits catches this before it runs.`},
{id:'playwright-d-07',title:`Browser not installed`,
 symptom:`Error: browserType.launch: Executable doesn't exist at
/home/runner/.cache/ms-playwright/chromium-1234/chrome-linux/chrome

Looks like Playwright Test or Playwright was just installed or updated.
Please run the following command to download new browsers:
    npx playwright install`,
 file:`.github/workflows/e2e.yml`,lang:`log`,code:`steps:
  - uses: actions/checkout@v4
  - run: npm ci
  - run: npx playwright test        # look here`,
 opts:["The browsers were never downloaded on this machine","Upgrade Node.js; this Playwright version needs a newer runtime","Add [[retries: 2]] so the browser has a second chance to launch","Switch the project to [[firefox]], which ships with the package"],ans:0,
 exp:`The npm package does not include the browser binaries. A new CI machine needs [[npx playwright install]], and [[--with-deps]] also installs the system libraries the browsers depend on.`}
];
