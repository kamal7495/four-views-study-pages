{short:`computed is lazy and cached`,
 q:`Nothing reads [[total]] when the component is created. Then the template reads [[total()]] three times in one render. How many times is "computing" logged?`,
 file:`cart.component.ts`,code:`price = signal(10);
qty = signal(2);
total = computed(() => {
  console.log('computing');
  return this.price() * this.qty();
});`,
 opts:[`Zero`,`Once`,`Three times`,`Twice: once when created and once when read`],ans:1,
 exp:`A computed runs only when something reads it, then caches the value until a signal it depends on changes. The three reads in one render share a single calculation.`},
{short:`What effect() is for`,
 q:`What is [[effect()]] meant for?`,
 opts:[`Deriving one value from other signals`,`Side effects, such as logging or saving to storage, when the signals it reads change`,`Replacing [[ngOnInit]]`,`Making HTTP requests synchronous`],ans:1,
 exp:`Use [[computed]] for derived values. [[effect]] reruns when the signals it reads change and is for work that leaves Angular, such as syncing to [[localStorage]]. Setting other signals from an effect is usually a sign that a [[computed]] would be better.`},
{short:`@defer triggers`,
 q:`What does [[@defer (on viewport)]] do?`,
 opts:[`Renders the block at once but hides it`,`Downloads and renders the block's components when its placeholder scrolls into view`,`Runs the block in a Web Worker`,`Pauses change detection for the block`],ans:1,
 exp:`The deferred components live in their own chunk. With [[on viewport]], Angular watches the placeholder and fetches the chunk when it becomes visible, then swaps in the real content.`},
{short:`HTTP interceptors`,
 q:`In a standalone app, how do you add an auth header to every [[HttpClient]] request?`,
 opts:[`Add the header in every service call`,`Write an [[HttpInterceptorFn]] and register it with [[provideHttpClient(withInterceptors([authInterceptor]))]]`,`Patch the global [[fetch]] function`,`Use a route guard`],ans:1,
 exp:`A functional interceptor receives each request and the next handler. It clones the request with the header, [[req.clone({ setHeaders: { Authorization: token } })]], and passes it on. You register it once.`},
{short:`Tracking by index`,
 q:`When is [[@for (item of items(); track $index)]] a poor choice?`,
 opts:[`Never: the index is always unique`,`When items can be inserted, removed or reordered, because DOM nodes get reused for the wrong items`,`Only with OnPush`,`Only for lists longer than 100 items`],ans:1,
 exp:`Tracking by position means one insertion shifts every index. Angular then re-renders rows, and component state such as focus or typed input can end up attached to the wrong item. Track by a stable id instead.`}
