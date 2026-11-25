/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'why',short:'Why',title:`What Angular is`,
 body:[
  `Angular is a full front-end framework, not just a view library. Components, dependency injection, routing, forms, HTTP, testing and a command-line tool all ship together and are designed to fit.`,
  `You write TypeScript classes with decorators, plus HTML templates. The compiler turns templates into efficient DOM updates, and the CLI builds, serves and tests the project.`],
 analogy:`If you know Spring, the shape is familiar: decorators play the role of annotations, a dependency injection container wires services, and the CLI is the project starter and build tool. The runtime is the browser instead of the JVM.`,
 codes:[{file:'main.ts',code:`import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, appConfig)
  .catch(err => console.error(err));`}],
 say:`Angular is an opinionated framework: components, DI, router, forms and HTTP are built in, so a team shares one structure.`},

{id:'component',short:'Components',title:`Components`,
 body:[
  `A component is a TypeScript class, a template and styles, tied together by the [[@Component]] decorator. The [[selector]] is the HTML tag you use to place it.`,
  `Since Angular 19, components are standalone by default: each one lists what its template uses in [[imports]]. Older code adds [[standalone: true]] or declares components in an [[NgModule]].`],
 analogy:`A component is a view-model class with its own renderer. The selector is its registered tag name, and [[imports]] is its dependency list.`,
 codes:[
  {file:'greeting.component.ts',code:`@Component({
  selector: 'app-greeting',
  imports: [],                          // components, pipes and directives the template uses
  template: '<h2>Hello, {{ name() }}</h2>',
  styles: 'h2 { color: rebeccapurple; }',
})
export class GreetingComponent {
  name = input.required<string>();      // value passed in by the parent
}`},
  {file:'parent template',lang:'xml',code:`<app-greeting name="Ada" />`}],
 say:`A component is a class plus a template. Standalone components declare their own imports, so no NgModule is needed.`},

{id:'templates',short:'Templates',title:`Template syntax and control flow`,
 body:[`Templates are HTML with four kinds of binding. Data flows down through property bindings and up through event bindings.`],
 items:[
  `[[{{ title }}]] interpolation prints a value as text.`,
  `[[[src]="url"]] property binding sets a DOM or component property. Data flows down.`,
  `[[(click)="save()"]] event binding runs code when the event fires. Events flow up.`,
  `[[[(ngModel)]="name"]] two-way binding combines both. It needs [[FormsModule]].`],
 after:[`Control flow uses built-in blocks: [[@if]], [[@for]] and [[@switch]]. They replaced [[*ngIf]] and [[*ngFor]]. A [[@for]] block requires a [[track]] expression so Angular can reuse DOM nodes.`],
 analogy:`Property binding is passing an argument into a function. Event binding is registering a callback. The template is a function of the component's state.`,
 codes:[{file:'book-list.component.html',lang:'xml',code:`<h2>{{ title() }}</h2>

@if (books().length > 0) {
  <p>{{ books().length }} books</p>
}

<ul>
  @for (book of books(); track book.id) {
    <li>
      <img [src]="book.cover" [alt]="book.title">
      <button (click)="remove(book.id)">Remove</button>
    </li>
  } @empty {
    <li>No books yet.</li>
  }
</ul>`}],
 say:`Property binding goes down, event binding goes up. @for needs a track expression so Angular can reuse DOM nodes instead of rebuilding the list.`},

{id:'signals',short:'Signals',title:`Signals`,
 body:[
  `A signal is a value that notifies its readers when it changes. You read it by calling it: [[count()]]. You change it with [[set]] or [[update]].`,
  `A [[computed]] is derived from other signals and cached. An [[effect]] runs side effects when its signals change. Angular knows which templates read which signals and updates only those. Component [[input()]] and [[model()]] are signals too. [[output()]] is not a signal: it is an event emitter that you call [[emit()]] on.`,
  `Two newer signal tools remove common effect() uses (checked on Angular 22.2.5 with TypeScript 6.0.3 in the book-tracker lab). linkedSignal is a writable signal derived from other state: with favorite = linkedSignal(() => colors()[0]) the run gave start=red, after set=blue, and after the list changed=cyan, so a user write sticks until the source changes. httpResource is a reactive wrapper around HttpClient that exposes value(), hasValue(), error() and isLoading() as signals: it was loading on creation, held {"title":"Dune"} after the first response, went back to loading when the id changed, cancelled the pending request for id 2 when the id changed again to 3, and after a 500 reported error=yes, hasValue=false, and reading value() threw. It starts its request immediately and is meant for reads, not for POST or PUT, so guard value() with hasValue().`],
 analogy:`A spreadsheet. A signal is a cell holding a value, a computed is a formula cell that recalculates only when its inputs change.`,
 codes:[{file:'counter.component.ts',code:`export class CounterComponent {
  count = signal(0);
  double = computed(() => this.count() * 2);

  constructor() {
    effect(() => console.log('count is', this.count()));
  }

  increment() {
    this.count.update(n => n + 1);     // always produce a new value
  }
}`}],
 say:`Signals give fine-grained reactivity: write a signal and only the views that read it update.`},

