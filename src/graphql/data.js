/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'sdl',short:'SDL & types',title:`GraphQL SDL: types, inputs, interfaces, unions and non-nullability`,
 body:[
  `GraphQL Schema Definition Language (SDL) declares the strongly typed contract between clients and servers: object types ([[type Order]]), input types ([[input CreateOrderInput]]), enums, scalars, interfaces ([[interface Node]]) and unions ([[union PlaceOrderResult]]). Output types and input types are deliberately separate because output objects can carry arguments, resolver cycles and interfaces, whereas inputs must be pure serializable trees.`,
  `Fields in GraphQL are nullable by default; appending [[!]] marks a field non-null. Non-nullability is a sharp tool: if a resolver throws or returns null for a non-null field, GraphQL bubbles the null upward to the nearest nullable parent—potentially wiping an entire [[ [Order!]! ]] list when one nested remote call fails. Mark database-guaranteed primitives like [[id: ID!]] non-null, keep failure-prone remote fields nullable, and use unions to return typed domain errors alongside success payloads.`],
 analogy:`Like a typed electrical breaker panel: nullable fields act as local circuit breakers that isolate one failed bulb, while non-null fields wire the whole room in series.`,
 codes:[
  {file:'Instead of: non-null on every remote field and reusing object types as inputs',lang:'java',code:`type Order {
  id: ID!
  symbol: String!
  liveRiskScore: Float!          // remote timeout nulls out the whole Order (and list!)
}`},
  {file:'Try: intentional nullability, dedicated Input types and union results',lang:'java',code:`interface Node { id: ID! }
type Order implements Node { id: ID!, symbol: String!, liveRiskScore: Float }
input CancelOrderInput { orderId: ID!, reason: String! }
union CancelOrderResult = CancelOrderSuccess | OrderAlreadyFilledError | NotFoundError`}],
 say:`I keep core invariants non-null, leave external failure-prone fields nullable to contain error bubbling, separate input from output types, and model expected mutation failures as typed unions.`},

{id:'operations',short:'Queries, mutations',title:`Operations: queries, mutations, subscriptions and partial errors`,
 body:[
  `GraphQL defines three root operation types over a single endpoint: [[Query]] for side-effect-free reads whose root fields execute in parallel, [[Mutation]] for state changes whose top-level root fields execute strictly serially to prevent race conditions, and [[Subscription]] for long-lived event streams delivered over WebSockets ([[graphql-ws]]) or Server-Sent Events.`,
  `Unlike REST, a GraphQL HTTP response normally returns [[200 OK]] with a JSON envelope containing [[data]] and an optional [[errors]] array. Partial success is first-class: one failing nullable field appends an entry to [[errors]] with its exact [[path]] while the rest of [[data]] still renders. Clients must inspect both [[data]] and [[errors]]—or model domain rejections as union payload types—rather than relying solely on HTTP status codes.`],
 analogy:`Like a restaurant tray carrying three dishes: queries cook all three in parallel, mutations plate them one by one in order, and subscriptions bring fresh courses whenever the kitchen rings the bell.`,
 codes:[
  {file:'Instead of: mutating state in a Query or returning untyped error strings',lang:'java',code:`query {
  cancelOrder(id: "ord-42")      // side effect inside Query breaks caching and retries
}`},
  {file:'Try: explicit Mutation with variables and union error handling',lang:'java',code:`mutation CancelOrder($input: CancelOrderInput!) {
  cancelOrder(input: $input) {
    __typename
    ... on CancelOrderSuccess { order { id status updatedAt } }
    ... on OrderAlreadyFilledError { message filledAt }
  }
}`}],
 say:`Queries execute root fields in parallel, mutations execute top-level fields serially, subscriptions stream push events, and partial responses require checking both data and errors.`},

{id:'dataloader',short:'Resolvers, DataLoader',title:`Resolvers and the N+1 problem solved by DataLoader`,
 body:[
  `GraphQL executes top-down, invoking a resolver function [[(parent, args, ctx, info)]] for each selected field. When a root query returns N orders and the [[Order.desk]] resolver runs a SQL lookup per order, one request triggers 1 + N database round trips—the classic N+1 problem. At 100 rows and three nested relations, a single blotter load explodes into 301 SQL queries.`,
  `[[DataLoader]] solves N+1 with two mechanisms: per-tick batching and per-request memoization. Every resolver calls [[ctx.loaders.deskById.load(order.deskId)]]; DataLoader collects all keys queued during the current event-loop tick, deduplicates them, runs one [[SELECT ... WHERE id = ANY($1)]] query, and returns an array aligned strictly in the same order and length as the input keys. Always instantiate DataLoaders fresh per HTTP request inside the GraphQL context factory—sharing one across requests leaks private data and serves stale rows forever.`],
 analogy:`Like an office mailroom that gathers every letter dropped into the outbox until 5:00 PM and sends one courier van, instead of dispatching a separate taxi for each envelope.`,
 codes:[
  {file:'Instead of: per-row SQL or a module-level shared DataLoader',lang:'java',code:`const deskLoader = new DataLoader(batchDesks);   // BUG: shared across users and requests!
const resolvers = {
  Order: { desk: (o, _, ctx) => ctx.db.query("SELECT * FROM desks WHERE id=$1", [o.deskId]) }
};`},
  {file:'Try: per-request DataLoader created in GraphQL context with ordered output',lang:'java',code:`function createLoaders(db) {
  return {
    deskById: new DataLoader(async (ids) => {
      const rows = await db.query("SELECT id, code FROM desks WHERE id = ANY($1)", [ids]);
      const byId = new Map(rows.map((r) => [r.id, r]));
      return ids.map((id) => byId.get(id) ?? null);
    })
  };
}`}],
 say:`I eliminate GraphQL N+1 fan-out with per-request DataLoaders created in context so keys batch within one tick into one query without leaking cached rows across callers.`},

{id:'connections',short:'Cursor connections',title:`Relay Connections: cursor pagination over live datasets`,
 body:[
  `Returning an unbounded [[ [Order!]! ]] list breaks down on large tables, while [[offset]] pagination skips or duplicates rows whenever new orders arrive between page fetches and slows down as Postgres scans past large offsets. The Relay GraphQL Cursor Connections specification standardizes keyset pagination using [[first]]/[[after]] (or [[last]]/[[before]]) arguments and a wrapper returning [[edges { cursor node { ... } }]] plus [[pageInfo { hasNextPage endCursor }]].`,
  `Under the hood, the cursor is an opaque base64-encoded tuple of the deterministic sort key plus a unique tie-breaker (such as [[createdAt]] and [[id]]). Requesting [[first + 1]] rows from Postgres lets the resolver set [[hasNextPage]] accurately without running an expensive [[COUNT(*)]] on every page, while an index on [[(created_at DESC, id DESC)]] keeps deep scrolling O(log N).`],
 analogy:`An offset asks for "cards 51 through 100 in the deck right now"; a cursor asks for "the next 50 cards after the seven of spades", which stays accurate even when new cards are dealt onto the top.`,
 codes:[
  {file:'Instead of: unbounded lists or drifting offset pagination',lang:'java',code:`type Query {
  orders(limit: Int = 50, offset: Int = 0): [Order!]!   // drifts on inserts; slow deep OFFSET
}`},
  {file:'Try: Relay Connection with opaque keyset cursors and pageInfo',lang:'java',code:`type OrderEdge { cursor: String!, node: Order! }
type PageInfo { hasNextPage: Boolean!, endCursor: String }
type OrderConnection { edges: [OrderEdge!]!, pageInfo: PageInfo!, totalCount: Int }
type Query { orders(first: Int! = 50, after: String): OrderConnection! }`}],
 say:`I use Relay Cursor Connections backed by indexed keyset SQL and limit+1 lookahead so live-changing tables page deterministically without offset drift or full-table scans.`},

{id:'evolution',short:'Schema evolution',title:`Evolving schemas without versions: deprecation, depth and cost limits`,
 body:[
  `GraphQL favors continuous, versionless schema evolution over [[/v1]] and [[/v2]] endpoints. Adding nullable fields, new types or optional arguments is non-breaking; removing, renaming or tightening nullability breaks existing clients. To rename a field, add the new field alongside the old one, mark the old field with [[@deprecated(reason: "Use limitPrice")]], track real field-level telemetry in production, and remove the old field only after usage drops to zero (enforced via schema diff checks in CI).`,
  `Because clients compose arbitrary nested graphs, every production GraphQL server also needs pre-execution defenses. Static query depth limiting (e.g., max depth 5) blocks circular graphs like [[desk { orders { desk { orders ... } } }]], while static query cost / complexity analysis multiplies list arguments like [[first: 100]] across nested fields and rejects expensive operations during validation before any resolver executes. Persisted queries (allow-listed query hashes) tighten security even further for first-party apps.`],
 analogy:`Like highway engineering: you open the new lane and post detour signs (@deprecated) before closing the old bridge, and you install height-and-weight gates at the entrance (depth and cost limits) before trucks ever reach the span.`,
 codes:[
  {file:'Instead of: breaking renames and trusting arbitrary client queries',lang:'java',code:`type Order {
  limitPrice: Float!      // renamed from px overnight: crashes mobile clients immediately
}
// No depthLimit or complexity validation rules configured on the server`},
  {file:'Try: additive @deprecated migration plus depth and cost validation rules',lang:'java',code:`type Order {
  px: Float @deprecated(reason: "Use limitPrice; scheduled removal 2027-06-30")
  limitPrice: Float!
}
// validationRules: [depthLimit(5), createComplexityLimitRule(1000)]`}],
 say:`I evolve GraphQL schemas additively using @deprecated and field telemetry instead of URL versions, and I enforce static query depth and complexity limits before execution.`},

