/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'strict-flags',short:'Strict flags',title:`Strict compiler flags: turning runtime crashes into build errors`,
 body:[
  `TypeScript's type safety depends heavily on [[tsconfig.json]]. Setting [["strict": true]] enables a family of critical checks, most importantly [[noImplicitAny]] (rejecting parameters whose types cannot be inferred) and [[strictNullChecks]] (separating [[User]] from [[User | null | undefined]]). Without [[strictNullChecks]], calling [[user.email.toLowerCase()]] on a missing user compiles cleanly and throws a [[TypeError]] in production.`,
  `Two additional flags matter hugely in Angular workspaces. First, [[noUncheckedIndexedAccess]] is NOT included in [[strict: true]], yet it closes one of the most common crashes in frontend code by typing [[items[0]]] and [[dict[key]]] as [[T | undefined]]. Second, Angular's [[angularCompilerOptions.strictTemplates]] extends the exact same TypeScript checker into every HTML binding, [[@if]] / [[@switch]] block, and [[$event]] handler.`],
 analogy:`Like turning on every circuit breaker in a panel instead of only wiring the front hall: strict mode guards TypeScript files, noUncheckedIndexedAccess guards array lookups, and strictTemplates guards the HTML.`,
 codes:[
  {file:'Instead of: loose tsconfig that hides null and template bugs',lang:'json',code:`{
  "compilerOptions": { "strict": false },
  "angularCompilerOptions": { "strictTemplates": false }
}`},
  {file:'Try: full strict baseline for TypeScript and Angular templates',lang:'json',code:`{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noPropertyAccessFromIndexSignature": true
  },
  "angularCompilerOptions": {
    "strictInjectionParameters": true,
    "strictInputAccessModifiers": true,
    "strictTemplates": true
  }
}`}],
 say:`I always enable strict, noUncheckedIndexedAccess, and Angular's strictTemplates so nullability, array-bounds, and HTML binding bugs fail at build time instead of in a user's browser.`},

{id:'structural-typing',short:'Structural typing',title:`Structural typing vs nominal thinking, and branded types`,
 body:[
  `Unlike Java or C# where compatibility depends on declared class names (nominal typing), TypeScript uses [[structural typing]]: if two types have the same property names and compatible property types, they are interchangeable. Passing a plain object literal [[{ id: '1', total: 50 }]] to a function expecting an [[Invoice]] works without [[implements Invoice]], though direct object literals trigger an extra excess-property check to catch typos.`,
  `Structural typing becomes a hazard when two domain concepts share the same primitive — for example [[type InvoiceId = string]] and [[type CustomerId = string]]. Swapping arguments in [[refund(customerId, invoiceId)]] compiles silently. The idiomatic fix is a [[branded type]] (an intersection with a unique phantom property such as [[readonly __brand: 'InvoiceId']]) that creates nominal separation at compile time and erases to a plain string in emitted JavaScript.`],
 analogy:`Structural typing checks whether a key fits the lock regardless of the label on the keyring; branding stamps a unique notch onto the key so an invoice key cannot open a customer lock.`,
 codes:[
  {file:'Instead of: plain string aliases that silently swap',lang:'java',code:`type CustomerId = string;
type InvoiceId = string;
function refund(customer: CustomerId, invoice: InvoiceId): void {}
const cid: CustomerId = 'cust_9';
const iid: InvoiceId = 'inv_42';
refund(iid, cid); // compiles with no error despite swapped IDs`},
  {file:'Try: zero-cost branded types enforced by tsc',lang:'java',code:`declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };
type CustomerId = Brand<string, 'CustomerId'>;
type InvoiceId = Brand<string, 'InvoiceId'>;
function refund(customer: CustomerId, invoice: InvoiceId): void {}
// refund(iid, cid); -> TS2345: InvoiceId is not assignable to CustomerId`}],
 say:`TypeScript is structurally typed, so identical shapes are compatible regardless of alias names; when primitives represent distinct domain IDs, I add zero-cost branded types so swaps fail at compile time.`},

{id:'discriminated-unions',short:'UI state unions',title:`Union, intersection, and discriminated unions for Angular UI state`,
 body:[
  `An [[intersection]] ([[A & B]]) combines all members of both types, whereas a [[union]] ([[A | B]]) means a value is one of several alternatives. Angular components frequently track async screen state with parallel booleans and nullable fields like [[loading: boolean]], [[error: string | null]], and [[data: Invoice | null]] — a shape that permits impossible states such as loading and errored at the same time.`,
  `A [[discriminated union]] attaches a shared literal tag (like [[status: 'idle' | 'loading' | 'ready' | 'error']]) to each variant so every branch carries only the fields valid in that state. Checking [[state.status]] inside TypeScript or Angular's [[@switch]] narrows the union automatically, and assigning the [[default]] branch to [[never]] guarantees that adding a new status later triggers a compile error until every handler is updated.`],
 analogy:`Instead of three separate light switches that can accidentally turn on "Loading" and "Failed" together, a discriminated union is a rotary selector dial that can point to only one mode at a time.`,
 codes:[
  {file:'Instead of: parallel flags that allow impossible states',lang:'java',code:`interface InvoiceVm {
  loading: boolean;
  error: string | null;
  invoice: Invoice | null; // can be non-null while error is also non-null
}`},
  {file:'Try: discriminated union where each state owns its fields',lang:'java',code:`type LoadState<T> =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: T }
  | { readonly status: 'error'; readonly message: string };`}],
 say:`I replace parallel loading/error/data flags with a discriminated union keyed on a literal status field so impossible UI states cannot even be represented, and I enforce exhaustiveness with never.`},

{id:'narrowing-guards',short:'Narrowing, guards',title:`Type narrowing, custom type predicates, and exhaustiveness`,
 body:[
  `TypeScript tracks control flow to refine broad types into specific ones — a process called [[type narrowing]]. Built-in narrowing checks include [[typeof]] for primitives, [[instanceof]] for class instances (such as Angular's [[HttpErrorResponse]]), the [[in]] operator for checking property presence, equality against literals, and truthiness checks under [[strictNullChecks]].`,
  `When narrowing logic is reused across components or services, extract a [[custom type guard]] whose return type is a type predicate like [[value is Invoice]], or an assertion function returning [[asserts value is Invoice]]. Be careful: TypeScript trusts the predicate signature you write and does NOT verify that the boolean expression inside actually proves [[T]], so type guards must be kept small, thorough, and unit-tested.`],
 analogy:`Narrowing is like a security checkpoint: once you verify a badge at the door, every room behind that door knows your exact clearance without asking again.`,
 codes:[
  {file:'Instead of: unsafe type assertion with no runtime check',lang:'java',code:`function readError(err: unknown): string {
  return (err as HttpErrorResponse).error.message; // crashes if err is a string
}`},
  {file:'Try: built-in narrowing plus a reusable type predicate',lang:'java',code:`function isApiProblem(v: unknown): v is { title: string; detail: string } {
  return typeof v === 'object' && v !== null
    && 'title' in v && typeof (v as Record<string, unknown>)['title'] === 'string'
    && 'detail' in v && typeof (v as Record<string, unknown>)['detail'] === 'string';
}
function readError(err: unknown): string {
  if (err instanceof HttpErrorResponse && isApiProblem(err.error)) {
    return err.error.detail;
  }
  return 'Unexpected error';
}`}],
 say:`I rely on control-flow narrowing with typeof, instanceof, and discriminated tags, and encapsulate reusable boundary checks in small, tested type predicates instead of unsafe as casts.`},