{id:'di',short:'Services',title:`Services and dependency injection`,
 body:[
  `Services are plain classes registered with the injector through [[@Injectable]]. Ask for one with [[inject(Service)]] or a constructor parameter.`,
  `Injectors form a tree. [[providedIn: 'root']] creates one app-wide instance. Listing a service in a component's [[providers]] creates a separate instance for that component and its children.`],
 analogy:`The same idea as Spring beans. [[providedIn: 'root']] is a singleton in the root context, and a component-level provider is a narrower scope.`,
 codes:[{file:'cart.service.ts and cart-badge.component.ts',code:`@Injectable({ providedIn: 'root' })          // one app-wide instance
export class CartService {
  private readonly _items = signal<string[]>([]);
  readonly count = computed(() => this._items().length);

  add(item: string) {
    this._items.update(list => [...list, item]);
  }
}

@Component({
  selector: 'app-cart-badge',
  template: '<span>{{ cart.count() }}</span>',
})
export class CartBadgeComponent {
  protected readonly cart = inject(CartService);
}`}],
 say:`I share state through services provided in root, and inject them with inject(). A component-level provider gives each component its own instance.`},

{id:'http',short:'HTTP',title:`HTTP and RxJS`,
 body:[
  `[[HttpClient]] returns Observables. An Observable is lazy: nothing is sent until something subscribes, and unsubscribing cancels the request.`,
  `Register the client once with [[provideHttpClient()]]. In a component, turn the stream into a signal with [[toSignal]], which unsubscribes for you, or use the [[async]] pipe. Use [[switchMap]] to cancel a stale request when a new one starts.`],
 analogy:`A stream that pushes values over time, like a lazy Java Stream that is asynchronous and cancellable.`,
 codes:[
  {file:'app.config.ts',code:`export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes), provideHttpClient()],
};`},
  {file:'book.service.ts and component',code:`@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly http = inject(HttpClient);

  getBooks() {
    return this.http.get<Book[]>('/api/books');   // cold: no request yet
  }
}

// in a component:
books = toSignal(inject(BookService).getBooks(), { initialValue: [] });`}],
 say:`Observables are lazy and cancellable. switchMap cancels the previous request, and toSignal or the async pipe handles unsubscribing.`},

{id:'router',short:'Router',title:`Routing`,
 body:[
  `The router maps URLs to components. Register routes with [[provideRouter(routes)]], place a [[<router-outlet />]] where the matched component should render, and link with [[routerLink]].`,
  `Lazy-load a route with [[loadComponent]] so its code downloads only when needed. Guards are plain functions that return true, false or a redirect.`],
 analogy:`A route table like controller mappings on a server. Lazy loading is code splitting: the chunk loads on first use.`,
 codes:[
  {file:'app.routes.ts',code:`export const routes: Routes = [
  { path: '', component: BookListComponent },
  { path: 'books/:id', component: BookDetailComponent },
  {
    path: 'admin',
    loadComponent: () => import('./admin.component').then(m => m.AdminComponent),
    canActivate: [authGuard],
  },
  { path: '**', redirectTo: '' },
];

export const authGuard: CanActivateFn = () =>
  inject(AuthService).isLoggedIn() || inject(Router).parseUrl('/login');`},
  {file:'app.component.html',lang:'xml',code:`<nav>
  <a routerLink="/">Books</a>
  <a [routerLink]="['/books', book.id]">Details</a>
</nav>
<router-outlet />`}],
 say:`Routes map URLs to components, guards are functions, and loadComponent lazy-loads a route into its own chunk.`},

{id:'forms',short:'Forms',title:`Forms`,
 body:[
  `Angular has two form styles. Template-driven forms keep the logic in the template with [[ngModel]]. Reactive forms define the model in code with [[FormGroup]] and [[FormControl]], which makes validation and testing easier. Reactive is the usual choice for anything non-trivial.`,
  `Signal Forms are a newer option in @angular/forms/signals (Angular 21 and later; the installed 22.2.5 marks the API @publicApi 22.0, with no experimental or developer-preview tag): a form() built on signals, a FormField directive that binds fields to inputs, and a single validation schema with validators such as required, minLength and email. In the lab, a form over {name: '', email: 'not-an-email'} started invalid with errors required and email, name 'Al' gave minLength, and after fixing both the form was valid and the model signal held {"name":"Alice","email":"alice@example.com"}, so the model stays the single source of truth.`],
 analogy:`A reactive form is a state object with validators attached, and the template only renders and reports events.`,
 codes:[
  {file:'add-book.component.ts',code:`export class AddBookComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  form = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    author: ['', Validators.required],
  });

  submit() {
    if (this.form.invalid) return;
    console.log(this.form.getRawValue());     // { title: string; author: string }
  }
}`},
  {file:'add-book.component.html',lang:'xml',code:`<form [formGroup]="form" (ngSubmit)="submit()">
  <input formControlName="title">
  <input formControlName="author">
  <button type="submit" [disabled]="form.invalid">Save</button>
</form>`}],
 say:`Reactive forms keep the form model in the class, so validation and tests do not depend on the template.`},