{id:'apollo-cache',short:'InMemoryCache',title:`Apollo Client InMemoryCache: normalization, keyFields and typePolicies`,
 body:[
  `Apollo Client's [[InMemoryCache]] does not store raw query JSON trees by URL; it normalizes every object with a [[__typename]] and identifier into a flat lookup table keyed by strings like [[Order:ord-42]]. Nested references become pointers ([[ { __ref: "Desk:d-1" } ]]), so when any query or mutation writes updated fields for [[Order:ord-42]], every React component observing that order re-renders with consistent state automatically.`,
  `Normalization requires the client to select the entity's key fields. By default Apollo looks for [[id]] or [[_id]]. If a type uses a natural composite key (like [[PositionSummary]] keyed by [[accountId]] and [[symbol]]), configure [[typePolicies]] with [[keyFields: ["accountId", "symbol"]]]; if a value object has no identity (like [[Money]]), set [[keyFields: false]] so it embeds cleanly inside its parent. For paginated lists, field policies like [[relayStylePagination()]] merge incoming pages into one coherent edge list.`],
 analogy:`Like a relational database inside the browser: every record lives in one canonical row referenced by pointer, so updating a customer's name updates every invoice on screen at once.`,
 codes:[
  {file:'Instead of: default cache config with composite keys and unmerged pages',lang:'java',code:`const cache = new InMemoryCache();
// PositionSummary has no "id" -> Apollo warns and overwrites sibling entries`},
  {file:'Try: explicit keyFields and relayStylePagination in typePolicies',lang:'java',code:`const cache = new InMemoryCache({
  typePolicies: {
    PositionSummary: { keyFields: ["accountId", "symbol"] },
    Money: { keyFields: false },
    Query: { fields: { orders: relayStylePagination(["filter", "sort"]) } }
  }
});`}],
 say:`InMemoryCache normalizes entities by __typename and keyFields so updates fan out automatically; I configure composite keyFields and field merge policies explicitly in typePolicies.`},

{id:'fetch-policies',short:'Fetch policies',title:`Fetch policies and optimistic UI: freshness vs perceived latency`,
 body:[
  `Apollo's [[fetchPolicy]] controls how each [[useQuery]] balances speed against freshness. [[cache-first]] (default) skips the network when every requested field is cached; [[cache-and-network]] renders cached data immediately while fetching fresh server state in the background; [[network-only]] always queries the server and writes the result to cache; and [[no-cache]] bypasses the cache completely. Setting [[nextFetchPolicy: "cache-first"]] after an initial [[cache-and-network]] avoids redundant refetches on minor re-renders.`,
  `For mutations, [[optimisticResponse]] eliminates perceived network lag by writing the predicted result into a temporary optimistic cache layer the instant the user clicks. All queries observing that normalized entity update immediately. When the real server response arrives, Apollo replaces the optimistic layer with authoritative server data; if the server returns an error, Apollo discards the optimistic layer and rolls the UI cleanly back.`],
 analogy:`cache-and-network is checking yesterday's printed menu immediately while the waiter brings today's specials; optimistic UI is crossing off a to-do item in pencil and erasing the line if the sync fails.`,
 codes:[
  {file:'Instead of: network-only everywhere and waiting 400ms to toggle a button',lang:'java',code:`const { data } = useQuery(GET_BLOTTER, { fetchPolicy: "no-cache" });
cancelOrder({ variables: { id } });      // UI freezes until round trip completes`},
  {file:'Try: cache-and-network reads and rollback-safe optimisticResponse writes',lang:'java',code:`const { data } = useQuery(GET_BLOTTER, {
  fetchPolicy: "cache-and-network", nextFetchPolicy: "cache-first"
});
cancelOrder({
  variables: { id: order.id },
  optimisticResponse: {
    cancelOrder: { __typename: "Order", id: order.id, status: "CANCELLED" }
  }
});`}],
 say:`I choose fetch policies per view—typically cache-and-network for live screens—and pair mutations with optimisticResponse so the UI feels instant while automatically rolling back on server errors.`},

{id:'cache-updates',short:'Cache updates',title:`Updating and evicting the Apollo cache after mutations`,
 body:[
  `When a mutation updates fields on an existing normalized entity (like changing [[Order:ord-42]]'s [[status]]), Apollo updates the cache automatically as long as the mutation returns [[id]] and the changed fields. However, when a mutation creates a new item or deletes an existing one, Apollo cannot guess which cached lists, filters or connections should gain or lose a reference.`,
  `For creates and deletes, supply an [[update(cache, { data })]] callback using [[cache.modify]] to prepend/filter references in [[ROOT_QUERY]], or call [[cache.evict({ id: cache.identify(deletedOrder) })]] followed by [[cache.gc()]] to purge unreachable orphaned records cleanly. Reserve [[refetchQueries]] for complex server-computed aggregations or sorted views where recalculating list position client-side is error-prone.`],
 analogy:`Changing a book's cover updates the book on the shelf automatically, but buying a brand-new book or throwing one away requires updating the library's shelf index card by hand.`,
 codes:[
  {file:'Instead of: calling client.resetStore() after every create or delete',lang:'java',code:`const [deleteOrder] = useMutation(DELETE_ORDER, {
  onCompleted: () => client.resetStore()   // wipes and refetches every query on screen
});`},
  {file:'Try: targeted cache.evict + gc for deletes and cache.modify for creates',lang:'java',code:`const [deleteOrder] = useMutation(DELETE_ORDER, {
  update(cache, { data }) {
    const id = cache.identify({ __typename: "Order", id: data.deleteOrder.id });
    cache.evict({ id });
    cache.gc();
  }
});`}],
 say:`Existing-entity mutations update InMemoryCache automatically via matching IDs, while creates and deletes need targeted cache.modify or cache.evict plus cache.gc rather than nuking the store.`},

{id:'codegen',short:'GraphQL Codegen',title:`End-to-end TypeScript types with GraphQL Code Generator`,
 body:[
  `Hand-maintaining TypeScript interfaces alongside a GraphQL schema guarantees eventual drift: a backend field becomes nullable or gets renamed, and the UI compiles cleanly while rendering [[undefined]] in production. [[GraphQL Code Generator]] reads the authoritative SDL (or introspection artifact) together with every client [[graphql(...)]] query, mutation and fragment, emitting exact TypeScript types for both variables and narrowed selection sets.`,
  `With the modern [[client]] preset, each operation compiles into a [[TypedDocumentNode]]. Passing that document to Apollo's [[useQuery]] or [[useMutation]] infers both [[data]] and [[variables]] automatically without manual generic annotations, and generated fragment types feed directly into AG Grid's [[ColDef<OrderRowFragment>]] so every column [[field]] is checked against the schema in CI.`],
 analogy:`Like stamping keys directly from the lock blueprint instead of filing them by eye: if the lock changes, the build fails immediately rather than jamming at the customer's door.`,
 codes:[
  {file:'Instead of: hand-written interfaces that drift from schema.graphql',lang:'java',code:`interface OrderRow { id: string; px: number; }          // silently stale when px -> limitPrice
const { data } = useQuery<{ orders: OrderRow[] }>(GET_ORDERS);`},
  {file:'Try: TypedDocumentNode from GraphQL Codegen feeding Apollo and AG Grid',lang:'java',code:`const GetBlotterDoc = graphql("query GetBlotter($first: Int!) { orders(first: $first) { edges { node { id symbol limitPrice } } } }");
const { data } = useQuery(GetBlotterDoc, { variables: { first: 100 } });
// data?.orders.edges[0].node.limitPrice is strictly inferred as number`}],
 say:`I run GraphQL Code Generator with the client preset in CI so TypedDocumentNode operations infer Apollo hooks and AG Grid row types straight from the schema.`},

