import { test, expect } from '@playwright/test';

const books = [
  { id: 1, title: 'Dune', author: 'Frank Herbert', read: true },
  { id: 2, title: 'Neuromancer', author: 'William Gibson', read: false },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/books', route => route.fulfill({ json: books }));
});

test('shows the book list heading', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: /My books/ })).toBeVisible();
});

test('marks a book as read', async ({ page }) => {
  await page.goto('/');
  const heading = page.getByRole('heading', { name: /My books/ });
  await expect(heading).toContainText('1 unread');

  await page.getByRole('checkbox', { name: 'Neuromancer' }).check();

  await expect(heading).toContainText('0 unread');
});

test('shows the empty state', async ({ page }) => {
  await page.route('**/api/books', route => route.fulfill({ json: [] }));  // overrides the default

  await page.goto('/');

  await expect(page.getByText('No books yet.')).toBeVisible();
});