{id:'cd',short:'Lifecycle',title:`Change detection and lifecycle`,
 body:[
  `Change detection decides when a template is re-rendered. Zone.js, the long-time default, patches async APIs and triggers a check after events, timers and HTTP calls. With [[OnPush]], a component is checked only when an input reference changes, an event fires in it, or a signal it reads changes. Zoneless apps rely on those same signals and events. In current Angular, zoneless change detection is the default for new apps from version 21 (version 20 apps opt in with provideZonelessChangeDetection()), and a check is triggered by markForCheck (which AsyncPipe calls), ComponentRef.setInput, a signal that a template reads being updated, or a bound listener running; zone.js can then be removed from the polyfills and the dependencies. In the lab's test, a OnPush component reading a signal re-rendered from 0 to 5 after set(5) with zone.js not loaded (from the Angular guide; the rest of this sentence was not run). The installed Angular 22.2.5 works with TypeScript 6.0.3, matching the guide's range (>=6.0 <6.1); Angular 22 needs TypeScript 6.0 (>=6.0 <6.1) and Node.js ^22.22.3, ^24.15.0 or ^26.0.0.`,
  `The lifecycle hooks run in a fixed order:`],
 steps:[
  `The constructor runs. Inputs are not set yet.`,
  `[[ngOnChanges]] runs when bound inputs change, before the first [[ngOnInit]].`,
  `[[ngOnInit]] runs once, after the first inputs are set. Start data loading here.`,
  `[[ngAfterViewInit]] runs once the component's view exists. Safe for DOM access.`,
  `[[ngOnDestroy]] runs on removal. Clean up here, or use [[takeUntilDestroyed]].`],
 analogy:`Dirty flags on a cache. OnPush and signals tell Angular what is dirty, so it re-renders only that.`,
 codes:[{file:'price.component.ts',code:`@Component({
  selector: 'app-price',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<span>{{ total() }}</span>',
})
export class PriceComponent {
  items = input.required<number[]>();
  total = computed(() => this.items().reduce((sum, n) => sum + n, 0));
}`}],
 say:`OnPush re-checks a component only when an input reference changes, an event fires, or a signal it reads changes. Mutating an object in place will not trigger it.`},

{id:'defer',short:'Defer',title:`Deferred loading with @defer`,
 body:[
  `A [[@defer]] block loads part of a template lazily. The standalone components inside it are split into a separate chunk and downloaded only when a trigger fires: [[on viewport]], [[on idle]] (the default), [[on interaction]], [[on hover]], [[on timer(2s)]], or a condition with [[when]].`,
  `[[@placeholder]] shows before loading starts, [[@loading]] shows while the chunk downloads, and [[@error]] shows if it fails. A component is only split out if nothing outside the block in the same template uses it.`],
 analogy:`Lazy initialisation for UI: the code and the component are created only when someone is about to need them, much like a class that is loaded on first use.`,
 codes:[{file:'book-detail.component.html',lang:'xml',code:`<h2>{{ book().title }}</h2>

@defer (on viewport) {
  <app-reviews [bookId]="book().id" />
} @placeholder {
  <p>Reviews</p>
} @loading (minimum 300ms) {
  <p>Loading reviews...</p>
} @error {
  <p>Could not load reviews.</p>
}`}],
 say:`I wrap heavy, below-the-fold components in @defer with a viewport trigger, so the first load stays small.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Create the project`,
 what:`Install the CLI, generate a project and start the dev server. Accept the defaults when asked about styles and server rendering.`,
 files:[
  {name:'main.ts',code:`bootstrapApplication(App, appConfig)
  .catch(err => console.error(err));`},
  {name:'app.config.ts',code:`export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
  ],
};`}],
 hood:`[[bootstrapApplication]] builds the root injector from the providers, creates the root component and renders it into the [[<app-root>]] tag in [[index.html]]. There is no NgModule. Checked with Angular 22.2 (November 2026), which needs Node.js 22.22 or 24.15 or newer: the CLI names files and classes without a suffix, so the root is [[App]] in [[app.ts]] and [[ng generate component book-list]] creates [[BookList]] in [[book-list/book-list.ts]]. The code here keeps the older [[Component]] suffix for clarity; either style works.`,
 run:{cmd:`$ npm install -g @angular/cli
$ ng new book-tracker --ssr=false
$ cd book-tracker
$ ng serve
Application bundle generation complete.
  Local:   http://localhost:4200/`}},

{title:`Model and service with signals`,
 what:`Put state in a service so every component shares it. Use a signal for the list and a computed for the unread count.`,
 files:[{name:'book.service.ts',code:`export interface Book {
  id: number;
  title: string;
  author: string;
  read: boolean;
}

@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly _books = signal<Book[]>([
    { id: 1, title: 'Dune', author: 'Frank Herbert', read: true },
    { id: 2, title: 'Neuromancer', author: 'William Gibson', read: false },
  ]);

  readonly books = this._books.asReadonly();
  readonly unreadCount = computed(() => this._books().filter(b => !b.read).length);

  toggleRead(id: number) {
    this._books.update(list =>
      list.map(b => (b.id === id ? { ...b, read: !b.read } : b)));
  }

  add(title: string, author: string) {
    this._books.update(list => [...list, { id: Date.now(), title, author, read: false }]);
  }
}`}],
 hood:`[[providedIn: 'root']] gives one shared instance. Updates create a new array and new objects, so the signal sees a changed value and notifies readers. [[asReadonly()]] stops components from writing to the signal directly. Careful with the generator: in Angular 22, [[ng generate service book]] creates a class named [[Book]] in [[book.ts]], which clashes with the [[Book]] interface, so create [[book.service.ts]] by hand or generate [[book-store]]. Angular 22 also adds [[@Service()]], a shorter equivalent of [[@Injectable({ providedIn: 'root' })]]; both work.`},

