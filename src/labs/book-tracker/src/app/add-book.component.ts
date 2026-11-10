import { Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { BookService } from './book.service';

@Component({
  selector: 'app-add-book',
  imports: [ReactiveFormsModule],
  templateUrl: './add-book.component.html',
})
export class AddBookComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly service = inject(BookService);
  private readonly router = inject(Router);

  form = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    author: ['', Validators.required],
  });

  submit() {
    if (this.form.invalid) return;
    const { title, author } = this.form.getRawValue();
    this.service.add(title, author)
      .subscribe(() => this.router.navigate(['/']));    // leave only after the save succeeded
  }
}
