import { test as base } from '@playwright/test';
import { AddBookPage } from './pages/add-book-page';

export const test = base.extend<{ addBookPage: AddBookPage }>({
  addBookPage: async ({ page }, use) => {
    const addBookPage = new AddBookPage(page);
    await addBookPage.goto();
    await use(addBookPage);
  },
});

export { expect } from '@playwright/test';