{title:`List component`,
 what:`Generate a component with [[ng generate component book-list]]. It reads the service signals and renders them.`,
 files:[
  {name:'book-list.component.ts',code:`@Component({
  selector: 'app-book-list',
  templateUrl: './book-list.component.html',
})
export class BookListComponent {
  private readonly service = inject(BookService);

  books = this.service.books;
  unread = this.service.unreadCount;

  toggle(id: number) {
    this.service.toggleRead(id);
  }
}`},
  {name:'book-list.component.html',lang:'xml',code:`<h2>My books ({{ unread() }} unread)</h2>

<ul>
  @for (book of books(); track book.id) {
    <li>
      <input type="checkbox" [checked]="book.read" (change)="toggle(book.id)">
      {{ book.title }} by {{ book.author }}
    </li>
  } @empty {
    <li>No books yet.</li>
  }
</ul>`}],
 hood:`[[[checked]]] pushes data down and [[(change)]] sends the event up. The template reads signals by calling them, so Angular re-renders only the parts that depend on a signal that changed.`},

{title:`Inputs and outputs`,
 what:`Split each row into a child component. It receives data through an input and reports clicks through an output.`,
 files:[
  {name:'book-item.component.ts',code:`@Component({
  selector: 'app-book-item',
  templateUrl: './book-item.component.html',
})
export class BookItemComponent {
  book = input.required<Book>();
  toggled = output<number>();
}`},
  {name:'book-item.component.html',lang:'xml',code:`<label>
  <input type="checkbox" [checked]="book().read" (change)="toggled.emit(book().id)">
  {{ book().title }} <small>by {{ book().author }}</small>
</label>`},
  {name:'book-list.component.html (loop body)',lang:'xml',code:`@for (book of books(); track book.id) {
  <app-book-item [book]="book" (toggled)="toggle($event)" />
}`}],
 hood:`Standalone components must import what their template uses, so add [[BookItemComponent]] to [[imports]] in [[BookListComponent]]. Data flows down through [[input()]] and events flow up through [[output()]]. The child does not know the service exists, which keeps it reusable and easy to test.`},

{title:`Routing and a detail page`,
 what:`Add a detail page for one book. The URL carries the id, and the router passes it to the component as an input.`,
 files:[
  {name:'app.routes.ts',code:`export const routes: Routes = [
  { path: '', component: BookListComponent },
  { path: 'books/:id', component: BookDetailComponent },
];`},
  {name:'app.config.ts',code:`providers: [provideRouter(routes, withComponentInputBinding())],`},
  {name:'app.ts',code:`@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: '<nav><a routerLink="/">Books</a></nav><router-outlet />',
})
export class App { }`},
  {name:'book-detail.component.ts',code:`@Component({
  selector: 'app-book-detail',
  template: '@if (book(); as b) { <h2>{{ b.title }}</h2><p>{{ b.author }}</p> }',
})
export class BookDetailComponent {
  id = input.required<string>();              // route params arrive as strings
  private readonly service = inject(BookService);

  book = computed(() =>
    this.service.books().find(b => b.id === Number(this.id())));
}`}],
 hood:`[[withComponentInputBinding()]] lets the router set component inputs from route params, so the component does not need to inject [[ActivatedRoute]]. In the list item, link with [[[routerLink]="['/books', book().id]"]] and add [[RouterLink]] to its [[imports]]. The router renders the matched component inside [[<router-outlet />]].`},

{title:`Reactive form to add a book`,
 what:`Build a form with validation, then add its route: [[{ path: 'add', component: AddBookComponent }]] and a nav link to [[/add]].`,
 files:[
  {name:'add-book.component.ts',code:`@Component({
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
    this.service.add(title, author);
    this.router.navigate(['/']);
  }
}`},
  {name:'add-book.component.html',lang:'xml',code:`<form [formGroup]="form" (ngSubmit)="submit()">
  <label>Title <input formControlName="title"></label>
  @if (form.controls.title.touched && form.controls.title.invalid) {
    <small>Title needs at least 2 characters.</small>
  }

  <label>Author <input formControlName="author"></label>

  <button type="submit" [disabled]="form.invalid">Add book</button>
</form>`}],
 hood:`The form model lives in the class and is typed: [[form.controls.title]] is a [[FormControl<string>]]. [[ReactiveFormsModule]] provides the [[formGroup]] and [[formControlName]] directives, so it must be in [[imports]]. The new book appears in the list immediately because the list reads the same signal.`},

