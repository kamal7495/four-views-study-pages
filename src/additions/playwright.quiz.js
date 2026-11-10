{short:`Named steps`,
 q:`What does wrapping actions in [[await test.step('Log in', async () => { ... })]] give you?`,
 opts:[`Faster execution`,`A named group in the report and trace, so a failure shows which step broke`,`Retries for that block only`,`A new browser context for the block`],ans:1,
 exp:`Steps are labels for reporting. The HTML report and the trace viewer show the step tree, which makes a long test's failure easy to place. They do not change timing, retries or isolation.`},
{short:`Screenshot baselines`,
 q:`A [[toHaveScreenshot]] test passes on a Mac laptop but fails on Linux CI, with small differences everywhere. What is the most likely cause?`,
 opts:[`A bug in the app`,`Fonts and rendering differ between operating systems, so the baseline came from a different platform`,`The test timeout is too short`,`A missing [[await]]`],ans:1,
 exp:`Baselines are platform-specific. Create and compare them in the same environment, usually the CI Docker image, rather than on a developer machine.`},
{short:`Soft assertions`,
 q:`What does [[expect.soft(locator).toHaveText('Saved')]] do when it fails?`,
 opts:[`Stops the test immediately`,`Records the failure, lets the test carry on, and marks the test failed at the end`,`Retries the whole test`,`Ignores the failure`],ans:1,
 exp:`Soft assertions collect several failures in one run, which helps when checking many fields on a page. The test still fails. Use plain [[expect]] when later steps make no sense after a failure.`},
{short:`Running tagged tests`,
 q:`Some tests are declared with [[{ tag: '@smoke' }]]. How do you run only those?`,
 opts:[`[[npx playwright test --grep @smoke]]`,`[[npx playwright test --project=smoke]]`,`[[npx playwright test --only smoke]]`,`Move them into a folder called smoke`],ans:0,
 exp:`[[--grep]] filters on test titles and tags, and [[--grep-invert]] excludes matches. Older suites put [[@smoke]] in the test title, which [[--grep]] matches the same way.`},
{short:`Waiting for a response`,
 q:`You need the response of the POST that a click triggers. Is this pattern correct?`,
 file:`add-book.spec.ts`,code:`const responsePromise = page.waitForResponse(
  r => r.url().endsWith('/api/books') && r.request().method() === 'POST');
await page.getByRole('button', { name: 'Add book' }).click();
const response = await responsePromise;
expect(response.status()).toBe(201);`,
 opts:[`Yes: start waiting before the click, then await after it`,`No: [[waitForResponse]] must be awaited before the click`,`No: use [[page.waitForTimeout]] instead`,`No: tests cannot read responses`],ans:0,
 exp:`Awaiting [[waitForResponse]] before the click would wait forever, because the click never happens. Creating the promise first, acting, then awaiting means a fast response cannot slip past.`}
