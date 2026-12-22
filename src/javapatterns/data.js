/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'builder',short:'Builder pattern',title:`Builder (fluent and stepped) versus telescoping constructors`,
 body:[
  `When a domain object has several optional parameters—or multiple fields of the same type such as [[String]] or [[boolean]]—overloaded telescoping constructors become unreadable and dangerously easy to transpose at call sites. JavaBean setters name each parameter, but they leave the object mutable and allow partially constructed instances to escape before required invariants are checked.`,
  `An immutable [[record]] paired with a fluent [[Builder]] solves both problems: every parameter is named, optional defaults live in one place, and [[build()]] validates invariants and copies mutable inputs with [[List.copyOf()]]. When required fields must be enforced at compile time rather than runtime, a stepped (staged) Builder exposes one small interface per mandatory step so [[build()]] is only reachable once every required field has been set.`],
 analogy:`Like an airport boarding kiosk that asks for your booking code and passport in order before offering seat upgrades and meal choices, then prints an unalterable boarding pass.`,
 codes:[
  {file:'Instead of: telescoping constructor with adjacent Strings and booleans',lang:'java',code:`// Easy to swap currency/customerId or giftWrap/express silently
var req = new CheckoutRequest(
    "USD", "cust-42", items, null, true, false, 30, "NET30");`},
  {file:'Try: immutable record with a stepped Builder and defensive copy',lang:'java',code:`var req = CheckoutRequest.builder()
    .customerId("cust-42")           // Step 1: required
    .currency(Currency.USD)          // Step 2: required
    .items(lines)                    // Step 3: copied via List.copyOf
    .express(true)                   // Optional fluent step
    .build();`}],
 say:`I pair immutable records with a fluent or stepped Builder whenever a type has more than three parameters or optional fields, defensively copying collections inside build() so callers cannot mutate built state.`},

{id:'factory',short:'Factory patterns',title:`Factory Method and Abstract Factory`,
 body:[
  `Calling [[new]] directly couples the caller to a concrete class, its constructor signature, and its wiring. A [[Factory Method]] moves object creation behind a method—either a static factory like [[List.of()]] and [[PaymentGateway.forRegion()]] or an overridable creation hook—so callers depend on an interface, can receive cached or subtype instances, and get descriptive names instead of cryptic constructors.`,
  `An [[Abstract Factory]] steps up one level when a system must create a matched family of collaborating products that belong together—such as a region's [[PaymentProcessor]] and [[ReceiptFormatter]] (SEPA + EU VAT invoice versus ACH + US sales-tax receipt). Swapping the single factory swaps the entire family atomically and prevents mixing incompatible implementations across boundaries.`],
 analogy:`A Factory Method is a power socket that hands you an adapter; an Abstract Factory is a travel kit where the plug, voltage converter, and fuse are guaranteed to match one country.`,
 codes:[
  {file:'Instead of: scattered if-else construction mixing incompatible parts',lang:'java',code:`PaymentProcessor proc = region == EU ? new SepaProcessor() : new AchProcessor();
// Bug waiting to happen: another class checks region differently
ReceiptFormatter fmt = useVat ? new VatReceiptFormatter() : new SalesTaxFormatter();`},
  {file:'Try: Abstract Factory producing one consistent family of objects',lang:'java',code:`interface PaymentSuiteFactory {
    PaymentProcessor processor();
    ReceiptFormatter receiptFormatter();
    static PaymentSuiteFactory forRegion(Region r) {
        return switch (r) { case EU -> new EuSuite(); case US -> new UsSuite(); };
    }
}`}],
 say:`I use static factory methods for clear naming and subtype hiding, and Abstract Factory when multiple collaborating objects must vary together as a consistent family.`},

{id:'strategy',short:'Strategy lambdas',title:`Strategy with lambdas, method references, and enums`,
 body:[
  `The classic GoF Strategy pattern defines an interface and one concrete class per algorithm so a context can swap behaviour at runtime without conditionals. In pre-Java 8 codebases that often produced a directory of ten tiny single-method classes for trivial rules like discount formulas or sorting comparators.`,
  `In modern Java 17/21, any single-abstract-method Strategy is a [[@FunctionalInterface]] (or standard [[Function]], [[UnaryOperator]], [[Predicate]], [[Comparator]]). Stateless strategies become lambdas or method references that compose with [[andThen()]]; a fixed, named catalogue of strategies fits cleanly into an [[enum]] implementing the interface. Keep dedicated classes only when a strategy holds injected dependencies or non-trivial internal configuration.`],
 analogy:`Like swapping drill bits on the same power drill—you do not manufacture a new drill housing for every bit size.`,
 codes:[
  {file:'Instead of: one boilerplate class file per two-line rule',lang:'java',code:`public final class TenPercentDiscountStrategy implements DiscountStrategy {
    @Override public BigDecimal apply(BigDecimal total) {
        return total.multiply(new BigDecimal("0.90"));
    }
}`},
  {file:'Try: @FunctionalInterface paired with an enum and composable lambdas',lang:'java',code:`@FunctionalInterface
interface DiscountStrategy {
    BigDecimal apply(BigDecimal total);
    default DiscountStrategy then(DiscountStrategy next) {
        return amt -> next.apply(this.apply(amt));
    }
}
enum StandardDiscount implements DiscountStrategy {
    NONE(a -> a),
    PERCENT_10(a -> a.multiply(new BigDecimal("0.90")));
    private final UnaryOperator<BigDecimal> fn;
    StandardDiscount(UnaryOperator<BigDecimal> fn) { this.fn = fn; }
    @Override public BigDecimal apply(BigDecimal a) { return fn.apply(a); }
}`}],
 say:`In modern Java, stateless Strategy is a functional interface backed by lambdas, method references, or an enum—I only create concrete strategy classes when a strategy needs injected collaborators.`},

{id:'template',short:'Template vs compose',title:`Template Method versus composition and functional hooks`,
 body:[
  `Template Method fixes the skeleton of an algorithm in a [[final]] superclass method and lets subclasses override protected hook steps. While familiar from legacy frameworks like [[HttpServlet]] and [[AbstractList]], inheritance locks each variant to a single superclass, exposes internal lifecycle coupling, and creates the fragile base-class trap where changing the base sequence or calling an overridable method from a constructor breaks subclasses with [[NullPointerException]].`,
  `In idiomatic Java 17/21, prefer composition: hold the invariant workflow in a final runner class and inject the variable steps as interfaces or functional hooks ([[Consumer]], [[Function]], [[Supplier]]). Callers and unit tests pass lambdas directly, swap steps independently without subclass hierarchies, and never risk uninitialised subclass fields during construction.`],
 analogy:`Template Method is a printed form you have to photocopy and rewrite parts of; composition is a workflow engine where you plug in callbacks for each stage.`,
 codes:[
  {file:'Instead of: abstract base class with inheritance hooks',lang:'java',code:`abstract class SettlementTemplate {
    public final void settle(Order o) {
        validate(o); capture(o); notifyCustomer(o);
    }
    protected abstract void validate(Order o);
    protected abstract void capture(Order o);
    protected void notifyCustomer(Order o) {} // fragile override surface
}`},
  {file:'Try: final workflow runner accepting functional hooks by composition',lang:'java',code:`final class SettlementRunner {
    private final Consumer<Order> validator;
    private final Function<Order, Receipt> capturer;
    private final Consumer<Receipt> notifier;
    SettlementRunner(Consumer<Order> v, Function<Order, Receipt> c, Consumer<Receipt> n) {
        this.validator = v; this.capturer = c; this.notifier = n;
    }
    Receipt settle(Order o) {
        validator.accept(o);
        Receipt r = capturer.apply(o);
        notifier.accept(r);
        return r;
    }
}`}],
 say:`I default to composition with functional hooks over Template Method because it avoids fragile base classes, single-inheritance lock-in, and constructor-override bugs while keeping tests trivial.`},

{id:'decorator',short:'Decorator stacks',title:`Decorator: Java I/O streams and composable middleware`,
 body:[
  `Decorator wraps an object behind the same interface so you can stack orthogonal behaviours—buffering, compression, retries, metrics, logging, caching—at runtime instead of creating a combinatorial explosion of subclasses ([[RetryingCachedLoggingGateway]]). The JDK's [[java.io]] package is the canonical example: [[new BufferedInputStream(new GZIPInputStream(new FileInputStream(path)))]] layers decompression and buffering transparently over raw file reads.`,
  `Because every decorator delegates to the next link, nesting order is semantic, not cosmetic. Putting [[RetryDecorator]] outside [[LoggingDecorator]] logs every retry attempt individually; reversing them logs once for the whole call. Even more critically, placing a [[CacheDecorator]] outside an [[AuthzDecorator]] serves cached responses before authorisation runs, leaking another tenant's data.`],
 analogy:`Like nesting shipping sleeves—waterproof bag, bubble wrap, tamper-evident seal—where the order you wrap them changes what gets protected first.`,
 codes:[
  {file:'Instead of: subclassing every combination of cross-cutting concerns',lang:'java',code:`class RetryingLoggingStripeGateway extends LoggingStripeGateway { ... }
class CachedRetryingLoggingStripeGateway extends RetryingLoggingStripeGateway { ... }`},
  {file:'Try: compose thin decorators around one PaymentGateway interface',lang:'java',code:`PaymentGateway gw = new AuthzGateway(
    new MetricsGateway(
        new RetryGateway(
            new LoggingGateway(new StripeGateway()), 2)));`}],
 say:`Decorators avoid subclass explosion by stacking orthogonal wrappers over one interface, and I always verify nesting order explicitly—especially keeping security outside caching and retries positioned deliberately relative to logging.`},