{id:'unknown-any-never',short:'unknown, any, never',title:`unknown vs any vs never: top and bottom types`,
 body:[
  `[[any]] and [[unknown]] are both top types — every value is assignable to them — yet they behave oppositely when read. [[any]] disables type checking completely and silently infects downstream variables and return types. [[unknown]] is the type-safe counterpart: you can accept any value (JSON payloads, [[catch (err)]], [[postMessage]] events), but TypeScript refuses property access or function calls until you narrow it.`,
  `[[never]] is the bottom type representing a set with zero values: a function that always throws, an unreachable branch after narrowing every union member, or an impossible intersection like [[string & number]]. Using [[never]] in an [[assertNever(x: never): never]] helper turns missing union cases into immediate compiler errors whenever a domain model grows.`],
 analogy:`any is a backstage pass that turns off the alarm system; unknown is a sealed parcel you must inspect before opening; never is a locked door marked "impossible to reach".`,
 codes:[
  {file:'Instead of: any that disables checking across callers',lang:'java',code:`function parseTotal(payload: any): number {
  return payload.totalCents / 100; // compiles even if payload is null
}`},
  {file:'Try: unknown at the edge and never for exhaustive checks',lang:'java',code:`function assertNever(x: never): never {
  throw new Error('Unhandled variant: ' + JSON.stringify(x));
}
function parseTotal(payload: unknown): number {
  if (typeof payload === 'object' && payload !== null && 'totalCents' in payload
      && typeof payload.totalCents === 'number') {
    return payload.totalCents / 100;
  }
  throw new TypeError('Invalid payload');
}`}],
 say:`I ban explicit any in favor of unknown at untrusted boundaries so callers must narrow before reading, and I use never to prove exhaustiveness across discriminated unions.`},

{id:'generics-constraints',short:'Generics, keyof',title:`Generics, constraints, keyof, indexed access, and mapped types`,
 body:[
  `Generics preserve relationships between inputs and outputs without losing type precision. Adding an [[extends]] constraint — such as [[<T extends { id: string }>]] — lets a generic Angular store or resolver access [[item.id]] safely while still returning the caller's concrete subtype [[T]] instead of widening to a base interface.`,
  `Combining [[keyof T]] with [[indexed access]] ([[T[K]]]) links property names to their exact value types. In reusable Angular tables, pipes, and state selectors, [[ColumnDef<T, K extends keyof T>]] guarantees that a column key exists on [[T]] and that its formatter receives [[T[K]]]. [[Mapped types]] ([[{ [K in keyof T]: FormControl<T[K]> }]]) then transform one model into form controls, patch payloads, or readonly snapshots automatically.`],
 analogy:`Generics are like precision molds: keyof lists the valid slots on the mold, T[K] tells you the exact part that fits slot K, and a mapped type stamps an entire matching panel at once.`,
 codes:[
  {file:'Instead of: stringly-typed column config that loses value types',lang:'java',code:`interface ColumnDef {
  key: string;
  format: (value: any) => string; // typos and wrong value types pass silently
}`},
  {file:'Try: constrained generic column and mapped FormControls type',lang:'java',code:`interface ColumnDef<T, K extends keyof T = keyof T> {
  readonly key: K;
  readonly label: string;
  readonly format: (value: T[K]) => string;
}
type ControlsOf<T extends Record<string, unknown>> = {
  [K in keyof T]: FormControl<T[K]>;
};`}],
 say:`I use constrained generics with keyof and indexed access T[K] to tie keys to their exact property types in reusable tables and services, and mapped types to derive form and state shapes without duplication.`},

{id:'utility-types',short:'Utility types',title:`Built-in utility types for DTOs, patches, and immutable state`,
 body:[
  `Hand-copying interfaces for create payloads, update patches, and summary cards guarantees drift the moment a domain field changes. TypeScript's built-in utility types derive those shapes directly from a single source of truth: [[Pick<T, K>]] selects a subset of keys, [[Omit<T, K>]] removes server-generated fields like [[id]] or [[createdAt]], and [[Partial<T>]] makes every property optional for PATCH updates.`,
  `Pair them with [[Readonly<T>]] to keep Signal and [[@Input]] state immutable, [[Record<K, V>]] to build exhaustive lookup maps keyed by a union (such as status badge labels), and [[ReturnType<typeof fn>]] or [[Parameters<typeof fn>]] to stay synchronized with factory functions or Angular form builders without re-declaring structural types by hand.`],
 analogy:`Utility types are database views over one master table: when a column changes on the core Invoice model, every derived create, patch, and summary view updates automatically.`,
 codes:[
  {file:'Instead of: manually duplicated interfaces that drift apart',lang:'java',code:`interface Invoice { id: string; customer: string; totalCents: number; status: 'open' | 'paid'; }
interface CreateInvoice { customer: string; totalCents: number; } // drifts on rename
interface PatchInvoice { customer?: string; totalCents?: number; }`},
  {file:'Try: derived DTOs and exhaustive Record maps from one model',lang:'java',code:`type CreateInvoiceDto = Omit<Invoice, 'id' | 'status'>;
type PatchInvoiceDto = Partial<Pick<Invoice, 'customer' | 'totalCents'>>;
type ReadonlyInvoice = Readonly<Invoice>;
const STATUS_LABEL: Record<Invoice['status'], string> = {
  open: 'Awaiting payment',
  paid: 'Paid in full',
};`}],
 say:`I define one canonical domain model and derive create, patch, readonly, and lookup types with Omit, Pick, Partial, Readonly, and Record so schema refactors propagate automatically.`},

{id:'typed-forms',short:'Typed Forms',title:`Typed Reactive Forms: FormGroup, NonNullableFormBuilder, and getRawValue`,
 body:[
  `Since Angular 14, Reactive Forms are strictly typed by default: [[new FormControl('')]] infers [[FormControl<string | null>]] because calling [[control.reset()]] sets the value to [[null]] unless you opt into [[{ nonNullable: true }]] or inject [[NonNullableFormBuilder]]. When a form has real defaults, regular [[FormBuilder]] forces null checks everywhere and can submit unexpected nulls after a reset.`,
  `Watch the subtle difference between [[form.value]] and [[form.getRawValue()]]. Because disabled controls are omitted from [[form.value]], TypeScript types [[form.value]] as [[Partial<...>]] where every field can be [[undefined]]. Calling [[form.getRawValue()]] includes disabled controls and returns the exact, non-optional form shape ready to pass to a typed HTTP service.`],
 analogy:`Regular FormControl is a whiteboard that wipes to blank (null) on reset; a non-nullable FormControl is a stamped form that snaps back to its printed default value.`,
 codes:[
  {file:'Instead of: nullable FormBuilder controls and Partial .value',lang:'java',code:`private readonly fb = inject(FormBuilder);
readonly form = this.fb.group({ email: [''], seats: [1] });
submit(): void {
  // form.value is Partial<{ email: string | null; seats: number | null }>
  this.api.save(this.form.value as any);
}`},
  {file:'Try: NonNullableFormBuilder and exact getRawValue()',lang:'java',code:`private readonly fb = inject(NonNullableFormBuilder);
readonly form = this.fb.group({
  email: ['', [Validators.required, Validators.email]],
  seats: [1, [Validators.min(1)]],
});
submit(): void {
  const payload: { email: string; seats: number } = this.form.getRawValue();
  this.api.save(payload);
}`}],
 say:`I use NonNullableFormBuilder for forms with defaults so reset() restores initial values instead of null, and I read form.getRawValue() to get a complete non-Partial payload type.`},

{id:'signals-typing',short:'Signals typing',title:`Typing Angular Signals: Signal, WritableSignal, input(), and output()`,
 body:[
  `Angular Signals distinguish read-only reactive values ([[Signal<T>]]) from mutable ones ([[WritableSignal<T>]]). In services and stores, keep a private [[WritableSignal<T>]] and expose [[state.asReadonly()]] (typed as [[Signal<T>]]) plus derived [[computed(() => ...)]] signals so consumers can read reactively without ever mutating state directly. When initializing a signal with [[null]] or an empty array, supply an explicit generic like [[signal<Invoice | null>(null)]] so TypeScript does not infer [[WritableSignal<null>]] or [[WritableSignal<never[]>]].`,
  `For component APIs, modern signal functions replace decorator guesswork. [[input<T>()]] returns [[InputSignal<T | undefined>]], [[input<T>(defaultVal)]] returns [[InputSignal<T>]], and [[input.required<T>()]] enforces that every parent template binds the property under [[strictTemplates]] without needing the [[!]] definite-assignment operator. Pair them with [[output<T>()]] for typed events and [[model<T>()]] only when two-way binding is genuinely intended.`],
 analogy:`WritableSignal is the bank teller behind the glass who can update the ledger; Signal and input() are the digital display board that customers can read live but never scribble on.`,
 codes:[
  {file:'Instead of: @Input() with ! and untyped null signal',lang:'java',code:`@Input() invoice!: Invoice; // compiles even if parent omits [invoice]
selected = signal(null);    // inferred as WritableSignal<null> — cannot set Invoice!`},
  {file:'Try: explicit signal generic, asReadonly(), input.required(), output()',lang:'java',code:`private readonly _items = signal<readonly Invoice[]>([]);
readonly items: Signal<readonly Invoice[]> = this._items.asReadonly();
readonly invoice = input.required<Invoice>();
readonly selectedId = signal<InvoiceId | null>(null);
readonly paid = output<InvoiceId>();`}],
 say:`I keep WritableSignals private, expose Signal<T> via asReadonly() and computed(), annotate nullable or empty signals explicitly, and use input.required<T>() and output<T>() to eliminate non-null assertions on component inputs.`},

