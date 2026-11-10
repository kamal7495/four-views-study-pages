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
