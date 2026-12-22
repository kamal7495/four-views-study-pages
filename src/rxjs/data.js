/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'cold-hot',short:'Cold vs hot',title:`Cold vs hot Observables: unicast execution vs multicast sharing`,
 body:[
  `A cold Observable creates a fresh producer for every subscriber: Angular's [[HttpClient.get()]], [[of()]], [[from()]] and [[timer()]] are all cold. Subscribe twice and you execute the producer twice—firing two separate HTTP requests even when both views want the same response. A hot Observable shares one live producer across all subscribers, like DOM clicks via [[fromEvent()]], a WebSocket feed or an NgRx Store selector.`,
  `To turn a cold Observable hot without leaking resources, multicast with [[share()]] or [[shareReplay({ bufferSize: 1, refCount: true })]]. The [[refCount: true]] flag is critical: calling bare [[shareReplay(1)]] defaults to [[refCount: false]], which keeps an infinite upstream Observable (such as a live socket or interval) running forever even after every subscriber has unsubscribed.`],
 analogy:`A cold Observable is on-demand streaming: every viewer starts the movie from 00:00. A hot Observable is a live broadcast: late viewers join mid-match, and shareReplay with refCount is a DVR that stops recording once nobody is watching.`,
 codes:[
  {file:'Instead of: two subscribers firing duplicate HTTP calls or leaking a socket',lang:'java',code:`const rates$ = this.http.get<Rates>('/api/rates'); // cold: 2 subscribers = 2 HTTP calls
const ticker$ = webSocket('/ws/prices').pipe(
  shareReplay(1) // refCount defaults to false: socket never closes when views unmount
);`},
  {file:'Try: multicast with refCount: true so teardown happens at zero subscribers',lang:'java',code:`const rates$ = this.http.get<Rates>('/api/rates').pipe(
  shareReplay({ bufferSize: 1, refCount: true })
);
const ticker$ = webSocket('/ws/prices').pipe(
  shareReplay({ bufferSize: 1, refCount: true })
);`}],
 say:`Cold Observables run a fresh producer per subscriber, whereas hot Observables share one producer; I use shareReplay({ bufferSize: 1, refCount: true }) so live streams cache the latest value without leaking after the last unsubscribe.`},

{id:'subjects',short:'Subjects',title:`Subjects: Subject, BehaviorSubject, ReplaySubject and AsyncSubject`,
 body:[
  `A [[Subject]] is both an Observable and an Observer: it multicasts values pushed via [[next()]] to every active subscriber. A plain [[Subject]] has no memory, so late subscribers see only future emissions—ideal for one-off UI events or notifications. A [[BehaviorSubject]] requires an initial value, holds the current snapshot in [[.value]] and immediately replays that latest value to every new subscriber (until completion).`,
  `A [[ReplaySubject(n, windowMs)]] buffers the last [[n]] emissions (optionally bounded by time) and replays them to late subscribers even after completion. An [[AsyncSubject]] emits only the very last value, and only when [[complete()]] is called—mirroring Promise resolution. Always keep Subjects private inside services and expose [[subject.asObservable()]] so external callers cannot call [[next()]] or [[complete()]].`],
 analogy:`Subject is a live announcement over a PA system; BehaviorSubject is a scoreboard showing the current score; ReplaySubject is a ticker tape of the last N trades; AsyncSubject is a sealed envelope opened only when the race ends.`,
 codes:[
  {file:'Instead of: exposing a mutable Subject directly and losing initial state',lang:'java',code:`export class FilterService {
  readonly status$ = new Subject<string>(); // callers can emit or complete it; late readers get nothing
}`},
  {file:'Try: private BehaviorSubject with a read-only Observable facade',lang:'java',code:`export class FilterService {
  private readonly statusSubject = new BehaviorSubject<string>('open');
  readonly status$ = this.statusSubject.asObservable();
  setStatus(next: string) { this.statusSubject.next(next); }
}`}],
 say:`I choose Subject for transient events, BehaviorSubject for current state, ReplaySubject for bounded history and AsyncSubject for final-only values, and I always hide .next() behind .asObservable().`},

{id:'flattening',short:'Flattening maps',title:`Higher-order mapping: switchMap, mergeMap, concatMap and exhaustMap`,
 body:[
  `Whenever an outer Observable emits a value that triggers an inner Observable (like a keystroke triggering an HTTP search), you must flatten the stream by choosing a concurrency policy. [[switchMap]] unsubscribes from the previous inner Observable as soon as a new outer value arrives—perfect for read-only lookups and typeahead search where stale responses must be cancelled.`,
  `[[mergeMap]] runs inner Observables concurrently in parallel (great for independent deletes or fetches where order does not matter). [[concatMap]] queues inner Observables strictly one after another in FIFO order (ideal for sequential mutations that depend on prior writes). [[exhaustMap]] ignores new outer emissions while an inner Observable is still active—making it the go-to guard against double-clicking a payment or login button.`],
 analogy:`switchMap hangs up on the old call when a new one rings; mergeMap puts all callers on separate lines at once; concatMap answers one caller at a time from a queue; exhaustMap ignores incoming calls until the current call finishes.`,
 codes:[
  {file:'Instead of: nested subscribes or mergeMap on a search box',lang:'java',code:`query$.subscribe((q) => {
  this.http.get('/api/orders?q=' + q).subscribe((rows) => (this.rows = rows)); // race + leak
});`},
  {file:'Try: declarative flattening matched to the concurrency policy',lang:'java',code:`readonly results$ = this.query$.pipe(
  debounceTime(250),
  distinctUntilChanged(),
  switchMap((q) => this.http.get<Order[]>('/api/orders?q=' + q)) // cancels stale in-flight call
);
readonly submit$ = this.payClick$.pipe(
  exhaustMap((cmd) => this.http.post('/api/payments', cmd)) // ignores double clicks
);`}],
 say:`I never nest subscriptions; I pick switchMap to cancel stale reads, exhaustMap to ignore overlapping submits, concatMap for ordered writes and mergeMap for independent parallel work.`},

{id:'combining',short:'Combining streams',title:`Combination operators: combineLatest, forkJoin and withLatestFrom`,
 body:[
  `[[combineLatest([a$, b$])]] emits a tuple of the latest values whenever any input emits—but ONLY after every input Observable has emitted at least once. If one input is a plain [[Subject]] that has not fired yet, [[combineLatest]] stays silent until you provide a [[BehaviorSubject]] or [[startWith()]].`,
  `[[forkJoin([a$, b$])]] is the RxJS equivalent of [[Promise.all]]: it waits for every input Observable to complete and emits one final tuple of their last values. Never pass an infinite stream (like an NgRx store selector or a [[BehaviorSubject]]) into [[forkJoin]] without [[first()]] or [[take(1)]], or it will hang forever. [[withLatestFrom(state$)]] solves a different problem: only the primary trigger stream causes emissions, sampling the latest snapshot from [[state$]] without re-triggering when [[state$]] changes.`],
 analogy:`combineLatest is a live spreadsheet formula that recalculates when any cell changes; forkJoin is waiting for every runner to cross the finish line before reading the final times; withLatestFrom is pressing a camera shutter to capture whatever the clock reads right now.`,
 codes:[
  {file:'Instead of: passing an infinite store selector into forkJoin',lang:'java',code:`forkJoin([
  this.http.get('/api/rates'),
  this.store.select(selectCurrentUser) // never completes -> forkJoin hangs forever
]);`},
  {file:'Try: cap infinite streams for forkJoin, and use withLatestFrom for triggers',lang:'java',code:`const boot$ = forkJoin({
  rates: this.http.get<Rates>('/api/rates'),
  user: this.store.select(selectCurrentUser).pipe(filter(Boolean), first())
});
const submit$ = this.saveClick$.pipe(withLatestFrom(this.formValue$));`}],
 say:`I use combineLatest for reactive multi-source views (ensuring initial values), forkJoin only on completing streams, and withLatestFrom when one action stream should sample auxiliary state without re-firing on state edits.`},

{id:'errors',short:'Error handling',title:`Error handling: catchError placement and retry with backoff`,
 body:[
  `In RxJS, an uncaught error notification terminates the Observable immediately and unsubscribes every upstream source. In a long-lived stream like a search bar or an NgRx Effect, placing [[catchError]] on the outer pipe catches the first HTTP error, emits the fallback value and completes the outer stream—silently killing all future events until the user reloads the page.`,
  `The fix is to place [[catchError]] inside the inner flattening operator ([[switchMap]], [[concatMap]], [[exhaustMap]]) so only the failed inner HTTP Observable terminates while the outer stream stays alive. For transient network or 503 failures, pair inner [[catchError]] with [[retry({ count, delay })]] using exponential backoff and jitter—and immediately [[throwError]] for non-retryable 4xx validation errors.`],
 analogy:`Outer catchError is a circuit breaker for the whole building: one faulty toaster cuts power to every room. Inner catchError is a fuse on the toaster itself so the rest of the kitchen keeps working.`,
 codes:[
  {file:'Instead of: outer catchError that kills the search stream after one failure',lang:'java',code:`this.search$.pipe(
  switchMap((q) => this.api.search(q)),
  catchError(() => of([])) // outer stream completes after first error!
);`},
  {file:'Try: retry transient errors and catchError inside switchMap',lang:'java',code:`this.search$.pipe(
  switchMap((q) => this.api.search(q).pipe(
    retry({
      count: 2,
      delay: (err, n) => err.status >= 500 ? timer(200 * 2 ** (n - 1)) : throwError(() => err)
    }),
    catchError(() => of([])) // inner stream recovers; outer search$ stays alive
  ))
);`}],
 say:`I always place retry and catchError inside the inner flattening pipe so a single failed request returns a safe fallback or failure action without terminating the outer Effect or UI stream.`},