{id:'inject-di',short:'inject() DI typing',title:`Constructor decorators vs modern inject() dependency injection`,
 body:[
  `Classic Angular constructor injection relies on TypeScript's [[emitDecoratorMetadata]] and parameter decorators like [[@Inject(TOKEN)]] or [[@Optional()]]. Because [[@Inject()]] cannot link a token's runtime value to the TypeScript parameter type, a developer can write [[@Inject(API_URL) url: number]] and compile without warning. Optional dependencies also require matching [[@Optional()]] with a manual [[| null]] annotation that can drift out of sync.`,
  `The modern [[inject()]] function solves both issues through standard TypeScript generics. Passing a class or a typed [[InjectionToken<BillingConfig>]] infers the exact return type automatically, and passing [[{ optional: true }]] changes the return type to [[BillingConfig | null]] automatically. [[inject()]] also works cleanly in standalone functions, functional route guards, and HTTP interceptors — as long as it runs inside an active [[injection context]] (constructor, field initializer, factory, or [[runInInjectionContext]]).`],
 analogy:`@Inject() is writing a label on a box by hand and hoping it matches the contents; inject(TOKEN) pulls the contents straight out of a typed vending machine slot.`,
 codes:[
  {file:'Instead of: disconnected @Inject decorator that hides type mismatches',lang:'java',code:`export const API_URL = new InjectionToken<string>('API_URL');
constructor(
  @Optional() @Inject(API_URL) private url: number // wrong type compiles!
) {}`},
  {file:'Try: typed InjectionToken with inferred inject() return types',lang:'java',code:`export const BILLING_CFG = new InjectionToken<BillingConfig>('BILLING_CFG');
private readonly http = inject(HttpClient);
private readonly cfg = inject(BILLING_CFG, { optional: true }); // BillingConfig | null`}],
 say:`I prefer inject() with typed InjectionToken<T> definitions over constructor @Inject decorators because return types — including T | null for optional flags — are inferred directly from the token without decorator metadata drift.`},

{id:'http-safety',short:'HttpClient safety',title:`Typing HttpClient responses safely at the network boundary`,
 body:[
  `One of the most persistent misconceptions in Angular is that [[this.http.get<Invoice>(url)]] validates the JSON coming back from the server. In reality, TypeScript erases [[<Invoice>]] completely when compiling to JavaScript: [[http.get<Invoice>()]] is an unchecked type assertion that trusts whatever the backend sends. If an API renames a field, returns a string instead of a number, or sends [[null]], the corrupted value silently enters your Signals and crashes far from the network call.`,
  `Treat the HTTP layer as an untrusted boundary. Request [[this.http.get<unknown>(url)]], run the response through a runtime parser or type guard (hand-written predicate or schema library like Zod/Valibot) inside [[pipe(map(...))]], and convert wire primitives into domain types such as branded IDs or [[Date]] objects once in one place. For failures, narrow caught errors with [[err instanceof HttpErrorResponse]] before inspecting status codes or problem bodies.`],
 analogy:`Writing http.get<Invoice>() is like slapping a "Fragile: Glass" sticker on an unopened crate from customs without looking inside; receiving unknown and parsing it is opening the crate at the dock.`,
 codes:[
  {file:'Instead of: unchecked generic cast on untrusted JSON',lang:'java',code:`load(id: InvoiceId): Observable<Invoice> {
  return this.http.get<Invoice>('/api/invoices/' + id); // zero runtime check
}`},
  {file:'Try: unknown at the boundary + runtime parser into domain type',lang:'java',code:`load(id: InvoiceId): Observable<Invoice> {
  return this.http.get<unknown>('/api/invoices/' + id).pipe(
    map((raw) => parseInvoice(raw)) // throws SchemaError on drift
  );
}`}],
 say:`Because TypeScript generics vanish at runtime, http.get<T>() is just an unchecked cast; I request unknown and validate responses with a runtime parser or type guard at the service boundary.`},

{id:'template-types',short:'Strict templates',title:`Angular strictTemplates, narrowing in HTML, and template context guards`,
 body:[
  `When [[strictTemplates: true]] is enabled in [[angularCompilerOptions]], the Angular compiler converts every component HTML template into synthetic TypeScript type-check blocks and runs [[tsc]] over them. That verifies input binding types, required inputs, pipe signatures, DOM [[$event]] types, and control-flow narrowing inside [[@if]], [[@switch]], and [[@for]] blocks.`,
  `For reusable generic directives and projected [[ng-template]] slots, Angular also supports [[static ngTemplateContextGuard<T>(dir: MyDir<T>, ctx: unknown): ctx is MyCtx<T>]]. Adding that static guard tells the template compiler the exact type of [[let-item]] variables inside consumer templates, eliminating [[any]] from custom table and list components.`],
 analogy:`strictTemplates brings the same spell-checker you trust in TypeScript files into your HTML templates, and ngTemplateContextGuard hands it the custom dictionary for your generic directives.`,
 codes:[
  {file:'Instead of: untyped $event and un-narrowed union in HTML',lang:'xml',code:`<input (input)="onSearch($event.target.value)" />
<!-- TS2531/TS2339 under strictTemplates: target is EventTarget | null -->`},
  {file:'Try: typed DOM cast or helper + @switch narrowing in strictTemplates',lang:'xml',code:`<input #q (input)="onSearch(q.value)" />
@switch (state().status) {
  @case ('ready') { <p>{{ state().data.totalCents }}</p> }
  @case ('error') { <p class="err">{{ state().message }}</p> }
}`}],
 say:`With strictTemplates enabled, Angular checks template bindings, DOM events, and @switch/@if narrowing with TypeScript, and I add ngTemplateContextGuard on generic structural directives so let-variables stay strictly typed.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Lock down tsconfig.json for strict TypeScript and Angular templates`,
 what:`Configure compilerOptions and angularCompilerOptions for a billing workspace so implicit any, nullable dereferences, unchecked array indexing, and HTML template mismatches fail during compilation.`,
 files:[{name:`tsconfig.json`,lang:`json`,code:`{
  "compileOnSave": false,
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noPropertyAccessFromIndexSignature": true,
    "noFallthroughCasesInSwitch": true
  },
  "angularCompilerOptions": {
    "strictInjectionParameters": true,
    "strictInputAccessModifiers": true,
    "strictTemplates": true
  }
}`}],
 hood:`Enabling strict turns on strictNullChecks, noImplicitAny, strictFunctionTypes, and strictBindCallApply together. Adding noUncheckedIndexedAccess closes the array and dictionary lookup gap by adding | undefined to indexed reads, while strictTemplates compiles HTML bindings into TypeScript type-check blocks so template typos fail in ng build.`,
 run:{cmd:`$ npx ng build --configuration=development
Initial check with strict + noUncheckedIndexedAccess + strictTemplates:
✘ [ERROR] TS2532: Object is possibly 'undefined'.
    src/app/billing/summary.ts:14:21:
      return overdue[0].currency;
             ~~~~~~~~~~
Note: strict: true alone missed overdue[0]; noUncheckedIndexedAccess caught it.`}},