{id:'aggrid-basics',short:'AG Grid basics',title:`AG Grid fundamentals: colDefs, valueGetter, valueFormatter, cellRenderer and getRowId`,
 body:[
  `AG Grid separates raw cell values from display strings and DOM presentation through three distinct column hooks. [[field]] or [[valueGetter]] supplies the underlying typed value used by sorting, filtering and aggregation (for example computing [[notional = qty * limitPrice]]); [[valueFormatter]] turns that raw value into a human-readable string (such as [["$142.50"]]) without corrupting numeric sorting; and [[cellRenderer]] renders rich interactive UI like status badges or action buttons.`,
  `Just as crucial is [[getRowId={({ data }) => data.id}]] and referential stability. Giving every row a deterministic ID lets AG Grid preserve row selection, focus and flash animations across updates and unlocks O(1) lookup for transactions. Always wrap [[columnDefs]] and [[defaultColDef]] in [[useMemo]] in React—passing a fresh array literal on every render forces AG Grid to diff and reset column state.`],
 analogy:`valueGetter calculates the number on the spreadsheet cell, valueFormatter chooses the currency mask, cellRenderer paints a sparkline badge, and getRowId is the primary key that stops the grid from confusing rows.`,
 codes:[
  {file:'Instead of: formatting numbers inside valueGetter and allocating colDefs inline',lang:'java',code:`<AgGridReact
  columnDefs={[{ headerName: "Price", valueGetter: (p) => "$" + p.data.limitPrice.toFixed(2) }]}
  rowData={rows}                 // inline colDefs reset widths; string value breaks numeric sort
/>`},
  {file:'Try: memoized colDefs, raw numeric getter, formatter for display, and getRowId',lang:'java',code:`const colDefs = useMemo<ColDef<OrderRow>[]>(() => [
  { field: "symbol", pinned: "left" },
  { headerName: "Notional", valueGetter: (p) => p.data ? p.data.qty * p.data.limitPrice : 0,
    valueFormatter: (p) => p.value != null ? "$" + p.value.toLocaleString() : "" },
  { field: "status", cellRenderer: StatusBadgeRenderer }
], []);
// <AgGridReact getRowId={(p) => p.data.id} columnDefs={colDefs} />`}],
 say:`I keep raw values in field or valueGetter for accurate sorting, format display strings in valueFormatter, reserve cellRenderer for rich UI, memoize colDefs, and always supply getRowId.`},

{id:'row-models',short:'Client vs SSRM',title:`Client-Side Row Model vs Server-Side Row Model (SSRM) over GraphQL`,
 body:[
  `AG Grid's default Client-Side Row Model loads the entire dataset into browser memory, enabling instantaneous sub-millisecond sorting, filtering, grouping and quick-search for up to a few tens of thousands of rows. Once datasets grow into hundreds of thousands of rows or require heavy database joins, pulling everything to the browser causes multi-second JSON parse freezes and excessive RAM usage.`,
  `The Server-Side Row Model (SSRM) flips ownership to the backend: AG Grid requests fixed-size blocks (e.g., [[cacheBlockSize: 100]]) through an [[IServerSideDatasource.getRows(params)]] callback containing [[startRow]], [[endRow]], [[sortModel]] and [[filterModel]]. Translating those parameters into GraphQL query variables lets Postgres perform indexed sorting and filtering and return only the visible block plus [[rowCount]] so the scrollbar stays exact.`],
 analogy:`Client-Side Row Model is downloading the entire phone book to search offline; SSRM is a virtual window that fetches one 100-line page from the directory server whenever you scroll or re-sort.`,
 codes:[
  {file:'Instead of: loading 500,000 rows into Client-Side rowData on mount',lang:'java',code:`const { data } = useQuery(GET_ALL_500K_ORDERS);
return <AgGridReact rowData={data?.orders ?? []} />;    // browser OOMs and stalls on JSON parse`},
  {file:'Try: SSRM datasource translating sortModel, filterModel and range into GraphQL',lang:'java',code:`const datasource: IServerSideDatasource = {
  async getRows(params) {
    const { startRow, endRow, sortModel, filterModel } = params.request;
    const { data } = await apollo.query({
      query: BlotterBlockDoc,
      variables: { offset: startRow, limit: endRow - startRow, sortModel, filterModel },
      fetchPolicy: "network-only"
    });
    params.success({ rowData: data.ordersBlock.rows, rowCount: data.ordersBlock.totalCount });
  }
};`}],
 say:`I use Client-Side Row Model for small interactive datasets under a few tens of thousands of rows, and switch to SSRM wired to GraphQL sort/filter/block variables when datasets belong on the server.`},

{id:'high-freq',short:'Async transactions',title:`High-frequency grid updates with applyTransactionAsync and zero-stall rendering`,
 body:[
  `In live trading blotters or telemetry consoles, GraphQL Subscriptions can push 100+ updates per second. Storing rows in React [[useState]] and passing a new [[rowData]] array on each tick forces React to reconcile the tree and AG Grid to diff thousands of rows every 10 milliseconds—quickly dropping frame rates into single digits.`,
  `The production pattern bypasses React state completely for streaming deltas: hold the grid API reference and feed each incoming subscription payload into [[gridApi.applyTransactionAsync({ update: [tick] })]]. Configured with [[getRowId]] and [[asyncTransactionWaitMillis: 50]], AG Grid merges rapid bursts into a single batched DOM update every 50 ms, flashes only changed cells with [[enableCellChangeFlash: true]], and keeps scrolling locked at 60 fps.`],
 analogy:`Instead of repainting the entire airport departure board every time one flight's gate changes, async transactions collect 50 milliseconds of gate changes and flip only those specific flaps at once.`,
 codes:[
  {file:'Instead of: cloning React state rowData on every WebSocket message',lang:'java',code:`useSubscription(ORDER_TICKS_SUB, {
  onData: ({ data }) => {
    const tick = data.data?.orderUpdated;
    setRows((prev) => prev.map((r) => (r.id === tick.id ? tick : r))); // 150 re-renders/sec!
  }
});`},
  {file:'Try: batching subscription updates directly into AG Grid with applyTransactionAsync',lang:'java',code:`useSubscription(ORDER_TICKS_SUB, {
  onData: ({ data }) => {
    const tick = data.data?.orderUpdated;
    if (tick) gridRef.current?.api.applyTransactionAsync({ update: [tick] });
  }
});
// <AgGridReact ref={gridRef} getRowId={(p) => p.data.id} asyncTransactionWaitMillis={50} />`}],
 say:`For high-frequency GraphQL subscriptions, I keep streaming deltas out of React state and push them through gridApi.applyTransactionAsync with getRowId so AG Grid coalesces DOM patches without frame stalls.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Design the GraphQL SDL with intentional nullability and union results`,
 what:`Define the core schema for an institutional Equity Order Blotter: a shared Node interface, Order and Desk types, a Relay-style OrderConnection, dedicated Input types, a union mutation payload for domain errors, and a live OrderTick subscription. Notice which fields are non-null (!) and which stay nullable to isolate remote service faults.`,
 files:[{name:`schema.graphql`,lang:`java`,code:`interface Node { id: ID! }

enum OrderStatus { OPEN PARTIAL FILLED CANCELLED }

type Desk implements Node {
  id: ID!
  code: String!
  region: String!
}

type Quote {
  bid: Float!
  ask: Float!
  asOf: String!
}

type Order implements Node {
  id: ID!
  symbol: String!
  qty: Int!
  limitPrice: Float!
  status: OrderStatus!
  desk: Desk!
  liveQuote: Quote
  updatedAt: String!
}

input CancelOrderInput {
  orderId: ID!
  reason: String!
}

type CancelOrderSuccess { order: Order! }
type OrderAlreadyFilledError { message: String!, filledAt: String! }
union CancelOrderResult = CancelOrderSuccess | OrderAlreadyFilledError

type OrderEdge { cursor: String!, node: Order! }
type PageInfo { hasNextPage: Boolean!, endCursor: String }
type OrderConnection { edges: [OrderEdge!]!, pageInfo: PageInfo!, totalCount: Int! }

type Query {
  orders(first: Int! = 50, after: String, status: [OrderStatus!]): OrderConnection!
}

type Mutation {
  cancelOrder(input: CancelOrderInput!): CancelOrderResult!
}

type Subscription {
  orderUpdated(deskId: ID): Order!
}`}],
 hood:`GraphQL compiles this SDL into an executable schema graph. Because liveQuote is nullable while Order.id and symbol are non-null, a timeout in the market-data quote feed turns only that cell null instead of bubbling up and wiping out the entire OrderEdge list. CancelOrderResult uses a union so callers switch exhaustively on __typename instead of parsing untyped error messages.`,
 run:{cmd:`$ npx graphql-inspector validate schema.graphql
Checking schema.graphql...
  Types:       8 (Order, Desk, Quote, OrderEdge, PageInfo, OrderConnection, CancelOrderSuccess, OrderAlreadyFilledError)
  Interfaces:  1 (Node)   Unions: 1 (CancelOrderResult)   Enums: 1 (OrderStatus)
  Operations:  Query.orders, Mutation.cancelOrder, Subscription.orderUpdated
Schema is valid. 0 errors, 0 warnings.`}},

