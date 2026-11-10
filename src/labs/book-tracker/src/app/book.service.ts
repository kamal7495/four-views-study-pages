import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';

export interface Book {
  id: number;
  title: string;
  author: string;
  read: boolean;
}

@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly http = inject(HttpClient);
  private readonly _books = signal<Book[]>([]);

  readonly books = this._books.asReadonly();
  readonly unreadCount = computed(() => this._books().filter(b => !b.read).length);

  load() {
    this.http.get<Book[]>('/api/books').subscribe(list => this._books.set(list));
  }

  add(title: string, author: string) {
    return this.http.post<Book>('/api/books', { title, author })
      .pipe(tap(created => this._books.update(list => [...list, created])));
  }

  toggleRead(id: number) {
    this._books.update(list =>
      list.map(b => (b.id === id ? { ...b, read: !b.read } : b)));
  }
}
