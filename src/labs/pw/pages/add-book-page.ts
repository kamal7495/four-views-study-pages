import type { Page, Locator } from '@playwright/test';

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
}