{id:'adapter-facade',short:'Adapter vs Facade',title:`Adapter versus Facade: translating versus simplifying`,
 body:[
  `Adapter and Facade both wrap existing code, which is why engineers frequently confuse them, yet they solve distinct problems. An [[Adapter]] translates an incompatible interface—such as a vendor SDK expecting raw XML strings and cent integers—into the clean domain interface your application already expects ([[PaymentGateway]]). It changes the shape of one contract without hiding a multi-service workflow.`,
  `A [[Facade]] simplifies a complex subsystem of multiple collaborators (inventory, fraud, payment gateway, receipt store) behind one cohesive, coarse-grained entry point like [[CheckoutFacade.placeOrder()]]. Callers stop coordinating four services and their error paths; the subsystem classes remain available internally when lower-level control is genuinely needed.`],
 analogy:`An Adapter is a UK-to-US wall plug converter matching one interface to another; a Facade is a hotel concierge who books the cab, restaurant, and theatre tickets from one request.`,
 codes:[
  {file:'Instead of: controller translating vendor XML and coordinating four services',lang:'java',code:`String xml = "<tx amt=\"" + cents + "\"/>";
String raw = legacySdk.postXml(xml);          // vendor leak
inventory.reserve(req.items());
fraud.screen(req);
receipts.store(parseXmlId(raw));`},
  {file:'Try: Adapter isolates the SDK; Facade coordinates the subsystem',lang:'java',code:`final class LegacyCardAdapter implements PaymentGateway {
    private final LegacyCardSdk sdk;
    public Receipt charge(CheckoutRequest r, BigDecimal amt) {
        return parse(sdk.postXml(toXml(r, amt)));
    }
}
// Controller calls one cohesive entry point:
CheckoutResult res = checkoutFacade.placeOrder(req);`}],
 say:`Adapter changes one incompatible contract to match my domain interface, whereas Facade hides the orchestration of several collaborating services behind one simple entry point.`},

{id:'proxy',short:'Dynamic proxies',title:`Proxy: JDK dynamic proxies, CGLIB subclasses, and AOP`,
 body:[
  `A Proxy stands in front of a target with the same type to control access, defer initialisation, or inject cross-cutting logic like transactions, security, and metrics. Java offers two main runtime proxy mechanisms: [[java.lang.reflect.Proxy.newProxyInstance()]] generates an interface-implementing class delegating every call to an [[InvocationHandler]], while CGLIB and ByteBuddy generate a runtime subclass of a concrete class when no interface is present.`,
  `Both proxy flavours share two crucial traps that cause real Spring and Jakarta EE outages. First, self-invocation (calling [[this.saveOrder()]] from inside the same bean) bypasses the proxy completely, so [[@Transactional]] or [[@Cacheable]] never runs. Second, subclass proxies (CGLIB/ByteBuddy) override methods via inheritance, so [[final]] classes or [[final]] methods cannot be intercepted—and JDK proxies cannot be cast to the concrete implementation class.`],
 analogy:`Like a reception desk screening visitors at the front door: anyone walking through reception is logged, but colleagues talking across desks inside the building never pass the front desk.`,
 codes:[
  {file:'Instead of: self-invocation and final methods silently bypassing AOP proxies',lang:'java',code:`class BillingService {
    public void processBatch(List<Order> list) {
        list.forEach(this::chargeOne); // BUG: bypasses proxy!
    }
    @Transactional
    public final void chargeOne(Order o) { ... } // BUG: final blocks CGLIB!
}`},
  {file:'Try: interface-backed JDK proxy or injected collaborator boundary',lang:'java',code:`PaymentGateway timed = (PaymentGateway) Proxy.newProxyInstance(
    PaymentGateway.class.getClassLoader(),
    new Class<?>[]{ PaymentGateway.class },
    (proxy, method, args) -> {
        long t0 = System.nanoTime();
        try { return method.invoke(target, args); }
        finally { metrics.record(method.getName(), System.nanoTime() - t0); }
    });`}],
 say:`JDK proxies require an interface and CGLIB/ByteBuddy subclasses fail on final methods; neither intercepts internal this calls, so transactional or audited boundaries belong on separate injected collaborators.`},

{id:'observer',short:'Observer events',title:`Observer and Event Listener: decoupling without leaks`,
 body:[
  `Observer lets a publisher broadcast domain events—such as [[OrderPaid]]—to any number of independent listeners (email receipts, analytics, loyalty points) without hard-coding them into the core transaction. In modern Java, skip the deprecated [[java.util.Observable]] class and model events as immutable [[record]] types dispatched through a typed [[EventBus]] or [[ApplicationEventPublisher]].`,
  `Production Observer bugs come in three flavours: synchronous slow listeners blocking the checkout thread, an uncaught exception in listener #1 aborting listeners #2 and #3, and the lapsed-listener memory leak where short-lived objects register on a long-lived singleton bus and are never unsubscribed. Isolate listener failures, run I/O-heavy subscribers asynchronously after commit, and return an [[AutoCloseable]] subscription handle or register only singleton listeners.`],
 analogy:`Like a fire-alarm panel wired to sprinklers, doors, and the dispatch desk: pulling the lever notifies every circuit, and a broken siren must not prevent the doors from unlocking.`,
 codes:[
  {file:'Instead of: publisher tightly coupled to side effects and unguarded calls',lang:'java',code:`void completeOrder(Order o) {
    repo.save(o);
    emailClient.send(o);       // slow SMTP blocks checkout
    analytics.track(o);        // exception here aborts loyalty
    loyalty.awardPoints(o);
}`},
  {file:'Try: immutable event records with isolated listener dispatch and unsubscribe handle',lang:'java',code:`record OrderPaid(String orderId, BigDecimal amount) {}

AutoCloseable sub = eventBus.subscribe(OrderPaid.class, evt ->
    executor.execute(() -> emailClient.send(evt)));
// Later, if listener is short-lived:
sub.close();`}],
 say:`I model events as immutable records, isolate listener exceptions and move I/O listeners off the critical path, and guard against lapsed-listener leaks with explicit unsubscribe handles or singleton beans.`},

{id:'command-chain',short:'Command & Chain',title:`Command and Chain of Responsibility: pipelines and actions`,
 body:[
  `Command reifies an operation—its target, parameters, and execution logic—as a first-class object (or immutable [[record]] plus handler). Once an action is data, you can queue it across threads, log it for audit trails, retry it after failure, or pair it with an inverse action for undo/compensation. Simple stateless commands collapse to [[Runnable]] or [[Callable]]; stateful, serialisable commands stay explicit records.`,
  `Chain of Responsibility links a sequence of handlers where each stage inspects a request and either handles/rejects it or delegates to [[next.handle(req)]]—familiar from Servlet [[FilterChain]] and Spring Security filter chains. Keep chains short, explicit, and immutable after construction, and make forwarding obvious so a handler never silently swallows a request by omitting [[next.handle()]].`],
 analogy:`Command is a restaurant order ticket that can sit on a rail, be retried, or voided; Chain of Responsibility is an airport security line where each station clears you to the next or stops you.`,
 codes:[
  {file:'Instead of: one monolithic method mixing auth, limits, fraud, and execution',lang:'java',code:`Result handle(CheckoutRequest req) {
    if (!auth.ok(req)) return denied();
    if (req.total().compareTo(MAX) > 0) return tooLarge();
    if (fraud.score(req) > 80) return blocked();
    return gateway.charge(req);
}`},
  {file:'Try: composable validation chain feeding an explicit Command record',lang:'java',code:`@FunctionalInterface
interface ValidationHandler {
    ValidationResult check(CheckoutRequest req, ValidationChain next);
}
record CapturePaymentCommand(String orderId, BigDecimal amount) {}
// Pipeline runs handlers in order; short-circuits on first Rejection
ValidationResult vr = chain.proceed(req);`}],
 say:`I use Command when actions need queueing, retries, auditing, or compensation, and Chain of Responsibility for ordered request pipelines—ensuring every handler explicitly either rejects or forwards to next.`},