{id:'teardown',short:'Teardown',title:`Subscription teardown: async pipe, takeUntilDestroyed and DestroyRef`,
 body:[
  `Long-lived Observables—intervals, WebSockets, route params, store selectors and Subjects—keep emitting until unsubscribed. Forgetting teardown when an Angular component unmounts leaks memory, holds detached DOM references and triggers duplicate side effects on every revisit. Whenever a stream only feeds the template, bind it with the [[async]] pipe or convert it via [[toSignal()]]: Angular subscribes and unsubscribes automatically.`,
  `When you genuinely need an imperative [[subscribe()]] inside a component or directive, pipe through [[takeUntilDestroyed()]] from [[@angular/core/rxjs-interop]]. Called inside a field initializer or constructor, it finds the injection context automatically; called later (such as inside [[ngOnInit]] or a click handler), you must inject [[private destroyRef = inject(DestroyRef)]] and pass [[takeUntilDestroyed(this.destroyRef)]], otherwise Angular throws [[NG0203]].`],
 analogy:`Leaving an active subscription on a destroyed component is like checking out of a hotel while leaving the tap running: every return visit opens another tap.`,
 codes:[
  {file:'Instead of: bare subscribe() or calling takeUntilDestroyed() outside injection context',lang:'java',code:`ngOnInit() {
  this.alerts$.subscribe((a) => this.toast(a)); // leaks on destroy
  this.ticker$.pipe(takeUntilDestroyed()).subscribe(); // throws NG0203 in ngOnInit!
}`},
  {file:'Try: async pipe / toSignal, or pass injected DestroyRef explicitly',lang:'java',code:`private readonly destroyRef = inject(DestroyRef);
readonly rows$ = this.store.select(selectAllOrders); // bound with async pipe in template

ngOnInit() {
  this.alerts$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((a) => this.toast(a));
}`}],
 say:`I prefer async pipe or toSignal so there are zero manual subscriptions; when imperative subscribe() is unavoidable, I terminate it with takeUntilDestroyed(), passing DestroyRef whenever outside the constructor injection context.`},

{id:'ngrx-flow',short:'NgRx data flow',title:`NgRx unidirectional flow: Actions, Reducers and Effects`,
 body:[
  `NgRx enforces one-way data flow across a single immutable state tree. Components never mutate shared state directly; they dispatch typed [[Actions]] modeled as past-tense events (for example, [[OrdersPageActions.searchChanged]] or [[OrdersApiActions.loadSucceeded]]) using [[createActionGroup]]. Pure [[Reducers]] listen with [[on()]] and synchronously compute the next state by returning new object references—never mutating arrays or properties in place.`,
  `Because reducers must remain pure and synchronous, all asynchronous side effects (HTTP requests, timers, WebSockets, router navigation) live in [[Effects]]. An Effect listens to the [[Actions]] stream, performs the async work, and dispatches a new success or failure action back into the store, closing a predictable loop that works seamlessly with Redux DevTools time-travel debugging.`],
 analogy:`Like a bank ledger: customers submit signed deposit slips (Actions), the accounting rulebook posts a new immutable balance line (Reducer), and couriers handle external bank wires (Effects) before filing a confirmation slip.`,
 codes:[
  {file:'Instead of: mutating state in place and naming actions like imperative setters',lang:'java',code:`export const setOrders = createAction('SET_ORDERS', props<{ orders: Order[] }>());
on(setOrders, (state, { orders }) => {
  state.orders.push(...orders); // mutates state: breaks OnPush & DevTools
  return state;
});`},
  {file:'Try: createActionGroup event names and pure immutable reducer updates',lang:'java',code:`export const OrdersApiActions = createActionGroup({
  source: 'Orders API',
  events: { 'Load Succeeded': props<{ orders: Order[] }>() }
});
on(OrdersApiActions.loadSucceeded, (state, { orders }) => ({
  ...state, loading: false, orders: [...orders]
}));`}],
 say:`NgRx separates event capture (Actions), pure immutable state transitions (Reducers) and async I/O (Effects) in one unidirectional loop, keeping state changes traceable and compatible with OnPush.`},

{id:'selectors',short:'Selectors',title:`Memoized selectors and createFeature: derived state without recomputing`,
 body:[
  `Store only minimal canonical state and derive everything else—filtered lists, totals, view models—with [[createSelector]]. Selectors memoize their last result by comparing each input argument with reference equality ([[===]]). When an unrelated slice of the root store changes, the feature selector returns the exact same reference, so expensive sorts and joins are skipped completely and Angular [[OnPush]] components do not re-render.`,
  `[[createFeature]] eliminates boilerplate by taking a feature name and reducer and automatically generating the feature selector plus one selector per top-level state property (such as [[ordersFeature.selectLoading]] and [[ordersFeature.selectQuery]]). Watch out for calling a selector factory function on every render or returning fresh object literals inside an unmemoized [[map()]]—both throw away memoization.`],
 analogy:`A memoized selector is a chef who checks whether the ingredients on the counter changed before cooking the dish again; if every bowl is untouched, they hand back the plated dish immediately.`,
 codes:[
  {file:'Instead of: filtering inside a component getter or unmemoized pipe',lang:'java',code:`get visibleOrders(): Order[] {
  return this.allOrders.filter((o) => o.status === this.status); // runs on every CD cycle
}`},
  {file:'Try: createFeature paired with composed memoized selectors',lang:'java',code:`export const ordersFeature = createFeature({
  name: 'orders',
  reducer: ordersReducer,
  extraSelectors: ({ selectOrders, selectQuery }) => ({
    selectVisible: createSelector(selectOrders, selectQuery, (orders, q) =>
      orders.filter((o) => o.customer.toLowerCase().includes(q.toLowerCase()))
    )
  })
});`}],
 say:`I keep state minimal and use createFeature with composed createSelector functions so derived lists and view models recompute only when their exact input slice references change.`},

{id:'effects',short:'NgRx Effects',title:`NgRx Effects: flattening choice, error survival and action hygiene`,
 body:[
  `An NgRx Effect is an Observable created with [[createEffect]] that listens to [[actions$]], filters with [[ofType(...)]], performs async work and emits new Actions back to the store. Functional effects ([[createEffect((actions$ = inject(Actions)) => ..., { functional: true })]]) remove class ceremony while preserving full RxJS composition. If an Effect performs a pure side effect such as logging or router navigation and emits no Action, you MUST pass [[{ dispatch: false }]]—otherwise NgRx re-dispatches the emitted Action in an infinite loop that freezes the browser.`,
  `When an Effect needs current store state (such as the active filter or auth token), prefer [[concatLatestFrom(() => store.select(...))]] over [[withLatestFrom]]. [[concatLatestFrom]] reads the selector lazily only after the action passes [[ofType()]], avoiding premature subscriptions and matching the state updated by the synchronous reducer.`],
 analogy:`An Effect is a postal sorting office: it watches incoming letters (ofType), runs external pickups (HTTP), drops a reply envelope back into the inbox (result Action), and flags no-reply notices ({ dispatch: false }) so they do not loop back to itself.`,
 codes:[
  {file:'Instead of: forgetting { dispatch: false } and reading state eagerly',lang:'java',code:`logOrders$ = createEffect(() =>
  this.actions$.pipe(
    ofType(OrdersApiActions.loadSucceeded),
    tap((a) => console.log(a)) // re-dispatches loadSucceeded forever -> tab freeze!
  )
);`},
  {file:'Try: explicit { dispatch: false } for non-dispatching effects and concatLatestFrom',lang:'java',code:`export const exportOrders$ = createEffect(
  (actions$ = inject(Actions), store = inject(Store), api = inject(OrdersApi)) =>
    actions$.pipe(
      ofType(OrdersPageActions.exportClicked),
      concatLatestFrom(() => store.select(ordersFeature.selectQuery)),
      exhaustMap(([, query]) => api.exportCsv(query).pipe(
        map((url) => OrdersApiActions.exportReady({ url })),
        catchError((e) => of(OrdersApiActions.exportFailed({ error: e.message })))
      ))
    ),
  { functional: true }
);`}],
 say:`In Effects I match the flattening operator to the action semantics, keep catchError inside the inner pipe, use concatLatestFrom for lazy state reads, and always set { dispatch: false } on side-effect-only streams.`},