{title:`Brand domain IDs to prevent structural-typing swaps`,
 what:`Create a reusable Brand<T, Name> helper and constructor guards for InvoiceId and CustomerId so structurally identical strings cannot be passed in the wrong argument position.`,
 files:[{name:`src/app/billing/ids.ts`,lang:`java`,code:`declare const brandSym: unique symbol;

export type Brand<T, Name extends string> = T & {
  readonly [brandSym]: Name;
};

export type InvoiceId = Brand<string, 'InvoiceId'>;
export type CustomerId = Brand<string, 'CustomerId'>;

export function toInvoiceId(raw: string): InvoiceId {
  if (!raw.startsWith('inv_')) {
    throw new RangeError('Expected inv_ prefix, got: ' + raw);
  }
  return raw as InvoiceId;
}

export function toCustomerId(raw: string): CustomerId {
  if (!raw.startsWith('cust_')) {
    throw new RangeError('Expected cust_ prefix, got: ' + raw);
  }
  return raw as CustomerId;
}`}],
 hood:`Because TypeScript is structurally typed, two plain string aliases are freely assignable to each other. Intersecting string with a unique symbol property breaks structural compatibility between InvoiceId and CustomerId at compile time, while emitting plain JavaScript strings with zero wrapper allocation at runtime.`,
 run:{cmd:`$ npx tsc --noEmit
src/app/billing/refund.ts:9:14 - error TS2345:
  Argument of type 'InvoiceId' is not assignable to parameter of type 'CustomerId'.
    Type 'InvoiceId' is not assignable to type '{ readonly [brandSym]: "CustomerId"; }'.
9   issueRefund(invId, custId);
                ~~~~~
After swapping back to issueRefund(custId, invId): 0 errors.`}},

{title:`Model async screen state with a discriminated union and never`,
 what:`Define a generic LoadState<T> union keyed by a literal status discriminant and an assertNever helper so every UI state transition is type-safe and exhaustive.`,
 files:[{name:`src/app/billing/load-state.ts`,lang:`java`,code:`export type LoadState<T> =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: T }
  | { readonly status: 'error'; readonly message: string; readonly retryable: boolean };

export function assertNever(value: never): never {
  throw new Error('Unhandled LoadState variant: ' + JSON.stringify(value));
}

export function describeState<T>(state: LoadState<T>): string {
  switch (state.status) {
    case 'idle':
      return 'Select an invoice to inspect.';
    case 'loading':
      return 'Fetching latest invoice...';
    case 'ready':
      return 'Loaded successfully.';
    case 'error':
      return state.retryable ? 'Temporary error: ' + state.message : state.message;
    default:
      return assertNever(state);
  }
}`}],
 hood:`Every branch of LoadState<T> carries only the properties meaningful in that state, eliminating impossible combinations like loading: true alongside an error message. Inside switch (state.status), TypeScript narrows state per case and proves the default branch has type never — so adding a fifth status immediately flags every un-updated switch in the codebase.`,
 run:{cmd:`$ npx tsc --noEmit
0 errors when all 4 statuses are handled.
---
Testing exhaustiveness by temporarily adding { status: 'retrying' }:
src/app/billing/load-state.ts:22:26 - error TS2345:
  Argument of type '{ readonly status: "retrying"; }' is not assignable to parameter of type 'never'.`}},

{title:`Validate untrusted JSON from unknown with custom type guards`,
 what:`Write a reusable isRecord helper, an isInvoiceWire type predicate, and a parseInvoice boundary parser that rejects malformed API payloads and upgrades raw strings into branded IDs.`,
 files:[{name:`src/app/billing/invoice.model.ts`,lang:`java`,code:`import { CustomerId, InvoiceId, toCustomerId, toInvoiceId } from './ids';

export type InvoiceStatus = 'draft' | 'open' | 'paid' | 'void';

export interface Invoice {
  readonly id: InvoiceId;
  readonly customerId: CustomerId;
  readonly totalCents: number;
  readonly currency: 'USD' | 'EUR';
  readonly status: InvoiceStatus;
  readonly dueDate: string;
  readonly notes: string;
}`},
 {name:`src/app/billing/invoice.parser.ts`,lang:`java`,code:`import { Invoice, InvoiceStatus } from './invoice.model';
import { toCustomerId, toInvoiceId } from './ids';

const VALID_STATUSES = new Set<string>(['draft', 'open', 'paid', 'void']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isInvoiceStatus(v: unknown): v is InvoiceStatus {
  return typeof v === 'string' && VALID_STATUSES.has(v);
}

export function parseInvoice(raw: unknown): Invoice {
  if (!isRecord(raw)) {
    throw new TypeError('Invoice payload must be an object');
  }
  const { id, customerId, totalCents, currency, status, dueDate, notes } = raw;
  if (typeof id !== 'string' || typeof customerId !== 'string') {
    throw new TypeError('Missing string invoice or customer ID');
  }
  if (typeof totalCents !== 'number' || !Number.isFinite(totalCents)) {
    throw new TypeError('totalCents must be a finite number');
  }
  if ((currency !== 'USD' && currency !== 'EUR') || !isInvoiceStatus(status)) {
    throw new TypeError('Unsupported currency or status');
  }
  return {
    id: toInvoiceId(id),
    customerId: toCustomerId(customerId),
    totalCents,
    currency,
    status,
    dueDate: typeof dueDate === 'string' ? dueDate : '',
    notes: typeof notes === 'string' ? notes : '',
  };
}`}],
 hood:`Accepting unknown forces every field to be verified before use. Because noPropertyAccessFromIndexSignature is enabled, raw['id'] or destructuring reads unknown values safely, and any backend rename (such as totalCents becoming amountCents) throws immediately at the service boundary instead of silently computing NaN in a component.`,
 run:{cmd:`$ npx vitest run src/app/billing/invoice.parser.spec.ts
 ✓ parses valid wire JSON into branded Invoice (3 ms)
 ✓ throws TypeError when totalCents is a string "4900" (1 ms)
 ✓ throws RangeError when id lacks inv_ prefix (1 ms)
Test Files  1 passed (1) | Tests  3 passed (3)`}},

{title:`Build generic table columns with keyof, T[K], and constraints`,
 what:`Author a generic ColumnDef<T, K extends keyof T> factory and a safe pluck helper so table column definitions check field names and formatter parameter types at compile time.`,
 files:[{name:`src/app/shared/table-column.ts`,lang:`java`,code:`export interface ColumnDef<T extends object, K extends keyof T = keyof T> {
  readonly key: K;
  readonly header: string;
  readonly format: (value: T[K], row: Readonly<T>) => string;
}

export function defineColumn<T extends object, K extends keyof T>(
  col: ColumnDef<T, K>
): ColumnDef<T, K> {
  return col;
}

export function formatCell<T extends object, K extends keyof T>(
  row: Readonly<T>,
  col: ColumnDef<T, K>
): string {
  const value: T[K] = row[col.key];
  return col.format(value, row);
}`},
 {name:`src/app/billing/invoice-columns.ts`,lang:`java`,code:`import { defineColumn } from '../shared/table-column';
import { Invoice } from './invoice.model';

export const INVOICE_COLUMNS = [
  defineColumn<Invoice, 'id'>({
    key: 'id',
    header: 'Invoice',
    format: (id) => id.toUpperCase(),
  }),
  defineColumn<Invoice, 'totalCents'>({
    key: 'totalCents',
    header: 'Amount',
    format: (cents, row) => row.currency + ' ' + (cents / 100).toFixed(2),
  }),
] as const;`}],
 hood:`Constraining K extends keyof T locks key to actual property names on Invoice, and indexed access T[K] automatically types cents as number in the second column while id is InvoiceId in the first. Any typo in key or mismatched method call inside format fails immediately during tsc.`,
 run:{cmd:`$ npx tsc --noEmit
Checking invoice-columns.ts:
  key: 'totalCents' -> value inferred as number (T['totalCents'])
  key: 'id'         -> value inferred as InvoiceId (T['id'])
0 errors.`}},

