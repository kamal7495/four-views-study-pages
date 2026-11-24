import { test, expect } from '@playwright/test';
const books = [{ id: 1, title: 'Dune', author: 'Frank Herbert', read: true }, { id: 2, title: 'Neuromancer', author: 'William Gibson', read: false }];
test('aria snapshot as JSON', async ({ page }) => {
  await page.route('**/api/books', route => route.fulfill({ json: books }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /My books/ })).toBeVisible();
  const snap: any = await page.getByRole('list').ariaSnapshotJSON();
  console.log('ARIA_JSON is an array:', Array.isArray(snap), '| top-level roles:', (Array.isArray(snap) ? snap : [snap]).map((n: any) => n.role).join(','));
  console.log(JSON.stringify(snap));
});