{title:`Eliminate the N+1 query storm with per-request DataLoader batching`,
 what:`Wire the GraphQL context factory to instantiate a fresh DataLoader per HTTP request and use it in the Order.desk resolver. Compare the SQL count before and after when fetching 50 orders spread across 4 trading desks.`,
 files:[{name:`loaders.ts`,lang:`java`,code:`import DataLoader from "dataloader";
import type { Pool } from "pg";

export interface DeskRow { id: string; code: string; region: string; }

export function createLoaders(db: Pool) {
  return {
    deskById: new DataLoader<string, DeskRow | null>(async (deskIds) => {
      const { rows } = await db.query<DeskRow>(
        "SELECT id, code, region FROM desks WHERE id = ANY($1)",
        [deskIds]
      );
      const byId = new Map(rows.map((r) => [r.id, r]));
      return deskIds.map((id) => byId.get(id) ?? null);
    })
  };
}`},
  {name:`context-and-resolvers.ts`,lang:`java`,code:`export function buildContext({ req, db }: { req: Request; db: Pool }) {
  return {
    db,
    userId: req.headers["x-user-id"],
    loaders: createLoaders(db)
  };
}

export const resolvers = {
  Order: {
    desk: (order: { deskId: string }, _args: unknown, ctx: ReturnType<typeof buildContext>) => {
      return ctx.loaders.deskById.load(order.deskId);
    }
  }
};`}],
 hood:`When GraphQL resolves 50 orders, all 50 Order.desk resolvers invoke deskById.load(order.deskId) within the same JavaScript microtask turn. DataLoader deduplicates the 50 calls down to 4 unique IDs, fires one SQL statement, and maps the rows back into a 4-element array aligned strictly to the input key order. Creating loaders inside buildContext guarantees every request starts with an empty, user-isolated cache.`,
 run:{cmd:`$ npm run bench:dataloader -- --orders=50 --desks=4
[naive resolver]  orders=50  sql_queries=51  elapsed=84ms
  1x SELECT ... FROM orders LIMIT 50
  50x SELECT id, code, region FROM desks WHERE id = $1
[with DataLoader] orders=50  sql_queries=2   elapsed=7ms
  1x SELECT ... FROM orders LIMIT 50
  1x SELECT id, code, region FROM desks WHERE id = ANY($1)  -- $1 = ['d-1','d-2','d-3','d-4']
Reduction: 51 -> 2 SQL queries (96% fewer round trips).`}},

{title:`Implement Relay cursor pagination with stable keyset SQL`,
 what:`Build the Query.orders resolver using opaque base64 cursors encoding (updatedAt, id) and a limit + 1 lookahead query so live inserts never cause skipped or duplicate orders while scrolling.`,
 files:[{name:`orders-connection.ts`,lang:`java`,code:`export function encodeCursor(updatedAt: string, id: string): string {
  return Buffer.from(JSON.stringify({ updatedAt, id }), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): { updatedAt: string; id: string } {
  const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  if (!parsed.updatedAt || !parsed.id) throw new Error("Invalid cursor");
  return parsed;
}

export async function resolveOrdersConnection(db: Pool, first: number, after?: string | null) {
  const limit = Math.min(Math.max(first, 1), 200);
  const key = after ? decodeCursor(after) : null;
  const { rows } = await db.query(
    "SELECT id, symbol, qty, limit_price, status, desk_id, updated_at FROM orders " +
    "WHERE ($1::timestamptz IS NULL OR (updated_at, id) < ($1, $2)) " +
    "ORDER BY updated_at DESC, id DESC LIMIT $3",
    [key?.updatedAt ?? null, key?.id ?? null, limit + 1]
  );
  const hasNextPage = rows.length > limit;
  const page = hasNextPage ? rows.slice(0, limit) : rows;
  const edges = page.map((r) => ({ cursor: encodeCursor(r.updated_at, r.id), node: r }));
  return {
    edges,
    pageInfo: { hasNextPage, endCursor: edges.length ? edges[edges.length - 1].cursor : null }
  };
}`}],
 hood:`Tuple comparison (updated_at, id) < ($1, $2) uses a single composite B-tree index in Postgres, avoiding the O(offset) table scan of OFFSET pagination. Fetching limit + 1 rows tells us whether another page exists in the same round trip, and including id as a unique tie-breaker makes ordering deterministic even when two orders share the exact same microsecond timestamp.`,
 run:{cmd:`$ npm run demo:cursor -- --first=25 --concurrent-inserts=12
Page 1: returned 25 rows (fetched 26 -> hasNextPage=true)  endCursor=eyJ1cGRhdGVkQXQiOi...
  [12 new orders inserted at top of blotter]
Page 2 (after=endCursor): returned 25 rows (fetched 26 -> hasNextPage=true)
Overlap with Page 1: 0 duplicates, 0 skipped rows.
Query plan: Index Scan Backward using idx_orders_updated_id (cost=0.42..18.90)`}},

{title:`Harden the schema with @deprecated evolution, depth and cost limits`,
 what:`Add non-breaking field evolution using @deprecated alongside pre-execution GraphQL validation rules that reject deep recursive queries and high-complexity list multipliers before any resolver runs.`,
 files:[{name:`security-rules.ts`,lang:`java`,code:`import depthLimit from "graphql-depth-limit";
import { createComplexityLimitRule } from "graphql-validation-complexity";

export const validationRules = [
  depthLimit(5),
  createComplexityLimitRule(1000, {
    scalarCost: 1,
    objectCost: 2,
    listFactor: 10,
    onCost: (cost: number) => {
      if (cost > 500) console.warn("High query cost:", cost);
    }
  })
];`},
  {name:`schema-diff-check.sh`,lang:`sh`,code:`# Deprecate old field in SDL while keeping both fields live:
#   px: Float @deprecated(reason: "Use limitPrice; removal 2027-06-30")
#   limitPrice: Float!
# Enforce non-breaking evolution in CI against the deployed schema:
npx graphql-inspector diff schema.prod.graphql schema.graphql
# Also export deprecated-field hit counts from resolver telemetry before removal` }],
 hood:`Validation rules inspect the parsed GraphQL AST against the schema before execution begins, costing microseconds instead of crashing Postgres. Combining depthLimit(5) with a complexity budget of 1,000 stops both cyclic nesting (desk -> orders -> desk) and wide cartesian fan-out (first: 100 nested inside first: 100), while graphql-inspector diff blocks accidental breaking renames in CI.`,
 run:{cmd:`$ npm run test:guards
Test 1 (normal blotter query, depth=3, cost=240):
  -> ALLOWED (200 OK)
Test 2 (recursive desk->orders->desk x7, depth=7):
  -> REJECTED at validation: "Query exceeds maximum operation depth of 5" (0 SQL queries run)
Test 3 (nested first:100 x first:100, cost=12400):
  -> REJECTED at validation: "Query exceeds maximum complexity of 1000" (0 SQL queries run)
Schema diff (add limitPrice, @deprecated px): 0 breaking changes, 1 non-breaking change.`}},

{title:`Generate end-to-end TypeScript types with GraphQL Code Generator`,
 what:`Configure GraphQL Code Generator using the client preset so every .graphql operation and fragment produces a TypedDocumentNode. Apollo hooks and AG Grid column definitions then inherit exact server types automatically.`,
 files:[{name:`codegen.ts`,lang:`java`,code:`import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  schema: "./schema.graphql",
  documents: ["src/**/*.tsx", "src/**/*.ts"],
  generates: {
    "./src/gql/": {
      preset: "client",
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        nonOptionalTypename: true
      }
    }
  }
};

export default config;`},
  {name:`order-fragment.ts`,lang:`java`,code:`import { graphql, type FragmentType, useFragment } from "./gql";

export const OrderRowFragment = graphql(\`
  fragment OrderRowFields on Order {
    id
    symbol
    qty
    limitPrice
    status
    desk { id code }
    updatedAt
  }
\`);

export type OrderRowData = ReturnType<typeof useFragment<typeof OrderRowFragment>>;` }],
 hood:`Running codegen parses schema.graphql and scans every graphql(...) tagged template in src/. Because nonOptionalTypename is enabled, generated types always include exact __typename literals, which makes optimisticResponse objects and union switch statements type-check strictly. If limitPrice is renamed or made nullable in schema.graphql, tsc fails immediately in CI.`,
 run:{cmd:`$ npx graphql-codegen --config codegen.ts && npx tsc --noEmit
✔ Parse Configuration
✔ Generate outputs
  ✔ ./src/gql/graphql.ts (TypedDocumentNode + 14 generated types)
  ✔ ./src/gql/gql.ts
  ✔ ./src/gql/fragment-masking.ts
TypeScript check: 0 errors.`}},