{title:`Load data over HTTP`,
 what:`Swap the hard-coded list for a JSON API. This points at any API on port 8081 that serves [[/api/books]], such as the Library API from the Spring page.`,
 files:[
  {name:'app.config.ts',code:`providers: [provideRouter(routes, withComponentInputBinding()), provideHttpClient()],`},
  {name:'book.service.ts',code:`@Injectable({ providedIn: 'root' })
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
}`},
  {name:'book-list.component.ts (add)',code:`export class BookListComponent implements OnInit {
  // ...fields as before
  ngOnInit() {
    this.service.load();
  }
}`},
  {name:'add-book.component.ts (submit)',code:`submit() {
  if (this.form.invalid) return;
  const { title, author } = this.form.getRawValue();
  this.service.add(title, author)
    .subscribe(() => this.router.navigate(['/']));    // leave only after the save succeeded
}`},
  {name:'proxy.conf.json',lang:'log',code:`{
  "/api": { "target": "http://localhost:8081", "secure": false }
}`}],
 hood:`[[HttpClient]] returns a cold Observable, so nothing is sent until [[subscribe]]. A one-shot HTTP call completes by itself, so no manual unsubscribe is needed. The dev proxy forwards [[/api]] from port 4200 to the backend, which makes the call same-origin and avoids CORS in development. A backend without a [[read]] field leaves it undefined, which counts as unread. Navigate only after the POST succeeds: if [[submit]] navigates straight away, the list's [[load()]] can return before the save and overwrite the new book. That race appeared when this lab was run with Playwright against the Spring API.`,
 run:{cmd:`$ ng serve --proxy-config proxy.conf.json
  Local:   http://localhost:4200/`}},

