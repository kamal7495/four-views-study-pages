import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Book } from './book.service';

@Component({
  selector: 'app-book-item',
  imports: [RouterLink],
  templateUrl: './book-item.component.html',
})
export class BookItemComponent {
  book = input.required<Book>();
  toggled = output<number>();
}
