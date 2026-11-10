import { Component, OnInit, inject } from '@angular/core';
import { BookService } from './book.service';
import { BookItemComponent } from './book-item.component';

@Component({
  selector: 'app-book-list',
  imports: [BookItemComponent],
  templateUrl: './book-list.component.html',
})
export class BookListComponent implements OnInit {
  private readonly service = inject(BookService);

  books = this.service.books;
  unread = this.service.unreadCount;

  ngOnInit() {
    this.service.load();
  }

  toggle(id: number) {
    this.service.toggleRead(id);
  }
}