{title:`Derive DTOs and lookup maps with utility types`,
 what:`Derive CreateInvoiceDto, PatchInvoiceDto, and an exhaustive STATUS_BADGE lookup from Invoice using Omit, Pick, Partial, Readonly, and Record so changes propagate from one model.`,
 files:[{name:`src/app/billing/invoice.dto.ts`,lang:`java`,code:`import { Invoice, InvoiceStatus } from './invoice.model';

export type CreateInvoiceDto = Omit<Invoice, 'id' | 'status'>;

export type PatchInvoiceDto = Partial<
  Pick<Invoice, 'totalCents' | 'dueDate' | 'notes'>
>;

export type InvoiceSummary = Readonly<
  Pick<Invoice, 'id' | 'totalCents' | 'currency' | 'status'>
>;

export interface BadgeStyle {
  readonly label: string;
  readonly tone: 'neutral' | 'info' | 'good' | 'bad';
}

export const STATUS_BADGE: Readonly<Record<InvoiceStatus, BadgeStyle>> = {
  draft: { label: 'Draft', tone: 'neutral' },
  open: { label: 'Open', tone: 'info' },
  paid: { label: 'Paid', tone: 'good' },
  void: { label: 'Void', tone: 'bad' },
};`}],
 hood:`Omit strips server-assigned fields (id, status) so callers cannot forge them when creating an invoice, while Partial<Pick<...>> restricts PATCH updates to editable fields only. Typing STATUS_BADGE with Record<InvoiceStatus, BadgeStyle> guarantees that adding a fifth status (like 'overdue') fails the build until its badge entry is added.`,
 run:{cmd:`$ npx tsc --noEmit
src/app/billing/invoice.dto.ts: 0 errors.
If 'overdue' is added to InvoiceStatus without updating STATUS_BADGE:
TS2741: Property 'overdue' is missing in type '{ draft: ...; open: ...; paid: ...; void: ...; }'.`}},

{title:`Build a strictly typed Reactive Form with NonNullableFormBuilder`,
 what:`Create an Angular Reactive Form whose controls match PatchInvoiceDto cleanly, restore default values on reset() instead of null, and produce a complete payload via getRawValue().`,
 files:[{name:`src/app/billing/invoice-edit.form.ts`,lang:`java`,code:`import { inject } from '@angular/core';
import { FormControl, FormGroup, NonNullableFormBuilder, Validators } from '@angular/forms';
import { Invoice } from './invoice.model';

export interface InvoiceEditFormControls {
  readonly totalCents: FormControl<number>;
  readonly dueDate: FormControl<string>;
  readonly notes: FormControl<string>;
}

export function createInvoiceEditForm(
  initial: Pick<Invoice, 'totalCents' | 'dueDate' | 'notes'>
): FormGroup<InvoiceEditFormControls> {
  const fb = inject(NonNullableFormBuilder);
  return fb.group({
    totalCents: [initial.totalCents, [Validators.required, Validators.min(1)]],
    dueDate: [initial.dueDate, [Validators.required]],
    notes: [initial.notes],
  });
}

export type InvoiceEditValue = ReturnType<
  FormGroup<InvoiceEditFormControls>['getRawValue']
>;`}],
 hood:`NonNullableFormBuilder sets { nonNullable: true } on every control, so calling form.reset() restores initial.totalCents rather than setting it to null. Using ReturnType<...['getRawValue']> derives the exact non-Partial submitted payload type directly from the form definition, keeping form controls and submission handlers locked together.`,
 run:{cmd:`$ npx tsc --noEmit
Inferred InvoiceEditValue: { totalCents: number; dueDate: string; notes: string; }
Comparing form.value vs form.getRawValue():
  form.value        -> Partial<{ totalCents: number; dueDate: string; notes: string; }>
  form.getRawValue() -> { totalCents: number; dueDate: string; notes: string; }`}},

{title:`Type component state and boundaries with Angular Signals`,
 what:`Author a standalone InvoiceCardComponent using input.required<T>(), output<T>(), computed(), and private WritableSignals exposed via asReadonly() with zero ! assertions.`,
 files:[{name:`src/app/billing/invoice-card.component.ts`,lang:`java`,code:`import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Invoice } from './invoice.model';
import { InvoiceId } from './ids';
import { STATUS_BADGE } from './invoice.dto';

@Component({
  selector: 'app-invoice-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h3>{{ invoice().id }} — {{ formattedTotal() }}</h3>',
})
export class InvoiceCardComponent {
  readonly invoice = input.required<Invoice>();
  readonly showNotes = input<boolean>(false);
  readonly markPaid = output<InvoiceId>();

  private readonly _busy = signal<boolean>(false);
  readonly busy = this._busy.asReadonly();

  readonly badge = computed(() => STATUS_BADGE[this.invoice().status]);
  readonly formattedTotal = computed(() => {
    const inv = this.invoice();
    return inv.currency + ' ' + (inv.totalCents / 100).toFixed(2);
  });

  triggerPay(): void {
    this._busy.set(true);
    this.markPaid.emit(this.invoice().id);
  }
}`}],
 hood:`input.required<Invoice>() gives an InputSignal<Invoice> (never undefined) while requiring every parent template to bind [invoice]. Private _busy is a WritableSignal<boolean>, whereas the public busy property is a read-only Signal<boolean>, and computed() infers BadgeStyle and string automatically from its dependencies.`,
 run:{cmd:`$ npx ng build --configuration=development
Checking parent template <app-invoice-card /> without [invoice]:
✘ [ERROR] NG8008: Required input 'invoice' from component InvoiceCardComponent must be specified.
After binding [invoice]="inv" (markPaid)="onPay($event)": Build succeeded (0 errors).`}},

{title:`Replace constructor decorators with typed InjectionToken and inject()`,
 what:`Define a typed InjectionToken<BillingConfig> with a default factory, provide it cleanly, and consume both required and optional dependencies via inject() in a service.`,
 files:[{name:`src/app/billing/billing.tokens.ts`,lang:`java`,code:`import { InjectionToken } from '@angular/core';

export interface BillingConfig {
  readonly apiBaseUrl: string;
  readonly timeoutMs: number;
}

export const BILLING_CONFIG = new InjectionToken<BillingConfig>('BILLING_CONFIG', {
  providedIn: 'root',
  factory: () => ({ apiBaseUrl: '/api/v1', timeoutMs: 8000 }),
});

export interface AuditLogger {
  log(event: string, invoiceId: string): void;
}

export const AUDIT_LOGGER = new InjectionToken<AuditLogger>('AUDIT_LOGGER');`},
 {name:`src/app/billing/invoice.service.ts`,lang:`java`,code:`import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { AUDIT_LOGGER, BILLING_CONFIG } from './billing.tokens';
import { InvoiceId } from './ids';
import { Invoice } from './invoice.model';
import { parseInvoice } from './invoice.parser';

@Injectable({ providedIn: 'root' })
export class InvoiceService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(BILLING_CONFIG);
  private readonly audit = inject(AUDIT_LOGGER, { optional: true });

  getInvoice(id: InvoiceId): Observable<Invoice> {
    return this.http.get<unknown>(this.config.apiBaseUrl + '/invoices/' + id).pipe(
      map(parseInvoice),
      tap((inv) => this.audit?.log('invoice.viewed', inv.id))
    );
  }
}`}],
 hood:`inject(BILLING_CONFIG) infers BillingConfig directly from the token's generic parameter, and inject(AUDIT_LOGGER, { optional: true }) automatically infers AuditLogger | null so optional chaining (this.audit?.log) is enforced by strictNullChecks. Because all inject() calls happen as class field initializers, they execute inside Angular's injection context.`,
 run:{cmd:`$ npx tsc --noEmit
Inferred fields in InvoiceService:
  http   -> HttpClient
  config -> BillingConfig
  audit  -> AuditLogger | null
0 errors.`}},