{title:`Configure Apollo InMemoryCache with keyFields and fetch policies`,
 what:`Create the ApolloClient instance with explicit typePolicies for composite keys, embedded value objects, and Relay cursor merging, plus a split HTTP/WebSocket link for queries and subscriptions.`,
 files:[{name:`apollo-client.ts`,lang:`java`,code:`import { ApolloClient, InMemoryCache, HttpLink, split } from "@apollo/client";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { getMainDefinition, relayStylePagination } from "@apollo/client/utilities";
import { createClient } from "graphql-ws";

const httpLink = new HttpLink({ uri: "/graphql", credentials: "include" });
const wsLink = new GraphQLWsLink(createClient({ url: "wss://desk.example.com/graphql" }));

const splitLink = split(
  ({ query }) => {
    const def = getMainDefinition(query);
    return def.kind === "OperationDefinition" && def.operation === "subscription";
  },
  wsLink,
  httpLink
);

export const apolloClient = new ApolloClient({
  link: splitLink,
  cache: new InMemoryCache({
    typePolicies: {
      PositionSummary: { keyFields: ["accountId", "symbol"] },
      Quote: { keyFields: false },
      Query: {
        fields: {
          orders: relayStylePagination(["status"])
        }
      }
    }
  }),
  defaultOptions: {
    watchQuery: { fetchPolicy: "cache-and-network", nextFetchPolicy: "cache-first" }
  }
});`}],
 hood:`splitLink routes GraphQL subscriptions over a single multiplexed WebSocket while keeping queries and mutations on HTTP. InMemoryCache keys Order and Desk by id, PositionSummary by accountId+symbol, and embeds Quote inline because quotes have no standalone ID. relayStylePagination(["status"]) keeps separate cached edge lists per status filter and merges fetchMore pages cleanly.`,
 run:{cmd:`$ npm run demo:apollo-cache
Initial query (status=["OPEN"], first=25) -> normalized 25 Order:* + 4 Desk:* entries
fetchMore (after=endCursor, first=25)      -> merged 50 edges under Query.orders({"status":["OPEN"]})
Duplicate PositionSummary("acc-7","AAPL")  -> stored at PositionSummary:{"accountId":"acc-7","symbol":"AAPL"} (0 collisions)
Subsequent tab revisit                     -> 0 network calls (served from cache-first)`}},

{title:`Wire optimistic UI mutations and targeted cache updates/eviction`,
 what:`Implement a cancelOrder mutation with an optimisticResponse that flips the row status instantly and rolls back cleanly on a union error, plus a deleteDraft mutation that evicts the deleted entity and garbage-collects orphans.`,
 files:[{name:`use-order-mutations.ts`,lang:`java`,code:`import { useMutation } from "@apollo/client";
import { CancelOrderDoc, DeleteDraftDoc } from "./gql/graphql";

export function useCancelOrder() {
  return useMutation(CancelOrderDoc, {
    optimisticResponse: ({ input }) => ({
      cancelOrder: {
        __typename: "CancelOrderSuccess",
        order: {
          __typename: "Order",
          id: input.orderId,
          status: "CANCELLED",
          updatedAt: new Date().toISOString()
        }
      }
    })
  });
}

export function useDeleteDraft() {
  return useMutation(DeleteDraftDoc, {
    update(cache, { data }) {
      const deletedId = data?.deleteDraftOrder?.id;
      if (!deletedId) return;
      const cacheId = cache.identify({ __typename: "Order", id: deletedId });
      cache.evict({ id: cacheId });
      cache.gc();
    }
  });
}`}],
 hood:`When useCancelOrder fires, Apollo writes Order:ord-42 with status CANCELLED into an optimistic layer immediately so every subscribed widget reflects the change in 0 ms. If the server responds with OrderAlreadyFilledError (or a network error), Apollo drops the optimistic layer and restores the confirmed status automatically. For deletes, cache.evict removes the normalized entity and cache.gc() frees any dangling references.`,
 run:{cmd:`$ npm run demo:optimistic
t=0ms    cancelOrder("ord-42") triggered -> optimistic layer sets Order:ord-42.status = "CANCELLED"
t=110ms  server returns OrderAlreadyFilledError (filledAt: "2026-12-22T14:30:02Z")
t=111ms  Apollo drops optimistic layer -> Order:ord-42.status rolled back to "FILLED"
t=200ms  deleteDraft("ord-99") succeeded -> cache.evict("Order:ord-99") + cache.gc() reclaimed 1 entity`}},

{title:`Build the typed AG Grid blotter with colDefs, getters, formatters and getRowId`,
 what:`Configure <AgGridReact> with memoized TypeScript ColDef definitions, a numeric valueGetter for notional value, a currency valueFormatter that preserves numeric sorting, a custom StatusBadge cellRenderer, and a stable getRowId callback.`,
 files:[{name:`OrderBlotterGrid.tsx`,lang:`java`,code:`import { useMemo } from "react";
import { AgGridReact } from "ag-grid-react";
import type { ColDef, CustomCellRendererProps, GetRowIdParams } from "ag-grid-community";
import type { OrderRowData } from "./order-fragment";

function StatusBadge({ value }: CustomCellRendererProps<OrderRowData, string>) {
  return <span className={"badge badge-" + (value ?? "").toLowerCase()}>{value}</span>;
}

export function OrderBlotterGrid({ rows }: { rows: OrderRowData[] }) {
  const columnDefs = useMemo<ColDef<OrderRowData>[]>(() => [
    { field: "symbol", pinned: "left", width: 110 },
    { field: "qty", type: "numericColumn", width: 100 },
    { field: "limitPrice", headerName: "Limit", valueFormatter: (p) => p.value != null ? "$" + p.value.toFixed(2) : "" },
    {
      colId: "notional",
      headerName: "Notional",
      valueGetter: (p) => (p.data ? p.data.qty * p.data.limitPrice : 0),
      valueFormatter: (p) => "$" + Number(p.value ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 }),
      enableCellChangeFlash: true
    },
    { field: "status", cellRenderer: StatusBadge, width: 130 }
  ], []);

  const defaultColDef = useMemo<ColDef>(() => ({ sortable: true, resizable: true, filter: true }), []);
  const getRowId = useMemo(() => (p: GetRowIdParams<OrderRowData>) => p.data.id, []);

  return <AgGridReact rowData={rows} columnDefs={columnDefs} defaultColDef={defaultColDef} getRowId={getRowId} />;
}`}],
 hood:`Because notional's valueGetter returns a pure JavaScript number and valueFormatter formats the currency string only at display time, clicking the Notional column header sorts 100,000 above 95,000 rather than comparing "$100,000" against "$95,000" lexicographically. Memoizing columnDefs, defaultColDef and getRowId prevents React re-renders from wiping column widths, sort icons or row selections.`,
 run:{cmd:`$ npm run test:grid-columns
Render 1: 5 columns mounted, notional(qty=400, limitPrice=142.5) -> value=57000, display="$57,000"
Sort Notional DESC: [$284,000, $98,500, $57,000] (numeric order verified)
Parent re-render with unchanged memoized colDefs: 0 column resets, selected row "ord-42" preserved.`}},

{title:`Scale to 400k rows with AG Grid SSRM backed by GraphQL sorting and filtering`,
 what:`Switch the historical archive grid to rowModelType="serverSide" and wire an IServerSideDatasource that translates AG Grid's startRow, endRow, sortModel and filterModel into GraphQL query variables and returns block data plus rowCount.`,
 files:[{name:`ssrm-datasource.ts`,lang:`java`,code:`import type { ApolloClient } from "@apollo/client";
import type { IServerSideDatasource } from "ag-grid-enterprise";
import { OrdersBlockDoc } from "./gql/graphql";

export function createOrdersDatasource(apollo: ApolloClient<unknown>): IServerSideDatasource {
  return {
    async getRows(params) {
      const { startRow = 0, endRow = 100, sortModel, filterModel } = params.request;
      try {
        const { data } = await apollo.query({
          query: OrdersBlockDoc,
          variables: {
            offset: startRow,
            limit: endRow - startRow,
            sort: sortModel.map((s) => ({ field: s.colId, dir: s.sort.toUpperCase() })),
            filters: filterModel
          },
          fetchPolicy: "network-only"
        });
        params.success({
          rowData: data.ordersBlock.rows,
          rowCount: data.ordersBlock.totalCount
        });
      } catch {
        params.fail();
      }
    }
  };
}`}],
 hood:`With cacheBlockSize: 100 and maxBlocksInCache: 10, AG Grid holds at most 1,000 rows in browser memory even when Postgres holds 400,000 historical orders. Whenever a user clicks a column sort or applies a status filter, AG Grid purges stale blocks and triggers getRows(0..100) with the updated sortModel and filterModel; calling params.fail() on network errors lets the grid show a recoverable state instead of hanging forever.`,
 run:{cmd:`$ npm run demo:ssrm -- --total-rows=400000 --block-size=100
Mount (rows 0..99, sort=updatedAt DESC):       fetched 100 rows in 22ms | browser heap: 14 MB
Scroll to row 25,000 (rows 25000..25099):      fetched 100 rows in 28ms | blocks cached: 2 / 10
Apply filter status=["OPEN"] + sort notional:  purged old blocks -> fetched 100 / 1,842 matching rows in 19ms`}},