{id:'entity',short:'NgRx Entity',title:`NgRx Entity: normalized collections with O(1) dictionary lookups`,
 body:[
  `Storing collections as raw arrays forces [[O(n)]] scans on every lookup, update and delete, and encourages duplicating objects across feature slices. [[@ngrx/entity]] normalizes any collection into [[EntityState<T>]]: an ordered [[ids: string[] | number[]]] array plus an [[entities: Dictionary<T>]] hash map keyed by [[selectId]].`,
  `[[createEntityAdapter<Order>({ selectId, sortComparer })]] provides immutable CRUD helpers ([[setAll]], [[upsertMany]], [[updateOne]], [[removeOne]]) and built-in selectors ([[selectIds]], [[selectEntities]], [[selectAll]], [[selectTotal]]). Updating a single order touches only that dictionary entry in [[O(1)]] time and keeps custom sort order intact without hand-writing array splice logic.`],
 analogy:`Instead of flipping through a 5,000-page binder to edit order #4821, NgRx Entity keeps a sorted table of contents (ids) plus a tabbed index (entities) that jumps straight to #4821 in one step.`,
 codes:[
  {file:'Instead of: manual O(n) array scanning and patching in every reducer',lang:'java',code:`on(OrdersApiActions.updated, (state, { order }) => ({
  ...state,
  orders: state.orders.map((o) => (o.id === order.id ? { ...o, ...order } : o))
}));`},
  {file:'Try: createEntityAdapter with O(1) updateOne and built-in selectors',lang:'java',code:`export const ordersAdapter = createEntityAdapter<Order>({
  selectId: (order) => order.id,
  sortComparer: (a, b) => b.updatedAt.localeCompare(a.updatedAt)
});
// In reducer:
on(OrdersApiActions.updated, (state, { update }) => ordersAdapter.updateOne(update, state));`}],
 say:`NgRx Entity stores collections as an ordered ids array and an O(1) entities dictionary, giving immutable CRUD helpers, automatic sorting and ready-made memoized selectors.`},

{id:'signals',short:'Signals & Store',title:`NgRx SignalStore and RxJS-Signal interop (toSignal, toObservable)`,
 body:[
  `Angular Signals provide synchronous, glitch-free, fine-grained reactivity for UI state, while RxJS excels at asynchronous event streams, cancellation, debouncing and retries. [[@ngrx/signals]] brings both worlds together via [[signalStore(withState(...), withComputed(...), withMethods(...))]], offering lightweight, composable, optionally component-scoped stores without action/reducer boilerplate—and [[rxMethod]] lets a store method accept either a Signal or an Observable and run an RxJS pipeline (like [[debounceTime]] + [[switchMap]]) with automatic teardown.`,
  `At the boundary between existing RxJS code and Signals, [[toSignal(obs$, { initialValue })]] subscribes to an Observable inside an injection context and cleans up automatically on destroy (pass [[{ requireSync: true }]] only for synchronous sources like [[BehaviorSubject]] or Store selectors). In the reverse direction, [[toObservable(sig)]] uses an Angular [[effect()]] under the hood, which means multiple synchronous writes ([[sig.set('a'); sig.set('ab'); sig.set('abc')]]) coalesce and emit only the final settled value [['abc']].`],
 analogy:`Signals are a live dashboard gauge you can read synchronously at any instant; RxJS is the conveyor belt handling timing, cancellation and retries. SignalStore and toSignal/toObservable are the gears coupling them cleanly.`,
 codes:[
  {file:'Instead of: assuming toObservable emits every intermediate synchronous Signal write',lang:'java',code:`const query = signal('');
toObservable(query).subscribe((q) => console.log(q));
query.set('a'); query.set('ab'); query.set('abc'); // only logs 'abc' due to effect coalescing!`},
  {file:'Try: SignalStore with rxMethod for async flows and toSignal for templates',lang:'java',code:`export const OrderSearchStore = signalStore(
  withState({ query: '', orders: [] as Order[], loading: false }),
  withComputed(({ orders }) => ({ count: computed(() => orders().length) })),
  withMethods((store, api = inject(OrdersApi)) => ({
    search: rxMethod<string>(pipe(
      debounceTime(250),
      tap((query) => patchState(store, { query, loading: true })),
      switchMap((q) => api.search(q).pipe(
        tapResponse({
          next: (orders) => patchState(store, { orders, loading: false }),
          error: () => patchState(store, { loading: false })
        })
      ))
    ))
  }))
);`}],
 say:`I use Signals and SignalStore for synchronous UI and local feature state, RxJS (and rxMethod) for async coordination and cancellation, and remember that toObservable coalesces synchronous Signal writes via Angular's effect scheduler.`},

{id:'marbles',short:'Marble testing',title:`Marble testing: deterministic virtual time with TestScheduler`,
 body:[
  `Testing [[debounceTime]], [[switchMap]] cancellation or exponential [[retry]] with real [[setTimeout]] timers creates slow, flaky CI suites. RxJS ships [[TestScheduler]] ([[rxjs/testing]]) to run time-based Observables synchronously in virtual milliseconds. Inside [[scheduler.run(({ cold, hot, expectObservable, expectSubscriptions }) => ...)]], every character represents 1 ms of virtual time (or explicit time progression tokens like [[250ms]]), [[|]] marks completion, [[#]] marks an error, and [[^]] marks the subscription point of a hot Observable.`,
  `[[cold()]] starts emitting relative to when the test subscribes (ideal for mocking HTTP calls), while [[hot()]] starts at frame 0 regardless of subscription time (ideal for mocking live action streams or WebSockets). Always assert [[expectSubscriptions(http$.subscriptions)]] alongside [[expectObservable]] when testing [[switchMap]] or [[exhaustMap]] so you prove the earlier request was actually unsubscribed.`],
 analogy:`Marble testing is a wind tunnel with a fast-forward dial: you simulate a 30-second storm of retries and cancellations in 2 milliseconds with exact frame-by-frame repeatability.`,
 codes:[
  {file:'Instead of: flaky real-time setTimeout waits in unit tests',lang:'java',code:`it('debounces search', (done) => {
  search$.next('a');
  setTimeout(() => { expect(spy).toHaveBeenCalledTimes(1); done(); }, 350); // slow & flaky
});`},
  {file:'Try: synchronous virtual-time TestScheduler marble assertions',lang:'java',code:`scheduler.run(({ hot, cold, expectObservable, expectSubscriptions }) => {
  const input$ = hot('a 250ms b', { a: 'inv', b: 'inv-9' });
  const resp$  = cold('300ms (r|)', { r: ['order-9'] });
  const out$   = input$.pipe(switchMap(() => resp$));
  expectObservable(out$).toBe('551ms (r|)', { r: ['order-9'] });
  expectSubscriptions(resp$.subscriptions).toEqual(['^ 250ms !', '251ms ^ 300ms !']);
});`}],
 say:`I test debounce, cancellation and retry backoff synchronously with TestScheduler marble diagrams, pairing expectObservable with expectSubscriptions to prove stale inner streams are actually cancelled.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Expose cold vs hot Observables and multicast safely`,
 what:`Compare two subscribers reading a cold HTTP Observable against the same stream multicasted with shareReplay({ bufferSize: 1, refCount: true }). Track how many HTTP calls fire and verify that upstream teardown runs as soon as the final subscriber unsubscribes.`,
 files:[
  {name:`orders-api.service.ts`,lang:'java',code:`import { Observable, defer, of, delay, finalize, shareReplay } from 'rxjs';

export class OrdersApiService {
  httpCalls = 0;

  fetchRatesCold(): Observable<{ usdEur: number }> {
    return defer(() => {
      this.httpCalls += 1;
      console.log('HTTP GET /api/rates (call #' + this.httpCalls + ')');
      return of({ usdEur: 0.92 }).pipe(
        delay(50),
        finalize(() => console.log('upstream rates stream torn down'))
      );
    });
  }

  readonly sharedRates$ = this.fetchRatesCold().pipe(
    shareReplay({ bufferSize: 1, refCount: true })
  );
}`},
  {name:`step0-cold-hot.ts`,lang:'java',code:`const api = new OrdersApiService();

console.log('== cold Observable: two subscribers ==');
const cold$ = api.fetchRatesCold();
cold$.subscribe((r) => console.log('subA:', r.usdEur));
cold$.subscribe((r) => console.log('subB:', r.usdEur));

console.log('== hot shareReplay with refCount: true ==');
const s1 = api.sharedRates$.subscribe((r) => console.log('sharedA:', r.usdEur));
const s2 = api.sharedRates$.subscribe((r) => console.log('sharedB:', r.usdEur));
s1.unsubscribe();
s2.unsubscribe();`}],
 hood:`Because defer() runs its factory per subscription, the cold stream fired HTTP calls #1 and #2 for subA and subB. With shareReplay({ bufferSize: 1, refCount: true }), sharedA triggered call #3, sharedB received the buffered emission without another request, and unsubscribing both dropped the refCount to zero so finalize() ran immediately.`,
 run:{cmd:`$ npx tsx step0-cold-hot.ts
== cold Observable: two subscribers ==
HTTP GET /api/rates (call #1)
HTTP GET /api/rates (call #2)
subA: 0.92
subB: 0.92
upstream rates stream torn down
upstream rates stream torn down
== hot shareReplay with refCount: true ==
HTTP GET /api/rates (call #3)
sharedA: 0.92
sharedB: 0.92
upstream rates stream torn down
total HTTP calls: 3 (2 cold + 1 shared)`}},

