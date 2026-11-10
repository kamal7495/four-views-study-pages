import { test, expect } from '@playwright/test';

test('adds a book', async ({ page }) => {
  const title = 'Emma ' + crypto.randomUUID().slice(0, 8);                 // unique, because the API keeps data between tests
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
});
