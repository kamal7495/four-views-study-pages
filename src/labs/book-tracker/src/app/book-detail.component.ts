import { Component, computed, inject, input } from '@angular/core';
import { BookService } from './book.service';

@Component({
  selector: 'app-book-detail',
  template: '@if (book(); as b) { <h2>{{ b.title }}</h2><p>{{ b.author }}</p> }',
})
export class BookDetailComponent {
  id = input.required<string>();
  private readonly service = inject(BookService);

  book = computed(() =>
    this.service.books().find(b => b.id === Number(this.id())));
}