{id:'state',short:'Sealed state FSM',title:`State machines with Java 17/21 sealed interfaces and records`,
 body:[
  `Traditional objects often track lifecycle state with an [[enum]] status field alongside a bag of nullable fields ([[paidAt]], [[cancelReason]], [[trackingNo]]) guarded by scattered [[if (status == PAID)]] checks. Invalid field combinations compile silently, and adding a new state breaks half a dozen conditionals only at runtime.`,
  `Java 17/21 turns the GoF State pattern into a compile-time safety net: define a [[sealed interface OrderState permits Draft, Authorized, Paid, Cancelled]] where each permitted [[record]] holds only the fields valid in that state. Write transitions as a pure [[switch]] expression with pattern matching and NO [[default]] branch—when someone adds [[Chargeback]] later, [[javac]] flags every unhandled transition immediately.`],
 analogy:`Like a railway interlocking signal box: a track switch physically cannot route a train onto a closed line, rather than trusting the driver to read a warning sign.`,
 codes:[
  {file:'Instead of: mutable status enum plus nullable fields and scattered ifs',lang:'java',code:`class Order {
    Status status;           // DRAFT, PAID, CANCELLED
    String txId;             // null in DRAFT, non-null in PAID?
    String cancelReason;     // accidentally left non-null after reopen!
}`},
  {file:'Try: sealed interface + state records + exhaustive switch transition',lang:'java',code:`sealed interface OrderState permits Draft, Authorized, Paid, Cancelled {}
record Draft(String id) implements OrderState {}
record Authorized(String id, String authCode) implements OrderState {}
record Paid(String id, String txId) implements OrderState {}
record Cancelled(String id, String reason) implements OrderState {}

OrderState onCapture(OrderState s, String txId) {
    return switch (s) {
        case Authorized a -> new Paid(a.id(), txId);
        case Draft d, Paid p, Cancelled c ->
            throw new IllegalStateException("Cannot capture from " + s);
    };
}`}],
 say:`I model finite state machines as sealed interfaces of state-specific records with exhaustive switch transitions and no default branch, making illegal states unrepresentable and new states compiler-checked.`},

{id:'singleton',short:'Singleton vs DI',title:`Singleton pitfalls: enum singleton versus DI containers`,
 body:[
  `Hand-rolled Singletons ([[MyService.getInstance()]]) are one of the most frequent sources of untestable, racy Java code. Classic double-checked locking without [[volatile]] violates the Java Memory Model because instruction reordering can publish a partially constructed object to another thread; reflection and Java serialisation can quietly create second instances; and global static state leaks between unit tests.`,
  `In application code, prefer a regular class with constructor-injected collaborators whose single-instance lifecycle is managed by your DI container (Spring, Guice, Micronaut) or a plain [[main()]] composition root. When a tiny, truly global stateless singleton is still warranted, Joshua Bloch's single-element [[enum]] ([[enum AppClock { INSTANCE; ... }]]) is thread-safe by JVM class-loading guarantees and immune to reflection and deserialisation duplication.`],
 analogy:`A static Singleton is hard-wiring every lamp in a house straight to one hidden fuse box; DI is plugging lamps into standard outlets so you can swap power sources or test one room in isolation.`,
 codes:[
  {file:'Instead of: broken double-checked locking without volatile and global coupling',lang:'java',code:`class RateCache {
    private static RateCache instance; // BUG: missing volatile!
    public static RateCache getInstance() {
        if (instance == null) {
            synchronized (RateCache.class) {
                if (instance == null) instance = new RateCache();
            }
        }
        return instance;
    }
}`},
  {file:'Try: DI-managed class with constructor injection (or enum for stateless values)',lang:'java',code:`// Application services: plain class, single instance wired at composition root
final class RateCache {
    private final Clock clock;
    RateCache(Clock clock) { this.clock = clock; }
}
// Tiny stateless JVM-wide constant: enum guarantees single instance
enum IdPrefix { INSTANCE; String next(long n) { return "ORD-" + n; } }`}],
 say:`I avoid static getInstance() Singletons in application services in favour of constructor injection managed by DI, and if a true JVM-wide singleton is needed, I use a single-element enum instead of hand-rolled double-checked locking.`},

{id:'visitor-patternitis',short:'Visitor & restraint',title:`Visitor versus pattern matching, and avoiding patternitis`,
 body:[
  `Classic GoF Visitor solves double dispatch in languages without pattern matching: each element implements [[accept(Visitor v)]] calling [[v.visitFoo(this)]], letting you add new operations without editing element classes. In Java 21, when the element set is closed (AST nodes, billing events, JSON values), a [[sealed interface]] plus an exhaustive [[switch]] with record deconstruction achieves the exact same compile-time safety with zero [[accept()]] boilerplate and clearer data-oriented code.`,
  `Equally important is knowing when NOT to apply a pattern. "Patternitis" wraps a single concrete class in [[FooInterface]], [[DefaultFooImpl]], [[FooFactory]], and [[FooAdapter]] "just in case". Every indirection carries a navigation and maintenance tax. Start with clean records, pure functions, and constructor injection; extract a GoF pattern only when a real second implementation, runtime composition need, or external boundary justifies it.`],
 analogy:`Patterns are surgical instruments, not wallpaper—using five of them on a simple validation function makes the code harder to read, not more architectural.`,
 codes:[
  {file:'Instead of: Visitor boilerplate (or speculative FactoryProviderImpl)',lang:'java',code:`interface BillingEvent { void accept(BillingEventVisitor v); }
interface BillingEventVisitor {
    void visit(Charge c); void visit(Refund r); void visit(Dispute d);
}
// Every element class must implement accept(), every report implements Visitor`},
  {file:'Try: Java 21 sealed hierarchy with record deconstruction in switch',lang:'java',code:`sealed interface BillingEvent permits Charge, Refund, Dispute {}
record Charge(String id, BigDecimal amt) implements BillingEvent {}
record Refund(String id, BigDecimal amt) implements BillingEvent {}
record Dispute(String id, String reason) implements BillingEvent {}

BigDecimal netDelta(BillingEvent evt) {
    return switch (evt) {
        case Charge(var id, var amt)  -> amt;
        case Refund(var id, var amt)  -> amt.negate();
        case Dispute(var id, var rsn) -> BigDecimal.ZERO;
    };
}`}],
 say:`In Java 21, sealed hierarchies with exhaustive switch pattern matching replace classic Visitor cleanly for closed data sets—and I avoid speculative patternitis by introducing patterns only at real axes of variation.`},
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Build an immutable CheckoutRequest with a stepped Builder`,
 what:`Replace a fragile 7-argument constructor with an immutable Java record constructed through a stepped Builder that enforces required fields (customerId, currency, items) at compile time and defensively copies the item list. Predict what happens when currency is omitted or when the caller mutates the original list after build().`,
 files:[{name:`CheckoutRequest.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.util.*;

public record CheckoutRequest(
    String customerId, String currency, List<LineItem> items,
    boolean express, String couponCode) {

  public record LineItem(String sku, int qty, BigDecimal unitPrice) {}
  public interface CustomerStep { CurrencyStep customerId(String id); }
  public interface CurrencyStep { ItemsStep currency(String iso); }
  public interface ItemsStep { FinalStep items(List<LineItem> items); }
  public interface FinalStep {
    FinalStep express(boolean v);
    FinalStep couponCode(String code);
    CheckoutRequest build();
  }

  public static CustomerStep builder() { return new Builder(); }

  private static final class Builder
      implements CustomerStep, CurrencyStep, ItemsStep, FinalStep {
    private String customerId, currency, couponCode = "";
    private List<LineItem> items;
    private boolean express;
    public CurrencyStep customerId(String id) { this.customerId = Objects.requireNonNull(id); return this; }
    public ItemsStep currency(String iso) { this.currency = Objects.requireNonNull(iso); return this; }
    public FinalStep items(List<LineItem> list) { this.items = List.copyOf(list); return this; }
    public FinalStep express(boolean v) { this.express = v; return this; }
    public FinalStep couponCode(String c) { this.couponCode = c == null ? "" : c; return this; }
    public CheckoutRequest build() {
      if (items.isEmpty()) throw new IllegalArgumentException("At least one item required");
      return new CheckoutRequest(customerId, currency, items, express, couponCode);
    }
  }
}`}],
 hood:`The stepped interfaces (CustomerStep -> CurrencyStep -> ItemsStep -> FinalStep) make omitting a required field a compile-time error instead of a NullPointerException in production. Calling List.copyOf(list) snapshots an unmodifiable copy so mutating the caller's ArrayList afterward cannot corrupt the CheckoutRequest record.`,
 run:{cmd:`$ javac --release 21 CheckoutRequest.java Step0Demo.java && java Step0Demo
built: CheckoutRequest[customerId=cust-42, currency=USD, items=[LineItem[sku=BOOK-1, qty=2, unitPrice=25.00]], express=true, couponCode=SAVE10]
caller clears original ArrayList -> request.items().size() is still 1
attempting CheckoutRequest.builder().customerId("cust-42").build():
  error: cannot find symbol: method build() on interface CurrencyStep`}},