{title:`Connect boundary-safe HTTP, Signal state, and strictTemplate narrowing`,
 what:`Wire InvoiceService into a smart component holding a Signal<LoadState<Invoice>>, narrow HttpErrorResponse safely on failure, and verify control-flow narrowing inside the strict HTML template.`,
 files:[{name:`src/app/billing/invoice-page.component.ts`,lang:`java`,code:`import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { InvoiceId } from './ids';
import { Invoice } from './invoice.model';
import { InvoiceService } from './invoice.service';
import { LoadState } from './load-state';

@Component({
  selector: 'app-invoice-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invoice-page.component.html',
})
export class InvoicePageComponent {
  private readonly svc = inject(InvoiceService);
  private readonly _state = signal<LoadState<Invoice>>({ status: 'idle' });
  readonly state = this._state.asReadonly();

  load(id: InvoiceId): void {
    this._state.set({ status: 'loading' });
    this.svc.getInvoice(id).subscribe({
      next: (data) => this._state.set({ status: 'ready', data }),
      error: (err: unknown) => {
        const message = err instanceof HttpErrorResponse
          ? 'HTTP ' + err.status + ': ' + err.statusText
          : err instanceof Error ? err.message : 'Unknown failure';
        this._state.set({ status: 'error', message, retryable: true });
      },
    });
  }
}`},
 {name:`src/app/billing/invoice-page.component.html`,lang:`xml`,code:`@let vm = state();
@switch (vm.status) {
  @case ('idle') {
    <p>Choose an invoice to load.</p>
  }
  @case ('loading') {
    <p aria-busy="true">Loading invoice...</p>
  }
  @case ('ready') {
    <article>
      <h2>{{ vm.data.id }}</h2>
      <p>{{ vm.data.currency }} {{ vm.data.totalCents / 100 }}</p>
    </article>
  }
  @case ('error') {
    <p role="alert">{{ vm.message }}</p>
  }
}`}],
 hood:`Capturing state() once in @let vm = state() lets Angular's strictTemplates narrow the discriminated union across every @case branch without re-invoking the signal. Inside @case ('ready'), vm.data is guaranteed to be Invoice; inside @case ('error'), vm.message is string, and accessing vm.data there fails ng build immediately.`,
 run:{cmd:`$ npx ng build --configuration=production
✔ Building...
Application bundle generation complete. [2.418 seconds]
Strict TypeScript + strictTemplates checks: 0 errors, 0 warnings.`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'typescript-q-01',short:`Unchecked indexing`,q:`Your Angular workspace has "strict": true in tsconfig.json. Why does items[0].name still compile without an undefined warning?`,
 opts:[`strict: true does not enable noUncheckedIndexedAccess; turn it on explicitly`,`strict: true only checks function parameters and skips all array literals completely`,`Angular's CLI automatically disables strictNullChecks for arrays during builds`,`TypeScript guarantees every array has at least one element when strict is enabled`],ans:0,
 exp:`strict: true turns on strictNullChecks and noImplicitAny, but intentionally leaves noUncheckedIndexedAccess off by default. Enabling noUncheckedIndexedAccess types items[0] as T | undefined.`},

{id:'typescript-q-02',short:`Structural typing`,q:`Both type OrderId = string and type UserId = string are declared. What happens when you pass a UserId where an OrderId is expected?`,
 opts:[`TypeScript throws TS2345 because distinct type aliases are never compatible`,`It compiles silently because TypeScript checks structure, not alias names`,`Angular's compiler flags it only if strictTemplates is turned on in tsconfig`,`TypeScript coerces the value at runtime and logs a deprecation warning`],ans:1,
 exp:`TypeScript uses structural typing: plain primitive aliases resolve to the same underlying string type. Use a branded intersection type when you need nominal separation.`},

{id:'typescript-q-03',short:`Discriminated union`,q:`Why is a discriminated union (idle | loading | ready | error) better than separate loading, error, and data fields on a component?`,
 opts:[`It reduces the JSON bundle size by compressing boolean flags into bitmasks`,`Angular change detection only triggers when a component uses union types`,`It makes impossible combinations like loading and errored unrepresentable`,`It automatically retries failed HttpClient requests whenever status is error`],ans:2,
 exp:`A discriminated union ties each field (data, message) to its exact literal status branch, preventing invalid state combinations and enabling clean @switch narrowing.`},

{id:'typescript-q-04',short:`Exhaustiveness check`,q:`You add 'retrying' to LoadState<T> and want tsc to fail anywhere a switch forgets to handle it. What should the default branch do?`,
 opts:[`Throw a plain Error without referencing the switched state variable at all`,`Cast the state variable to any and log it to the browser console in dev mode`,`Return undefined so strictNullChecks flags every caller of the switch helper`,`Assign or pass the remaining state value to a parameter typed as never`],ans:3,
 exp:`If every union member is handled, the switched variable narrows to never in default. Passing it to assertNever(x: never) produces a compile error the moment an unhandled variant exists.`},

{id:'typescript-q-05',short:`unknown vs any`,q:`Which statement accurately contrasts unknown and any in TypeScript?`,
 opts:[`unknown requires narrowing before use; any silently disables type checking`,`any is only allowed in catch blocks, whereas unknown works in every function`,`unknown validates object shapes automatically at runtime, unlike any casts`,`any accepts only objects and arrays, while unknown also accepts primitives`],ans:0,
 exp:`Both are top types that accept any value, but unknown forces you to prove the type via control-flow narrowing or a guard before reading properties or calling methods.`},

{id:'typescript-q-06',short:`Type predicates`,q:`What risk should you keep in mind when writing a custom type guard function isInvoice(v: unknown): v is Invoice?`,
 file:`guard.ts`,lang:`java`,code:`function isInvoice(v: unknown): v is Invoice {
  return typeof v === 'object' && v !== null; // incomplete check!
}`,
 opts:[`Type predicates cannot be used inside Angular services or RxJS pipe operators`,`tsc trusts your predicate signature and will not catch an incomplete check`,`Returning a type predicate doubles memory usage by cloning the checked object`,`Type predicates are ignored unless noUncheckedIndexedAccess is also enabled`],ans:1,
 exp:`TypeScript checks only that a type predicate returns boolean — it does not verify that your checks actually prove every property of Invoice. Keep predicates strict and unit-tested.`},

{id:'typescript-q-07',short:`Generic constraints`,q:`In function getField<T, K extends keyof T>(obj: T, key: K): T[K], what type does getField(invoice, 'totalCents') return?`,
 opts:[`unknown, because generic indexed lookups always widen to the top type`,`Invoice[keyof Invoice], which is a union of every field type on Invoice`,`number, the exact property type of totalCents on the Invoice interface`,`string | number, because object keys are always widened to string keys`],ans:2,
 exp:`Constraining K extends keyof T binds K to the literal 'totalCents', so indexed access T[K] resolves specifically to Invoice['totalCents'] (number).`},

{id:'typescript-q-08',short:`Mapped types`,q:`What does type ControlsOf<T> = { [K in keyof T]: FormControl<T[K]> } produce for { email: string; seats: number }?`,
 opts:[`A single FormControl holding the union type string | number at runtime`,`An array of FormControl tuples indexed by numeric property positions only`,`A Partial object where every FormControl property is marked optional by default`,`{ email: FormControl<string>; seats: FormControl<number> }`],ans:3,
 exp:`A mapped type iterates over each key K in keyof T and wraps each property's exact type T[K] in FormControl<T[K]>, keeping forms synchronized with the interface.`},

{id:'typescript-q-09',short:`Utility types`,q:`You want a PATCH payload containing only optional dueDate and notes from Invoice. Which utility type expression matches best?`,
 opts:[`Partial<Pick<Invoice, 'dueDate' | 'notes'>>`,`Omit<Invoice, 'dueDate' | 'notes'> because Omit selects listed properties`,`Required<Pick<Invoice, 'dueDate' | 'notes'>> to allow partial updates`,`Record<'dueDate' | 'notes', Invoice> to map both keys onto the interface`],ans:0,
 exp:`Pick narrows Invoice down to just dueDate and notes, and wrapping it in Partial makes both selected properties optional for PATCH requests.`},

{id:'typescript-q-10',short:`Record exhaustiveness`,q:`Why type a status-to-label map as Record<InvoiceStatus, string> instead of Record<string, string>?`,
 opts:[`Record<string, string> is deprecated in TypeScript 5 and fails under strict`,`Adding a new InvoiceStatus causes a compile error until the map handles it`,`Record<InvoiceStatus, string> freezes the object at runtime automatically`,`Record<string, string> cannot be indexed inside Angular HTML templates`],ans:1,
 exp:`Using a union key with Record forces every member of InvoiceStatus to exist in the map, turning forgotten status labels into immediate build errors.`},

{id:'typescript-q-11',short:`NonNullable forms`,q:`You create a form using regular FormBuilder: fb.group({ seats: [1] }). Why is form.controls.seats.value typed as number | null?`,
 opts:[`Because HTML number inputs always emit null before a user blurs the field`,`Because Angular's Validators.min can overwrite invalid numbers with null`,`Because calling form.reset() sets nullable FormControls back to null`,`Because FormBuilder disables strictNullChecks on numeric form controls`],ans:2,
 exp:`Unless created with NonNullableFormBuilder or { nonNullable: true }, calling reset() assigns null to the control, so Angular accurately includes null in its type.`},

{id:'typescript-q-12',short:`form.getRawValue()`,q:`Why does Angular type form.value as Partial<...> whereas form.getRawValue() has every control property required?`,
 opts:[`form.value only returns controls that are currently marked dirty by the user`,`form.getRawValue() converts null control values into empty strings automatically`,`form.value skips asynchronous validators, making every field potentially missing`,`Disabled controls are excluded from form.value but included in getRawValue()`],ans:3,
 exp:`When any control is disabled, form.value omits that key — so TypeScript must type it as Partial. getRawValue() always includes disabled controls with their full types.`},

{id:'typescript-q-13',short:`Empty signal type`,q:`What type does TypeScript infer for readonly selected = signal(null) under strictNullChecks: true?`,
 file:`store.ts`,lang:`java`,code:`readonly selected = signal(null);
select(inv: Invoice): void {
  this.selected.set(inv); // fails here
}`,
 opts:[`WritableSignal<null>, so calling .set(inv) fails with TS2345`,`WritableSignal<Invoice | null>, inferred lazily from the first .set() call`,`Signal<unknown>, which prevents calling .set() until cast to WritableSignal`,`WritableSignal<any>, because null always widens to any under strict mode`],ans:0,
 exp:`With strictNullChecks enabled, signal(null) infers WritableSignal<null>. Pass an explicit generic: signal<Invoice | null>(null).`},

{id:'typescript-q-14',short:`Signal input()`,q:`How does readonly invoice = input.required<Invoice>() differ from @Input() invoice!: Invoice;?`,
 opts:[`input.required() allows the child component to mutate the parent's invoice directly`,`input.required() checks parent bindings at build time without a ! assertion`,`@Input() with ! validates the bound object shape at runtime on every change`,`input.required() returns a WritableSignal so effects can overwrite its value`],ans:1,
 exp:`input.required<Invoice>() returns a read-only InputSignal<Invoice> and causes Angular's strictTemplates checker to reject any parent template that omits [invoice].`},

{id:'typescript-q-15',short:`inject() optional`,q:`What type does TypeScript infer for const logger = inject(AUDIT_LOGGER, { optional: true }) when AUDIT_LOGGER is InjectionToken<AuditLogger>?`,
 opts:[`AuditLogger, throwing a compile error if no root provider is registered`,`AuditLogger | undefined, matching standard TypeScript optional parameters`,`AuditLogger | null, inferred from the optional: true overload`,`unknown, requiring an explicit instanceof AuditLogger check before calling`],ans:2,
 exp:`Angular's inject() overloads map { optional: true } directly to T | null, matching Angular's runtime behavior of returning null when no provider is found.`},

{id:'typescript-q-16',short:`Injection context`,q:`A developer calls inject(InvoiceService) inside a component's onClick() method. What happens?`,
 opts:[`tsc rejects the call at compile time with TS2345 because onClick is a method`,`Angular lazily creates a fresh component injector and resolves the service`,`It works only when the service is decorated with providedIn: 'root'`,`TypeScript compiles it, but Angular throws NG0203 at runtime`],ans:3,
 exp:`TypeScript cannot track dynamic injection contexts. Calling inject() outside a constructor, field initializer, factory, or runInInjectionContext fails at runtime with NG0203.`},

{id:'typescript-q-17',short:`HttpClient generic`,q:`What does this.http.get<Invoice>('/api/invoices/42') actually do at runtime?`,
 opts:[`Nothing type-related: <Invoice> is erased and raw JSON is emitted as-is`,`HttpClient validates every property against the Invoice interface automatically`,`Angular strips any extra JSON keys not declared on the Invoice interface`,`It converts ISO date strings into Date instances whenever Invoice expects Date`],ans:0,
 exp:`TypeScript generics are erased at compile time. http.get<Invoice>() is purely an assertion; to verify real payloads, type the call as http.get<unknown>() and parse it.`},

{id:'typescript-q-18',short:`strictTemplates`,q:`Under strictTemplates: true, why does <input (input)="search($event.target.value)"> fail to compile?`,
 opts:[`Because Angular templates forbid reading properties from $event in any binding`,`Because $event.target is EventTarget | null, which has no .value property`,`Because (input) events emit plain strings rather than DOM Event objects`,`Because strictTemplates disables inline method calls inside event bindings`],ans:1,
 exp:`DOM Event.target is typed as EventTarget | null. Use a template reference variable (#box and search(box.value)) or narrow inside a component helper.`},

{id:'typescript-q-19',short:`Template narrowing`,q:`Inside an Angular template with strictTemplates, why capture a signal with @let vm = state(); before @switch (vm.status)?`,
 opts:[`Signals cannot be called inside @switch expressions under Angular 19 syntax`,`@let automatically unsubscribes the signal when the component is destroyed`,`Narrowing applies to the local vm variable across @case branches cleanly`,`Using @let bypasses strictTemplates checking for nested property lookups`],ans:2,
 exp:`Calling state() repeatedly does not narrow across separate calls unless cached in a local binding (or narrowed directly on a single read). @let vm = state() gives TypeScript one stable symbol to narrow across every @case.`},

{id:'typescript-q-20',short:`Template context guard`,q:`How do you make let-row strictly typed inside a consumer's <ng-template> for a generic Angular structural directive?`,
 opts:[`Decorate the directive class with @Injectable({ providedIn: 'any' })`,`Pass strictTemplates: false in the component metadata for that directive`,`Cast $implicit to any inside ViewContainerRef.createEmbeddedView()`,`Implement static ngTemplateContextGuard<T> returning ctx is MyCtx<T>`],ans:3,
 exp:`Angular's template type checker inspects static ngTemplateContextGuard on directives to narrow the template context type for let-variables in consumer templates.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'typescript-d-01',title:`Checkout crashed with TypeError on an empty overdue list`,
 symptom:`Runtime error in production:
TypeError: Cannot read properties of undefined (reading 'currency')
  at BillingSummaryComponent.topCurrency (billing-summary.component.ts:18)
CI passed with "strict": true and 0 TypeScript errors.`,
 file:`billing-summary.component.ts`,lang:`java`,code:`topCurrency(invoices: readonly Invoice[]): string {
  const overdue = invoices.filter((i) => i.status === 'open');
  return overdue[0].currency; // look here: compiles under strict: true alone
}`,
 opts:[`noUncheckedIndexedAccess is off, so overdue[0] was typed as Invoice`,`strict: true does not apply to methods that accept readonly array inputs`,`Array.prototype.filter always returns any[] in Angular standalone components`,`Readonly arrays cannot be indexed with bracket notation in TypeScript 5`],ans:0,
 exp:`strict: true does not enable noUncheckedIndexedAccess. Turning it on types overdue[0] as Invoice | undefined, forcing a guard before reading .currency.`},

{id:'typescript-d-02',title:`Refund API credited the wrong customer in staging`,
 symptom:`POST /api/v1/refunds -> 404 {"detail":"Customer inv_882 not found"}
The pull request passed strict tsc, ESLint, and template checks with 0 errors.`,
 file:`refund.service.ts`,lang:`java`,code:`export type CustomerId = string;
export type InvoiceId = string;
submitRefund(invId: InvoiceId, custId: CustomerId) {
  return this.api.refund(invId, custId); // look here: api.refund expects (CustomerId, InvoiceId)
}`,
 opts:[`ESLint disabled parameter order checks because both arguments are local`,`Plain string aliases are structurally identical; brand the ID types`,`HttpClient swapped the two JSON keys alphabetically during serialization`,`TypeScript only checks parameter types when using interfaces, not type aliases`],ans:1,
 exp:`Because TypeScript is structurally typed, CustomerId and InvoiceId were both just string. Branding them with a unique phantom property catches argument swaps at compile time.`},

{id:'typescript-d-03',title:`Checkout displayed "$NaN" after a backend field rename`,
 symptom:`Rendered DOM: "Total due: $NaN"
Network response: {"id":"inv_42","amountCents":4900,"currency":"USD"}
ng build --configuration=production succeeded with 0 errors.`,
 file:`invoice.service.ts`,lang:`java`,code:`getInvoice(id: InvoiceId): Observable<Invoice> {
  return this.http.get<Invoice>('/api/invoices/' + id); // look here: unchecked generic
}`,
 opts:[`Angular's currency pipe cannot divide integers when strictTemplates is on`,`The Observable cold stream dropped totalCents during RxJS subscription`,`http.get<Invoice>() is erased at compile time; parse from unknown`,`tsconfig strictNullChecks turned the missing number field into NaN silently`],ans:2,
 exp:`http.get<Invoice>() performs zero runtime validation. Receiving http.get<unknown>() and validating through parseInvoice() fails fast when totalCents is renamed to amountCents.`},

{id:'typescript-d-04',title:`Saving settings after clicking Reset returned HTTP 400`,
 symptom:`PATCH /api/v1/billing-settings -> 400 {"error":"seats must be an integer, got null"}
Repro: user clicked Reset, then clicked Save immediately.`,
 file:`settings.component.ts`,lang:`java`,code:`private readonly fb = inject(FormBuilder); // look here: nullable controls by default
readonly form = this.fb.group({ email: ['ops@acme.io'], seats: [5] });
reset(): void { this.form.reset(); }
save(): void { this.svc.update(this.form.getRawValue() as SettingsDto); }`,
 opts:[`form.getRawValue() intentionally replaces unchanged values with null on submit`,`Validators.required is missing, which causes FormBuilder to emit null values`,`HttpClient converts zero and default integers into null during PATCH calls`,`FormBuilder creates nullable controls; use NonNullableFormBuilder`],ans:3,
 exp:`Regular FormBuilder resets controls to null, and the as SettingsDto cast hid the mismatch. Switch to NonNullableFormBuilder so reset() restores the initial values (5 and 'ops@acme.io').`},

{id:'typescript-d-05',title:`Disabled email field vanished from the PATCH request body`,
 symptom:`PATCH /api/v1/profile -> 422 {"detail":"email is required"}
The email input is read-only (disabled) for SSO accounts, and the form compiled cleanly.`,
 file:`profile.component.ts`,lang:`java`,code:`readonly form = this.fb.group({
  email: [{ value: 'ada@acme.io', disabled: true }],
  displayName: ['Ada'],
});
save(): void {
  this.svc.saveProfile(this.form.value); // look here: disabled keys are omitted
}`,
 opts:[`form.value excludes disabled controls; read form.getRawValue() instead`,`NonNullableFormBuilder strips any control initialized with a config object`,`Disabled controls are cleared to undefined whenever OnPush runs change detection`,`Angular Reactive Forms cannot serialize controls whose initial value is a string`],ans:0,
 exp:`form.value omits disabled controls (which is why TypeScript types it as Partial<...>). Calling form.getRawValue() includes disabled fields with exact non-optional types.`},

{id:'typescript-d-06',title:`Spinner and error banner appeared simultaneously on slow retries`,
 symptom:`UI screenshot: loading spinner spinning directly above "Network timeout" alert.
Occurred when user clicked Retry while an earlier error state was still populated.`,
 file:`invoice-store.ts`,lang:`java`,code:`readonly loading = signal(false);
readonly error = signal<string | null>(null);
reload(): void {
  this.loading.set(true); // look here: forgot to clear error signal
}`,
 opts:[`Angular Signals batch updates asynchronously, delaying error.set(null) by a tick`,`Independent signals allow impossible states; use a discriminated union`,`Signals cannot hold string | null values reliably under OnPush change detection`,`Setting loading to true freezes other signals in the same service instance`],ans:1,
 exp:`Modeling state as a single LoadState<Invoice> discriminated union makes loading and error mutually exclusive by construction: setting { status: 'loading' } atomically replaces the error variant.`},

{id:'typescript-d-07',title:`Clicking "Export CSV" threw NG0203 in production`,
 symptom:`ERROR RuntimeError: NG0203: inject() must be called from an injection context
  at InvoicePageComponent.exportCsv (invoice-page.component.ts:27)
ng build passed with zero TypeScript errors.`,
 file:`invoice-page.component.ts`,lang:`java`,code:`exportCsv(): void {
  const exporter = inject(CsvExporterService); // look here: runs on DOM click
  exporter.download(this.invoices());
}`,
 opts:[`CsvExporterService is missing an InjectionToken wrapper for standalone apps`,`inject() cannot be used inside components that enable OnPush change detection`,`inject() ran outside an injection context; move it to a field initializer`,`TypeScript's strictInjectionParameters flag was accidentally left enabled`],ans:2,
 exp:`inject() must execute during construction, a class field initializer, a factory, or runInInjectionContext. Move private readonly exporter = inject(CsvExporterService); to a class field.`},

{id:'typescript-d-08',title:`Feature flag silently behaved as undefined after a refactor`,
 symptom:`Staging banner never rendered even though { showBetaBanner: true } was provided.
Zero TypeScript errors after renaming betaBanner -> showBetaBanner in the provider.`,
 file:`banner.component.ts`,lang:`java`,code:`constructor(
  @Optional() @Inject('FLAGS') private flags?: { betaBanner: boolean } // look here: string token
) {}`,
 opts:[`Angular's @Optional() decorator always injects undefined in standalone components`,`Constructor injection is completely ignored in Angular 19 unless using signals`,`JSON objects provided to Angular DI cannot have camelCase boolean properties`,`String @Inject tokens are untyped; use a shared InjectionToken<Flags>`],ans:3,
 exp:`String tokens decouple the provider's shape from the consumer's parameter type. Sharing new InjectionToken<Flags>('FLAGS') and consuming it with inject(FLAGS, { optional: true }) catches renames immediately.`},

{id:'typescript-d-09',title:`Type guard let malformed objects crash downstream formatting`,
 symptom:`TypeError: inv.id.toUpperCase is not a function
  at InvoiceTableComponent.formatId (invoice-table.component.ts:11)
The guard returned true for {"id": 12345} and TypeScript treated id as string.`,
 file:`invoice.guard.ts`,lang:`java`,code:`export function isInvoice(v: unknown): v is Invoice {
  return typeof v === 'object' && v !== null && 'id' in v; // look here: never checked typeof v.id
}`,
 opts:[`The predicate promised Invoice without checking each field's runtime type`,`The in operator coerces numeric properties into strings during compilation`,`TypeScript's unknown narrowing stops working when objects contain numeric IDs`,`Angular's template compiler ignores exported type guards from utility files`],ans:0,
 exp:`TypeScript trusts your v is Invoice predicate blindly. Checking only 'id' in v allowed a numeric id through; validate typeof and nested fields thoroughly (or use a schema validator).`},

{id:'typescript-d-10',title:`Template failed ng build after enabling strictTemplates`,
 symptom:`✘ [ERROR] TS2339: Property 'value' does not exist on type 'EventTarget'.
    src/app/billing/search-bar.component.html:2:36`,
 file:`search-bar.component.html`,lang:`xml`,code:`<input type="search"
  (input)="onQuery($event.target.value)" /> <!-- look here: EventTarget | null -->`,
 opts:[`strictTemplates requires every <input> element to bind via Reactive Forms`,`$event.target is EventTarget | null; read from a #ref or narrow in TS`,`Angular renamed the DOM input event to valueChange when strictTemplates is on`,`HTML attributes cannot pass arguments to component methods in standalone views`],ans:1,
 exp:`Under strictTemplates, Angular types $event accurately as Event, whose target is EventTarget | null. Bind a template variable (<input #q (input)="onQuery(q.value)">) or narrow HTMLInputElement in TypeScript.`}
];