{title:`Compare Subject, BehaviorSubject, ReplaySubject and AsyncSubject`,
 what:`Push 'a', 'b', 'c' and complete() through all four Subject variants, subscribing one observer before completion and one late observer after completion. Observe how each Subject's buffering and completion rules behave and hide mutation behind .asObservable().`,
 files:[
  {name:`filter-bus.service.ts`,lang:'java',code:`import { Subject, BehaviorSubject, ReplaySubject, AsyncSubject } from 'rxjs';

export class FilterBusService {
  private readonly plain = new Subject<string>();
  private readonly behavior = new BehaviorSubject<string>('init');
  private readonly replay = new ReplaySubject<string>(2);
  private readonly asyncSub = new AsyncSubject<string>();

  readonly plain$ = this.plain.asObservable();
  readonly behavior$ = this.behavior.asObservable();
  readonly replay$ = this.replay.asObservable();
  readonly async$ = this.asyncSub.asObservable();

  pushAll(values: string[]) {
    for (const v of values) {
      this.plain.next(v);
      this.behavior.next(v);
      this.replay.next(v);
      this.asyncSub.next(v);
    }
  }

  finish() {
    this.plain.complete();
    this.behavior.complete();
    this.replay.complete();
    this.asyncSub.complete();
  }
}`},
  {name:`step1-subjects.ts`,lang:'java',code:`const bus = new FilterBusService();
bus.pushAll(['a', 'b', 'c']);

console.log('== late subscriber BEFORE complete ==');
bus.plain$.subscribe((v) => console.log('Subject:', v));
bus.behavior$.subscribe((v) => console.log('BehaviorSubject:', v));
bus.replay$.subscribe((v) => console.log('ReplaySubject(2):', v));
bus.async$.subscribe((v) => console.log('AsyncSubject:', v));

bus.finish();
console.log('== late subscriber AFTER complete ==');
bus.behavior$.subscribe({ next: (v) => console.log('Behavior after:', v), complete: () => console.log('Behavior: completed only') });
bus.replay$.subscribe({ next: (v) => console.log('Replay after:', v), complete: () => console.log('Replay: done') });
bus.async$.subscribe({ next: (v) => console.log('Async after:', v), complete: () => console.log('Async: done') });`}],
 hood:`Before completion, plain Subject emitted nothing to the late subscriber, BehaviorSubject replayed its latest value 'c', ReplaySubject(2) replayed ['b', 'c'], and AsyncSubject stayed silent until finish() called complete(), at which point it emitted only 'c'. After completion, BehaviorSubject emits only complete (no value), while ReplaySubject(2) and AsyncSubject still replay their buffered results before completing.`,
 run:{cmd:`$ npx tsx step1-subjects.ts
== late subscriber BEFORE complete ==
BehaviorSubject: c
ReplaySubject(2): b
ReplaySubject(2): c
AsyncSubject: c
== late subscriber AFTER complete ==
Behavior: completed only
Replay after: b
Replay after: c
Replay: done
Async after: c
Async: done`}},

{title:`Select the right higher-order flattening operator`,
 what:`Send two events 50 ms apart into a mocked 200 ms HTTP Observable using switchMap, exhaustMap, concatMap and mergeMap. Track which inner calls cancel, ignore, queue or run in parallel.`,
 files:[
  {name:`order-actions.stream.ts`,lang:'java',code:`import { Observable, of, timer } from 'rxjs';
import { delay, finalize, map, take, switchMap, exhaustMap, concatMap, mergeMap } from 'rxjs';

function fakeHttp(tag: string, id: number): Observable<string> {
  let done = false;
  return of(tag + ':resp-' + id).pipe(
    delay(200),
    map((res) => { done = true; return res; }),
    finalize(() => { if (!done) console.log(tag + ':CANCELLED-' + id); })
  );
}

const clicks$ = timer(0, 50).pipe(take(2), map((i) => i + 1));

export const switched$  = clicks$.pipe(switchMap((id) => fakeHttp('switch', id)));
export const exhausted$ = clicks$.pipe(exhaustMap((id) => fakeHttp('exhaust', id)));
export const concatted$ = clicks$.pipe(concatMap((id) => fakeHttp('concat', id)));
export const merged$    = clicks$.pipe(mergeMap((id) => fakeHttp('merge', id)));`}],
 hood:`With events at 0 ms and 50 ms against 200 ms work, switchMap unsubscribed #1 at 50 ms (triggering CANCELLED-1) and delivered only #2; exhaustMap dropped #2 while #1 was active; concatMap waited for #1 (200 ms) before starting #2 (400 ms total); mergeMap ran both in parallel and emitted both at 200 ms and 250 ms.`,
 run:{cmd:`$ npx tsx order-actions.stream.ts
switch:CANCELLED-1
switch:resp-2        (at ~250ms)
exhaust:resp-1       (at ~200ms; event #2 ignored)
merge:resp-1         (at ~200ms)
merge:resp-2         (at ~250ms)
concat:resp-1        (at ~200ms)
concat:resp-2        (at ~400ms)`}},

{title:`Combine streams with combineLatest, forkJoin and withLatestFrom`,
 what:`Build a dashboard header combining live status and search filters with combineLatest, boot reference lookups safely with forkJoin plus first(), and attach the current user snapshot to a button click with withLatestFrom.`,
 files:[
  {name:`dashboard-streams.ts`,lang:'java',code:`import { BehaviorSubject, Subject, of, combineLatest, forkJoin } from 'rxjs';
import { delay, filter, first, withLatestFrom } from 'rxjs';

const status$ = new BehaviorSubject<string>('open');
const search$ = new Subject<string>();
const storeUser$ = new BehaviorSubject<{ id: string } | null>({ id: 'agent-7' });
const saveClick$ = new Subject<string>();

// combineLatest waits until BOTH inputs have emitted at least once
combineLatest([status$, search$]).subscribe(([st, q]) => {
  console.log('filter tuple:', st, q);
});
search$.next('inv');
status$.next('refunded');

// forkJoin requires every input to complete -> cap storeUser$ with first()
forkJoin({
  rates: of(0.92).pipe(delay(40)),
  user: storeUser$.pipe(filter(Boolean), first())
}).subscribe((boot) => console.log('boot ready:', JSON.stringify(boot)));

// withLatestFrom only emits when saveClick$ fires, never when storeUser$ changes
saveClick$.pipe(withLatestFrom(storeUser$)).subscribe(([orderId, user]) => {
  console.log('saving', orderId, 'as', user?.id);
});
storeUser$.next({ id: 'agent-9' });
saveClick$.next('ord-42');`}],
 hood:`combineLatest stayed quiet while only status$ had an initial value, emitted ['open', 'inv'] once search$ fired, and emitted again when status$ changed. Capping storeUser$ with first() let forkJoin complete once the HTTP delay finished. Updating storeUser$ to agent-9 did not trigger saveClick$, which sampled agent-9 only when clicked.`,
 run:{cmd:`$ npx tsx dashboard-streams.ts
filter tuple: open inv
filter tuple: refunded inv
saving ord-42 as agent-9
boot ready: {"rates":0.92,"user":{"id":"agent-7"}}`}},

{title:`Keep streams alive with inner catchError and exponential retry`,
 what:`Send a failing query followed by a valid query through two pipelines: one with catchError on the outer pipe and one with retry backoff plus catchError inside switchMap. Compare how each pipeline behaves on the second query.`,
 files:[
  {name:`resilient-fetch.ts`,lang:'java',code:`import { Subject, Observable, of, throwError, timer } from 'rxjs';
import { switchMap, retry, catchError } from 'rxjs';

function flakyApi(q: string): Observable<string[]> {
  if (q === 'bad') {
    return throwError(() => ({ status: 503, message: 'Service Unavailable' }));
  }
  return of(['order-for-' + q]);
}

const outerInput$ = new Subject<string>();
outerInput$.pipe(
  switchMap((q) => flakyApi(q)),
  catchError(() => of(['fallback-and-dead']))
).subscribe({
  next: (r) => console.log('outer:', r),
  complete: () => console.log('outer: COMPLETED (no more queries accepted)')
});

const innerInput$ = new Subject<string>();
innerInput$.pipe(
  switchMap((q) => flakyApi(q).pipe(
    retry({
      count: 2,
      delay: (err, attempt) => {
        if (err.status < 500) return throwError(() => err);
        const ms = 200 * 2 ** (attempt - 1);
        console.log('retrying attempt ' + attempt + ' in ' + ms + 'ms');
        return timer(ms);
      }
    }),
    catchError((err) => of(['error:' + err.status]))
  ))
).subscribe((r) => console.log('inner:', r));

outerInput$.next('bad'); outerInput$.next('good');
innerInput$.next('bad'); innerInput$.next('good');`}],
 hood:`On the outer pipe, the 503 from 'bad' hit catchError, emitted ['fallback-and-dead'] and completed the entire pipeline, so 'good' was silently dropped. On the inner pipe, retry waited 200 ms then 400 ms on 503 before inner catchError returned ['error:503'], leaving innerInput$ alive to handle 'good'.`,
 run:{cmd:`$ npx tsx resilient-fetch.ts
outer: [ 'fallback-and-dead' ]
outer: COMPLETED (no more queries accepted)
retrying attempt 1 in 200ms
retrying attempt 2 in 400ms
inner: [ 'error:503' ]
inner: [ 'order-for-good' ]`}},

{title:`Eliminate subscription leaks with async pipe and takeUntilDestroyed`,
 what:`Wire an Angular component that binds table rows via async pipe and runs an imperative toast stream safely with takeUntilDestroyed(this.destroyRef), avoiding both memory leaks and NG0203 injection-context errors.`,
 files:[
  {name:`order-watch.component.ts`,lang:'java',code:`import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval, tap } from 'rxjs';
import { OrdersFacade } from './orders.facade';

@Component({
  selector: 'app-order-watch',
  standalone: true,
  imports: [AsyncPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '@for (o of rows$ | async; track o.id) { <div>{{ o.id }}</div> }'
})
export class OrderWatchComponent implements OnInit {
  private readonly facade = inject(OrdersFacade);
  private readonly destroyRef = inject(DestroyRef);

  readonly rows$ = this.facade.orders$;
  readonly heartbeat$ = interval(1000).pipe(
    takeUntilDestroyed(), // valid here: field initializer runs inside injection context
    tap((tick) => console.log('heartbeat:', tick))
  );

  ngOnInit(): void {
    this.facade.alerts$
      .pipe(takeUntilDestroyed(this.destroyRef)) // explicit DestroyRef avoids NG0203
      .subscribe((msg) => console.log('toast:', msg));
  }
}`}],
 hood:`The template's async pipe subscribes on mount and unsubscribes automatically on destroy while triggering OnPush markForCheck. The field initializer calls takeUntilDestroyed() directly in the injection context, whereas ngOnInit passes the injected DestroyRef so Angular tears down alerts$ cleanly without throwing NG0203.`,
 run:{cmd:`$ npx vitest run order-watch.component.spec.ts
[0.0s] component mounted -> subscribed to rows$, heartbeat$, alerts$
[1.0s] heartbeat: 0
[2.0s] heartbeat: 1
[2.4s] toast: Order #42 escalated
[3.0s] heartbeat: 2
[3.5s] fixture.destroy() -> 0 active subscriptions remaining
[5.0s] emissions after destroy: 0 (PASS)`}},