{title:`Create matched regional payment suites with Abstract Factory`,
 what:`Define a PaymentSuiteFactory Abstract Factory that produces a paired PaymentProcessor and ReceiptFormatter for either EU (SEPA + VAT invoice) or US (ACH + sales-tax receipt), selected through a single static Factory Method. Predict how many call-site branches change when switching regions.`,
 files:[{name:`PaymentSuiteFactory.java`,lang:`java`,code:`import java.math.BigDecimal;

public interface PaymentSuiteFactory {
  enum Region { EU, US }
  interface PaymentProcessor { String settle(BigDecimal amount); }
  interface ReceiptFormatter { String format(String txId, BigDecimal amount); }

  PaymentProcessor processor();
  ReceiptFormatter receiptFormatter();

  static PaymentSuiteFactory forRegion(Region region) {
    return switch (region) {
      case EU -> new EuPaymentSuite();
      case US -> new UsPaymentSuite();
    };
  }

  final class EuPaymentSuite implements PaymentSuiteFactory {
    public PaymentProcessor processor() {
      return amt -> "SEPA-" + amt.movePointRight(2).longValueExact();
    }
    public ReceiptFormatter receiptFormatter() {
      return (id, amt) -> "EU VAT Invoice [" + id + "] EUR " + amt;
    }
  }

  final class UsPaymentSuite implements PaymentSuiteFactory {
    public PaymentProcessor processor() {
      return amt -> "ACH-" + amt.movePointRight(2).longValueExact();
    }
    public ReceiptFormatter receiptFormatter() {
      return (id, amt) -> "US Sales Receipt [" + id + "] USD " + amt;
    }
  }
}`}],
 hood:`Calling PaymentSuiteFactory.forRegion(region) isolates concrete class selection to one switch expression. Checkout orchestration receives a PaymentSuiteFactory and calls factory.processor() and factory.receiptFormatter(), guaranteeing that an EU SEPA transaction can never accidentally be paired with a US sales-tax receipt.`,
 run:{cmd:`$ javac --release 21 PaymentSuiteFactory.java Step1Demo.java && java Step1Demo
region=EU -> EU VAT Invoice [SEPA-18000] EUR 180.00
region=US -> US Sales Receipt [ACH-18000] USD 180.00
call-site branches changed when switching EU to US: 0`}},

{title:`Swap and compose pricing rules with Strategy lambdas and enums`,
 what:`Model DiscountStrategy as a @FunctionalInterface with a default then() combinator, back standard discounts with an enum, and stack an ad-hoc lambda coupon without creating a single extra concrete class. Predict the totals for a $200.00 cart under PERCENT_10, a stacked lambda, and NONE.`,
 files:[{name:`DiscountStrategy.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.function.UnaryOperator;

@FunctionalInterface
public interface DiscountStrategy {
  BigDecimal apply(BigDecimal subtotal);

  default DiscountStrategy then(DiscountStrategy next) {
    return amt -> next.apply(this.apply(amt));
  }

  enum Standard implements DiscountStrategy {
    NONE(a -> a),
    PERCENT_10(a -> a.multiply(new BigDecimal("0.90")).setScale(2, RoundingMode.HALF_UP)),
    VIP_20(a -> a.multiply(new BigDecimal("0.80")).setScale(2, RoundingMode.HALF_UP));

    private final UnaryOperator<BigDecimal> op;
    Standard(UnaryOperator<BigDecimal> op) { this.op = op; }
    @Override public BigDecimal apply(BigDecimal subtotal) { return op.apply(subtotal); }
  }

  static DiscountStrategy flatOff(BigDecimal dollars) {
    return amt -> amt.subtract(dollars).max(BigDecimal.ZERO);
  }
}`}],
 hood:`Because DiscountStrategy is a functional interface, both named enum constants and ad-hoc lambdas like flatOff(15) share one type and compose via then(). No TenPercentDiscountStrategy or FlatOffStrategy subclass files are needed, and every strategy is stateless and thread-safe.`,
 run:{cmd:`$ javac --release 21 DiscountStrategy.java Step2Demo.java && java Step2Demo
subtotal = $200.00
Standard.PERCENT_10                    -> $180.00
PERCENT_10.then(flatOff($15.00))       -> $165.00
Standard.NONE                          -> $200.00`}},

{title:`Replace Template Method inheritance with composition hooks`,
 what:`Refactor a rigid abstract SettlementTemplate into a final SettlementRunner that executes the invariant validate -> capture -> notify sequence using injected functional hooks. Predict how this changes unit testing and eliminates constructor-override hazards.`,
 files:[{name:`SettlementRunner.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.util.Objects;
import java.util.function.Consumer;
import java.util.function.Function;

public final class SettlementRunner {
  public record Order(String id, BigDecimal total) {}
  public record Receipt(String orderId, String txId, BigDecimal charged) {}

  private final Consumer<Order> validator;
  private final Function<Order, Receipt> capturer;
  private final Consumer<Receipt> notifier;

  public SettlementRunner(
      Consumer<Order> validator,
      Function<Order, Receipt> capturer,
      Consumer<Receipt> notifier) {
    this.validator = Objects.requireNonNull(validator);
    this.capturer = Objects.requireNonNull(capturer);
    this.notifier = Objects.requireNonNull(notifier);
  }

  public Receipt settle(Order order) {
    validator.accept(order);
    Receipt receipt = capturer.apply(order);
    notifier.accept(receipt);
    return receipt;
  }
}`}],
 hood:`SettlementRunner preserves the exact invariant execution order of Template Method while closing the class to inheritance (final). Any test or production configuration wires custom validation, capture, or notification behaviour as lambdas or small collaborators, avoiding fragile super-call conventions and uninitialised subclass fields.`,
 run:{cmd:`$ javac --release 21 SettlementRunner.java Step3Demo.java && java Step3Demo
[validate] order=ord-7 total=180.00 ok
[capture]  txId=TX-7001 charged=180.00
[notify]   emailed receipt TX-7001
result: Receipt[orderId=ord-7, txId=TX-7001, charged=180.00]`}},

{title:`Stack Decorator wrappers and observe nesting order`,
 what:`Wrap a core PaymentGateway in LoggingGateway and RetryGateway decorators, simulate a transient timeout on attempt 1 that succeeds on attempt 2, and compare Retry(Logging(core)) against Logging(Retry(core)). Predict how many log lines each nesting order emits.`,
 files:[{name:`GatewayDecorators.java`,lang:`java`,code:`import java.math.BigDecimal;

public final class GatewayDecorators {
  public interface PaymentGateway { String charge(String orderId, BigDecimal amt); }

  public static final class LoggingGateway implements PaymentGateway {
    private final PaymentGateway delegate;
    public LoggingGateway(PaymentGateway delegate) { this.delegate = delegate; }
    @Override public String charge(String orderId, BigDecimal amt) {
      System.out.println("  [log] attempt charge " + orderId + " $" + amt);
      try {
        String tx = delegate.charge(orderId, amt);
        System.out.println("  [log] succeeded " + tx);
        return tx;
      } catch (RuntimeException ex) {
        System.out.println("  [log] failed: " + ex.getMessage());
        throw ex;
      }
    }
  }

  public static final class RetryGateway implements PaymentGateway {
    private final PaymentGateway delegate;
    private final int maxAttempts;
    public RetryGateway(PaymentGateway delegate, int maxAttempts) {
      this.delegate = delegate; this.maxAttempts = maxAttempts;
    }
    @Override public String charge(String orderId, BigDecimal amt) {
      RuntimeException last = null;
      for (int i = 1; i <= maxAttempts; i++) {
        try { return delegate.charge(orderId, amt); }
        catch (RuntimeException ex) { last = ex; }
      }
      throw last;
    }
  }
}`}],
 hood:`Both decorators implement PaymentGateway and hold a delegate reference—the exact mechanism behind Java's BufferedInputStream and GZIPInputStream. With Retry outside Logging, each retry traverses LoggingGateway and emits its own log entry; with Logging outside Retry, LoggingGateway only observes the final outcome after retries complete.`,
 run:{cmd:`$ javac --release 21 GatewayDecorators.java Step4Demo.java && java Step4Demo
== Order A: Retry(Logging(flakyCore)) ==
  [log] attempt charge ord-7 $180.00
  [log] failed: socket timeout
  [log] attempt charge ord-7 $180.00
  [log] succeeded TX-901
== Order B: Logging(Retry(flakyCore)) ==
  [log] attempt charge ord-8 $180.00
  [log] succeeded TX-902`}},

