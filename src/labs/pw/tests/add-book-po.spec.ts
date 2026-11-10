import { test, expect } from '../fixtures';

test('adds a book', async ({ page, addBookPage }) => {
  const title = 'Emma ' + crypto.randomUUID().slice(0, 8);                 // unique, because the API keeps data between tests
  await addBookPage.add(title, 'Jane Austen');

  await expect(page.getByRole('checkbox', { name: title })).toBeVisible();
});
