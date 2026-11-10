import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BookItemComponent } from './book-item.component';

describe('BookItemComponent', () => {
  it('emits the book id when toggled', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BookItemComponent);
    fixture.componentRef.setInput('book', {
      id: 7, title: 'Dune', author: 'Frank Herbert', read: false,
    });

    const emitted: number[] = [];
    fixture.componentInstance.toggled.subscribe(id => emitted.push(id));
    fixture.detectChanges();

    fixture.nativeElement.querySelector('input').click();

    expect(emitted).toEqual([7]);
  });
});
