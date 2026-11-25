import { test, expect } from '@playwright/test';
test('click waits for an inert element', async ({ page }) => {
  await page.setContent(`<div id="wrap" inert><button id="b" onclick="document.title='clicked'">Go</button></div>`);
  const t0 = Date.now();
  setTimeout(() => page.evaluate(() => document.getElementById('wrap')!.removeAttribute('inert')), 800);
  await page.locator('#b').click({ timeout: 5000 });
  console.log('INERT click completed after', Date.now() - t0, 'ms, once inert was removed at about 800 ms; title =', await page.title());
});
test('click on an element that stays inert times out', async ({ page }) => {
  await page.setContent(`<div inert><button id="b">Go</button></div>`);
  const t0 = Date.now();
  const err = await page.locator('#b').click({ timeout: 1500 }).then(() => 'no error', e => String(e.message).split('\n').filter((l: string) => /inert|Timeout/.test(l)).slice(0, 2).join(' | '));
  console.log('INERT permanent: after', Date.now() - t0, 'ms ->', err);
});