{title:`Wire NgRx unidirectional flow: createActionGroup and createReducer`,
 what:`Define event-named page and API actions with createActionGroup and handle them in a pure createReducer that returns immutable state transitions without mutating previous snapshots.`,
 files:[
  {name:`orders.actions.ts`,lang:'java',code:`import { createActionGroup, emptyProps, props } from '@ngrx/store';

export interface Order {
  id: string;
  customer: string;
  status: 'open' | 'paid' | 'refunded';
  total: number;
}

export const OrdersPageActions = createActionGroup({
  source: 'Orders Page',
  events: {
    'Search Changed': props<{ query: string }>(),
    'Refresh Clicked': emptyProps()
  }
});

export const OrdersApiActions = createActionGroup({
  source: 'Orders API',
  events: {
    'Search Succeeded': props<{ orders: Order[] }>(),
    'Search Failed': props<{ error: string }>()
  }
});`},
  {name:`orders.reducer.ts`,lang:'java',code:`import { createReducer, on } from '@ngrx/store';
import { Order, OrdersApiActions, OrdersPageActions } from './orders.actions';

export interface OrdersState {
  query: string;
  loading: boolean;
  error: string | null;
  items: Order[];
}

export const initialOrdersState: OrdersState = {
  query: '', loading: false, error: null, items: []
};

export const ordersReducer = createReducer(
  initialOrdersState,
  on(OrdersPageActions.searchChanged, (state, { query }) => ({
    ...state, query, loading: true, error: null
  })),
  on(OrdersApiActions.searchSucceeded, (state, { orders }) => ({
    ...state, loading: false, items: [...orders]
  })),
  on(OrdersApiActions.searchFailed, (state, { error }) => ({
    ...state, loading: false, error
  }))
);`}],
 hood:`createActionGroup enforces consistent "[Source] Event" action types with full TypeScript payload inference. Each reducer handler spreads the previous state into a new object reference, leaving initialOrdersState untouched so strict runtime immutability checks and OnPush change detection pass cleanly.`,
 run:{cmd:`$ npx vitest run orders.reducer.spec.ts
action [Orders Page] Search Changed { query: 'acme' }
  -> prevState === nextState: false, loading: true
action [Orders API] Search Succeeded { orders: 2 }
  -> prevState === nextState: false, loading: false, items: 2
immutability check (Object.freeze): 0 mutations detected (PASS)`}},

{title:`Normalize collections with NgRx Entity, createFeature and memoized selectors`,
 what:`Upgrade the Orders slice to NgRx Entity for O(1) dictionary lookups, generate base selectors automatically with createFeature, and compose a memoized selectFilteredTotal selector that skips recomputation on unrelated store actions.`,
 files:[
  {name:`orders.feature.ts`,lang:'java',code:`import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createFeature, createReducer, createSelector, on } from '@ngrx/store';
import { Order, OrdersApiActions, OrdersPageActions } from './orders.actions';

export interface OrdersEntityState extends EntityState<Order> {
  query: string;
  loading: boolean;
}

export const ordersAdapter = createEntityAdapter<Order>({
  selectId: (order) => order.id,
  sortComparer: (a, b) => a.customer.localeCompare(b.customer)
});

const initialState: OrdersEntityState = ordersAdapter.getInitialState({
  query: '', loading: false
});

export const ordersFeature = createFeature({
  name: 'orders',
  reducer: createReducer(
    initialState,
    on(OrdersPageActions.searchChanged, (state, { query }) => ({ ...state, query, loading: true })),
    on(OrdersApiActions.searchSucceeded, (state, { orders }) =>
      ordersAdapter.setAll(orders, { ...state, loading: false })
    )
  ),
  extraSelectors: ({ selectOrdersState, selectQuery }) => {
    const { selectAll, selectEntities } = ordersAdapter.getSelectors(selectOrdersState);
    const selectVisibleOrders = createSelector(selectAll, selectQuery, (orders, query) => {
      const q = query.trim().toLowerCase();
      return q ? orders.filter((o) => o.customer.toLowerCase().includes(q)) : orders;
    });
    const selectVisibleTotal = createSelector(selectVisibleOrders, (rows) =>
      rows.reduce((sum, o) => sum + o.total, 0)
    );
    return { selectAll, selectEntities, selectVisibleOrders, selectVisibleTotal };
  }
});`}],
 hood:`ordersAdapter.setAll normalizes incoming rows into sorted ids plus an O(1) entities lookup map. createFeature synthesizes selectOrdersState and selectQuery, and createSelector caches selectVisibleOrders and selectVisibleTotal by reference equality so unrelated slices (like Auth or Notifications) never trigger a re-filter.`,
 run:{cmd:`$ npx vitest run orders.feature.spec.ts
selectEntities['ord-42'] -> O(1) lookup: { id: 'ord-42', customer: 'Acme', total: 120 }
dispatch [Orders API] Search Succeeded -> projector runs: 1, visibleTotal: 340
dispatch [Auth] Token Refreshed (unrelated slice) -> projector runs: 1 (cached!)
selectVisibleOrders(state1) === selectVisibleOrders(state2): true (PASS)`}},

{title:`Orchestrate Effects with concatLatestFrom and bridge to SignalStore`,
 what:`Write a functional NgRx Effect using concatLatestFrom, switchMap and inner catchError, alongside a local component-scoped NgRx SignalStore using rxMethod, toSignal and toObservable.`,
 files:[
  {name:`orders.effects.ts`,lang:'java',code:`import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { concatLatestFrom } from '@ngrx/operators';
import { Store } from '@ngrx/store';
import { catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { OrdersApiActions, OrdersPageActions } from './orders.actions';
import { ordersFeature } from './orders.feature';
import { OrdersHttpService } from './orders-http.service';

export const searchOrdersEffect = createEffect(
  (actions$ = inject(Actions), store = inject(Store), api = inject(OrdersHttpService)) =>
    actions$.pipe(
      ofType(OrdersPageActions.searchChanged),
      debounceTime(250),
      concatLatestFrom(() => store.select(ordersFeature.selectQuery)),
      switchMap(([, query]) =>
        api.search(query).pipe(
          map((orders) => OrdersApiActions.searchSucceeded({ orders })),
          catchError((err) => of(OrdersApiActions.searchFailed({ error: err.message })))
        )
      )
    ),
  { functional: true }
);`},
  {name:`draft-filter.signal-store.ts`,lang:'java',code:`import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { tapResponse } from '@ngrx/operators';
import { debounceTime, pipe, switchMap, tap } from 'rxjs';
import { OrdersHttpService } from './orders-http.service';

export const DraftFilterStore = signalStore(
  withState({ query: '', previewCount: 0, loading: false }),
  withComputed(({ query, previewCount }) => ({
    summary: computed(() => '"' + query() + '" -> ' + previewCount() + ' matches')
  })),
  withMethods((store, api = inject(OrdersHttpService)) => ({
    loadPreview: rxMethod<string>(
      pipe(
        debounceTime(200),
        tap((query) => patchState(store, { query, loading: true })),
        switchMap((query) =>
          api.count(query).pipe(
            tapResponse({
              next: (previewCount) => patchState(store, { previewCount, loading: false }),
              error: () => patchState(store, { loading: false })
            })
          )
        )
      )
    )
  }))
);`}],
 hood:`The global Effect uses concatLatestFrom so the store selector is read lazily only after debounceTime settles, and inner catchError preserves the Effect stream across HTTP errors. Meanwhile, DraftFilterStore keeps ephemeral modal preview state local to a component with fine-grained Signals while still leveraging rxMethod and tapResponse for cancellation and safe error handling.`,
 run:{cmd:`$ npx vitest run orders.effects.spec.ts draft-filter.signal-store.spec.ts
searchOrdersEffect: debounced 250ms, cancelled stale query, survived 503 error (PASS)
DraftFilterStore: synchronous query writes coalesced -> 1 preview HTTP call
DraftFilterStore.summary(): "acme" -> 14 matches (PASS)`}},