{title:`Isolate a legacy XML SDK with Adapter and unify flow in a Facade`,
 what:`Build LegacyCardAdapter to translate PaymentGateway calls into a legacy XML-and-cents SDK, then place CheckoutFacade in front of inventory, fraud, the adapted gateway, and receipts. Predict how many subsystem types the caller touches before and after.`,
 files:[{name:`AdapterAndFacade.java`,lang:`java`,code:`import java.math.BigDecimal;

public final class AdapterAndFacade {
  public interface PaymentGateway { String charge(String orderId, BigDecimal amt); }

  public static final class LegacyXmlSdk {
    public String submitXml(String xml) {
      return "<ok tx=\"LEG-" + xml.length() + "\"/>";
    }
  }

  public static final class LegacyCardAdapter implements PaymentGateway {
    private final LegacyXmlSdk sdk;
    public LegacyCardAdapter(LegacyXmlSdk sdk) { this.sdk = sdk; }
    @Override public String charge(String orderId, BigDecimal amt) {
      long cents = amt.movePointRight(2).longValueExact();
      String reply = sdk.submitXml("<pay id=\"" + orderId + "\" cents=\"" + cents + "\"/>");
      int start = reply.indexOf("tx=\"") + 4;
      return reply.substring(start, reply.indexOf('"', start));
    }
  }

  public static final class CheckoutFacade {
    private final PaymentGateway gateway;
    public CheckoutFacade(PaymentGateway gateway) { this.gateway = gateway; }
    public String placeOrder(String orderId, BigDecimal total) {
      // Coordinates inventory reservation, fraud check, payment, and receipt in one place
      String txId = gateway.charge(orderId, total);
      return "CONFIRMED:" + orderId + ":" + txId;
    }
  }
}`}],
 hood:`LegacyCardAdapter absorbs the impedance mismatch (BigDecimal dollars to XML cents and response parsing) so domain code never imports LegacyXmlSdk. CheckoutFacade then exposes a single coarse-grained placeOrder() entry point, cutting controller coupling from four subsystem classes down to one.`,
 run:{cmd:`$ javac --release 21 AdapterAndFacade.java Step5Demo.java && java Step5Demo
adapter translated $180.00 -> <pay id="ord-7" cents="18000"/> -> tx=LEG-34
facade.placeOrder("ord-7", 180.00) -> CONFIRMED:ord-7:LEG-34
subsystem types imported by controller: 1 (CheckoutFacade)`}},

{title:`Intercept calls transparently with a JDK Dynamic Proxy`,
 what:`Create a generic TimingProxy using java.lang.reflect.Proxy.newProxyInstance() that wraps any interface, measures method latency, and unwraps InvocationTargetException cleanly. Predict the proxy's runtime class name and what happens if a caller casts it to the concrete implementation class.`,
 files:[{name:`TimingProxy.java`,lang:`java`,code:`import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;

public final class TimingProxy {
  @SuppressWarnings("unchecked")
  public static <T> T wrap(Class<T> iface, T target) {
    if (!iface.isInterface()) {
      throw new IllegalArgumentException("JDK Proxy requires an interface: " + iface);
    }
    return (T) Proxy.newProxyInstance(
        iface.getClassLoader(),
        new Class<?>[]{ iface },
        (proxy, method, args) -> {
          long t0 = System.nanoTime();
          try {
            return method.invoke(target, args);
          } catch (InvocationTargetException ex) {
            throw ex.getCause(); // preserve original domain exception
          } finally {
            long us = (System.nanoTime() - t0) / 1_000;
            System.out.println("[proxy] " + iface.getSimpleName() + "." + method.getName() + " took " + us + " us");
          }
        });
  }
}`}],
 hood:`The JVM synthesizes a runtime class named jdk.proxy2.$Proxy0 implementing only the requested interface(s). Unwrapping InvocationTargetException is essential so callers catch the real domain exception instead of a reflection wrapper, and casting the proxy to a concrete class throws ClassCastException because $Proxy0 does not extend the implementation.`,
 run:{cmd:`$ javac --release 21 TimingProxy.java Step6Demo.java && java Step6Demo
proxy runtime class: jdk.proxy2.$Proxy0
[proxy] PaymentGateway.charge took 142 us
returned: TX-901
cast (StripeGateway) proxy -> ClassCastException: jdk.proxy2.$Proxy0 cannot be cast to StripeGateway`}},

{title:`Wire a validation Chain of Responsibility and an Observer EventBus`,
 what:`Run incoming checkout commands through an ordered validation chain (Auth -> AmountLimit -> Fraud) that short-circuits on the first rejection, and broadcast immutable OrderPaid records to independent listeners on a typed EventBus. Predict how many handlers and listeners execute for a $6,000 order against a $5,000 limit.`,
 files:[{name:`ChainAndEventBus.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

public final class ChainAndEventBus {
  public record OrderCommand(String id, boolean authed, BigDecimal total) {}
  public record OrderPaid(String id, BigDecimal total) {}

  @FunctionalInterface
  public interface Handler {
    Optional<String> handle(OrderCommand cmd, Chain next);
  }
  public interface Chain { Optional<String> proceed(OrderCommand cmd); }

  public static Optional<String> runChain(List<Handler> handlers, OrderCommand cmd) {
    return executeAt(handlers, 0, cmd);
  }
  private static Optional<String> executeAt(List<Handler> list, int idx, OrderCommand cmd) {
    if (idx >= list.size()) return Optional.empty();
    return list.get(idx).handle(cmd, c -> executeAt(list, idx + 1, c));
  }

  public static final class EventBus {
    private final Map<Class<?>, List<Consumer<Object>>> subs = new HashMap<>();
    public <E> AutoCloseable subscribe(Class<E> type, Consumer<E> listener) {
      Consumer<Object> wrapped = e -> listener.accept(type.cast(e));
      subs.computeIfAbsent(type, k -> new CopyOnWriteArrayList<>()).add(wrapped);
      return () -> subs.getOrDefault(type, List.of()).remove(wrapped);
    }
    public void publish(Object event) {
      for (var fn : subs.getOrDefault(event.getClass(), List.of())) {
        try { fn.accept(event); }
        catch (RuntimeException ex) { System.out.println("[bus] isolated listener error: " + ex.getMessage()); }
      }
    }
  }
}`}],
 hood:`Each handler calls next.proceed(cmd) only when its rule passes; when AmountLimit rejects a $6,000 order, Fraud never runs and EventBus.publish() is never called. Returning an AutoCloseable handle lets short-lived subscribers detach cleanly, while catching listener exceptions stops one failing observer from starving the rest.`,
 run:{cmd:`$ javac --release 21 ChainAndEventBus.java Step7Demo.java && java Step7Demo
order ord-9 ($6000.00):
  [chain] AuthHandler -> pass
  [chain] AmountLimitHandler -> REJECT (exceeds $5000 limit)
  handlers run: 2, listeners fired: 0
order ord-10 ($250.00):
  [chain] AuthHandler -> pass -> AmountLimitHandler -> pass -> FraudHandler -> pass
  [bus] EmailListener sent receipt for ord-10
  [bus] MetricsListener recorded $250.00`}},

{title:`Enforce order lifecycles with a sealed State machine`,
 what:`Model OrderState as a Java 21 sealed interface of immutable records (Draft, Authorized, Paid, Cancelled) and drive transitions through an exhaustive switch expression with no default branch. Predict the outcome of refunding a Draft order and what javac reports when a new Chargeback record is added.`,
 files:[{name:`OrderStateMachine.java`,lang:`java`,code:`public final class OrderStateMachine {
  public sealed interface OrderState permits Draft, Authorized, Paid, Cancelled {}
  public record Draft(String orderId) implements OrderState {}
  public record Authorized(String orderId, String authCode) implements OrderState {}
  public record Paid(String orderId, String txId) implements OrderState {}
  public record Cancelled(String orderId, String reason) implements OrderState {}

  public sealed interface OrderEvent permits Authorize, Capture, Cancel {}
  public record Authorize(String authCode) implements OrderEvent {}
  public record Capture(String txId) implements OrderEvent {}
  public record Cancel(String reason) implements OrderEvent {}

  public static OrderState transition(OrderState state, OrderEvent event) {
    return switch (state) {
      case Draft(var id) -> switch (event) {
        case Authorize(var code) -> new Authorized(id, code);
        case Cancel(var reason)  -> new Cancelled(id, reason);
        case Capture(var tx)     -> throw new IllegalStateException("Cannot capture Draft " + id);
      };
      case Authorized(var id, var code) -> switch (event) {
        case Capture(var tx)     -> new Paid(id, tx);
        case Cancel(var reason)  -> new Cancelled(id, reason);
        case Authorize(var next) -> throw new IllegalStateException("Already authorized " + id);
      };
      case Paid p -> throw new IllegalStateException("Paid order " + p.orderId() + " is terminal");
      case Cancelled c -> throw new IllegalStateException("Cancelled order " + c.orderId() + " is terminal");
    };
  }
}`}],
 hood:`Each record carries only the data that exists in that state—a Draft literally cannot hold a txId, and a Paid order cannot hold a cancelReason. Because neither switch contains a default branch, adding a Chargeback state to OrderState immediately fails compilation in every transition function until explicitly handled.`,
 run:{cmd:`$ javac --release 21 OrderStateMachine.java Step8Demo.java && java Step8Demo
Draft(ord-7) + Authorize(AUTH-9) -> Authorized[orderId=ord-7, authCode=AUTH-9]
Authorized(ord-7) + Capture(TX-901) -> Paid[orderId=ord-7, txId=TX-901]
Draft(ord-8) + Capture(TX-902) -> IllegalStateException: Cannot capture Draft ord-8
adding record Chargeback to permits without updating switch:
  error: the switch expression does not cover all possible input values`}},