{title:`Test a component`,
 what:`Test the child component through its public inputs and outputs, without the service or the router.`,
 files:[{name:'book-item.component.spec.ts',code:`describe('BookItemComponent', () => {
  it('emits the book id when toggled', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });   // the item has a routerLink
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
});`}],
 hood:`[[TestBed]] builds a real component with a real template. [[setInput]] sets signal inputs the way a parent would, [[detectChanges]] renders, and the test clicks the DOM and checks the output. Testing through the public API keeps tests valid when internals change. Because the item contains a [[routerLink]], the test needs [[provideRouter([])]]: without it the test fails with a [[NullInjectorError]] for [[ActivatedRoute]]. New projects run tests with Vitest (older ones used Karma with Jasmine); the test body is the same.`,
 run:{cmd:`$ ng test --watch=false
 RUN  v5.1.0
 Test Files  1 passed (1)
      Tests  1 passed (1)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'angular-q-01',short:`Required track in @for`,
 q:`What does the built-in [[@for]] block require that [[*ngFor]] did not?`,
 opts:[`A [[track]] expression`,`An index variable`,`A [[trackBy]] method on the class`,`The [[async]] pipe`],ans:0,
 exp:`A block such as [[@for (item of items; track item.id)]] must have a [[track]] expression. It tells Angular how to match items to DOM nodes so it can reuse them instead of rebuilding the list. A stable id is the usual choice.`},
{id:'angular-q-02',short:`Reading a signal in a template`,
 q:`What does this template show?`,
 file:`counter.component.ts`,code:`@Component({
  selector: 'app-counter',
  template: '<p>Count: {{ count }}</p>',
})
export class CounterComponent {
  count = signal(0);
}`,
 opts:["Count: 0, because the signal's initial value is rendered by the interpolation","The signal function itself: the template must call it with [[count()]]","A compile error, because signals cannot be used in templates directly","Count: undefined, because the signal has not been read yet"],ans:1,
 exp:`A signal is a function, and reading its value means calling it. Without the parentheses the template prints the function instead of the value, which is a common beginner bug.`},
{id:'angular-q-03',short:`Cold Observables`,
 q:`How many HTTP requests does [[loadBooks()]] send?`,
 file:`books.component.ts`,code:`loadBooks() {
  const books$ = this.http.get<Book[]>('/api/books');
  console.log('requested');
}`,
 opts:["One, sent when [[get]] is called, before any subscription","Zero: the Observable is cold and nothing subscribed to it","Two, one for each statement that touches the Observable","One, but only in development mode where requests are eager"],ans:1,
 exp:`[[HttpClient]] methods return cold Observables. The request starts only when something subscribes, through [[subscribe]], the [[async]] pipe or [[toSignal]].`},
{id:'angular-q-04',short:`switchMap cancels`,
 q:`A search box uses [[valueChanges.pipe(switchMap(q => this.http.get(...)))]]. The user types again while a request is in flight. What happens to that request?`,
 opts:[`It continues, and its result is ignored later`,`It is cancelled when the new value arrives`,`Both run and the results are merged`,`The new value is dropped`],ans:1,
 exp:`[[switchMap]] unsubscribes from the previous inner Observable, and unsubscribing from an [[HttpClient]] call cancels it. [[mergeMap]] would run all requests in parallel, [[concatMap]] would queue them, and [[exhaustMap]] would drop the new value.`},
{id:'angular-q-05',short:`Service scope`,
 q:`[[CartService]] is [[providedIn: 'root']]. [[ComponentA]] also lists it in its own [[providers]] array. [[ComponentB]], elsewhere in the app, injects it. Do they share an instance?`,
 opts:["Yes, because a service with [[providedIn: 'root']] is always a singleton, whatever else is declared","No: [[ComponentA]] gets its own instance; [[ComponentB]] gets the root one","Yes, but only if both components obtain it through [[inject()]]","The app fails to start with a duplicate provider error for the service"],ans:1,
 exp:`Injectors form a tree and the nearest provider wins. A component-level provider creates a new instance for that component and its children. The root instance serves everything else.`},
{id:'angular-q-06',short:`Mutating a signal's array`,
 q:`A template renders [[items()]]. After [[add('a')]], does the view update?`,
 file:`list.component.ts`,code:`items = signal<string[]>([]);

add(x: string) {
  this.items().push(x);
}`,
 opts:["Yes, because signals track changes made to the arrays and objects they hold, including pushes","No: [[push]] mutates the array in place, so the signal's value never changes","Yes, but only with [[OnPush]], which checks arrays by content","No, because [[add]] must be async for the signal to pick up the change"],ans:1,
 exp:`A signal notifies when it is set to a different value. Mutating the same array keeps the same reference. Create a new array with [[update]] or [[set]].`},
{id:'angular-q-07',short:`OnPush and in-place mutation`,
 q:`The child component is [[OnPush]] and renders [[user.name]] from an input. The parent calls [[rename()]]. Does the child update?`,
 file:`parent.component.ts`,code:`rename() {
  this.user.name = 'Grace';      // same object, mutated in place
}`,
 opts:["Yes, because any event anywhere triggers a check of every component in the tree","No: the input reference did not change, so the OnPush child is skipped","Yes, but one tick later, when the next change detection cycle runs","Only if the child implements [[ngOnChanges]] to watch the input"],ans:1,
 exp:`OnPush checks a component when an input reference changes, an event fires inside it, or a signal it reads changes. Mutating an object in place does none of those. Prefer immutable updates.`},
{id:'angular-q-08',short:`Lifecycle order`,
 q:`In which order do these run for a component with a bound input?`,
 opts:[`constructor, ngOnInit, ngOnChanges, ngAfterViewInit`,`constructor, ngOnChanges, ngOnInit, ngAfterViewInit`,`ngOnInit, constructor, ngOnChanges, ngAfterViewInit`,`ngOnChanges, constructor, ngOnInit, ngAfterViewInit`],ans:1,
 exp:`The constructor runs first, with inputs not yet set. [[ngOnChanges]] runs before the first [[ngOnInit]] when inputs are bound. [[ngAfterViewInit]] runs after the view has been created.`},
{id:'angular-q-09',short:`Lazy-loaded routes`,
 q:`When is the admin code downloaded?`,
 file:`app.routes.ts`,code:`{
  path: 'admin',
  loadComponent: () => import('./admin.component').then(m => m.AdminComponent),
}`,
 opts:["At startup, in the main bundle, like every other component","When the route is first activated, as a separate chunk","Never: [[import()]] is resolved at compile time and inlined","Only in production builds, where the CLI splits chunks by route"],ans:1,
 exp:`The dynamic [[import()]] makes the build tool emit a separate chunk. The browser fetches it the first time the router needs the route, which keeps the initial bundle small.`},
{id:'angular-q-10',short:`Standalone imports`,
 q:`In a standalone component, how do you use [[<app-book-item>]] in its template?`,
 opts:["Add [[BookItemComponent]] to the component's [[imports]] array","Declare it in an [[NgModule]] that the parent component belongs to","Nothing: Angular discovers components by their selector automatically","Add it to [[providers]] so it can be injected into the parent's template"],ans:0,
 exp:`Standalone components list the components, directives and pipes their template uses in [[imports]]. [[providers]] is for services, and NgModule declarations belong to the older module-based style.`},
{id:'angular-q-11',short:`computed is lazy and cached`,
 q:`Nothing reads [[total]] when the component is created. Then the template reads [[total()]] three times in one render. How many times is "computing" logged?`,
 file:`cart.component.ts`,code:`price = signal(10);
qty = signal(2);
total = computed(() => {
  console.log('computing');
  return this.price() * this.qty();
});`,
 opts:[`Zero`,`Once`,`Three times`,`Twice: once when created and once when read`],ans:1,
 exp:`A computed runs only when something reads it, then caches the value until a signal it depends on changes. The three reads in one render share a single calculation.`},
{id:'angular-q-12',short:`What effect() is for`,
 q:`What is [[effect()]] meant for?`,
 opts:["Deriving one value from other signals and re-running automatically whenever they change","Side effects, such as logging or saving to storage, when the signals it reads change","Replacing [[ngOnInit]] with code that runs once the component is created","Making HTTP requests synchronous by blocking until the signal settles"],ans:1,
 exp:`Use [[computed]] for derived values. [[effect]] reruns when the signals it reads change and is for work that leaves Angular, such as syncing to [[localStorage]]. Setting other signals from an effect is usually a sign that a [[computed]] would be better.`},
{id:'angular-q-13',short:`@defer triggers`,
 q:`What does [[@defer (on viewport)]] do?`,
 opts:["Renders the block at once but hides it until its placeholder is visible","Downloads and renders the block's components when its placeholder scrolls into view","Runs the block in a Web Worker so that rendering it never blocks the main thread of the page","Pauses change detection for the block until its data has arrived"],ans:1,
 exp:`The deferred components live in their own chunk. With [[on viewport]], Angular watches the placeholder and fetches the chunk when it becomes visible, then swaps in the real content.`},
{id:'angular-q-14',short:`HTTP interceptors`,
 q:`In a standalone app, how do you add an auth header to every [[HttpClient]] request?`,
 opts:["Add the header in every service call, next to the URL, with a shared helper","Write an [[HttpInterceptorFn]] and register it with [[withInterceptors]]","Patch the global [[fetch]] function so every request carries the header","Use a route guard that attaches the token before the component loads"],ans:1,
 exp:`A functional interceptor receives each request and the next handler. It clones the request with the header, [[req.clone({ setHeaders: { Authorization: token } })]], and passes it on. You register it once.`},
{id:'angular-q-15',short:`Tracking by index`,
 q:`When is [[@for (item of items(); track $index)]] a poor choice?`,
 opts:["Never: the index is always unique within one rendered list","When items can be inserted, removed or reordered, because nodes get reused wrongly","Only with [[OnPush]], where the index is compared by reference","Only for lists longer than 100 items, where re-rendering every row becomes too costly"],ans:1,
 exp:`Tracking by position means one insertion shifts every index. Angular then re-renders rows, and component state such as focus or typed input can end up attached to the wrong item. Track by a stable id instead.`},
{id:'angular-q-16',short:`Signal vs Observable`,q:`Component state read in the template and changed by clicks, versus a stream of search-box keystrokes needing debounce. Which tools fit?`,
 opts:["An Observable for both, because signals cannot be read in templates","A signal for both, since signals include debounce operators","An Observable for the click state, a signal for the keystrokes","A signal for the click state, an Observable for the keystrokes"],ans:3,
 exp:`Signals suit synchronous state that the template reads. Observables suit streams over time, where operators such as [[debounceTime]] and [[switchMap]] earn their keep.`},
{id:'angular-q-17',short:`linkedSignal`,q:`favorite = linkedSignal(() => colors()[0]). The user sets favorite to 'blue', then colors is replaced by ['cyan', 'magenta']. What is favorite()?`,
 opts:["'cyan': it resets when the source changes", "'blue', since a user write is permanent once it is made", "undefined, until the user picks a value once again", "An error, since a derived signal cannot be written to"],ans:1,
 exp:`The lab run gave start=red, after set=blue, after the list changed=cyan: a linkedSignal accepts writes but recomputes when its source changes.`},
{id:'angular-q-18',short:`httpResource`,q:`An httpResource reads the URL /api/books/\${id()}. The id signal changes while the first request is in flight. What happens?`,
 opts:["Both requests complete and the results are merged", "The pending request is cancelled, a new one starts", "The second request waits until the first one finishes", "Nothing, since the URL is only read when it is created"],ans:1,
 exp:`The lab cancelled the request for id 2 when id changed to 3; a failed request left hasValue false and value() throws.`},
{id:'angular-q-19',short:`Zoneless`,q:`In a zoneless Angular app, what makes an OnPush component re-render?`,
 opts:["A timer firing anywhere in the browser tab", "Any click on the page, whether or not it is bound", "zone.js patching every asynchronous browser API", "A signal read by its template being updated"],ans:3,
 exp:`The lab's component re-rendered from 0 to 5 after set(5) with zone.js not loaded; markForCheck, setInput and bound listeners also trigger a check.`},
{id:'angular-q-20',short:`Signal Forms`,q:`With a form() over a signal model, how do you read whether the whole form is valid?`,
 opts:["Call the form's root field, f(), and read its valid()", "Subscribe to the statusChanges Observable of the form", "Read the NgForm directive from the template reference", "Compare the model to its initial value for equality"],ans:0,
 exp:`The lab read f().valid() (false at start, true after fixing the fields) and f.name().errors() for per-field kinds like required and minLength.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'angular-d-01',title:`Missing HTTP provider`,
 symptom:`NullInjectorError: R3InjectorError(Environment Injector)[HttpClient -> HttpClient]:
  NullInjectorError: No provider for HttpClient!`,
 file:`app.config.ts and book.service.ts`,code:`export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes)],            // look here
};