{title:`Stream live GraphQL subscriptions into applyTransactionAsync without stalls`,
 what:`Connect a GraphQL WebSocket subscription delivering 150 price and fill updates per second straight into gridRef.current.api.applyTransactionAsync with a 50 ms batch window, keeping React out of the hot path.`,
 files:[{name:`use-live-blotter-ticks.ts`,lang:`java`,code:`import { useEffect, useRef } from "react";
import { useSubscription } from "@apollo/client";
import type { AgGridReact } from "ag-grid-react";
import { OrderUpdatedSubDoc } from "./gql/graphql";
import type { OrderRowData } from "./order-fragment";

export function useLiveBlotterTicks(
  gridRef: React.RefObject<AgGridReact<OrderRowData> | null>,
  deskId: string
) {
  const ticksSeen = useRef(0);

  useSubscription(OrderUpdatedSubDoc, {
    variables: { deskId },
    onData: ({ data }) => {
      const updated = data.data?.orderUpdated;
      const api = gridRef.current?.api;
      if (!updated || !api) return;
      ticksSeen.current += 1;
      const existing = api.getRowNode(updated.id);
      api.applyTransactionAsync(existing ? { update: [updated] } : { add: [updated], addIndex: 0 });
    }
  });

  useEffect(() => {
    return () => { gridRef.current?.api?.flushAsyncTransactions(); };
  }, [gridRef]);
}`}],
 hood:`Because onData pushes incoming ticks straight into AG Grid's async transaction queue without calling React setState, React renders zero times during market-open bursts. AG Grid locates each row in O(1) via getRowNode(id) (powered by getRowId), coalesces 150 ticks/sec into ~20 batched DOM flushes per second (asyncTransactionWaitMillis: 50), and flashes only the cells whose values actually changed.`,
 run:{cmd:`$ npm run bench:live-ticks -- --rate=150/s --duration=5s
[React setRowData approach]   750 ticks -> 750 React renders | avg frame: 94ms (10 fps) | scroll: STALLED
[applyTransactionAsync 50ms]  750 ticks -> 0 React renders   | 100 batched flushes | avg frame: 4.2ms (60 fps)
Changed cells flashed cleanly; row selection on "ord-42" stayed intact throughout burst.`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'graphql-q-01',short:`Null bubbling`,q:`In Order, liveRiskScore is marked Float! (non-null) inside a [Order!]! list. If the risk service throws on row 17 of 50, what does GraphQL return?`,
 opts:[
  "Null bubbles up through Order and nulls out the entire orders field",
  "Only row 17 is silently dropped and the other 49 orders return normally",
  "GraphQL retries row 17 automatically three times before returning a 503 status",
  "Row 17 returns 0.0 as a default float while adding a warning in HTTP response headers"
 ],ans:0,
 exp:`GraphQL's null-bubbling rule propagates an error on a non-null field up to the nearest nullable parent. When both the field and the list elements are non-null, one failing cell can wipe the entire list.`},

{id:'graphql-q-02',short:`Input vs Output`,q:`Why does GraphQL require separate input types instead of letting mutations accept regular object types as arguments?`,
 opts:[
  "Because regular object types cannot be validated by JSON parsers in JavaScript runtimes",
  "Because object types can have field arguments, interfaces and cycles that inputs forbid",
  "Because GraphQL servers serialize input types as XML while output types always use JSON",
  "Because input types are cached globally in Apollo while regular object types are never cached"
 ],ans:1,
 exp:`Output object types can declare field arguments, implement interfaces or unions, and form cyclic graphs; input types are restricted to pure, acyclic value trees suitable for arguments.`},

{id:'graphql-q-03',short:`Mutation execution`,q:`A single GraphQL Mutation document contains two top-level mutation fields: debitAccount and creditAccount. In what order do their root resolvers execute?`,
 opts:[
  "In parallel across worker threads, identical to top-level Query fields in the specification",
  "In reverse alphabetical order so the GraphQL engine can lock rows deterministically",
  "Strictly serially, one after the other in the order listed in the document",
  "Only the first mutation runs; GraphQL rejects documents containing two root mutation fields"
 ],ans:2,
 exp:`Per the GraphQL spec, top-level Mutation fields execute serially to avoid race conditions, whereas top-level Query fields may execute in parallel.`},

{id:'graphql-q-04',short:`DataLoader scope`,q:`Where should DataLoader instances be created in a multi-tenant GraphQL server?`,
 opts:[
  "Once at module import time so every user benefits from a shared global in-memory cache",
  "Inside each individual field resolver so every row gets its own fresh batching queue",
  "Inside the Postgres connection pool startup hook so loaders persist across server restarts",
  "Once per incoming GraphQL request inside the context factory function"
 ],ans:3,
 exp:`Creating DataLoaders per request in context batches all calls within that request's tick while preventing stale reads and cross-user authorization leaks.`},

{id:'graphql-q-05',short:`DataLoader contract`,q:`Your DataLoader batch function receives keys ["d-2", "d-1", "d-99"] where "d-99" does not exist in Postgres. What must the batch function return?`,
 opts:[
  "An array of length 3 in the exact input order, with null or Error at index 2",
  "An array of length 2 containing only the rows Postgres returned, sorted by primary key",
  "A JavaScript Map keyed by desk ID so DataLoader can look up each key on its own",
  "An empty array whenever any requested key is missing so the parent query rolls back"
 ],ans:0,
 exp:`DataLoader strictly requires the returned array to match keys.length and align each result index with the corresponding input key, using null (or an Error instance) for missing keys.`},

{id:'graphql-q-06',short:`Relay hasNextPage`,q:`How does a Relay Connection resolver compute pageInfo.hasNextPage efficiently without running a separate COUNT(*) query?`,
 opts:[
  "By caching the table row count in a browser cookie and subtracting the current page index",
  "By requesting first + 1 rows from the database and slicing off the extra row",
  "By issuing a second query with OFFSET equal to first to check if any rows remain",
  "By always returning hasNextPage: true until the client receives an empty edges array"
 ],ans:1,
 exp:`Fetching limit + 1 rows in one indexed keyset query reveals whether another page exists immediately; if limit + 1 rows return, set hasNextPage: true and trim the extra row.`},

{id:'graphql-q-07',short:`Cursor tie-breaker`,q:`Orders are sorted by updated_at DESC, and several orders share the same millisecond timestamp. What makes a Relay cursor deterministic?`,
 opts:[
  "Adding a random UUID salt to each encoded cursor string before returning it to the client",
  "Rounding every timestamp down to the nearest whole second before encoding the cursor",
  "Encoding a composite key of (updated_at, id) and comparing both columns in SQL",
  "Switching back to OFFSET pagination whenever two adjacent rows have identical timestamps"
 ],ans:2,
 exp:`Including a unique tie-breaker column like id in both the cursor tuple and the SQL ORDER BY / WHERE comparison guarantees no rows are skipped or duplicated on timestamp ties.`},

{id:'graphql-q-08',short:`Schema evolution`,q:`You need to rename Order.px to Order.limitPrice without breaking existing mobile clients. What is the idiomatic GraphQL approach?`,
 opts:[
  "Deploy a brand-new /graphql/v2 endpoint and migrate all queries to the new URL at once",
  "Rename px to limitPrice in place and ask mobile users to force-update before the deploy",
  "Return both field names inside a single stringified JSON scalar named pricePayload",
  "Add limitPrice, mark px @deprecated, track field usage, then remove px"
 ],ans:3,
 exp:`GraphQL favors versionless additive evolution: add the replacement field, annotate the old one with @deprecated, track telemetry, and retire it once clients stop querying it.`},

{id:'graphql-q-09',short:`Query complexity`,q:`Why is a static depth limit alone insufficient to protect a GraphQL server from expensive queries?`,
 opts:[
  "A shallow query can still combine huge list arguments or aliased duplicates",
  "Depth limits only inspect mutations and never validate top-level Query operations",
  "Depth limits run after SQL execution finishes, so Postgres has already done the work",
  "GraphQL clients can bypass depth limits simply by sending queries over HTTP GET"
 ],ans:0,
 exp:`A depth-3 query asking for orders(first: 1000) { fills(first: 1000) { id } } or 200 aliased copies of a heavy field passes a depth check; query complexity / cost analysis bounds total fan-out.`},

{id:'graphql-q-10',short:`InMemoryCache keys`,q:`Apollo Client fetches a PositionSummary type that has accountId and symbol but no id field. How do you make InMemoryCache normalize it safely?`,
 opts:[
  "Add an unused synthetic id: Math.random() inside the React component after useQuery resolves",
  "Configure typePolicies.PositionSummary.keyFields: ['accountId', 'symbol']",
  "Set fetchPolicy: 'no-cache' on every query that touches PositionSummary across the app",
  "Rename accountId to __typename in the GraphQL resolver so Apollo hashes it automatically"
 ],ans:1,
 exp:`Declaring composite keyFields in typePolicies gives Apollo a deterministic normalized cache key like PositionSummary:{"accountId":"a1","symbol":"AAPL"}.`},

{id:'graphql-q-11',short:`Fetch policies`,q:`Which Apollo fetchPolicy renders existing cached data immediately while still sending a background request to refresh stale fields?`,
 opts:[
  "cache-first, because it always fires a background request after returning cached entries",
  "network-only, because it paints cached rows first and then overwrites them from HTTP",
  "cache-and-network, which emits cached data immediately and updates on server response",
  "standby, which refreshes the cache silently whenever the user switches browser tabs"
 ],ans:2,
 exp:`cache-and-network gives instant UI feedback from InMemoryCache while guaranteeing freshness from the server in the same hook lifecycle.`},

{id:'graphql-q-12',short:`Optimistic rollback`,q:`A mutation uses optimisticResponse to mark an order CANCELLED, and the server rejects the mutation with a GraphQL error. What happens to the cache?`,
 opts:[
  "The optimistic CANCELLED status stays in InMemoryCache until the user reloads the tab",
  "Apollo automatically clears the entire InMemoryCache and refetches every mounted query",
  "Apollo retries the mutation silently with exponential backoff until the server accepts it",
  "Apollo discards the optimistic layer and restores the last confirmed cached state"
 ],ans:3,
 exp:`Optimistic writes live in a temporary layer above the root cache; when the mutation errors or resolves, Apollo removes that layer cleanly.`},

{id:'graphql-q-13',short:`Create cache update`,q:`A createOrder mutation succeeds and returns the new Order, yet the cached orders list on screen does not include it. Why?`,
 opts:[
  "Apollo cannot infer which cached lists or filters should add the new item",
  "InMemoryCache ignores all mutation responses unless the server returns HTTP 201 Created",
  "Mutations never write to InMemoryCache unless optimisticResponse is also configured",
  "Normalized caches only store entities fetched by Query operations, never by Mutations"
 ],ans:0,
 exp:`Apollo updates existing normalized entities automatically, but creating or deleting items requires an explicit update callback (cache.modify or cache.evict + gc) or refetchQueries to adjust cached list references.`},

{id:'graphql-q-14',short:`Codegen preset`,q:`What is the primary benefit of using GraphQL Code Generator's client preset (TypedDocumentNode) with Apollo Client and AG Grid?`,
 opts:[
  "It replaces Postgres SQL queries with auto-generated browser IndexedDB tables at runtime",
  "It infers exact variables, narrowed responses and row types at compile time",
  "It automatically adds DataLoader batching to every backend resolver in schema.graphql",
  "It compresses GraphQL JSON payloads into binary protobuf frames over HTTP/1.1"
 ],ans:1,
 exp:`TypedDocumentNode carries both result and variable types derived directly from the schema and each operation's selection set, catching schema drift at build time.`},

{id:'graphql-q-15',short:`Getter vs Formatter`,q:`You put "$" + p.data.limitPrice.toFixed(2) inside an AG Grid valueGetter instead of a valueFormatter. What breaks?`,
 opts:[
  "AG Grid refuses to render the column because valueGetter may only return plain booleans",
  "Apollo Client fails to normalize the row because the formatter mutates the cache object",
  "Sorting compares formatted strings lexicographically instead of numeric values",
  "Pinned columns cannot display strings returned by valueGetter in React 18+"
 ],ans:2,
 exp:`valueGetter provides the raw data value used for sorting, filtering and aggregations; keep numbers raw in field/valueGetter and convert to display strings in valueFormatter.`},

{id:'graphql-q-16',short:`AG Grid getRowId`,q:`Why is providing getRowId essential on an AG Grid blotter that receives live updates?`,
 opts:[
  "Without getRowId, AG Grid cannot sort columns or display custom cellRenderer components",
  "Without getRowId, Apollo Client refuses to send GraphQL queries over WebSockets",
  "Without getRowId, AG Grid disables virtual scrolling and mounts every row into the DOM",
  "Stable row IDs preserve selection across updates and enable O(1) lookups"
 ],ans:3,
 exp:`Stable row IDs let AG Grid match incoming updates to existing RowNodes in O(1), preserving row selection, focus, expanded state and cell flash animations.`},

{id:'graphql-q-17',short:`Client vs SSRM`,q:`When should you choose AG Grid's Server-Side Row Model (SSRM) over the Client-Side Row Model?`,
 opts:[
  "When datasets are too large for browser RAM and sorting/filtering belong on the server",
  "Whenever a grid has more than five columns or uses a custom React cellRenderer",
  "Only when the backend is a REST API, since GraphQL always requires Client-Side Row Model",
  "For small 50-row watchlists where you want every keystroke to trigger a fresh SQL query"
 ],ans:0,
 exp:`Client-Side Row Model excels for small-to-medium datasets that fit comfortably in browser memory; SSRM shines when hundreds of thousands of rows require lazy block loading and server-indexed sort/filter.`},

{id:'graphql-q-18',short:`SSRM failure handling`,q:`Inside an AG Grid SSRM getRows(params) callback, your GraphQL request throws a network error. What must you call so the grid does not hang in a permanent loading state?`,
 opts:[
  "Call params.success({ rowData: [], rowCount: 0 }) so the grid pretends the database is empty",
  "Call params.fail() so AG Grid marks the block as failed instead of spinning forever",
  "Call window.location.reload() inside getRows to clear the stuck SSRM block cache",
  "Do nothing; AG Grid automatically retries getRows every 100 ms when a promise rejects"
 ],ans:1,
 exp:`Every SSRM getRows invocation must terminate by calling either params.success(...) or params.fail(); leaving the callback unsettled leaves loading skeletons stuck indefinitely.`},

{id:'graphql-q-19',short:`Async transactions`,q:`How does gridApi.applyTransactionAsync avoid UI freezes during a 150-ticks/sec GraphQL subscription burst?`,
 opts:[
  "It drops 90% of incoming WebSocket messages at random before they reach the browser",
  "It moves the entire React virtual DOM into a Web Worker thread for background diffing",
  "It queues deltas outside React and flushes batched patches on a short timer",
  "It pauses all user scrolling and pointer events until the WebSocket connection closes"
 ],ans:2,
 exp:`applyTransactionAsync bypasses React reconciliation and coalesces multiple add/update/remove calls within asyncTransactionWaitMillis (e.g., 50 ms) into one minimal DOM patch.`},

{id:'graphql-q-20',short:`Memoizing colDefs`,q:`Every time a timer badge in the parent React component ticks once per second, AG Grid resets user-resized column widths. What is the usual cause?`,
 opts:[
  "AG Grid's virtualizer resets all column widths automatically every 1,000 milliseconds",
  "Apollo InMemoryCache mutates columnDefs in place whenever a query finishes",
  "Enabling sortable: true on defaultColDef disables manual column resizing in AG Grid",
  "columnDefs is allocated inline on every render instead of using useMemo"
 ],ans:3,
 exp:`Passing a new columnDefs array reference on every React render signals AG Grid that column definitions changed; memoize columnDefs and defaultColDef with useMemo.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'graphql-d-01',title:`A single blotter query triggers 201 SQL queries on Postgres`,
 symptom:`GET blotter (first: 100 orders) -> latency 620 ms
pg_stat_statements:
  1x   SELECT * FROM orders LIMIT 100
  100x SELECT * FROM desks WHERE id = $1
  100x SELECT * FROM accounts WHERE id = $1`,
 file:`resolvers.ts`,lang:`java`,code:`export const resolvers = {
  Order: {
    desk: (o, _, ctx) => {
      const loader = new DataLoader((ids) => batchDesks(ctx.db, ids)); // look here: created inside the field resolver
      return loader.load(o.deskId);
    }
  }
};`,
 opts:[
  "Creating DataLoader inside the resolver makes 100 isolated unbatched queues",
  "DataLoader cannot batch SQL queries on Postgres unless table partitioning is enabled",
  "GraphQL executes Order.desk resolvers serially so batching across rows is impossible",
  "The SQL query uses $1 instead of a named parameter, which disables DataLoader caching"
 ],ans:0,
 exp:`Instantiating DataLoader inside a field resolver creates a fresh loader per row, defeating batching completely. Instantiate loaders once per request in the GraphQL context factory.`},

{id:'graphql-d-02',title:`Trader B sees Trader A's private desk restrictions after login`,
 symptom:`Request 1 (user=alice, desk=LDN): returns Alice's confidential notes
Request 2 (user=bob, desk=LDN):   returns Alice's confidential notes (0 SQL queries!)
Server restart clears the issue temporarily, then it returns`,
 file:`loaders.ts`,lang:`java`,code:`// look here: module-level singleton shared across every HTTP request
export const deskNotesLoader = new DataLoader((ids) => fetchDeskNotes(ids));

export const resolvers = {
  Desk: { notes: (desk) => deskNotesLoader.load(desk.id) }
};`,
 opts:[
  "Postgres connection pooling mixed up two concurrent TLS sockets on the same port",
  "A module-scoped DataLoader caches results indefinitely across requests and users",
  "Apollo Client's InMemoryCache leaked Alice's browser storage into Bob's browser tab",
  "GraphQL subscriptions broadcast Query responses to all connected WebSocket clients"
 ],ans:1,
 exp:`DataLoader's internal Map has no TTL and no user scoping—it is strictly a per-request cache. Always instantiate DataLoaders fresh inside the per-request GraphQL context.`},

{id:'graphql-d-03',title:`One market-data timeout blanks out the entire 100-row blotter`,
 symptom:`GraphQL response:
{ "data": { "orders": null },
  "errors": [{ "message": "Quote service 504", "path": ["orders", 41, "liveQuote"] }] }
All 99 healthy orders vanished from the UI.`,
 file:`schema.graphql`,lang:`java`,code:`type Order {
  id: ID!
  symbol: String!
  liveQuote: Quote!              // look here: non-null on an external RPC call
}
type Query { orders(first: Int!): [Order!]! }`,
 opts:[
  "Apollo Client always sets data.orders to null whenever the errors array is non-empty",
  "GraphQL cannot return partial JSON payloads when any HTTP upstream times out",
  "Non-null bubbling propagated row 41's error up through Order! to orders",
  "AG Grid deletes all rows in the table whenever a single Quote object has a 504 error"
 ],ans:2,
 exp:`Because liveQuote, Order, and the list are all non-null (!), an error on row 41 bubbles all the way up and turns orders into null. Make liveQuote nullable (Quote) to isolate remote faults.`},

{id:'graphql-d-04',title:`Updating one account's AAPL position overwrites another account's AAPL row`,
 symptom:`Query returns:
  PositionSummary { accountId: "acc-1", symbol: "AAPL", qty: 500 }
  PositionSummary { accountId: "acc-2", symbol: "AAPL", qty: 1200 }
Both rows render qty: 1200 in the UI; console warns "Cache data may be lost".`,
 file:`apollo-client.ts`,lang:`java`,code:`export const cache = new InMemoryCache({
  typePolicies: {
    PositionSummary: {
      keyFields: ["symbol"]      // look here: missing accountId in composite key
    }
  }
});`,
 opts:[
  "GraphQL deduplicates identical symbols on the server before sending the JSON response",
  "InMemoryCache cannot store two objects of the same __typename in one query response",
  "AG Grid's valueFormatter overwrites qty whenever two rows share the same symbol string",
  "keyFields omitted accountId, so both rows collided under the same cache key"
 ],ans:3,
 exp:`Keying PositionSummary only by symbol collapsed two distinct accounts into one normalized cache entry. Use keyFields: ["accountId", "symbol"] so each account-symbol pair has its own cache key.`},

{id:'graphql-d-05',title:`Newly created orders never appear in the blotter until a hard refresh`,
 symptom:`Mutation createOrder -> 200 OK { data: { createOrder: { id: "ord-501", symbol: "MSFT" } } }
InMemoryCache contains "Order:ord-501", but Query.orders still shows the old 25 rows.
Reloading the browser shows ord-501 at the top.`,
 file:`use-create-order.ts`,lang:`java`,code:`export function useCreateOrder() {
  // look here: writes Order:ord-501 to cache, but never updates the cached orders list
  return useMutation(CreateOrderDoc);
}`,
 opts:[
  "Apollo normalizes the new Order but does not know which cached lists should add its ref",
  "The mutation forgot to set fetchPolicy: 'network-only', so the HTTP call never left the browser",
  "InMemoryCache drops any entity whose ID contains a hyphen instead of an integer",
  "GraphQL mutations cannot write into InMemoryCache unless a Subscription is also active"
 ],ans:0,
 exp:`Creating an entity writes Order:ord-501 into the cache, but Apollo cannot guess where it belongs in filtered or sorted list queries. Add an update(cache, ...) callback using cache.modify (or refetchQueries).`},

{id:'graphql-d-06',title:`One analytics query OOM-kills the GraphQL Node.js server`,
 symptom:`FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory
Last incoming query (420 bytes):
query { desks { orders { desk { orders { desk { orders { id } } } } } } }`,
 file:`server.ts`,lang:`java`,code:`const server = new ApolloServer({
  typeDefs,
  resolvers
  // look here: no depthLimit or query complexity validation rules
});`,
 opts:[
  "The 420-byte HTTP body exceeded Node's default JSON payload size limit during parsing",
  "No depth or complexity limit blocked a cyclic query from exponentially fanning out resolvers",
  "DataLoader caused an infinite loop because Desk and Order reference each other in SDL",
  "GraphQL introspection was left enabled, which forces Node to clone the schema on every request"
 ],ans:1,
 exp:`Cyclic relations in a GraphQL schema allow tiny query strings to trigger exponential execution trees. Enforce static depthLimit and query complexity validation rules before execution.`},

{id:'graphql-d-07',title:`Row selection vanishes and scroll jumps whenever a live order updates`,
 symptom:`User selects row "ord-42" to inspect details.
300 ms later a fill arrives -> checkbox deselects, cell focus is lost, and flash animation never plays.`,
 file:`Blotter.tsx`,lang:`java`,code:`export function Blotter({ rows }: { rows: OrderRow[] }) {
  return (
    <AgGridReact
      rowData={rows}             // look here: no getRowId configured
      columnDefs={colDefs}
      rowSelection="single"
    />
  );
}`,
 opts:[
  "rowSelection='single' automatically clears selection whenever any cell value changes",
  "Apollo Client mutates the row object reference, which forces AG Grid to unmount the DOM",
  "Without getRowId, AG Grid assigns synthetic row IDs and recreates RowNodes on updates",
  "AG Grid disables row selection whenever rows are passed through a React prop named rowData"
 ],ans:2,
 exp:`Without getRowId={(p) => p.data.id}, AG Grid cannot correlate incoming row objects with existing RowNodes, so it destroys and recreates them—wiping selection, focus and flash animations.`},

{id:'graphql-d-08',title:`The browser freezes to 6 fps whenever market open ticks start streaming`,
 symptom:`WebSocket receives 160 orderUpdated events/sec.
Chrome Performance trace: 92% scripting time inside React reconcileChildren & AgGridReact diffing.
Scrolling and button clicks lag by 1.5 seconds.`,
 file:`LiveBlotter.tsx`,lang:`java`,code:`const [rows, setRows] = useState<OrderRow[]>([]);
useSubscription(ORDER_TICKS, {
  onData: ({ data }) => {
    const tick = data.data?.orderUpdated;
    // look here: clones array and triggers full React state render 160 times/sec
    if (tick) setRows((prev) => prev.map((r) => (r.id === tick.id ? tick : r)));
  }
});`,
 opts:[
  "WebSocket JSON parsing on 160 small messages per second always saturates a browser CPU",
  "GraphQL Subscriptions must be throttled with setInterval before Apollo can decode them",
  "Array.prototype.map is too slow for 500 elements and should be replaced with a for loop",
  "Updating React rowData 160 times/sec thrashes rendering; use async transactions"
 ],ans:3,
 exp:`Calling setRows 160 times/sec forces React and AG Grid to re-diff the whole table on every tick. Push subscription deltas directly into gridRef.current.api.applyTransactionAsync with getRowId.`},

{id:'graphql-d-09',title:`AG Grid SSRM repeats rows 0..99 forever when the user scrolls down`,
 symptom:`User scrolls to row 250; network tab shows:
  BlotterBlock(offset: 0, limit: 100)
  BlotterBlock(offset: 0, limit: 100)
Rows 100..299 display exact copies of rows 0..99.`,
 file:`ssrm-datasource.ts`,lang:`java`,code:`const datasource: IServerSideDatasource = {
  async getRows(params) {
    const { data } = await apollo.query({
      query: OrdersBlockDoc,
      variables: { offset: 0, limit: 100 }    // look here: ignores params.request.startRow / endRow
    });
    params.success({ rowData: data.ordersBlock.rows, rowCount: data.ordersBlock.totalCount });
  }
};`,
 opts:[
  "The datasource hardcodes offset: 0 instead of forwarding params.request.startRow and endRow",
  "AG Grid SSRM cannot scroll past row 100 unless pagination={true} is also enabled",
  "Apollo Client's cache-first policy always returns the first 100 rows for every GraphQL query",
  "Postgres OFFSET requires 1-based indices, so passing 0 causes every block to alias page 1"
 ],ans:0,
 exp:`SSRM passes the requested viewport window in params.request.startRow and endRow (along with sortModel and filterModel). Forwarding startRow and endRow - startRow fetches the correct slice.`},

{id:'graphql-d-10',title:`Resized column widths snap back to defaults every second`,
 symptom:`User widens the Symbol column to 240 px.
1 second later (when the header clock re-renders the page), Symbol snaps back to 110 px.`,
 file:`DeskPage.tsx`,lang:`java`,code:`export function DeskPage({ rows }: { rows: OrderRow[] }) {
  const now = useClockTick(); // re-renders DeskPage every 1s
  // look here: brand-new columnDefs array allocated on every render
  const columnDefs: ColDef<OrderRow>[] = [
    { field: "symbol", width: 110 },
    { field: "qty", width: 100 }
  ];
  return <AgGridReact rowData={rows} columnDefs={columnDefs} getRowId={(p) => p.data.id} />;
}`,
 opts:[
  "AG Grid forbids manual column resizing unless maintainColumnOrder={true} is passed",
  "Recreating columnDefs inline on every render makes AG Grid reapply initial column widths",
  "Using getRowId forces AG Grid to recalculate and reset column widths on every clock tick",
  "Specifying width: 110 locks a column permanently unless maxWidth is also explicitly set"
 ],ans:1,
 exp:`Because columnDefs is a fresh array reference on every 1-second render, AG Grid treats it as a new column specification and reapplies width: 110. Wrap columnDefs and defaultColDef in useMemo.`}
];