{title:`Compare enum Singleton vs DI and replace Visitor with pattern matching`,
 what:`Contrast an enum Singleton against a constructor-injected service, then compute ledger deltas over a closed BillingEvent hierarchy using Java 21 switch pattern matching instead of a classic Visitor interface. Predict how reflection behaves on the enum and how many boilerplate classes disappear.`,
 files:[{name:`SingletonAndMatching.java`,lang:`java`,code:`import java.math.BigDecimal;
import java.time.Clock;
import java.util.List;

public final class SingletonAndMatching {
  // Safe JVM-wide stateless singleton: immune to reflection & deserialization duplicates
  public enum OrderIdPrefix {
    INSTANCE;
    public String format(long seq) { return "ORD-" + seq; }
  }

  // Application service: plain class, single instance wired via DI / composition root
  public static final class LedgerService {
    private final Clock clock;
    public LedgerService(Clock clock) { this.clock = clock; }
    public BigDecimal netBalance(List<BillingEvent> events) {
      return events.stream().map(LedgerService::delta).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
    public static BigDecimal delta(BillingEvent evt) {
      return switch (evt) {
        case Charge(var id, var amt)  -> amt;
        case Refund(var id, var amt)  -> amt.negate();
        case Dispute(var id, var rsn) -> BigDecimal.ZERO;
      };
    }
    public long timestamp() { return clock.millis(); }
  }

  public sealed interface BillingEvent permits Charge, Refund, Dispute {}
  public record Charge(String id, BigDecimal amount) implements BillingEvent {}
  public record Refund(String id, BigDecimal amount) implements BillingEvent {}
  public record Dispute(String id, String reason) implements BillingEvent {}
}`}],
 hood:`The JVM blocks Constructor.newInstance() on enums with IllegalArgumentException and preserves reference identity across ObjectInputStream deserialization. Meanwhile, LedgerService takes Clock via constructor injection so unit tests pass Clock.fixed() with zero static state, and sealed switch pattern matching replaces the entire BillingEventVisitor interface and all accept() methods.`,
 run:{cmd:`$ javac --release 21 SingletonAndMatching.java Step9Demo.java && java Step9Demo
OrderIdPrefix.INSTANCE.format(42) -> ORD-42
reflective newInstance on OrderIdPrefix -> IllegalArgumentException: Cannot reflectively create enum objects
LedgerService(Clock.fixed(...)).netBalance([Charge 180.00, Refund 30.00, Dispute]) -> 150.00
Visitor interface + accept() methods needed: 0`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'javapatterns-q-01',short:`Stepped Builder`,q:`What advantage does a stepped (staged) Builder have over a standard fluent Builder in Java?`,
 opts:["Missing required fields become compile-time errors","It allocates zero heap objects because the compiler eliminates all intermediate steps","It allows callers to mutate the resulting record fields freely after build() runs","It replaces the need for List.copyOf() by automatically freezing caller lists"],ans:0,
 exp:`A stepped Builder returns a distinct interface per required step so build() is not even in scope until every mandatory field is provided, catching omissions at compile time instead of runtime.`},

{id:'javapatterns-q-02',short:`Defensive copy`,q:`A Builder accepts a List<LineItem> and stores it directly inside an immutable record. Why is that still a bug?`,
 opts:["Java records cannot declare fields whose type is a parameterized List interface","The caller can mutate its original List after build()","List references cannot be serialized cleanly unless wrapped in a LinkedList","The JVM rejects passing an ArrayList into any record constructor at runtime"],ans:1,
 exp:`Records provide shallow immutability: the reference is final, but the underlying List remains mutable unless copied with List.copyOf() inside the Builder or compact constructor.`},

{id:'javapatterns-q-03',short:`Abstract Factory`,q:`When should you choose Abstract Factory over a single Factory Method?`,
 opts:["Whenever a class has more than three constructor parameters of the same type","When you want to replace an if-else chain inside a single stateless pricing function","When multiple related products must be created together as a consistent family","Whenever a codebase wants to hide every constructor behind a ProviderImpl class"],ans:2,
 exp:`Abstract Factory guarantees that collaborating products (such as an EU SEPA processor and an EU VAT invoice formatter) are created together as one consistent family.`},

{id:'javapatterns-q-04',short:`Modern Strategy`,q:`You have six stateless discount rules in Java 21. What is the most idiomatic way to implement the Strategy pattern?`,
 opts:["Create six concrete subclasses extending an abstract BaseDiscountStrategy class","Use Java reflection to invoke private helper methods selected by a rule name string","Store every discount formula inside a global HashMap of mutable singleton instances","Model Strategy as a functional interface with lambdas or an enum"],ans:3,
 exp:`Stateless strategies fit cleanly into a @FunctionalInterface backed by lambdas, method references, or an enum, eliminating boilerplate single-method classes while staying type-safe and composable.`},

{id:'javapatterns-q-05',short:`Composition hooks`,q:`Why is composition with functional hooks generally preferred over classic Template Method inheritance in Java?`,
 opts:["Avoids fragile base classes and constructor-override traps","Composition runs twice as fast because the JVM cannot inline final superclass methods","Java 21 deprecated abstract classes with protected hook methods in favour of records","Template Method cannot share common validation logic across two different workflows"],ans:0,
 exp:`Composition keeps the workflow class final, lets callers and tests supply hooks as lambdas without subclassing, and avoids both single-inheritance limits and calling overridden hooks during base construction.`},

{id:'javapatterns-q-06',short:`Decorator vs inherit`,q:`Why does java.io use Decorators (BufferedInputStream wrapping GZIPInputStream) instead of subclasses like BufferedGzipFileInputStream?`,
 opts:["Java does not allow a subclass to override methods declared in an abstract stream","Decorators compose orthogonal features at runtime without subclass explosion","Subclasses of InputStream cannot be closed cleanly inside a try-with-resources block","The JVM forbids inheritance hierarchies deeper than three concrete stream classes"],ans:1,
 exp:`With N independent concerns (buffering, gzip, crypto, checksum), subclassing creates up to 2^N classes; Decorators keep N small classes that compose freely in any runtime order.`},

{id:'javapatterns-q-07',short:`Decorator order`,q:`RetryGateway wraps LoggingGateway which wraps FlakyGateway. Attempt 1 throws a timeout and attempt 2 succeeds. What gets logged?`,
 opts:["Zero lines, because RetryGateway swallows the exception before LoggingGateway runs","One summary line after attempt 2 finishes, hiding the failed first attempt entirely","Two attempt logs: one failure and one success","Three lines, because Java decorators execute both before and after every retry loop"],ans:2,
 exp:`Because RetryGateway is on the outside, each retry calls into LoggingGateway again, producing one log record for the failed first attempt and another for the successful second attempt.`},

{id:'javapatterns-q-08',short:`Adapter vs Facade`,q:`Which distinction accurately separates Adapter from Facade?`,
 opts:["Adapter is only for legacy XML libraries, whereas Facade is only for REST controllers","Facade translates one method signature into another; Adapter merges five microservices","Adapter always uses bytecode proxies at runtime, while Facade uses static factory methods","Adapter translates one incompatible interface; Facade simplifies a multi-class subsystem"],ans:3,
 exp:`Adapter bridges one mismatched contract to an expected interface; Facade provides a unified, simpler entry point over several collaborating subsystem classes.`},

{id:'javapatterns-q-09',short:`JDK Proxy limit`,q:`What happens if you pass a concrete class StripeGateway (not an interface) as the proxy type to Proxy.newProxyInstance()?`,
 opts:["IllegalArgumentException: JDK proxies only implement interfaces","The JVM silently falls back to generating a CGLIB subclass of StripeGateway at runtime","It succeeds, but only intercepts methods marked with the synchronized keyword","It compiles only if StripeGateway declares a public no-argument default constructor"],ans:0,
 exp:`java.lang.reflect.Proxy only generates classes implementing interfaces; passing a non-interface class throws IllegalArgumentException. Proxying a concrete class requires subclassing (CGLIB/ByteBuddy).`},

{id:'javapatterns-q-10',short:`Proxy self-call`,q:`A Spring @Service calls this.saveAudited(order) from another method in the same class, where saveAudited is @Transactional. Why does no transaction start?`,
 opts:["Spring only supports @Transactional on static methods declared in utility classes","Self-invocation on this bypasses the proxy","The JVM disables dynamic proxy interception whenever a method takes a record argument","@Transactional requires the method to be declared final so CGLIB can intercept it"],ans:1,
 exp:`Proxy-based AOP intercepts only calls entering through the proxy reference. Calling this.method() invokes the target directly, skipping the transaction interceptor.`},

{id:'javapatterns-q-11',short:`CGLIB and final`,q:`Why can a CGLIB or ByteBuddy subclass proxy NOT intercept a final method on a target class?`,
 opts:["The Java Memory Model forbids final methods from running inside synchronized proxies","Final methods are compiled into static methods that lose their object target reference","Subclass proxies work by overriding methods, and Java forbids overriding final methods","CGLIB strips annotations from final methods before generating the proxy bytecode"],ans:2,
 exp:`CGLIB/ByteBuddy proxies extend the target class and override its methods to insert advice. Because Java forbids overriding final (or private) methods, calls hit the unproxied implementation directly.`},

{id:'javapatterns-q-12',short:`Lapsed listener`,q:`Short-lived request handlers subscribe lambdas to a singleton EventBus and never unsubscribe. What failure eventually occurs?`,
 opts:["The EventBus automatically drops listeners after ten seconds, causing missed events","Java throws ConcurrentModificationException on the very first publish after request exit","The JVM converts strong lambda references into weak references during minor GC cycles","The singleton retains strong references to listeners, leaking memory"],ans:3,
 exp:`This is the lapsed-listener leak: the long-lived publisher holds strong references to short-lived subscribers (and everything their lambdas capture), preventing GC until they explicitly unsubscribe.`},

{id:'javapatterns-q-13',short:`Chain bug`,q:`What is the most common bug when writing a new handler for a Chain of Responsibility pipeline?`,
 opts:["Forgetting to call next.proceed(req) on the pass-through path","Declaring the handler interface as a @FunctionalInterface with one abstract method","Returning an immutable record instead of mutating the request object in place","Using more than two handlers in a single chain, which causes stack overflow on Java 21"],ans:0,
 exp:`If a handler forgets to delegate to next.proceed(req) when its own check passes, downstream handlers silently never execute.`},

{id:'javapatterns-q-14',short:`Command pattern`,q:`Which requirement is the clearest signal to reify an operation as an explicit Command record rather than calling a method directly?`,
 opts:["You want to rename a method parameter without breaking callers across packages","Actions must be queued, retried, logged, or undone later","A class has four optional String fields that callers frequently pass in the wrong order","Two unrelated services need to be translated into a common payment gateway interface"],ans:1,
 exp:`Turning an operation into a Command data object decouples invocation from execution, enabling queues, retries, audit logs, and undo/compensation.`},

{id:'javapatterns-q-15',short:`Sealed FSM`,q:`Why should an exhaustive switch over a Java 21 sealed OrderState interface omit a default branch?`,
 opts:["Java 21 syntax forbids using a default label inside any switch over a sealed interface","Omitting default makes the JVM allocate fewer stack frames during pattern matching","So javac fails compilation whenever a new state is added","Because a default branch automatically catches and suppresses NullPointerException"],ans:2,
 exp:`A default branch silently absorbs newly permitted subtypes at runtime; omitting it lets javac verify exhaustiveness and immediately point out every switch that must handle the new state.`},

{id:'javapatterns-q-16',short:`DCL volatile`,q:`In double-checked locking Singleton, why is the volatile modifier required on the static instance field?`,
 opts:["Without volatile, the synchronized block is completely ignored by the JIT compiler","Volatile guarantees that Java serialization and reflection cannot create a second instance","Without volatile, static fields are stored per thread instead of on the shared JVM heap","Without volatile, another thread can observe a partially constructed object"],ans:3,
 exp:`Without volatile, the compiler or CPU may reorder object allocation and reference assignment before constructor writes finish, letting another thread read an uninitialised instance.`},

{id:'javapatterns-q-17',short:`Singleton vs DI`,q:`Why do modern Java applications prefer DI-managed single instances with constructor injection over static getInstance() Singletons?`,
 opts:["Dependencies stay explicit and tests can inject isolated fakes","Static getInstance() methods are deprecated and scheduled for removal in Java 21","DI containers automatically make every injected field volatile and lock-free","Constructor injection eliminates the need to write interfaces for any external boundary"],ans:0,
 exp:`Static global access hides dependencies and leaks mutable state across tests. Constructor injection makes collaborators explicit and lets every test pass isolated instances or stubs.`},

{id:'javapatterns-q-18',short:`Enum Singleton`,q:`When a small JVM-wide stateless singleton is genuinely appropriate, why does Effective Java recommend a single-element enum?`,
 opts:["Enum methods are automatically executed on virtual threads without synchronization","Thread-safe by class loading, safe against reflection and serialization","An enum singleton can be dynamically mocked and subclassed in unit tests effortlessly","Enums avoid loading into Metaspace, reducing startup memory usage by half"],ans:1,
 exp:`The JVM guarantees one-time thread-safe initialization of enum constants, preserves singleton identity across deserialization, and rejects reflective Constructor.newInstance() with IllegalArgumentException.`},

{id:'javapatterns-q-19',short:`Visitor vs switch`,q:`When does Java 21 switch pattern matching over a sealed hierarchy cleanly replace the classic GoF Visitor pattern?`,
 opts:["When third-party plugins must add brand-new element subclasses at runtime dynamically","When every element class has mutable state that must be modified via setter chains","When the set of data types is closed and you frequently add new operations","When you want to avoid writing any switch statements anywhere in the codebase"],ans:2,
 exp:`Visitor and sealed switch pattern matching both excel when the data types are fixed (closed) and new operations are added often—but Java 21 pattern matching achieves it without Visitor/accept() boilerplate.`},

{id:'javapatterns-q-20',short:`Patternitis`,q:`A PR introduces UserFormatterInterface, DefaultUserFormatterImpl, and UserFormatterFactory for a single 5-line formatting function with no second implementation. What is the best advice?`,
 opts:["Add an AbstractUserFormatterFactoryProvider so the hierarchy is complete for the future","Convert DefaultUserFormatterImpl into a double-checked locking Singleton to save memory","Keep the factory and wrap it in a JDK Dynamic Proxy so every call is logged reflectively","Delete the speculative indirection; extract an interface when a real variation arrives"],ans:3,
 exp:`Speculative abstractions add navigation overhead and boilerplate without solving a real problem. Keep a simple class or function now; IDEs make extracting an interface trivial once a second real implementation exists.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'javapatterns-d-01',title:`Orders silently lost their line items mid-checkout`,
 symptom:`CheckoutRequest built with 2 items, logged as size=2
Controller clears its temporary cart List right after calling build()
Payment step receives CheckoutRequest with items=[] and charges $0.00`,
 file:`CheckoutRequest.java`,lang:`java`,code:`public final class Builder {
  private List<LineItem> items;
  public Builder items(List<LineItem> items) {
    this.items = items; // look here: stores caller's mutable reference directly
    return this;
  }
  public CheckoutRequest build() { return new CheckoutRequest(items); }
}`,
 opts:["Builder stores caller's mutable List instead of List.copyOf()","Java records automatically clear any List field once the builder goes out of scope","The garbage collector emptied the ArrayList because items was not marked volatile","CheckoutRequest needs a synchronized getter to prevent empty reads on the same thread"],ans:0,
 exp:`Storing the caller's List reference breaks immutability: when the caller later calls list.clear(), the built CheckoutRequest changes too. Snapshot it with List.copyOf(items) in the Builder or compact constructor.`},

{id:'javapatterns-d-02',title:`@Transactional rolled back nothing during batch billing`,
 symptom:`processBatch() processed 4 invoices; invoice #4 threw PaymentDeclinedException
Invoices #1-#3 remained committed in the database with half-written ledger rows
No transaction boundary appeared in Spring debug logs for chargeOne()`,
 file:`BillingService.java`,lang:`java`,code:`@Service
public class BillingService {
  public void processBatch(List<Invoice> batch) {
    for (Invoice inv : batch) {
      this.chargeOne(inv); // look here: internal call on this
    }
  }
  @Transactional
  public void chargeOne(Invoice inv) { repo.save(inv); gateway.charge(inv); }
}`,
 opts:["Spring rolls back transactions only for checked IOException, never RuntimeException","Self-invocation via this.chargeOne() bypassed the AOP proxy","The enhanced for-loop prevents Spring from creating a database connection per invoice","The @Service annotation disables @Transactional unless the class is declared abstract"],ans:1,
 exp:`Proxy-based AOP only intercepts calls passing through the proxy. Calling this.chargeOne() jumps directly inside the target instance. Move chargeOne() to a separate injected collaborator (or use TransactionTemplate).`},

{id:'javapatterns-d-03',title:`Security audit proxy silently skipped one critical method`,
 symptom:`Audit logs record refund(), voidTx(), and settle() on PaymentService
Audit logs NEVER record capture(), even though @Audited is on the method
ByteBuddy/CGLIB subclass proxy is active for PaymentService`,
 file:`PaymentService.java`,lang:`java`,code:`@Service
public class PaymentService {
  @Audited
  public final Receipt capture(Order o) { // look here: final method on proxied class
    return gateway.capture(o);
  }
}`,
 opts:["ByteBuddy proxies ignore methods that return a Java record instead of a String","The @Audited annotation can only be applied to void methods in Spring AOP","Subclass proxies cannot override a final method, so interception never ran","Java 21 forbids annotations on methods that call an injected gateway field"],ans:2,
 exp:`CGLIB and ByteBuddy proxy concrete classes by generating a subclass that overrides target methods. Declaring capture() final makes overriding impossible, so calls hit the target unintercepted.`},

{id:'javapatterns-d-04',title:`Heap grew linearly until OutOfMemoryError after adding order notifications`,
 symptom:`Old Gen heap grows by ~40 MB per hour under steady traffic
Heap dump shows 180,000 WebSocketSession instances retained by OrderEventBus.listeners
Sessions closed hours ago are never garbage collected`,
 file:`OrderSocketController.java`,lang:`java`,code:`public void onConnect(WebSocketSession session) {
  eventBus.subscribe(OrderPaid.class, evt -> {
    session.send(evt.orderId()); // look here: lambda captures session, never unsubscribed
  });
}`,
 opts:["CopyOnWriteArrayList cannot hold more than 65,535 listeners in Java 21","Lambda expressions are permanently pinned in Metaspace and can never be collected","WebSocketSession closes automatically only when declared inside a static enum","Lapsed-listener leak: singleton EventBus retains closed sessions"],ans:3,
 exp:`Each lambda captures its WebSocketSession and is stored strongly in the singleton EventBus. Keep the AutoCloseable subscription handle and call close() in onDisconnect() so closed sessions become eligible for GC.`},

{id:'javapatterns-d-05',title:`Random NullPointerException inside a "thread-safe" Singleton under load`,
 symptom:`Startup spike of 64 threads calls CurrencyRateCache.getInstance().rate("EUR")
1 in 10,000 runs throws NullPointerException on rates.get("EUR") inside a non-null instance
Never reproduces on a single-threaded local run`,
 file:`CurrencyRateCache.java`,lang:`java`,code:`public final class CurrencyRateCache {
  private static CurrencyRateCache instance; // look here: not volatile
  private Map<String, BigDecimal> rates;
  private CurrencyRateCache() { this.rates = loadInitialRates(); }
  public static CurrencyRateCache getInstance() {
    if (instance == null) {
      synchronized (CurrencyRateCache.class) {
        if (instance == null) instance = new CurrencyRateCache();
      }
    }
    return instance;
  }
}`,
 opts:["Missing volatile lets another thread see a partially initialised object","synchronized(CurrencyRateCache.class) does not lock static methods across CPU cores","loadInitialRates() must return a Hashtable because Map is not allowed in Singletons","The outer if (instance == null) check is illegal syntax in the Java Memory Model"],ans:0,
 exp:`Without volatile, instruction reordering can assign instance before the constructor finishes writing this.rates, exposing a null rates field to another thread. Prefer DI constructor injection, a holder class, or an enum—or add volatile.`},

{id:'javapatterns-d-06',title:`Fraud checks stopped running after a new compliance filter was deployed`,
 symptom:`Chain order: AuthHandler -> ComplianceHandler -> FraudHandler
Zero fraud blocks recorded since Tuesday's deploy despite known test fraud cards
AuthHandler and ComplianceHandler metrics both show normal request counts`,
 file:`ComplianceHandler.java`,lang:`java`,code:`public final class ComplianceHandler implements ValidationHandler {
  @Override
  public Optional<String> handle(OrderCommand cmd, Chain next) {
    if (sanctionsList.contains(cmd.customerId())) {
      return Optional.of("SANCTIONED");
    }
    return Optional.empty(); // look here: never delegates to next.proceed(cmd)
  }
}`,
 opts:["FraudHandler threw an exception that Chain of Responsibility converts into Optional.empty()","ComplianceHandler returned empty instead of calling next.proceed(cmd)","Optional.empty() signals a fatal rejection that aborts the entire pipeline in Java","Chain of Responsibility executes handlers in reverse alphabetical order by class name"],ans:1,
 exp:`Returning Optional.empty() directly tells the caller validation succeeded without ever invoking next.proceed(cmd), silently bypassing FraudHandler and every later link in the chain.`},

{id:'javapatterns-d-07',title:`Tenant B received Tenant A's private invoice from the gateway cache`,
 symptom:`Tenant A fetches invoice #881 -> 200 OK (cached under key "881")
Tenant B requests invoice #881 -> 200 OK with Tenant A's PDF!
AuthzDecorator unit test passes in isolation and throws AccessDenied for Tenant B`,
 file:`GatewayWiring.java`,lang:`java`,code:`InvoiceGateway gateway = new CacheDecorator(       // look here: cache wraps authz!
    new AuthzDecorator(
        new SqlInvoiceGateway(dataSource)),
    cache);`,
 opts:["SqlInvoiceGateway ignores tenant headers whenever a DataSource connection pool is reused","AuthzDecorator must be a JDK Dynamic Proxy rather than a Decorator to check tenants","CacheDecorator wraps AuthzDecorator, serving hits before authorisation runs","Java decorators execute from innermost to outermost before any method body starts"],ans:2,
 exp:`Because CacheDecorator sits outside AuthzDecorator, a cache hit returns immediately without ever invoking AuthzDecorator. Put AuthzDecorator outermost AND include tenantId in the cache key.`},

{id:'javapatterns-d-08',title:`NullPointerException in subclass hook before the constructor even finished`,
 symptom:`new StripeSettlement(apiKey) throws NullPointerException on apiKey.trim()
apiKey passed to the constructor was non-null ("sk_live_123")
Stack trace enters configureEndpoint() from inside SettlementTemplate.<init>`,
 file:`SettlementTemplate.java`,lang:`java`,code:`public abstract class SettlementTemplate {
  protected SettlementTemplate() {
    configureEndpoint(); // look here: overridable hook called from constructor
  }
  protected abstract void configureEndpoint();
}
public final class StripeSettlement extends SettlementTemplate {
  private final String apiKey;
  public StripeSettlement(String apiKey) { this.apiKey = apiKey; }
  @Override protected void configureEndpoint() { use(apiKey.trim()); }
}`,
 opts:["final fields in Java subclasses cannot be read inside protected methods","Java evaluates super() after subclass field assignments, clearing apiKey back to null","The trim() method throws NullPointerException on strings containing underscores","Superclass constructor invokes overridable hook before subclass fields init"],ans:3,
 exp:`Effective Java Item 19: constructors must never invoke overridable methods. SettlementTemplate() runs before StripeSettlement assigns this.apiKey, so apiKey is still null. Use composition instead of Template Method.`},

{id:'javapatterns-d-09',title:`Concurrent checkouts applied the wrong customer's discount percentage`,
 symptom:`VIP customer ($200) and regular customer ($200) check out simultaneously
Regular customer intermittently receives 20% off; VIP occasionally receives 0%
Both requests share one Spring-injected TieredDiscountStrategy bean`,
 file:`TieredDiscountStrategy.java`,lang:`java`,code:`@Component
public class TieredDiscountStrategy implements DiscountStrategy {
  private BigDecimal activeRate; // look here: mutable shared field on singleton strategy
  public void setRate(BigDecimal rate) { this.activeRate = rate; }
  @Override public BigDecimal apply(BigDecimal subtotal) {
    return subtotal.multiply(activeRate);
  }
}`,
 opts:["Shared Strategy bean holds mutable per-request state across threads","BigDecimal.multiply() mutates the subtotal argument in place under concurrent load","Spring @Component beans create a new instance per call, losing activeRate","Functional interfaces cannot be implemented by classes that declare private fields"],ans:0,
 exp:`A shared Strategy must be stateless (immutable). Storing per-request activeRate in an instance field creates a race condition between concurrent threads; pass rate as a parameter or return an immutable per-rate lambda.`},

{id:'javapatterns-d-10',title:`New Chargeback state silently paid out refunds instead of failing compilation`,
 symptom:`Added record Chargeback(String id, BigDecimal amt) to sealed interface OrderState
Code compiled with 0 errors and shipped to production
Every Chargeback was silently treated as "already settled" and skipped alerting`,
 file:`OrderStateReporter.java`,lang:`java`,code:`String summarize(OrderState state) {
  return switch (state) {
    case Draft d      -> "pending";
    case Authorized a -> "held";
    case Paid p       -> "settled";
    default           -> "settled"; // look here: catch-all default defeats exhaustiveness
  };
}`,
 opts:["Java 21 sealed interfaces only enforce exhaustiveness on enum types, not records","The default branch absorbed Chargeback silently, bypassing compiler checks","Adding a new record to a sealed interface requires recompiling the entire JDK","Switch expressions ignore any permitted subtype declared in the same source file"],ans:1,
 exp:`Including a catch-all default branch tells javac that any future subtype is already handled, disabling exhaustiveness checking. List every permitted state explicitly (including Cancelled and Chargeback) and remove default.`}
];