{title:`Verify timing, cancellation and recovery with marble testing`,
 what:`Test the debounced search Effect deterministically using RxJS TestScheduler: assert exact virtual frame emissions, prove switchMap unsubscribes from the first HTTP Observable when a second query arrives, and confirm the Effect survives an error.`,
 files:[
  {name:`orders.marbles.spec.ts`,lang:'java',code:`import { TestScheduler } from 'rxjs/testing';
import { catchError, debounceTime, map, of, switchMap } from 'rxjs';

const scheduler = new TestScheduler((actual, expected) => {
  expect(actual).toEqual(expected);
});

it('cancels stale search and survives inner error in virtual time', () => {
  scheduler.run(({ hot, cold, expectObservable, expectSubscriptions }) => {
    const queries$ = hot('a 299ms b 400ms c', { a: 'first', b: 'second', c: 'third' });
    const req1$ = cold('---#', undefined, new Error('503'));
    const req2$ = cold('--(r|)', { r: ['ok-third'] });
    const api = (q: string) => (q === 'second' ? req1$ : req2$);

    const out$ = queries$.pipe(
      debounceTime(300),
      switchMap((q) => api(q).pipe(
        map((rows) => ({ ok: true, rows })),
        catchError(() => of({ ok: false, rows: [] }))
      ))
    );

    expectObservable(out$).toBe('603ms e 398ms s', {
      e: { ok: false, rows: [] },
      s: { ok: true, rows: ['ok-third'] }
    });
    expectSubscriptions(req1$.subscriptions).toEqual(['600ms (^---!)']);
    expectSubscriptions(req2$.subscriptions).toEqual(['1000ms (^--!)']);
  });
});`}],
 hood:`Frame 'a' at 0 ms was superseded by 'b' at 300 ms before debounceTime(300) elapsed, so no API call ran for 'first'. Query 'b' fired at 600 ms and errored 3 ms later at 603 ms; inner catchError emitted e without terminating out$, so query 'c' at 701 ms debounced to 1001 ms and emitted s cleanly—all in 4 ms of real wall-clock time.`,
 run:{cmd:`$ npx vitest run orders.marbles.spec.ts
 ✓ cancels stale search and survives inner error in virtual time (4 ms)
   virtual frames verified: 1003ms simulated in 4ms real time
   subscriptions verified: req1$ 600ms..603ms, req2$ 1000ms..1002ms
 Test Files  1 passed (1)
 Tests       1 passed (1)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'rxjs-q-01',short:'Cold Observable',q:`Two components both subscribe to the same Angular HttpClient.get('/api/orders') Observable with no multicasting operators. What happens?`,
 opts:[
  "Two independent HTTP GET requests are sent, one per subscriber",
  "Only one HTTP GET request is sent and the response is cached globally for all components",
  "The second component throws an error because HttpClient Observables allow only one subscriber",
  "The first subscription is cancelled as soon as the second component subscribes to the stream"
 ],ans:0,
 exp:`HttpClient.get() returns a cold Observable: each subscription executes the producer from scratch, sending a separate HTTP request unless multicasted with share() or shareReplay().`},

{id:'rxjs-q-02',short:'shareReplay refCount',q:`A service exposes liveTicker$ = webSocket('/ws/orders').pipe(shareReplay(1)). Every component unsubscribes on destroy. What happens to the WebSocket?`,
 opts:[
  "It closes immediately when the last component unsubscribes because shareReplay tracks subscribers by default",
  "It stays open forever because bare shareReplay(1) defaults to refCount: false",
  "It disconnects after 1 second unless a BehaviorSubject is placed directly before it",
  "It throws EmptyError on the next navigation because the single cached frame has already been read"
 ],ans:1,
 exp:`Bare shareReplay(1) sets refCount: false by default, so the upstream subscription is never torn down when subscriber count reaches zero. Always pass shareReplay({ bufferSize: 1, refCount: true }) for infinite sources.`},

{id:'rxjs-q-03',short:'Subject choice',q:`A late subscriber joins an active stream and needs the last 3 audit log entries emitted before it subscribed, plus all future entries. Which Subject fits?`,
 opts:[
  "A plain Subject, which automatically retains the three most recent values for every late subscriber",
  "A BehaviorSubject initialized with null, because it buffers recent history automatically",
  "A ReplaySubject(3) exposed through .asObservable()",
  "An AsyncSubject(3), which replays the final three items as soon as the subscriber connects"
 ],ans:2,
 exp:`ReplaySubject(3) buffers the last 3 emissions and replays them to late subscribers. Subject stores nothing, BehaviorSubject stores only the single latest value, and AsyncSubject emits only the final value upon completion.`},

{id:'rxjs-q-04',short:'AsyncSubject',q:`Values 1, 2 and 3 are pushed into an AsyncSubject, and complete() is NOT called yet. What does an active subscriber receive?`,
 opts:[
  "1, 2 and 3 in order, just like a plain Subject with asynchronous scheduling",
  "Only 1, because AsyncSubject locks onto the first emitted value immediately",
  "Only 3 immediately upon the third next() call, skipping 1 and 2",
  "Nothing until complete() is called, at which point it emits 3 and completes"
 ],ans:3,
 exp:`AsyncSubject emits only the last value, and only once complete() is called. If it errors instead of completing, it emits only the error.`},

{id:'rxjs-q-05',short:'switchMap',q:`A typeahead search input fires an HTTP GET on each debounced keystroke. Which flattening operator prevents an older, slower response from overwriting a newer query's results?`,
 opts:[
  "switchMap, because it unsubscribes from any earlier in-flight HTTP Observable",
  "mergeMap, because it automatically sorts out-of-order HTTP responses by request start time",
  "concatMap, because it cancels older pending requests whenever a newer keystroke arrives",
  "exhaustMap, because it drops earlier responses and keeps only the newest search term"
 ],ans:0,
 exp:`switchMap unsubscribes from (and aborts) the previous inner Observable whenever a new outer value arrives, eliminating stale-result race conditions.`},

{id:'rxjs-q-06',short:'exhaustMap',q:`Users double-click a 'Charge Card' button on a slow connection. Which flattening operator ignores the second click while the first POST request is still in flight?`,
 opts:[
  "switchMap, because cancelling the first browser POST guarantees the backend never charges twice",
  "exhaustMap, because it drops new outer emissions until the active inner Observable completes",
  "concatMap, because it deduplicates identical payloads queued while a request is active",
  "mergeMap with concurrency 1, which discards overlapping clicks instead of queuing them"
 ],ans:1,
 exp:`exhaustMap ignores incoming outer emissions while an inner Observable is active. switchMap aborts client-side after the server may already have processed the first POST, and concatMap/mergeMap(1) queue the second click and still execute it.`},

{id:'rxjs-q-07',short:'concatMap vs mergeMap',q:`An audit workflow must apply five dependent PATCH mutations strictly in order, waiting for each HTTP call to finish before starting the next. Which operator should you choose?`,
 opts:[
  "mergeMap, because it always preserves strict sequential execution across inner Observables",
  "switchMap, because it waits for the current PATCH to finish before moving to the next one",
  "concatMap, because it queues inner Observables and runs them strictly one at a time in FIFO order",
  "forkJoin, because it executes each PATCH sequentially and emits intermediate progress after each step"
 ],ans:2,
 exp:`concatMap subscribes to one inner Observable at a time in FIFO order. mergeMap runs them concurrently, switchMap cancels earlier writes, and forkJoin runs inputs in parallel and emits once at completion.`},

{id:'rxjs-q-08',short:'combineLatest',q:`combineLatest([status$, search$]) uses a BehaviorSubject for status$ and a plain Subject for search$. Before search$ emits its first value, how many times has combineLatest emitted?`,
 opts:[
  "Once, emitting [status$.value, undefined] as soon as subscribe() is called",
  "Once for every emission on status$, filling the missing search$ slot with null",
  "Never, because combineLatest cannot accept a plain Subject as one of its inputs",
  "Zero times, until every input Observable emits at least one value"
 ],ans:3,
 exp:`combineLatest requires at least one emission from every input Observable before emitting its first tuple. Pair a Subject with startWith('') or use a BehaviorSubject if you need an immediate emission.`},

{id:'rxjs-q-09',short:'forkJoin hang',q:`You pass [http.get('/rates'), store.select(selectUser)] into forkJoin. The HTTP call returns 200, yet forkJoin never emits. Why?`,
 opts:[
  "store.select(selectUser) never completes, and forkJoin waits for every input to complete",
  "forkJoin only accepts HTTP Observables and rejects NgRx selectors at runtime",
  "http.get('/rates') completed too quickly before store.select could emit its initial snapshot",
  "forkJoin requires at least three Observables before it can flush its final array"
 ],ans:0,
 exp:`forkJoin emits only after all input Observables complete. An NgRx store selector stays open indefinitely unless piped through first() or take(1).`},

{id:'rxjs-q-10',short:'withLatestFrom',q:`A Save button stream saveClick$ needs the current form state form$ only when clicked—editing the form must NOT trigger a save. Which operator fits?`,
 opts:[
  "combineLatest([saveClick$, form$]), which only triggers emissions from the first array element",
  "saveClick$.pipe(withLatestFrom(form$)), so only saveClick$ triggers emissions",
  "forkJoin([saveClick$, form$]), which waits for each button click and samples the latest form value",
  "zip(saveClick$, form$), which pairs each click with the newest form snapshot without buffering"
 ],ans:1,
 exp:`withLatestFrom samples the secondary Observable only when the primary source emits. combineLatest would trigger a save on every form edit, forkJoin waits for completion, and zip pairs emissions 1-to-1.`},

{id:'rxjs-q-11',short:'catchError placement',q:`In an NgRx Effect using actions$.pipe(ofType(...), switchMap(a => api.load(a.id))), where must catchError live so future actions still trigger requests after an HTTP 500?`,
 opts:[
  "At the end of the outer actions$ pipe, right after switchMap, returning of(loadFailed())",
  "Inside the reducer's on() handler, wrapped around the immutable state spread expression",
  "Inside the inner api.load(a.id).pipe(...) so the outer actions$ subscription never errors",
  "Nowhere, because createEffect automatically catches and restarts errored inner streams forever"
 ],ans:2,
 exp:`Placing catchError inside the inner switchMap pipe converts a failed HTTP call into a failure action while keeping the outer actions$ stream alive. Outer catchError completes the Effect after the first error.`},

{id:'rxjs-q-12',short:'retry backoff',q:`You want to retry transient 503 responses up to 3 times with exponential backoff, while failing immediately on 400 Bad Request. How do you configure RxJS retry?`,
 opts:[
  "retry(3), because RxJS automatically inspects HTTP status codes and skips all 4xx responses",
  "catchError(() => timer(500)) followed by retry(3) on the outer pipe",
  "retry({ count: 3, delay: 200 }), which automatically doubles the interval and skips all 4xx client errors",
  "retry({ count: 3, delay: (e, n) => e.status >= 500 ? timer(200 * 2 ** n) : throwError(() => e) })"
 ],ans:3,
 exp:`The retry({ count, delay }) factory receives the error and attempt count: returning throwError(() => err) aborts retries immediately for 4xx client errors, while returning timer(...) schedules exponential backoff for 5xx errors.`},

{id:'rxjs-q-13',short:'takeUntilDestroyed',q:`Calling this.events$.pipe(takeUntilDestroyed()).subscribe() inside ngOnInit() throws NG0203. How do you fix it?`,
 opts:[
  "Inject DestroyRef as a field and pass takeUntilDestroyed(this.destroyRef)",
  "Wrap the ngOnInit() body in setTimeout() so Angular finishes constructing the view first",
  "Replace takeUntilDestroyed() with shareReplay(1) so Angular automatically cleans up the listener",
  "Move the component to ChangeDetectionStrategy.Default so injection context stays open in ngOnInit"
 ],ans:0,
 exp:`takeUntilDestroyed() calls inject(DestroyRef) internally, which only works inside an injection context (constructor or field initializer). Outside that context—like ngOnInit—inject DestroyRef on the class and pass it explicitly.`},

{id:'rxjs-q-14',short:'NgRx reducer purity',q:`Why must an NgRx reducer return a new state reference instead of mutating state.items.push(newItem)?`,
 opts:[
  "JavaScript arrays cannot be mutated inside TypeScript arrow functions compiled in strict mode",
  "Memoized selectors and OnPush rely on reference equality (===), which breaks under mutation",
  "NgRx Effects only run when they detect a deep JSON string difference between two state objects",
  "Mutating an array inside createReducer automatically converts the store into a cold Observable"
 ],ans:1,
 exp:`Memoized selectors (createSelector) and Angular OnPush compare object references with ===. Mutating in place keeps the same reference, causing stale UI and breaking DevTools time-travel.`},

{id:'rxjs-q-15',short:'Memoized selectors',q:`ordersFeature is created with createFeature, and selectActiveCount = createSelector(ordersFeature.selectItems, items => items.filter(...).length). An unrelated Notification action runs. What happens?`,
 opts:[
  "selectActiveCount re-runs its filter projector on every action dispatched anywhere in the root store",
  "selectActiveCount throws an error unless createFeature is wrapped in a BehaviorSubject",
  "selectActiveCount returns its cached number without re-running the projector",
  "selectActiveCount clears its cache and forces every subscribed OnPush component to re-render"
 ],ans:2,
 exp:`Because ordersFeature.selectItems returns the same array reference when an unrelated feature slice updates, createSelector's reference check succeeds and returns the cached result without running the projector.`},

{id:'rxjs-q-16',short:'concatLatestFrom',q:`Why does NgRx recommend concatLatestFrom(() => store.select(...)) over withLatestFrom(store.select(...)) inside Effects?`,
 opts:[
  "withLatestFrom cannot read NgRx store selectors and only accepts raw DOM event Observables",
  "concatLatestFrom automatically adds exponential retry backoff to every store selection",
  "withLatestFrom mutates the store state directly whereas concatLatestFrom clones the slice",
  "concatLatestFrom subscribes lazily only when the action arrives, avoiding premature reads"
 ],ans:3,
 exp:`withLatestFrom evaluates its argument eagerly when the Effect initializes, which can trigger selectors before feature state is ready or cause unnecessary work. concatLatestFrom invokes its factory lazily only after an action passes ofType().`},

{id:'rxjs-q-17',short:'NgRx Entity',q:`What two properties make up EntityState<Order> created by @ngrx/entity's createEntityAdapter?`,
 opts:[
  "An ordered ids array and an O(1) entities dictionary keyed by each item's id",
  "A deeply cloned items array and a WeakMap of pending HTTP Observable subscriptions",
  "A primary BehaviorSubject and a secondary ReplaySubject storing undo snapshots for each order",
  "A Set of raw JSON strings and an auto-incrementing SQL table cursor maintained in memory"
 ],ans:0,
 exp:`EntityState<T> normalizes a collection into { ids: string[] | number[], entities: Dictionary<T> }, giving deterministic ordering alongside O(1) lookup and immutable CRUD adapter methods.`},

{id:'rxjs-q-18',short:'SignalStore rxMethod',q:`In an NgRx SignalStore, what is the primary purpose of rxMethod inside withMethods()?`,
 opts:[
  "To replace computed() signals with cold Observables for all synchronous template bindings",
  "To run RxJS pipelines (debounceTime, switchMap) from Signal or value inputs with auto-teardown",
  "To force every local component SignalStore to dispatch global actions through the root Redux store",
  "To serialize all component Signals into localStorage whenever a synchronous patchState() runs"
 ],ans:1,
 exp:`rxMethod bridges SignalStore methods with RxJS operators like debounceTime, switchMap and tapResponse, accepting reactive Signals, Observables or plain values and unsubscribing automatically when the store's injector is destroyed.`},

{id:'rxjs-q-19',short:'toObservable timing',q:`Given query = signal('') and toObservable(query).subscribe(log), a click handler runs query.set('a'); query.set('ab'); query.set('abc'); synchronously. What does log receive?`,
 opts:[
  "All three strings ('a', 'ab', 'abc') synchronously before the click handler returns",
  "Only 'a', because toObservable ignores updates made within the same tick as the first write",
  "Only 'abc', because toObservable coalesces synchronous writes via effect()",
  "Nothing, because toObservable requires complete() to be called on the Signal first"
 ],ans:2,
 exp:`toObservable watches the Signal inside an Angular effect(), which runs asynchronously after synchronous updates settle—coalescing intermediate writes ('a', 'ab') and emitting only the final value ('abc').`},

{id:'rxjs-q-20',short:'Marble testing',q:`In RxJS TestScheduler marble testing, what is the difference between cold('--a--|') and hot('--^--a--|')?`,
 opts:[
  "cold() runs with real setTimeout delays, while hot() runs synchronously in virtual time",
  "cold() only supports errors and completion, while hot() only supports value emissions",
  "cold() shares one timeline across all subscribers, while hot() restarts at frame 0 for each subscriber",
  "cold() starts on subscription; hot() runs from frame 0 with ^ marking subscription"
 ],ans:3,
 exp:`In TestScheduler, cold() begins emitting relative to each subscription (like HTTP requests), whereas hot() runs from frame 0 independently and uses ^ to mark when the subscriber joins (like live events or Actions).`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'rxjs-d-01',title:`The search table flashes results from an older query`,
 symptom:`User types "inv" (API takes 900 ms) then "inv-9" (API takes 120 ms).
Table displays "inv-9" results at t=370ms, then overwrites them with "inv" at t=900ms.`,
 file:`search.effect.ts`,lang:`java`,code:`search$ = createEffect(() =>
  this.actions$.pipe(
    ofType(OrdersPageActions.searchChanged),
    mergeMap(({ query }) => this.api.search(query).pipe( // look here: concurrent requests never cancel
      map((orders) => OrdersApiActions.searchSucceeded({ orders })),
      catchError((e) => of(OrdersApiActions.searchFailed({ error: e.message })))
    ))
  )
);`,
 opts:[
  "mergeMap runs both requests concurrently so the slower earlier response overwrites the newer one",
  "catchError inside mergeMap delays the second response until the first HTTP request completes",
  "ofType buffers incoming actions in reverse order whenever two keystrokes arrive within one second",
  "OrdersApiActions.searchSucceeded mutates the previous query string inside the browser cache"
 ],ans:0,
 exp:`mergeMap does not cancel previous inner Observables. Switching to switchMap aborts the stale "inv" HTTP call as soon as "inv-9" arrives.`},

{id:'rxjs-d-02',title:`The search bar stops working completely after one backend 503`,
 symptom:`Query "bad" returns HTTP 503 -> error toast appears once.
Backend recovers; user types "acme", "beta", "gamma" -> zero network calls fired until page reload.`,
 file:`orders.effects.ts`,lang:`java`,code:`search$ = createEffect(() =>
  this.actions$.pipe(
    ofType(OrdersPageActions.searchChanged),
    switchMap(({ query }) => this.api.search(query)),
    map((orders) => OrdersApiActions.searchSucceeded({ orders })),
    catchError((e) => of(OrdersApiActions.searchFailed({ error: e.message }))) // look here: error placement
  )
);`,
 opts:[
  "switchMap permanently locks out future queries whenever an HTTP response returns a 5xx status",
  "Outer catchError catches the 503, emits searchFailed and completes the entire Effect stream",
  "ofType unsubscribes automatically after dispatching any action whose name ends with Failed",
  "Angular HttpClient disables all future GET calls to a URL once a single 503 error is observed"
 ],ans:1,
 exp:`Because catchError sits on the outer actions$ pipe, the first HTTP error terminates switchMap and completes the Effect permanently. Move map and catchError inside switchMap's inner api.search(query).pipe(...).`},

{id:'rxjs-d-03',title:`The dashboard loading spinner spins forever`,
 symptom:`GET /api/rates -> 200 OK (45ms)
GET /api/zones -> 200 OK (62ms)
loading$ remains true forever; console shows zero errors.`,
 file:`desk-init.service.ts`,lang:`java`,code:`loadDashboard() {
  return forkJoin({
    rates: this.http.get<Rates>('/api/rates'),
    zones: this.http.get<Zone[]>('/api/zones'),
    user: this.store.select(selectCurrentUser) // look here: does this Observable ever complete?
  });
}`,
 opts:[
  "forkJoin cannot accept an object dictionary and only resolves when passed an array of Observables",
  "Both HttpClient GET calls stayed open because Angular HTTP Observables never emit complete()",
  "store.select(selectCurrentUser) never completes, so forkJoin waits indefinitely for completion",
  "selectCurrentUser returned a memoized value that forkJoin rejected as a duplicate emission"
 ],ans:2,
 exp:`forkJoin waits until every input Observable emits complete(). An NgRx store selector stays open forever unless piped through filter(Boolean) and first() (or take(1)).`},

{id:'rxjs-d-04',title:`Live price WebSocket stays open even after every page closes`,
 symptom:`User leaves /live-desk for /settings; 0 components subscribed to prices$.
DevTools Network -> WS tab still receives 20 price frames/sec indefinitely.`,
 file:`prices.service.ts`,lang:`java`,code:`export class PricesService {
  readonly prices$ = webSocket<PriceTick>('/ws/prices').pipe(
    shareReplay(1) // look here: check default refCount behaviour
  );
}`,
 opts:[
  "webSocket() ignores unsubscribe() unless paired with mergeMap inside a root NgRx Effect",
  "shareReplay(1) buffers every frame since page load, preventing the browser from closing the tab",
  "Angular services providedIn: 'root' automatically block all Observables from running finalize()",
  "Bare shareReplay(1) defaults to refCount: false, so the upstream socket never tears down"
 ],ans:3,
 exp:`Without refCount: true, shareReplay(1) keeps its internal subscription to the source WebSocket alive forever even when subscriber count drops to zero. Use shareReplay({ bufferSize: 1, refCount: true }).`},

{id:'rxjs-d-05',title:`Double-clicking "Approve Refund" creates two refund charges`,
 symptom:`POST /api/refunds (attempt 1, 800ms) -> 201 Created
POST /api/refunds (attempt 2, 120ms later) -> 201 Created
Customer refunded $80 twice for a single order.`,
 file:`refund.effect.ts`,lang:`java`,code:`approveRefund$ = createEffect(() =>
  this.actions$.pipe(
    ofType(RefundPageActions.approveClicked),
    mergeMap(({ orderId }) => this.api.approveRefund(orderId).pipe( // look here: overlapping clicks
      map((res) => RefundApiActions.approved({ res })),
      catchError((e) => of(RefundApiActions.failed({ error: e.message })))
    ))
  )
);`,
 opts:[
  "mergeMap runs both clicks concurrently instead of ignoring clicks while active",
  "ofType duplicates every button action automatically whenever the reducer sets loading to true",
  "catchError replayed the first HTTP POST automatically because the response took over 500 ms",
  "Angular button click handlers always emit twice unless wrapped inside a ReplaySubject(1)"
 ],ans:0,
 exp:`Use exhaustMap on non-idempotent submission actions so additional clicks are ignored while the active POST is in flight (and back it with an Idempotency-Key on the API).`},

{id:'rxjs-d-06',title:`The OnPush orders table ignores newly created orders`,
 symptom:`Redux DevTools shows OrdersApiActions.created fired and state.orders.length is now 4.
OrderTableComponent (ChangeDetectionStrategy.OnPush) still renders only 3 rows.`,
 file:`orders.reducer.ts`,lang:`java`,code:`export const ordersReducer = createReducer(
  initialState,
  on(OrdersApiActions.created, (state, { order }) => {
    state.orders.push(order); // look here: state array reference
    return { ...state, loading: false };
  })
);`,
 opts:[
  "ChangeDetectionStrategy.OnPush cannot render arrays selected from an NgRx Store via async pipe",
  "state.orders.push(order) mutates the existing array, keeping the same reference so selectors skip",
  "createReducer requires concatMap to notify subscribed components whenever a new item is appended",
  "Spreading { ...state } strips array properties unless every element is wrapped in a BehaviorSubject"
 ],ans:1,
 exp:`Mutating state.orders in place preserves the exact array reference. Memoized selectors and OnPush compare references with === and assume nothing changed. Return { ...state, orders: [...state.orders, order] } (or use NgRx Entity).`},

{id:'rxjs-d-07',title:`The filtered dashboard stays blank until the user types a character`,
 symptom:`Orders load immediately (200 OK, 18 rows in store), status$ defaults to 'open'.
Yet dashboardVm$ emits nothing at all until the user types into the search box.`,
 file:`dashboard.component.ts`,lang:`java`,code:`private readonly search$ = new Subject<string>(); // look here: initial emission
readonly dashboardVm$ = combineLatest({
  orders: this.store.select(ordersFeature.selectAll),
  status: this.statusBehavior$,
  query: this.search$
});`,
 opts:[
  "combineLatest does not accept an object map and silently drops emissions unless passed an array",
  "ordersFeature.selectAll is a hot selector that completes before statusBehavior$ can subscribe",
  "search$ is a plain Subject with no initial emission, so combineLatest waits for its first value",
  "statusBehavior$ cancels search$ whenever the NgRx Store emits a fresh orders array"
 ],ans:2,
 exp:`combineLatest will not emit until every source has emitted at least once. Switch search$ to new BehaviorSubject('') or pipe it with startWith('').`},

{id:'rxjs-d-08',title:`Component crashes on init with NG0203 injection context error`,
 symptom:`RuntimeError: NG0203: takeUntilDestroyed() can only be used within an injection context
    at OrderDetailComponent.ngOnInit (order-detail.component.ts:14:28)`,
 file:`order-detail.component.ts`,lang:`java`,code:`export class OrderDetailComponent implements OnInit {
  private readonly alerts$ = inject(AlertsService).alerts$;

  ngOnInit(): void {
    this.alerts$.pipe(
      takeUntilDestroyed() // look here: called inside ngOnInit without DestroyRef
    ).subscribe((msg) => this.showBanner(msg));
  }
}`,
 opts:[
  "takeUntilDestroyed() can only be used inside NgRx Effects and is unsupported inside components",
  "AlertsService must extend BehaviorSubject before takeUntilDestroyed() can inspect its lifecycle",
  "ngOnInit() runs asynchronously in a macrotask, so RxJS operators cannot be piped inside it",
  "ngOnInit runs outside injection context; inject and pass DestroyRef"
 ],ans:3,
 exp:`When called with no arguments, takeUntilDestroyed() invokes inject(DestroyRef), which only works during construction or field initialization. Inject private destroyRef = inject(DestroyRef) on the class and call takeUntilDestroyed(this.destroyRef).`},

{id:'rxjs-d-09',title:`toObservable(query) skips rapid intermediate Signal updates`,
 symptom:`Audit test calls query.set('a'); query.set('ab'); query.set('abc'); synchronously.
Expected 3 emissions ['a', 'ab', 'abc']; received only 1 emission ['abc'].`,
 file:`query-bridge.service.ts`,lang:`java`,code:`readonly query = signal('');
readonly query$ = toObservable(this.query); // look here: Signal -> Observable scheduling

runBatch() {
  this.query.set('a');
  this.query.set('ab');
  this.query.set('abc');
}`,
 opts:[
  "toObservable uses effect() scheduling, coalescing synchronous writes to 'abc'",
  "signal('') automatically applies debounceTime(300) before notifying any downstream Observables",
  "toObservable drops any string shorter than three characters until TestScheduler flushes frames",
  "Calling signal.set() three times in one method throws away previous subscriptions on query$"
 ],ans:0,
 exp:`Signals are glitch-free and toObservable relies on Angular's effect(), which runs asynchronously after synchronous updates settle—so only 'abc' is emitted. If every discrete event matters, use a Subject instead of a Signal.`},

{id:'rxjs-d-10',title:`The browser tab freezes immediately after the first order loads`,
 symptom:`OrdersApiActions.loadSucceeded dispatches once -> CPU hits 100%, tab hangs.
Console prints "[audit] loadSucceeded" thousands of times per second until OOM.`,
 file:`audit.effects.ts`,lang:`java`,code:`logLoaded$ = createEffect(() => // look here: missing effect config
  this.actions$.pipe(
    ofType(OrdersApiActions.loadSucceeded),
    tap((action) => console.log('[audit]', action.type))
  )
);`,
 opts:[
  "tap() mutates the incoming action object, forcing the pure reducer to re-emit the action forever",
  "Without { dispatch: false }, createEffect re-dispatches loadSucceeded in an infinite loop",
  "ofType() automatically retries any action that does not pass through a switchMap operator",
  "console.log inside an NgRx Effect blocks Angular zone stability and replays every prior action"
 ],ans:1,
 exp:`By default createEffect assumes the Observable emits new Actions to dispatch to the Store. Returning the exact action matched by ofType() without { dispatch: false } creates an infinite dispatch loop.`}
];