@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly http = inject(HttpClient);
}`,
 opts:["The app never registered [[HttpClient]] with [[provideHttpClient()]]","[[BookService]] must be marked [[@Component]] to take part in injection","[[HttpClient]] must be added to a component's [[imports]] before a service can use it","Run [[ng update]]; the [[HttpClient]] provider moved packages in this version"],ans:0,
 exp:`[[HttpClient]] is not available until you register it. In standalone apps that means [[provideHttpClient()]] in the application config.`},
{id:'angular-d-02',title:`ngModel not recognized`,
 symptom:`NG8002: Can't bind to 'ngModel' since it isn't a known property of 'input'.`,
 file:`search.component.ts`,code:`@Component({
  selector: 'app-search',
  imports: [],                                   // look here
  template: '<input [(ngModel)]="query">',
})
export class SearchComponent {
  query = '';
}`,
 opts:["Add [[FormsModule]] to the component's [[imports]]","Rename the property to [[model]], which [[ngModel]] binds to by convention","Add [[ngModel]] to the component's [[providers]] so the directive is available","Use [[(click)]] on the input instead of two-way binding"],ans:0,
 exp:`A standalone template only knows what its [[imports]] list brings in. [[ngModel]] comes from [[FormsModule]].`},
{id:'angular-d-03',title:`Changed after checked`,
 symptom:`NG0100: ExpressionChangedAfterItHasBeenCheckedError:
Expression has changed after it was checked.
Previous value: 'false'. Current value: 'true'.`,
 file:`parent.component.ts and child.component.ts`,code:`@Component({
  selector: 'app-parent',
  imports: [ChildComponent],
  template: '<p>Loaded: {{ loaded }}</p><app-child />',
})
export class ParentComponent {
  loaded = false;
}

export class ChildComponent implements AfterViewInit {
  private readonly parent = inject(ParentComponent);

  ngAfterViewInit() {
    this.parent.loaded = true;                   // look here
  }
}`,
 opts:["A child changes state the parent already rendered in the same check","Call [[enableProdMode()]]: the check that raises the error runs only in development","Wrap the assignment in [[try/catch]] so the second check can complete","Switch the parent to [[ChangeDetectionStrategy.Default]] so it re-renders"],ans:0,
 exp:`In development Angular checks twice and complains if a value changed in between. Production mode only hides the symptom. Let data flow down and events flow up: the child emits, and the parent updates its own state.`},
{id:'angular-d-04',title:`Subscription leak`,
 symptom:`The console keeps printing "tick" after navigating to another page,
and memory use climbs the longer the app stays open.`,
 file:`ticker.component.ts`,code:`export class TickerComponent implements OnInit {
  ngOnInit() {
    interval(1000).subscribe(n => console.log('tick', n));   // look here
  }
}`,
 opts:["The subscription is never cleaned up when the component is destroyed","Move the code into the constructor, where subscriptions are tied to the instance","Replace [[interval]] with [[setInterval]], which Angular clears automatically","Add [[OnPush]] so the component stops receiving the interval's values"],ans:0,
 exp:`A long-lived Observable keeps running after its component is destroyed. [[takeUntilDestroyed()]] ends it on destroy, and [[toSignal]] and the [[async]] pipe unsubscribe automatically. One-shot [[HttpClient]] calls complete by themselves.`},
{id:'angular-d-05',title:`Data arrives, view stays empty`,
 symptom:`The Network tab shows a 200 response with a full list of books,
but the page renders an empty list.`,
 file:`book-list.component.ts`,code:`@Component({
  selector: 'app-book-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '@for (b of books; track b.id) { <p>{{ b.title }}</p> }',
})
export class BookListComponent {
  books: Book[] = [];

  constructor() {
    inject(BookService).getBooks()
      .subscribe(data => this.books = data);     // look here
  }
}`,
 opts:["An OnPush view is not re-checked by a plain assignment to a field","The call must be inside [[ngOnInit]], where OnPush views still accept changes","[[@for]] cannot read plain arrays and needs a signal or an Observable","Remove the [[track]] expression, which stops the list from updating"],ans:0,
 exp:`The data did arrive. The template was simply never told to re-render. A signal (or the [[async]] pipe) is the fix. The same rule applies to zoneless apps.`},
{id:'angular-d-06',title:`Cannot match any routes`,
 symptom:`NG04002: Cannot match any routes. URL Segment: 'books/3'`,
 file:`app.routes.ts and book-item.component.html`,code:`export const routes: Routes = [
  { path: '', component: BookListComponent },
  { path: 'book/:id', component: BookDetailComponent },     // look here
];

<a [routerLink]="['/books', book.id]">Details</a>`,
 opts:["The route path is [[book/:id]] but the link goes to [[/books/3]]","Add [[withComponentInputBinding()]] so the router can match the parameter","Add the component to [[providers]] so the router can create it","Switch to [[loadComponent]], since eagerly loaded routes cannot take parameters"],ans:0,
 exp:`The router matches URL segments literally. A one-letter difference between the route definition and the link produces this error. Defining paths once, as constants, avoids it.`},
{id:'angular-d-07',title:`Blocked by CORS`,
 symptom:`Access to XMLHttpRequest at 'http://localhost:8081/api/books' from origin
'http://localhost:4200' has been blocked by CORS policy: No 'Access-Control-Allow-Origin'
header is present on the requested resource.`,
 file:`book.service.ts`,code:`getBooks() {
  return this.http.get<Book[]>('http://localhost:8081/api/books');   // look here
}`,
 opts:["The browser blocks the cross-origin response because it lacks CORS headers","Add an [[Access-Control-Allow-Origin: *]] header to the request from Angular","Set [[withCredentials: true]] on the request so the browser allows the origin","Replace [[HttpClient]] with [[fetch]], which is not subject to CORS"],ans:0,
 exp:`CORS is enforced by the browser and granted by the server's response headers. Request headers from Angular cannot grant it, and [[fetch]] has the same rule. A dev proxy makes the call same-origin, and in production you serve both from one origin or enable CORS on the server.`}
];
