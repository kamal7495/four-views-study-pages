import { test, expect } from '@playwright/test';
test('within, visible and webp', async ({ page }) => {
  await page.setContent(`<table><tr><td>A1</td><td>A2</td><td>A3</td></tr><tr><td>B1</td><td>B2</td><td>B3</td></tr></table><button style="display:none">Hidden</button><button>Shown</button>`);
  const thirdColumn = page.getByRole('cell').nth(2).within(page.getByRole('row'));
  console.log('WITHIN third cell of every row:', JSON.stringify(await thirdColumn.allTextContents()), '| plain nth(2) over the page:', JSON.stringify(await page.getByRole('cell').nth(2).allTextContents()));
  console.log('VISIBLE count of buttons:', await page.locator('button').count(), '-> visible():', await page.locator('button').visible().count(), '| text:', await page.locator('button').visible().textContent());
  const png = await page.screenshot({ type: 'png' }); const webp = await page.screenshot({ type: 'webp' } as any);
  console.log('WEBP screenshot bytes: png', png.length, 'webp', webp.length, '| webp header:', webp.subarray(0, 4).toString(), webp.subarray(8, 12).toString());
});
test('skip forms', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'only on chromium');
  console.log('SKIP condition+description form ran on', browserName);
});
