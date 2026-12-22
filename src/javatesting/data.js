/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'junit5-arch',short:'JUnit 5 engine',title:`JUnit 5 architecture: Platform, Jupiter and Vintage`,
 body:[
  `JUnit 5 is not a single JAR—it is three modular layers: [[JUnit Platform]] (the foundation and Launcher API that Maven Surefire, Gradle, and IDEs talk to), [[JUnit Jupiter]] (the modern programming model and TestEngine for [[@Test]], [[@Nested]], [[@ParameterizedTest]], and Extensions), and [[JUnit Vintage]] (a compatibility TestEngine that runs legacy JUnit 3 and JUnit 4 tests on the same Platform).`,
  `Because build tools integrate with the Platform [[TestEngine]] SPI rather than hardcoding one framework, a team can migrate a large JUnit 4 codebase incrementally. Add [[junit-jupiter]] for new tests and keep [[junit-vintage-engine]] on the test runtime classpath until the last JUnit 4 class is retired, while watching imports carefully so a file does not mix [[org.junit.Test]] with [[org.junit.jupiter.api.Test]].`],
 analogy:`Think of JUnit Platform as a power strip, and Jupiter and Vintage as two appliances plugged into it—both draw power through the same socket while speaking their own internal language.`,
 codes:[
  {file:'Instead of: mixing JUnit 4 and JUnit 5 imports in one build without Platform wiring',lang:'xml',code:`<!-- Missing junit-vintage-engine or mixing org.junit.Test with @ExtendWith -->
<dependency>
  <groupId>junit</groupId>
  <artifactId>junit</artifactId>
  <version>4.13.2</version>
</dependency>`},
  {file:'Try: JUnit 5 BOM with Jupiter and optional Vintage engine for migration',lang:'xml',code:`<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.junit</groupId>
      <artifactId>junit-bom</artifactId>
      <version>5.11.4</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
<dependencies>
  <dependency>
    <groupId>org.junit.jupiter</groupId>
    <artifactId>junit-jupiter</artifactId>
    <scope>test</scope>
  </dependency>
  <dependency>
    <groupId>org.junit.vintage</groupId>
    <artifactId>junit-vintage-engine</artifactId>
    <scope>test</scope>
  </dependency>
</dependencies>`}],
 say:`JUnit 5 splits test launching (Platform) from authoring (Jupiter) and JUnit 4 compatibility (Vintage), which lets build tools run legacy and modern tests side by side during incremental migrations.`},

{id:'lifecycle',short:'Lifecycle & @Nested',title:`Test lifecycle, @BeforeEach, @Nested and @TestInstance`,
 body:[
  `By default, JUnit Jupiter uses [[Lifecycle.PER_METHOD]]: it constructs a brand-new instance of the test class before every [[@Test]] method, executes [[@BeforeEach]], runs the test, and runs [[@AfterEach]]. That guarantees instance fields cannot leak state from one test into another, eliminating order-dependent failures. Class-level hooks [[@BeforeAll]] and [[@AfterAll]] run once per class and must be [[static]] under the default lifecycle.`,
  `[[@Nested]] inner classes group related scenarios (like "when cart is empty" vs "when promo is applied") with shared outer setup and inner [[@BeforeEach]] hooks, turning test reports into readable specifications with [[@DisplayName]]. Switching to [[@TestInstance(Lifecycle.PER_CLASS)]] reuses one test instance across all methods—useful for expensive read-only fixtures or non-static [[@BeforeAll]]—but demands strict resetting of mutable fields in [[@BeforeEach]].`],
 analogy:`PER_METHOD gives every chef a freshly washed cutting board before each dish; PER_CLASS reuses one board all evening, so you must wipe it down yourself between recipes.`,
 codes:[
  {file:'Instead of: shared mutable state with PER_CLASS and no reset',lang:'java',code:`@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CartTest {
    private final List<String> items = new ArrayList<>(); // leaks across tests!
    @Test void addsFirstItem() { items.add("book"); assertThat(items).hasSize(1); }
    @Test void startsEmpty() { assertThat(items).isEmpty(); } // fails if run second
}`},
  {file:'Try: default PER_METHOD isolation with @Nested scenarios',lang:'java',code:`@DisplayName("ShoppingCart")
class CartTest {
    private ShoppingCart cart;
    @BeforeEach void setUp() { cart = new ShoppingCart(); }

    @Nested @DisplayName("when empty")
    class WhenEmpty {
        @Test void totalIsZero() { assertThat(cart.totalCents()).isZero(); }
    }
    @Nested @DisplayName("after adding an item")
    class AfterAddingItem {
        @BeforeEach void addBook() { cart.add("book", 1200); }
        @Test void computesSubtotal() { assertThat(cart.totalCents()).isEqualTo(1200); }
    }
}`}],
 say:`I keep JUnit 5's default PER_METHOD lifecycle for automatic state isolation, use @Nested classes to structure scenario preconditions cleanly, and only opt into PER_CLASS when sharing immutable expensive setup.`},

{id:'parameterized',short:'Parameterized tests',title:`Parameterized tests: @CsvSource, @MethodSource and @EnumSource`,
 body:[
  `Copy-pasting the same test ten times with different numbers bloats suites and makes missing edge cases hard to spot. [[@ParameterizedTest]] runs one test method once per argument row, giving each invocation its own fresh lifecycle, isolation, and report entry. For simple scalar tables (strings, ints, BigDecimals, enums), [[@CsvSource]] or [[@CsvFileSource]] keeps the entire decision table compact and readable right above the assertion.`,
  `When inputs are domain objects, collections, or expected exception types, [[@MethodSource]] points to a static factory returning [[Stream<Arguments>]], while [[@EnumSource]] iterates over enum constants with optional [[mode = EXCLUDE]]. Never combine [[@Test]] and [[@ParameterizedTest]] on the same method—Jupiter treats them as two separate test descriptors and fails parameter resolution on the [[@Test]] invocation.`],
 analogy:`A parameterized test is a truth table wired directly to an automated verifier: every row gets its own green or red light without duplicating the wiring.`,
 codes:[
  {file:'Instead of: one @Test with a for-loop that stops at the first failure',lang:'java',code:`@Test
void calculatesShipping() {
    int[][] cases = {{0, 500}, {4999, 500}, {5000, 0}, {10000, 0}};
    for (int[] c : cases) {
        assertThat(shipping.feeFor(c[0])).isEqualTo(c[1]); // hides later failures
    }
}`},
  {file:'Try: @ParameterizedTest with @CsvSource and readable display names',lang:'java',code:`@ParameterizedTest(name = "subtotal={0} cents -> fee={1} cents")
@CsvSource({
    "0,     500",
    "4999,  500",
    "5000,    0",
    "10000,   0"
})
void calculatesShippingBoundary(int subtotalCents, int expectedFee) {
    assertThat(shipping.feeFor(subtotalCents)).isEqualTo(expectedFee);
}`}],
 say:`I use @ParameterizedTest with @CsvSource for scalar boundary tables and @MethodSource for rich domain objects so every case runs in isolation and fails with its exact inputs.`},

{id:'extensions',short:'Custom Extensions',title:`JUnit 5 Extension Model: composable lifecycle callbacks`,
 body:[
  `JUnit 4 forced you to pick one [[@RunWith]] runner per test class and juggle [[@Rule]] and [[@ClassRule]]. JUnit 5 replaces both with a single composable [[Extension]] API: one test class can combine [[@ExtendWith(MockitoExtension.class)]], [[@ExtendWith(SpringExtension.class)]], and your own timing, database, or clock extensions cleanly. Use [[@RegisterExtension]] on a field when the extension needs constructor arguments like a fixed timestamp or port number.`,
  `Extensions hook into fine-grained interfaces—[[BeforeEachCallback]], [[AfterEachCallback]], [[BeforeTestExecutionCallback]], [[ParameterResolver]], and [[TestExecutionExceptionHandler]]. Never store per-test mutable state in fields on the extension class itself, because extensions can be shared across parallel tests; store state in [[ExtensionContext.Store]] keyed by a [[Namespace]] so JUnit cleans it up automatically.`],
 analogy:`Extensions are middleware interceptors for your tests: you can stack logging, mock injection, and fixed-clock resolution without them stepping on each other.`,
 codes:[
  {file:'Instead of: mutable field on an Extension class (unsafe in parallel runs)',lang:'java',code:`class TimingExtension implements BeforeTestExecutionCallback, AfterTestExecutionCallback {
    private long startedAt; // race condition under parallel execution!
    public void beforeTestExecution(ExtensionContext ctx) { startedAt = System.nanoTime(); }
    public void afterTestExecution(ExtensionContext ctx) { log(System.nanoTime() - startedAt); }
}`},
  {file:'Try: thread-safe ExtensionContext.Store with a scoped Namespace',lang:'java',code:`class TimingExtension implements BeforeTestExecutionCallback, AfterTestExecutionCallback {
    private static final ExtensionContext.Namespace NS =
        ExtensionContext.Namespace.create(TimingExtension.class);

    @Override public void beforeTestExecution(ExtensionContext ctx) {
        ctx.getStore(NS).put("start", System.nanoTime());
    }
    @Override public void afterTestExecution(ExtensionContext ctx) {
        long elapsedMs = (System.nanoTime() - ctx.getStore(NS).remove("start", long.class)) / 1_000_000;
        ctx.publishReportEntry("elapsedMs", String.valueOf(elapsedMs));
    }
}`}],
 say:`JUnit 5 Extensions compose cleanly via @ExtendWith or @RegisterExtension, and I always keep per-test extension state inside ExtensionContext.Store so parallel runs stay thread-safe.`},

{id:'mockito-doubles',short:'Mocks & Spies',title:`Mockito test doubles: mock, spy, stubbing and verification`,
 body:[
  `A Mockito [[mock]] creates a hollow proxy where every method returns a safe default ([[0]], [[false]], empty collection, or [[null]]) unless stubbed with [[when(...).thenReturn(...)]]. A [[spy]] wraps a real object so unstubbed methods run real code while selected methods can be overridden or verified. Always register [[@ExtendWith(MockitoExtension.class)]] so Mockito manages lifecycle and annotations cleanly.`,
  `Spies have a classic trap: calling [[when(spy.fetchRate()).thenReturn(1.2)]] actually invokes the real [[fetchRate()]] method first (potentially hitting the network or throwing an NPE) before Mockito intercepts the call. For spies and [[void]] methods, always use the inverted [[doReturn(1.2).when(spy).fetchRate()]] syntax. Likewise, when using argument matchers like [[any()]] or [[eq()]], every argument in that call must be a matcher—never mix raw literals with matchers.`],
 analogy:`A mock is a cardboard cutout that only speaks the lines you script; a spy is a real actor wearing a wire—if you ask them to rehearse with when(), they will actually perform the scene first.`,
 codes:[
  {file:'Instead of: when() on a spy and mixing raw values with matchers',lang:'java',code:`when(priceSpy.fetchLiveFx("EUR")).thenReturn(1.10); // executes real fetchLiveFx("EUR")!
verify(gateway).charge("ord-1", any());            // throws InvalidUseOfMatchersException`},
  {file:'Try: doReturn() for spies and consistent matchers on every parameter',lang:'java',code:`doReturn(1.10).when(priceSpy).fetchLiveFx("EUR");  // bypasses real method cleanly
verify(gateway).charge(eq("ord-1"), any(Money.class));`}],
 say:`I prefer plain mocks over spies, use doReturn().when() whenever I must stub a spy or void method, and wrap every literal in eq() whenever any argument in a stub or verify uses a matcher.`},

{id:'mockito-strict',short:'Strict stubbing',title:`Strict stubbing, ArgumentCaptor and BDDMockito`,
 body:[
  `[[@ExtendWith(MockitoExtension.class)]] turns on [[Strictness.STRICT_STUBS]] by default. Strict stubbing catches two subtle test bugs automatically: [[UnnecessaryStubbingException]] when a test defines a stub that is never called (dead setup), and [[PotentialStubbingProblem]] when production code calls a stubbed method with different arguments than expected instead of silently returning [[null]]. Resist the urge to silence strictness with [[Strictness.LENIENT]]—fix the misplaced stub instead.`,
  `Pair strict stubbing with [[BDDMockito]] ([[given(...).willReturn(...)]] and [[then(...).should()]]) so the Arrange-Act-Assert flow reads naturally as Given-When-Then without colliding with Java's [[when]] keyword conventions. When verifying complex outgoing payloads (like an HTTP request DTO or domain event), capture the object with [[@Captor ArgumentCaptor<T>]] and run fluent AssertJ assertions on its fields rather than writing brittle custom matchers.`],
 analogy:`Strict stubbing is a stage manager who flags both unused props left on set and actors reading the wrong cue, instead of letting the play stumble forward silently.`,
 codes:[
  {file:'Instead of: lenient stubs and broad any() verifications that miss bugs',lang:'java',code:`@MockitoSettings(strictness = Strictness.LENIENT)
class BillingTest {
    @BeforeEach void setup() { when(gateway.charge(any(), any())).thenReturn(ok()); }
    @Test void sendsInvoice() {
        service.bill(order);
        verify(mailer).send(any()); // never checks recipient, subject, or amount!
    }
}`},
  {file:'Try: strict BDDMockito + ArgumentCaptor + AssertJ payload inspection',lang:'java',code:`@ExtendWith(MockitoExtension.class)
class BillingTest {
    @Mock PaymentGateway gateway;
    @Mock Mailer mailer;
    @Captor ArgumentCaptor<Email> emailCaptor;

    @Test void sendsReceiptWithTransactionId() {
        given(gateway.charge("ord-7", Money.usd(2500))).willReturn(approved("tx-88"));
        service.bill(order("ord-7", 2500));
        then(mailer).should().send(emailCaptor.capture());
        assertThat(emailCaptor.getValue().body()).contains("tx-88");
    }
}`}],
 say:`I keep MockitoExtension strict stubbing enabled so dead stubs and argument mismatches fail loudly, and I use ArgumentCaptor with AssertJ to verify outgoing boundary payloads.`},

{id:'avoid-overmocking',short:'Avoid over-mocking',title:`Avoiding over-mocking: test behavior, not implementation`,
 body:[
  `The fastest way to make a Java test suite hated is mocking every collaborator and asserting every internal method call with [[verify]] and [[verifyNoMoreInteractions]]. Those "change-detector" tests pass when the code is wrong (because the mocks return whatever you told them) and shatter on harmless refactors like extracting a helper class or switching from two repository lookups to one batch query.`,
  `Follow the boundary rule: instantiate real value objects, domain entities, and pure services directly; use lightweight in-memory fakes for stateful ports like repositories; and reserve Mockito mocks for true architectural boundaries (payment gateways, email providers, external REST clients). Stub queries (methods returning data) and verify only observable outputs or side-effecting commands crossing a boundary.`],
 analogy:`Testing a car by checking that the accelerator pulls cable #3 and opens valve #7 breaks whenever you upgrade to drive-by-wire; test that pressing the pedal accelerates the car smoothly.`,
 codes:[
  {file:'Instead of: mocking domain value objects and verifying internal call order',lang:'java',code:`@Test void calculatesTotal() {
    LineItem item = mock(LineItem.class);
    when(item.subtotal()).thenReturn(1000);
    service.price(List.of(item));
    verify(taxHelper).lookupRate("US");           // brittle internal detail!
    verifyNoMoreInteractions(taxHelper, item);
}`},
  {file:'Try: real domain objects and an in-memory fake, asserting observable state',lang:'java',code:`@Test void calculatesTotalWithUsSalesTax() {
    Order order = Order.of(List.of(new LineItem("SKU-1", 2, Money.usd(500))));
    PricingResult result = pricingService.price(order, Country.US);
    assertThat(result.total()).isEqualTo(Money.usd(1080));
}`}],
 say:`I use real domain objects and lightweight fakes internally, mock only external I/O boundaries, and assert observable return values or persisted state rather than internal call sequences.`},

{id:'assertj-fluent',short:'AssertJ fluent',title:`AssertJ fluent assertions: extracting, tuple and rich diffs`,
 body:[
  `JUnit's built-in [[assertTrue(list.size() == 2 && ...)]] prints only "expected: <true> but was: <false>" when a CI build breaks. [[AssertJ]] replaces generic booleans with strongly typed fluent assertions ([[assertThat(actual)...]]) tailored to strings, numbers, [[Optional]], maps, and collections, producing clear expected-vs-actual diffs that often diagnose a bug without opening a debugger.`,
  `For collections of objects, [[extracting(...)]] and [[tuple(...)]] let you assert multiple properties in one readable statement without implementing brittle [[equals]] on every DTO. Distinguish [[containsExactly]] (same elements in exact order), [[containsExactlyInAnyOrder]] (same multiset, any order), and [[contains]] (subset check), and attach [[as("...")]] context labels when asserting inside helper methods.`],
 analogy:`assertTrue is a smoke alarm that just beeps; AssertJ is a diagnostic panel that prints "kitchen toaster slot 2 is 240 C, expected 180 C".`,
 codes:[
  {file:'Instead of: opaque assertTrue and manual loops over lists',lang:'java',code:`assertTrue(lines.size() == 2);
assertEquals("SKU-1", lines.get(0).sku());
assertEquals(2, lines.get(0).qty()); // stops early, verbose, poor diffs`},
  {file:'Try: AssertJ extracting + tuple with exact collection semantics',lang:'java',code:`assertThat(lines)
    .as("invoice line items")
    .extracting(InvoiceLine::sku, InvoiceLine::qty, InvoiceLine::cents)
    .containsExactly(
        tuple("SKU-1", 2, 1000),
        tuple("SKU-2", 1, 2500)
    );`}],
 say:`I standardize on AssertJ for readable, type-safe assertions—especially extracting with tuple and containsExactlyInAnyOrder—so CI failures point straight to the mismatched field.`},

{id:'assertj-advanced',short:'Exceptions & Soft',title:`AssertJ exceptions, recursive comparison and SoftAssertions`,
 body:[
  `AssertJ shines on three patterns that standard JUnit assertions handle awkwardly. First, [[assertThatThrownBy(() -> ...)]] or [[assertThatExceptionOfType(DomainException.class).isThrownBy(...)]] verifies exception type, message substring, cause, and custom fields in one fluent chain—and always fails if no exception is thrown. Second, [[usingRecursiveComparison().ignoringFields("id", "createdAt")]] compares deep object graphs field-by-field without forcing production classes to override [[equals]].`,
  `Third, when checking five fields of a complex aggregate or API response, normal assertions abort on the first mismatch. [[SoftAssertions.assertSoftly(softly -> ...)]] evaluates every check inside the lambda and reports all failures together in a single [[AssertJMultipleAssertionsError]]. Always ensure every [[assertThat(...)]] call ends with a terminal check ([[isEqualTo]], [[hasSize]], etc.)—a bare [[assertThat(x);]] compiles and silently passes.`],
 analogy:`Standard assertions stop grading an exam at the first wrong question; SoftAssertions grades the whole paper and hands back every mistake in one pass.`,
 codes:[
  {file:'Instead of: try/catch exception tests and abort-on-first-field checks',lang:'java',code:`try {
    service.refund("ord-9", -50);
    fail("expected exception");
} catch (IllegalArgumentException e) {
    assertTrue(e.getMessage().contains("positive"));
}`},
  {file:'Try: assertThatThrownBy, recursive comparison and SoftAssertions',lang:'java',code:`assertThatThrownBy(() -> service.refund("ord-9", -50))
    .isInstanceOf(IllegalArgumentException.class)
    .hasMessageContaining("positive");

assertThat(actualDto)
    .usingRecursiveComparison()
    .ignoringFields("id", "createdAt")
    .isEqualTo(expectedDto);

SoftAssertions.assertSoftly(softly -> {
    softly.assertThat(receipt.status()).isEqualTo(PAID);
    softly.assertThat(receipt.totalCents()).isEqualTo(5000);
    softly.assertThat(receipt.currency()).isEqualTo("USD");
});`}],
 say:`I use assertThatThrownBy for exception contracts, usingRecursiveComparison to ignore generated IDs and timestamps, and SoftAssertions.assertSoftly to surface all field mismatches in one CI run.`},

{id:'spring-slices',short:'Spring slice tests',title:`Spring Boot slice tests: @WebMvcTest and @DataJpaTest`,
 body:[
  `Booting the entire [[@SpringBootTest]] ApplicationContext for every controller or repository test drags in message brokers, schedulers, and dozens of unrelated beans. Spring Boot slice annotations load only one architectural slice: [[@WebMvcTest(OrderController.class)]] boots MVC routing, JSON serialization, Bean Validation, filters, and [[@ControllerAdvice]] so you can test HTTP contracts via [[MockMvc]] while mocking services with [[@MockitoBean]] (Spring Boot 3.4+, replacing [[@MockBean]]).`,
  `[[@DataJpaTest]] loads only JPA entities, repositories, Hibernate, and transaction rollback per test, plus [[TestEntityManager]] for flushing and clearing the persistence context (crucial so your query actually hits SQL instead of Hibernate's first-level L1 cache). Protect Spring's [[TestContext]] cache: avoid sprinkling [[@DirtiesContext]] or unique [[@MockitoBean]] combinations across dozens of classes, because every distinct context configuration forces a cold Spring restart.`],
 analogy:`@SpringBootTest starts the whole factory just to check if the front reception desk answers the phone; @WebMvcTest powers on only the reception desk.`,
 codes:[
  {file:'Instead of: @SpringBootTest + @DirtiesContext just to test validation',lang:'java',code:`@SpringBootTest
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class OrderControllerTest { // boots entire app & throws away context on every test!
    @Autowired OrderController controller;
}`},
  {file:'Try: fast @WebMvcTest slice verifying routing, JSON and 400 ProblemDetail',lang:'java',code:`@WebMvcTest(OrderController.class)
class OrderControllerWebTest {
    @Autowired MockMvc mvc;
    @MockitoBean OrderService orderService;

    @Test void rejectsEmptyItemsWith400() throws Exception {
        mvc.perform(post("/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"customer\":\"\",\"items\":[]}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.title").value("Validation failed"));
    }
}`}],
 say:`I use @WebMvcTest to test HTTP serialization and validation and @DataJpaTest with flush-and-clear to verify JPA queries, while keeping shared test configurations so Spring's TestContext cache stays hot.`},

{id:'testcontainers',short:'Testcontainers',title:`Real infrastructure with Testcontainers over H2 lies`,
 body:[
  `In-memory H2 databases start quickly, but they silently diverge from PostgreSQL and MySQL on native SQL, [[JSONB]] operators, partial unique indexes, lock semantics, and Flyway/Liquibase migrations. [[Testcontainers]] spins up real, ephemeral Docker containers (PostgreSQL, Kafka, Redis) directly from JUnit 5 via [[@Testcontainers]] and [[@Container]], and Spring Boot 3.1+ [[@ServiceConnection]] wires JDBC URLs and credentials automatically without boilerplate [[@DynamicPropertySource]] methods.`,
  `To keep container startup overhead low across a whole test suite, prefer a shared singleton container declared in an abstract base class (started once per JVM and cleaned up by Ryuk) instead of starting a brand-new PostgreSQL container per test class. Combine [[@DataJpaTest]] with [[@AutoConfigureTestDatabase(replace = Replace.NONE)]] so Spring Boot does not silently swap your Testcontainers Postgres back to an embedded H2 database.`],
 analogy:`Testing PostgreSQL migrations on H2 is like rehearsing a submarine launch in a swimming pool—everything floats until you meet real water pressure.`,
 codes:[
  {file:'Instead of: H2 pretending to be PostgreSQL',lang:'props',code:`spring.datasource.url=jdbc:h2:mem:testdb;MODE=PostgreSQL
# Passes locally, fails in prod on JSONB operators or ON CONFLICT DO UPDATE`},
  {file:'Try: @DataJpaTest with singleton Testcontainers PostgreSQL and @ServiceConnection',lang:'java',code:`@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class OrderRepositoryPgTest {
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES =
        new PostgreSQLContainer<>("postgres:16-alpine");

    static { POSTGRES.start(); } // shared singleton across test classes

    @Autowired OrderRepository repo;
    @Autowired TestEntityManager em;
}`}],
 say:`I never trust H2 to validate production SQL or Flyway migrations; I run @DataJpaTest with Replace.NONE against a shared singleton Testcontainers PostgreSQL instance wired via @ServiceConnection.`},

{id:'determinism-pyramid',short:'Clock & Pyramid',title:`Deterministic time, randomness and a resilient test pyramid`,
 body:[
  `Flaky tests destroy engineering trust faster than missing tests. The top three causes of Java test flakiness are ambient system time ([[Instant.now()]], [[LocalDate.now()]]), unseeded randomness ([[UUID.randomUUID()]], [[Math.random()]]), and arbitrary [[Thread.sleep(...)]] waits for async work. Fix all three by injecting [[java.time.Clock]] (passing [[Clock.fixed(...)]] in tests), injecting a [[Supplier<UUID>]] or seeded [[RandomGenerator]], and polling async conditions with [[Awaitility]] instead of sleeping.`,
  `Balance feedback speed with confidence using a healthy test pyramid: a wide base of fast, isolated unit tests (milliseconds, no Spring or Docker), a focused middle of slice and Testcontainers integration tests verifying SQL, JSON, and serialization boundaries, and a thin top of end-to-end journey tests. Tag slow suites with [[@Tag("integration")]] so local runs finish in seconds while CI verifies every layer.`],
 analogy:`A test pyramid is like medical diagnostics: fast blood tests catch 90% of issues in minutes, targeted scans inspect specific organs, and full-body MRIs are reserved for critical end-to-end journeys.`,
 codes:[
  {file:'Instead of: ambient system clock and brittle Thread.sleep waits',lang:'java',code:`boolean isExpired() { return LocalDate.now().isAfter(dueDate); } // flakes at midnight!
// In test:
publisher.publishAsync(event);
Thread.sleep(500); // slow on fast CI, flaky on loaded CI
assertThat(consumer.received()).hasSize(1);`},
  {file:'Try: injected Clock.fixed and Awaitility condition polling',lang:'java',code:`boolean isExpired() { return LocalDate.now(clock).isAfter(dueDate); }
// In test:
Clock fixed = Clock.fixed(Instant.parse("2026-04-15T00:00:00Z"), ZoneOffset.UTC);
assertThat(new Invoice(dueDate, fixed).isExpired()).isTrue();

await().atMost(Duration.ofSeconds(2)).untilAsserted(() ->
    assertThat(consumer.received()).hasSize(1));`}],
 say:`I eliminate flakiness at the root by injecting Clock and ID suppliers, using Awaitility instead of Thread.sleep, and keeping a wide unit-test base backed by targeted Testcontainers integration tests.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Set up JUnit 5 lifecycle and @Nested domain specs`,
 what:`Configure Gradle with the JUnit Platform and write your first unit spec for OrderPricing using default PER_METHOD isolation, @BeforeEach, @DisplayName, and @Nested contexts. Predict how many instances JUnit creates for two nested test methods.`,
 files:[{name:`build.gradle`,lang:`java`,code:`plugins {
    id 'java'
}
dependencies {
    testImplementation platform('org.junit:junit-bom:5.11.4')
    testImplementation 'org.junit.jupiter:junit-jupiter'
    testImplementation 'org.assertj:assertj-core:3.26.3'
    testImplementation 'org.mockito:mockito-junit-jupiter:5.14.2'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}
tasks.named('test') {
    useJUnitPlatform()
}`},
  {name:`OrderPricingTest.java`,lang:`java`,code:`@DisplayName("OrderPricing")
class OrderPricingTest {
    private OrderPricing pricing;

    @BeforeEach
    void setUp() {
        pricing = new OrderPricing(TaxRate.percent(8));
    }

    @Nested
    @DisplayName("when cart has standard items")
    class StandardCart {
        private Cart cart;

        @BeforeEach
        void fillCart() {
            cart = Cart.empty().add("BOOK", 2, 1500);
        }

        @Test
        @DisplayName("computes subtotal plus tax in cents")
        void computesTotalWithTax() {
            assertThat(pricing.totalCents(cart)).isEqualTo(3240);
        }

        @Test
        @DisplayName("stays isolated when another test mutates its cart")
        void isolatesCartMutation() {
            cart.add("PEN", 1, 500);
            assertThat(cart.itemCount()).isEqualTo(3);
        }
    }
}`}],
 hood:`Gradle's useJUnitPlatform() hands discovery to the JUnit Platform Launcher, which invokes the Jupiter TestEngine. Because Lifecycle.PER_METHOD is the default, Jupiter constructs a fresh OrderPricingTest and StandardCart instance for each @Test, running the outer @BeforeEach before the nested @BeforeEach so mutating cart in one test never leaks into the other.`,
 run:{cmd:`$ ./gradlew test --tests OrderPricingTest --info
> Task :test
OrderPricing > when cart has standard items > computes subtotal plus tax in cents() PASSED (18 ms)
OrderPricing > when cart has standard items > isolatesCartMutation() PASSED (2 ms)

2 tests completed, 0 failed`}},

{title:`Cover boundary tables with @ParameterizedTest`,
 what:`Replace repetitive tier-discount tests with @ParameterizedTest using @CsvSource for numeric thresholds and @MethodSource for domain objects. Predict how many total JUnit invocations appear in the test report.`,
 files:[{name:`DiscountPolicyTest.java`,lang:`java`,code:`class DiscountPolicyTest {
    private final DiscountPolicy policy = new DiscountPolicy();

    @ParameterizedTest(name = "tier={0}, subtotal={1} -> discount={2}")
    @CsvSource({
        "STANDARD,  4999,    0",
        "STANDARD,  5000,  250",
        "GOLD,      4999,  500",
        "GOLD,     10000, 1500"
    })
    void appliesTierThresholds(Tier tier, int subtotalCents, int expectedDiscount) {
        int actual = policy.discountCents(tier, subtotalCents);
        assertThat(actual).isEqualTo(expectedDiscount);
    }

    @ParameterizedTest(name = "invalid input: {0}")
    @MethodSource("invalidCouponCases")
    void rejectsInvalidCoupons(String label, Coupon coupon, String expectedReason) {
        assertThatThrownBy(() -> policy.applyCoupon(5000, coupon))
            .isInstanceOf(InvalidCouponException.class)
            .hasMessageContaining(expectedReason);
    }

    static Stream<Arguments> invalidCouponCases() {
        return Stream.of(
            Arguments.of("expired code", Coupon.expired("SAVE10"), "expired"),
            Arguments.of("negative percent", Coupon.percent("BAD", -5), "positive"),
            Arguments.of("above 100%", Coupon.percent("FREE200", 120), "exceed 100")
        );
    }
}`}],
 hood:`Jupiter expands the @CsvSource table into 4 independent invocations and @MethodSource into 3 more—7 total isolated test runs. Each row receives type conversion (String to Tier enum and int) and renders its custom display name in CI logs so a failing edge case stands out immediately.`,
 run:{cmd:`$ ./gradlew test --tests DiscountPolicyTest --info
DiscountPolicyTest > appliesTierThresholds > tier=STANDARD, subtotal=4999 -> discount=0 PASSED
DiscountPolicyTest > appliesTierThresholds > tier=STANDARD, subtotal=5000 -> discount=250 PASSED
DiscountPolicyTest > appliesTierThresholds > tier=GOLD, subtotal=4999 -> discount=500 PASSED
DiscountPolicyTest > appliesTierThresholds > tier=GOLD, subtotal=10000 -> discount=1500 PASSED
DiscountPolicyTest > rejectsInvalidCoupons > invalid input: expired code PASSED
DiscountPolicyTest > rejectsInvalidCoupons > invalid input: negative percent PASSED
DiscountPolicyTest > rejectsInvalidCoupons > invalid input: above 100% PASSED

7 tests completed, 0 failed`}},

{title:`Make time and IDs deterministic with Clock injection`,
 what:`Refactor InvoiceGenerator so it takes java.time.Clock and a Supplier<String> ID generator instead of calling LocalDate.now() or UUID.randomUUID(), then verify exact due dates and invoice numbers across timezones.`,
 files:[{name:`InvoiceGenerator.java`,lang:`java`,code:`public final class InvoiceGenerator {
    private final Clock clock;
    private final Supplier<String> idSupplier;

    public InvoiceGenerator(Clock clock, Supplier<String> idSupplier) {
        this.clock = Objects.requireNonNull(clock);
        this.idSupplier = Objects.requireNonNull(idSupplier);
    }

    public Invoice issue(String customerId, int amountCents) {
        LocalDate issuedOn = LocalDate.now(clock);
        LocalDate dueOn = issuedOn.plusDays(30);
        return new Invoice("INV-" + idSupplier.get(), customerId, amountCents, issuedOn, dueOn);
    }
}`},
  {name:`InvoiceGeneratorTest.java`,lang:`java`,code:`class InvoiceGeneratorTest {
    private static final Clock FIXED_CLOCK =
        Clock.fixed(Instant.parse("2026-03-15T10:00:00Z"), ZoneOffset.UTC);

    @Test
    void stampsDeterministicIdAndThirtyDayDueDate() {
        InvoiceGenerator generator = new InvoiceGenerator(FIXED_CLOCK, () -> "0042");

        Invoice invoice = generator.issue("cust-7", 9900);

        assertThat(invoice.id()).isEqualTo("INV-0042");
        assertThat(invoice.issuedOn()).isEqualTo(LocalDate.of(2026, 3, 15));
        assertThat(invoice.dueOn()).isEqualTo(LocalDate.of(2026, 4, 14));
    }
}`}],
 hood:`By passing Clock as a constructor dependency (bound to Clock.systemUTC() in Spring production config), LocalDate.now(clock) reads the injected instant and zone rather than the OS clock. Tests now behave identically at 23:59 UTC, on leap days, and on laptops in any timezone without static mocking.`,
 run:{cmd:`$ TZ=Asia/Tokyo ./gradlew test --tests InvoiceGeneratorTest --info
InvoiceGeneratorTest > stampsDeterministicIdAndThirtyDayDueDate() PASSED (9 ms)
# Re-run in America/New_York produces the exact same 2026-04-14 due date

1 test completed, 0 failed`}},

{title:`Write rich AssertJ collection, recursive and soft assertions`,
 what:`Verify a multi-line OrderSummary using AssertJ extracting with tuple, usingRecursiveComparison ignoring generated fields, and SoftAssertions.assertSoftly so every mismatch is reported together.`,
 files:[{name:`OrderSummaryAssertTest.java`,lang:`java`,code:`class OrderSummaryAssertTest {
    @Test
    void verifiesLineItemsAndSummaryWithRichDiffs() {
        OrderSummary summary = OrderSummary.build("ord-9", List.of(
            new LineItem("SKU-BOOK", 2, 1500),
            new LineItem("SKU-MUG", 1, 1200)
        ));

        assertThat(summary.lines())
            .as("priced order lines")
            .extracting(LineItem::sku, LineItem::qty, LineItem::lineTotalCents)
            .containsExactly(
                tuple("SKU-BOOK", 2, 3000),
                tuple("SKU-MUG", 1, 1200)
            );

        OrderSummary expected = OrderSummary.expected("ord-9", 4200, "USD");
        assertThat(summary)
            .usingRecursiveComparison()
            .ignoringFields("generatedId", "createdAt", "lines")
            .isEqualTo(expected);

        SoftAssertions.assertSoftly(softly -> {
            softly.assertThat(summary.totalCents()).isEqualTo(4200);
            softly.assertThat(summary.currency()).isEqualTo("USD");
            softly.assertThat(summary.status()).isEqualTo(OrderStatus.READY);
        });
    }
}`}],
 hood:`extracting + tuple projects each record into a comparable tuple without requiring a custom equals implementation, while usingRecursiveComparison walks object graphs field by field and skips nondeterministic fields. SoftAssertions collects all assertion failures inside the lambda before throwing a single combined report.`,
 run:{cmd:`$ ./gradlew test --tests OrderSummaryAssertTest --info
OrderSummaryAssertTest > verifiesLineItemsAndSummaryWithRichDiffs() PASSED (14 ms)
# If totalCents, currency, and status all differed, SoftAssertions would list all 3 diffs in one run

1 test completed, 0 failed`}},

{title:`Isolate external boundaries with strict Mockito and ArgumentCaptor`,
 what:`Test CheckoutService using @ExtendWith(MockitoExtension.class), BDDMockito (given/willReturn/then/should), and @Captor to verify the exact receipt payload sent across the external gateway boundary.`,
 files:[{name:`CheckoutServiceTest.java`,lang:`java`,code:`@ExtendWith(MockitoExtension.class)
class CheckoutServiceTest {
    @Mock PaymentGateway paymentGateway;
    @Mock ReceiptMailer receiptMailer;
    @Captor ArgumentCaptor<ReceiptEmail> emailCaptor;

    private CheckoutService service;

    @BeforeEach
    void setUp() {
        Clock fixed = Clock.fixed(Instant.parse("2026-03-15T10:00:00Z"), ZoneOffset.UTC);
        service = new CheckoutService(paymentGateway, receiptMailer, fixed);
    }

    @Test
    void chargesGatewayAndSendsReceiptWithTransactionId() {
        Cart cart = Cart.of("ada@acme.io", new LineItem("PRO-PLAN", 1, 5000));
        given(paymentGateway.charge("ada@acme.io", 5000))
            .willReturn(PaymentResult.approved("tx-901"));

        OrderReceipt receipt = service.checkout(cart);

        assertThat(receipt.transactionId()).isEqualTo("tx-901");
        then(receiptMailer).should().send(emailCaptor.capture());
        assertThat(emailCaptor.getValue())
            .extracting(ReceiptEmail::to, ReceiptEmail::txId, ReceiptEmail::amountCents)
            .containsExactly("ada@acme.io", "tx-901", 5000);
    }

    @Test
    void rejectsEmptyCartWithoutTouchingGateway() {
        assertThatThrownBy(() -> service.checkout(Cart.empty("ada@acme.io")))
            .isInstanceOf(EmptyCartException.class);
        then(paymentGateway).shouldHaveNoInteractions();
    }
}`}],
 hood:`MockitoExtension initializes @Mock and @Captor fields and runs under Strictness.STRICT_STUBS. Because the paymentGateway stub lives only inside the happy-path test (not in @BeforeEach), the empty-cart test triggers zero UnnecessaryStubbingException errors and explicitly verifies the gateway was never called.`,
 run:{cmd:`$ ./gradlew test --tests CheckoutServiceTest --info
CheckoutServiceTest > chargesGatewayAndSendsReceiptWithTransactionId() PASSED (41 ms)
CheckoutServiceTest > rejectsEmptyCartWithoutTouchingGateway() PASSED (4 ms)

2 tests completed, 0 failed`}},

{title:`Prefer an in-memory fake over a spy or over-specified mock`,
 what:`Replace brittle repository mocking with a tiny InMemoryOrderRepository fake so fulfillment tests verify real state transitions and stay green through internal service refactors.`,
 files:[{name:`InMemoryOrderRepository.java`,lang:`java`,code:`final class InMemoryOrderRepository implements OrderRepository {
    private final Map<String, Order> store = new LinkedHashMap<>();

    @Override
    public Order save(Order order) {
        store.put(order.id(), order);
        return order;
    }

    @Override
    public Optional<Order> findById(String id) {
        return Optional.ofNullable(store.get(id));
    }

    @Override
    public List<Order> findByStatus(OrderStatus status) {
        return store.values().stream()
            .filter(o -> o.status() == status)
            .toList();
    }
}`},
  {name:`OrderFulfillmentTest.java`,lang:`java`,code:`class OrderFulfillmentTest {
    private InMemoryOrderRepository repo;
    private OrderFulfillmentService service;

    @BeforeEach
    void setUp() {
        repo = new InMemoryOrderRepository();
        service = new OrderFulfillmentService(repo);
    }

    @Test
    void marksPaidOrderAsShippedAndPersistsTrackingNumber() {
        repo.save(Order.paid("ord-11", 5000));

        service.ship("ord-11", "TRK-778");

        Order saved = repo.findById("ord-11").orElseThrow();
        assertThat(saved.status()).isEqualTo(OrderStatus.SHIPPED);
        assertThat(saved.trackingNumber()).isEqualTo("TRK-778");
        assertThat(repo.findByStatus(OrderStatus.SHIPPED)).hasSize(1);
    }
}`}],
 hood:`Instead of stubbing findById and asserting save(any()) with Mockito, the fake executes real Map storage in microseconds. Even if OrderFulfillmentService later switches from findById + save to a single transactional helper, the test stays green because it checks observable persisted state.`,
 run:{cmd:`$ ./gradlew test --tests OrderFulfillmentTest --info
OrderFulfillmentTest > marksPaidOrderAsShippedAndPersistsTrackingNumber() PASSED (6 ms)

1 test completed, 0 failed`}},

{title:`Build a reusable JUnit 5 Extension with ParameterResolver`,
 what:`Author a custom FixedClockExtension that injects a deterministic Clock directly into test method parameters and records elapsed timing in ExtensionContext.Store so multiple test classes can reuse it cleanly.`,
 files:[{name:`FixedClockExtension.java`,lang:`java`,code:`public final class FixedClockExtension
        implements ParameterResolver, BeforeTestExecutionCallback, AfterTestExecutionCallback {
    private static final ExtensionContext.Namespace NS =
        ExtensionContext.Namespace.create(FixedClockExtension.class);
    private final Clock clock;

    public FixedClockExtension(String isoInstant) {
        this.clock = Clock.fixed(Instant.parse(isoInstant), ZoneOffset.UTC);
    }

    @Override
    public boolean supportsParameter(ParameterContext pCtx, ExtensionContext eCtx) {
        return pCtx.getParameter().getType().equals(Clock.class);
    }

    @Override
    public Object resolveParameter(ParameterContext pCtx, ExtensionContext eCtx) {
        return clock;
    }

    @Override
    public void beforeTestExecution(ExtensionContext ctx) {
        ctx.getStore(NS).put("start", System.nanoTime());
    }

    @Override
    public void afterTestExecution(ExtensionContext ctx) {
        long ms = (System.nanoTime() - ctx.getStore(NS).remove("start", long.class)) / 1_000_000;
        ctx.publishReportEntry("durationMs", String.valueOf(ms));
    }
}`},
  {name:`SubscriptionRenewalTest.java`,lang:`java`,code:`class SubscriptionRenewalTest {
    @RegisterExtension
    static final FixedClockExtension CLOCK_EXT =
        new FixedClockExtension("2026-01-31T09:00:00Z");

    @Test
    void renewsMonthlyPlanAtEndOfFebruaryWithoutOverflow(Clock clock) {
        Subscription sub = Subscription.startedOn(LocalDate.now(clock));

        LocalDate nextBilling = sub.nextRenewalDate();

        assertThat(nextBilling).isEqualTo(LocalDate.of(2026, 2, 28));
    }
}`}],
 hood:`@RegisterExtension lets tests pass constructor arguments ("2026-01-31T09:00:00Z") to the extension. Jupiter's ParameterResolver injects the Clock argument into the test method, while ExtensionContext.Store keeps timing metadata isolated per test invocation and safe under parallel execution.`,
 run:{cmd:`$ ./gradlew test --tests SubscriptionRenewalTest --info
SubscriptionRenewalTest > renewsMonthlyPlanAtEndOfFebruaryWithoutOverflow(Clock) PASSED
  ReportEntry: durationMs=3

1 test completed, 0 failed`}},

{title:`Verify HTTP contracts fast with Spring @WebMvcTest`,
 what:`Test OrderController routing, Jackson serialization, Bean Validation, and RFC 9457 ProblemDetail error responses using @WebMvcTest and MockMvc without booting the database or service graph.`,
 files:[{name:`OrderControllerWebTest.java`,lang:`java`,code:`@WebMvcTest(OrderController.class)
class OrderControllerWebTest {
    @Autowired MockMvc mvc;
    @MockitoBean CheckoutService checkoutService;

    @Test
    void returns201AndLocationHeaderForValidCheckout() throws Exception {
        given(checkoutService.checkout(any()))
            .willReturn(new OrderReceipt("ord-42", "tx-901", OrderStatus.PAID));

        mvc.perform(post("/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"ada@acme.io\",\"sku\":\"PRO-PLAN\",\"qty\":1}"))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", "/v1/orders/ord-42"))
            .andExpect(jsonPath("$.transactionId").value("tx-901"));
    }

    @Test
    void returns400ProblemDetailWhenQtyIsZero() throws Exception {
        mvc.perform(post("/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"ada@acme.io\",\"sku\":\"PRO-PLAN\",\"qty\":0}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value("qty must be at least 1"));
    }
}`}],
 hood:`@WebMvcTest boots only the web slice (DispatcherServlet, Jackson, Bean Validation, OrderController, and ExceptionHandler), skipping JPA repositories and external clients. MockMvc runs the full HTTP servlet dispatch in memory in under a second while @MockitoBean stubs the service boundary.`,
 run:{cmd:`$ ./gradlew test --tests OrderControllerWebTest --info
Started OrderControllerWebTest in 0.78 seconds (process running for 1.42)
OrderControllerWebTest > returns201AndLocationHeaderForValidCheckout() PASSED (84 ms)
OrderControllerWebTest > returns400ProblemDetailWhenQtyIsZero() PASSED (19 ms)

2 tests completed, 0 failed`}},

{title:`Validate real SQL and migrations with @DataJpaTest and Testcontainers`,
 what:`Test a native PostgreSQL upsert query and unique constraint using @DataJpaTest, Replace.NONE, TestEntityManager flush-and-clear, and a singleton PostgreSQLContainer wired by @ServiceConnection.`,
 files:[{name:`OrderRepositoryPgTest.java`,lang:`java`,code:`@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Tag("integration")
class OrderRepositoryPgTest {
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES =
        new PostgreSQLContainer<>("postgres:16-alpine");

    static {
        POSTGRES.start();
    }

    @Autowired OrderRepository repo;
    @Autowired TestEntityManager em;

    @Test
    void enforcesIdempotencyKeyUniquenessInRealPostgres() {
        int first = repo.upsertIdempotent("ord-77", "idem-abc", 5000);
        int duplicate = repo.upsertIdempotent("ord-77", "idem-abc", 5000);
        em.flush();
        em.clear(); // bypass Hibernate L1 cache so findById executes real SQL

        assertThat(first).isEqualTo(1);
        assertThat(duplicate).isZero();
        assertThat(repo.findById("ord-77")).isPresent()
            .get().extracting(OrderEntity::amountCents).isEqualTo(5000);
    }
}`}],
 hood:`Replace.NONE stops Spring Boot from swapping PostgreSQL for H2, and @ServiceConnection binds the container's JDBC URL automatically. Calling em.flush() and em.clear() evicts Hibernate's first-level cache so findById truly reads back from PostgreSQL, proving both the native ON CONFLICT clause and the Flyway schema migration.`,
 run:{cmd:`$ ./gradlew test --tests OrderRepositoryPgTest --info
Container postgres:16-alpine started in PT1.42S
Flyway: Successfully applied 4 migrations to schema "public"
OrderRepositoryPgTest > enforcesIdempotencyKeyUniquenessInRealPostgres() PASSED (62 ms)

1 test completed, 0 failed`}},

{title:`Organize the test pyramid with @Tag and parallel JUnit execution`,
 what:`Enable parallel execution for stateless unit tests via junit-platform.properties and split fast unit runs from tagged integration and end-to-end journey tests so developers keep a sub-second local loop.`,
 files:[{name:`src/test/resources/junit-platform.properties`,lang:`props`,code:`junit.jupiter.execution.parallel.enabled = true
junit.jupiter.execution.parallel.mode.default = same_thread
junit.jupiter.execution.parallel.mode.classes.default = concurrent
junit.jupiter.execution.parallel.config.strategy = dynamic
junit.jupiter.execution.parallel.config.dynamic.factor = 1.0
junit.jupiter.testinstance.lifecycle.default = per_method`},
  {name:`CheckoutJourneyIT.java`,lang:`java`,code:`@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Tag("integration")
class CheckoutJourneyIT {
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES =
        new PostgreSQLContainer<>("postgres:16-alpine");

    static { POSTGRES.start(); }

    @Autowired TestRestTemplate http;

    @Test
    void createsOrderAndReadsItBackOverRealHttp() {
        ResponseEntity<OrderReceipt> created = http.postForEntity(
            "/v1/orders", new CreateOrderReq("ada@acme.io", "PRO-PLAN", 1), OrderReceipt.class);

        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody()).isNotNull();
        assertThat(created.getBody().status()).isEqualTo(OrderStatus.PAID);
    }
}`}],
 hood:`Running test classes concurrently (while keeping methods within a class on the same_thread by default) speeds up pure unit tests safely because PER_METHOD isolation avoids shared state. Tagging container and @SpringBootTest suites with @Tag("integration") lets developers run fast unit tests locally in under a second while CI executes both unit and integration tiers.`,
 run:{cmd:`$ ./gradlew unitTest   # excludes @Tag("integration")
240 unit tests completed in 0.9 s, 0 failed

$ ./gradlew integrationTest   # includes @Tag("integration")
35 slice & Testcontainers tests + 5 E2E journeys completed in 36.2 s, 0 failed`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'javatesting-q-01',short:`JUnit 5 layers`,q:`Which JUnit 5 module lets a project run legacy JUnit 4 tests alongside new JUnit 5 tests in the same build?`,
 opts:[
  `junit-vintage-engine on the JUnit Platform`,
  `junit-jupiter-params, which automatically translates JUnit 4 @Rule classes`,
  `junit-platform-commons, which replaces the JVM classloader for old runners`,
  `junit-jupiter-migrationsupport, which executes all @RunWith classes directly`
 ],ans:0,
 exp:`JUnit Platform runs multiple TestEngine implementations side by side: Jupiter executes JUnit 5 tests, and junit-vintage-engine executes JUnit 3 and JUnit 4 tests during incremental migration.`},

{id:'javatesting-q-02',short:`Default lifecycle`,q:`Under JUnit 5's default Lifecycle.PER_METHOD, how many instances of a test class with 4 @Test methods does Jupiter create?`,
 opts:[
  `1 shared instance for the whole class, reusing all instance fields`,
  `4 fresh instances, one per @Test method`,
  `2 instances: one for @BeforeAll hooks and one for all @Test methods`,
  `5 instances: one per method plus an extra parent instance for @AfterAll`
 ],ans:1,
 exp:`PER_METHOD constructs a brand-new test instance before each @Test invocation so instance fields never leak state across tests.`},

{id:'javatesting-q-03',short:`@TestInstance risk`,q:`When you annotate a class with @TestInstance(Lifecycle.PER_CLASS), what new obligation do you take on?`,
 opts:[
  `Every @BeforeAll and @AfterAll method must be declared static and public`,
  `You can no longer use @Nested inner classes or @ParameterizedTest methods`,
  `Mutable instance fields must be explicitly reset in @BeforeEach`,
  `Mockito mocks cannot be injected and must be created inside static blocks`
 ],ans:2,
 exp:`PER_CLASS reuses one test instance across all test methods (allowing non-static @BeforeAll), which means any mutable field left dirty by one test will corrupt later tests unless reset in @BeforeEach.`},

{id:'javatesting-q-04',short:`@ParameterizedTest`,q:`What happens if you place both @Test and @ParameterizedTest on the same JUnit 5 method that accepts parameters?`,
 opts:[
  `Jupiter merges the annotations and runs each argument row once as expected`,
  `The compiler rejects the class because both annotations are mutually exclusive`,
  `Jupiter ignores @ParameterizedTest and injects null values for every parameter`,
  `Runs the rows and fails an extra @Test with ParameterResolutionException`
 ],ans:3,
 exp:`@ParameterizedTest is already a test template annotation—never add @Test beside it, or Jupiter discovers the method twice and fails when no ParameterResolver can supply arguments for the @Test run.`},

{id:'javatesting-q-05',short:`@MethodSource`,q:`When is @MethodSource a better choice than @CsvSource for a @ParameterizedTest?`,
 opts:[
  `When test inputs are complex domain objects or expected exception classes`,
  `Whenever a test has more than two primitive integer arguments per row`,
  `Only when the test class uses @TestInstance(Lifecycle.PER_CLASS) for static state`,
  `When you need JUnit to run every row inside one shared test instance`
 ],ans:0,
 exp:`@CsvSource excels for concise scalar tables, while @MethodSource returns Stream<Arguments> so you can pass constructed domain objects, lists, or lambdas cleanly.`},

{id:'javatesting-q-06',short:`Extension state`,q:`Why should a custom JUnit 5 Extension store per-test data in ExtensionContext.Store instead of an instance field?`,
 opts:[
  `Java forbids non-final fields inside classes implementing Extension interfaces`,
  `Extensions can be shared in parallel runs; Store is scoped and safe`,
  `ExtensionContext.Store automatically serializes fields to disk between CI builds`,
  `Instance fields on an Extension are cleared by Jupiter before afterEach runs`
 ],ans:1,
 exp:`JUnit can reuse extension instances across concurrent executions. Storing values in ExtensionContext.Store under a Namespace isolates per-test state and handles cleanup automatically.`},

{id:'javatesting-q-07',short:`Stubbing a spy`,q:`Why should you write doReturn(x).when(spy).fetch() instead of when(spy.fetch()).thenReturn(x) on a Mockito spy?`,
 opts:[
  `when(...).thenReturn(...) is deprecated and removed in Mockito 5 for all doubles`,
  `doReturn(...) enables strict stubbing whereas when(...) switches the spy to lenient mode`,
  `when(spy.fetch()) calls the real fetch() method before stubbing it`,
  `doReturn(...) skips type checking so you can return unrelated objects from any spy`
 ],ans:2,
 exp:`Because Java evaluates method arguments before calling when(...), spy.fetch() executes real production code first—potentially throwing an exception or hitting I/O. doReturn().when(spy).fetch() avoids calling the real method.`},

{id:'javatesting-q-08',short:`Strict stubbing`,q:`Under @ExtendWith(MockitoExtension.class), a @BeforeEach stubs gateway.charge(...) but one error-path test returns early without calling gateway. What happens?`,
 opts:[
  `Mockito silently marks the stub as optional because it lives inside @BeforeEach`,
  `The test passes with a console warning unless verifyNoMoreInteractions is added`,
  `Mockito automatically invokes gateway.charge(...) during afterEach to satisfy the stub`,
  `Mockito fails the test with UnnecessaryStubbingException`
 ],ans:3,
 exp:`MockitoExtension uses Strictness.STRICT_STUBS by default. Unused stubs fail the test with UnnecessaryStubbingException so dead setup is moved into the specific tests that need it.`},

{id:'javatesting-q-09',short:`Matcher mixing`,q:`What error does Mockito throw for verify(gateway).charge("ord-1", any(Money.class))?`,
 opts:[
  `InvalidUseOfMatchersException because raw values and matchers cannot be mixed`,
  `UnnecessaryStubbingException because any(Money.class) is too broad under strict mode`,
  `PotentialStubbingProblem because Money.class must be wrapped in an ArgumentCaptor`,
  `ClassCastException because String literals cannot be converted to ArgumentMatcher`
 ],ans:0,
 exp:`Mockito records matchers on a thread-local stack; if any argument uses a matcher, every argument in that stub or verify call must use a matcher (e.g., eq("ord-1")).`},

{id:'javatesting-q-10',short:`ArgumentCaptor`,q:`What is the primary advantage of using ArgumentCaptor with AssertJ when verifying a mock call?`,
 opts:[
  `It makes Mockito run the real implementation of the collaborator method automatically`,
  `You can assert individual fields of the outgoing payload with clear AssertJ diffs`,
  `It removes the need to annotate the test class with @ExtendWith(MockitoExtension.class)`,
  `It lets you stub private static methods on final domain classes without refactoring`
 ],ans:1,
 exp:`Capturing the real object passed to a boundary mock lets you run readable AssertJ assertions on specific fields instead of writing fragile custom matchers or relying on equals().`},

{id:'javatesting-q-11',short:`Over-mocking`,q:`Which collaborator is usually the worst candidate to replace with a Mockito mock in a domain unit test?`,
 opts:[
  `An external Stripe payment gateway client making live HTTPS calls`,
  `An SMTP email sender that dispatches transactional receipts over the network`,
  `A pure Money or LineItem value object inside the same domain module`,
  `A third-party shipping-rate REST client with strict rate limits and API keys`
 ],ans:2,
 exp:`Mocking pure domain value objects adds ceremony and couples tests to implementation details. Instantiate real domain objects and reserve mocks for external I/O boundaries.`},

{id:'javatesting-q-12',short:`AssertJ extracting`,q:`What does assertThat(items).extracting(Item::sku, Item::qty).containsExactlyInAnyOrder(tuple("A", 1), tuple("B", 2)) verify?`,
 opts:[
  `That items contains at least those two tuples, ignoring any extra rows in the list`,
  `That items has those two tuples in that exact index order and fails if reversed`,
  `That Item overrides equals and hashCode using sku and qty in the production class`,
  `That items has exactly those two (sku, qty) pairs in any order`
 ],ans:3,
 exp:`extracting + tuple projects fields without relying on equals(), and containsExactlyInAnyOrder checks that the collection has the exact same elements (no extras, no missing) regardless of order.`},

{id:'javatesting-q-13',short:`SoftAssertions`,q:`Why choose SoftAssertions.assertSoftly(...) over plain assertThat(...) calls when checking five properties of a DTO?`,
 opts:[
  `It evaluates every assertion and reports all mismatches in one failure`,
  `It automatically retries flaky assertions up to three times before failing the build`,
  `It skips null checks so partially populated DTOs do not throw NullPointerException`,
  `It runs each assertion on a separate parallel thread to speed up large test classes`
 ],ans:0,
 exp:`Plain assertions halt at the first failure, hiding mistakes 2 through 5. SoftAssertions.assertSoftly collects every failure inside the block and prints them together.`},

{id:'javatesting-q-14',short:`Recursive diff`,q:`How can AssertJ compare two DTOs field-by-field while ignoring generated id values, even when equals() is not overridden?`,
 opts:[
  `assertThat(a).isSameAs(b).ignoringNullFields()`,
  `assertThat(a).usingRecursiveComparison().ignoringFields("id").isEqualTo(b)`,
  `assertThat(a).hasSameHashCodeAs(b).excludingFields("id", "createdAt").strict()`,
  `assertThat(a).isEqualToIgnoringGivenFields(b, "id", "createdAt").strictlyTyped()`
 ],ans:1,
 exp:`usingRecursiveComparison() compares object graphs recursively by field value and supports ignoringFields(...) cleanly without touching production equals() methods.`},

{id:'javatesting-q-15',short:`@WebMvcTest`,q:`Which components does a Spring Boot @WebMvcTest(OrderController.class) slice load?`,
 opts:[
  `The entire Spring Boot application, including JPA repositories and embedded databases`,
  `Only the raw OrderController Java class, bypassing Jackson and Bean Validation`,
  `MVC routing, Jackson, validation, filters and OrderController—not services or repos`,
  `Only Spring Security and the Flyway migration runner, mocking the servlet container`
 ],ans:2,
 exp:`@WebMvcTest boots only the web layer so MockMvc tests run fast; collaborators like OrderService must be provided as @MockitoBean mocks.`},

{id:'javatesting-q-16',short:`@DataJpaTest L1`,q:`In a @DataJpaTest, why call TestEntityManager.flush() and clear() between saving an entity and querying it back?`,
 opts:[
  `Because PostgreSQL drops uncommitted tables unless clear() closes the transaction`,
  `Because JUnit 5 cannot roll back transactions unless Hibernate's L1 cache is empty`,
  `Because Testcontainers stops the database container if flush() is omitted in a test`,
  `To force SQL execution and read from the DB instead of Hibernate's L1 cache`
 ],ans:3,
 exp:`Without flush() and clear(), findById() can return the in-memory managed entity from Hibernate's first-level cache without ever running your SQL SELECT or verifying DB constraints.`},

{id:'javatesting-q-17',short:`Testcontainers`,q:`When using @DataJpaTest with Testcontainers PostgreSQL, why add @AutoConfigureTestDatabase(replace = Replace.NONE)?`,
 opts:[
  `To stop Spring Boot from replacing your PostgreSQL container with H2`,
  `To disable Flyway migrations so Hibernate generates an empty in-memory schema`,
  `To instruct Testcontainers to download the latest Postgres image on every test method`,
  `To prevent Spring from rolling back transactions after each repository test completes`
 ],ans:0,
 exp:`By default, @DataJpaTest replaces any configured DataSource with an embedded database like H2. Setting replace = Replace.NONE keeps your Testcontainers PostgreSQL DataSource active.`},

{id:'javatesting-q-18',short:`Context caching`,q:`What most commonly causes a Spring Boot test suite to boot dozens of slow ApplicationContexts in CI?`,
 opts:[
  `Using @Nested test classes inside pure JUnit 5 unit tests without Spring annotations`,
  `Sprinkling @DirtiesContext and unique @MockitoBean sets across many test classes`,
  `Enabling JUnit 5's default PER_METHOD lifecycle on standard @WebMvcTest classes`,
  `Declaring a static singleton PostgreSQLContainer shared by an abstract base class`
 ],ans:1,
 exp:`Spring caches ApplicationContexts by configuration key. Every unique combination of @MockitoBean/@MockBean, active profiles, or properties—or any @DirtiesContext—forces a fresh Spring startup.`},

{id:'javatesting-q-19',short:`Clock injection`,q:`A subscription renewal test flakes around midnight UTC because production code calls LocalDate.now(). What is the cleanest fix?`,
 opts:[
  `Configure Maven Surefire to rerun failing tests three times automatically in CI`,
  `Add Thread.sleep(1000) before calling the service so the JVM clock stabilizes`,
  `Inject java.time.Clock and pass Clock.fixed(...) in tests`,
  `Skip date-sensitive assertions whenever LocalTime.now() is within an hour of midnight`
 ],ans:2,
 exp:`Injecting java.time.Clock makes time an explicit, deterministic dependency. Production wires Clock.systemUTC() while tests pass Clock.fixed(...) for reproducible behavior everywhere.`},

{id:'javatesting-q-20',short:`Async waits`,q:`How should a Java integration test wait for an asynchronous Kafka consumer to process a message without becoming slow or flaky?`,
 opts:[
  `Call Thread.sleep(5000) so the consumer always has plenty of time to finish`,
  `Spin in an unbounded while(true) loop until the CI job hits its 30-minute timeout`,
  `Mock the Kafka broker and assert directly against the producer's local byte array`,
  `Poll the expected condition with Awaitility using a bounded timeout`
 ],ans:3,
 exp:`Awaitility polls an assertion at short intervals until it passes or a clear timeout expires, finishing in milliseconds when fast while remaining resilient under CI load.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'javatesting-d-01',title:`UnnecessaryStubbingException on an error-path test`,
 symptom:`org.mockito.exceptions.misusing.UnnecessaryStubbingException:
Unnecessary stubbings detected.
Clean & maintainable test code requires zero unnecessary code.
Following stubbings are unnecessary:
  1. -> at CheckoutServiceTest.setUp(CheckoutServiceTest.java:19)`,
 file:`CheckoutServiceTest.java`,lang:`java`,code:`@ExtendWith(MockitoExtension.class)
class CheckoutServiceTest {
    @Mock PaymentGateway gateway;
    @BeforeEach void setUp() {
        given(gateway.charge(any(), any())).willReturn(ok()); // look here: unused by guard tests
    }
    @Test void rejectsNegativeAmount() {
        assertThatThrownBy(() -> service.charge(-100)).isInstanceOf(IllegalArgumentException.class);
    }
}`,
 opts:[
  `Strict stubbing flagged the @BeforeEach stub that the guard test never called`,
  `MockitoExtension does not support BDDMockito given(...) inside @BeforeEach hooks`,
  `assertThatThrownBy catches UnnecessaryStubbingException and rethrows it as a failure`,
  `PaymentGateway must be annotated with @Spy rather than @Mock when stubbed in setUp`
 ],ans:0,
 exp:`MockitoExtension enables strict stubbing by default. Move scenario-specific stubs out of @BeforeEach and into the individual tests (or @Nested classes) that actually exercise them.`},

{id:'javatesting-d-02',title:`NullPointerException triggered while stubbing a Mockito spy`,
 symptom:`java.lang.NullPointerException: Cannot invoke "HttpClient.send(...)" because "this.http" is null
  at FxService.fetchLiveRate(FxService.java:24)
  at FxServiceTest.stubbedRateWorks(FxServiceTest.java:14)`,
 file:`FxServiceTest.java`,lang:`java`,code:`@Test void stubbedRateWorks() {
    FxService spy = spy(new FxService(null));
    when(spy.fetchLiveRate("EUR")).thenReturn(1.12); // look here: real method runs before when()
    assertThat(spy.convert(100, "EUR")).isEqualTo(112);
}`,
 opts:[
  `Mockito spies cannot wrap objects whose constructor accepts null arguments in Java 21`,
  `when(spy.fetchLiveRate(...)) invokes the real method first; use doReturn().when(spy)`,
  `The spy must be declared as a static field so Mockito intercepts methods before instantiation`,
  `AssertJ isEqualTo triggered a second live HTTP call while comparing boxed Integer values`
 ],ans:1,
 exp:`Java evaluates spy.fetchLiveRate("EUR") before passing its result to when(...), running the real method on the spy. Use doReturn(1.12).when(spy).fetchLiveRate("EUR")—or better yet, inject a mock HTTP boundary instead of spying.`},

{id:'javatesting-d-03',title:`Tests pass individually but fail randomly when run together`,
 symptom:`CartSpec > emptyCartHasZeroItems() FAILED
  Expecting empty but was: [LineItem[sku=BOOK, qty=1]]
(Passes when run alone via --tests CartSpec.emptyCartHasZeroItems)`,
 file:`CartSpec.java`,lang:`java`,code:`@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CartSpec {
    private final Cart cart = new Cart(); // look here: one shared instance for all tests

    @Test void addsBook() { cart.add("BOOK", 1); assertThat(cart.items()).hasSize(1); }
    @Test void emptyCartHasZeroItems() { assertThat(cart.items()).isEmpty(); }
}`,
 opts:[
  `JUnit 5 runs @Test methods in reverse alphabetical order whenever AssertJ is on the classpath`,
  `Cart must be marked volatile so Jupiter flushes mutations between sequential test methods`,
  `PER_CLASS reuses one test instance, so addsBook() leaked state into cart`,
  `final fields in JUnit 5 test classes are automatically converted into static shared singletons`
 ],ans:2,
 exp:`Lifecycle.PER_CLASS reuses one CartSpec instance across all methods, so cart carried the item added by addsBook(). Remove PER_CLASS to restore PER_METHOD isolation, or reset cart in @BeforeEach.`},

{id:'javatesting-d-04',title:`InvalidUseOfMatchersException on a Mockito verification`,
 symptom:`org.mockito.exceptions.misusing.InvalidUseOfMatchersException:
Invalid use of argument matchers!
2 matchers expected, 1 recorded:
-> at BillingServiceTest.chargesCustomer(BillingServiceTest.java:21)`,
 file:`BillingServiceTest.java`,lang:`java`,code:`@Test void chargesCustomer() {
    service.charge("ord-5", 2500);
    verify(gateway).charge("ord-5", anyInt()); // look here: raw String mixed with matcher
}`,
 opts:[
  `anyInt() cannot match primitive int parameters when strict stubbing is enabled on the class`,
  `verify(gateway) requires BDDMockito then(gateway).should() whenever matchers are present`,
  `The method charge() was called twice, so Mockito expects times(2) before anyInt()`,
  `A raw literal was mixed with a matcher; wrap "ord-5" in eq("ord-5")`
 ],ans:3,
 exp:`In Mockito, matchers are all-or-nothing per invocation. Either pass all raw values (verify(gateway).charge("ord-5", 2500)) or wrap literals with eq(...) alongside anyInt().`},

{id:'javatesting-d-05',title:`CI build turns red every night right after 00:00 UTC`,
 symptom:`InvoiceTest > isNotOverdueOnIssueDate() FAILED (00:04 UTC on Linux CI runner)
  Expecting value to be false but was true
(Passes all afternoon on developer laptops in UTC-5)`,
 file:`Invoice.java`,lang:`java`,code:`public boolean isOverdue() {
    return LocalDate.now().isAfter(dueDate); // look here: reads host system clock & timezone
}`,
 opts:[
  `Production code calls ambient LocalDate.now() instead of an injected Clock`,
  `AssertJ's isFalse() converts LocalDate values using the JVM locale instead of UTC`,
  `JUnit 5 shifts system clocks forward by one day during midnight parallel executions`,
  `Linux CI containers do not support java.time.LocalDate without a TZ environment variable`
 ],ans:0,
 exp:`Reading LocalDate.now() couples domain logic to the CI host's wall clock and timezone. Inject java.time.Clock (Clock.fixed(...) in tests, Clock.systemUTC() in production).`},

{id:'javatesting-d-06',title:`All repository tests pass locally, but production fails on SQL upsert`,
 symptom:`org.postgresql.util.PSQLException: ERROR: there is no unique or exclusion constraint
  matching the ON CONFLICT specification
(All 14 @DataJpaTest methods were green in CI using H2)`,
 file:`application-test.properties`,lang:`props`,code:`spring.datasource.url=jdbc:h2:mem:orders;MODE=PostgreSQL
spring.jpa.hibernate.ddl-auto=create-drop # look here: bypasses Flyway and real Postgres`,
 opts:[
  `TestEntityManager.flush() is disabled automatically when Hibernate runs against PostgreSQL`,
  `H2 with ddl-auto=create-drop masked a missing PostgreSQL Flyway unique index`,
  `Spring Data JPA does not support native SQL queries when @DataJpaTest is present`,
  `PostgreSQL requires @SpringBootTest instead of @DataJpaTest to parse ON CONFLICT clauses`
 ],ans:1,
 exp:`H2 plus Hibernate create-drop never ran the real Flyway migrations or PostgreSQL planner. Switch @DataJpaTest to Replace.NONE with Testcontainers PostgreSQL and Flyway.`},

{id:'javatesting-d-07',title:`Broken calculation passes CI with a green checkmark`,
 symptom:`OrderPricingTest > appliesTenPercentDiscount() PASSED (3 ms)
Production bug: pricing.totalCents(cart) returned 5000 instead of 4500, yet the test stayed green!`,
 file:`OrderPricingTest.java`,lang:`java`,code:`@Test void appliesTenPercentDiscount() {
    int total = pricing.totalCents(cartOf(5000), Coupon.TEN_PERCENT);
    assertThat(total); // look here: missing terminal assertion call!
}`,
 opts:[
  `AssertJ caches passing primitive integer assertions across builds unless clean is run`,
  `JUnit 5 ignores assertion errors thrown inside methods returning void without @DisplayName`,
  `assertThat(total) only builds an assertion object without checking any condition`,
  `Coupon.TEN_PERCENT is evaluated lazily, so AssertJ never triggers the discount computation`
 ],ans:2,
 exp:`assertThat(total) returns an AbstractIntegerAssert without asserting anything until you chain a terminal check like .isEqualTo(4500). Enable Error Prone or IDE CheckReturnValue inspections to catch dangling assertThat calls.`},

{id:'javatesting-d-08',title:`Parameterized test passes all CSV rows and still fails with ParameterResolutionException`,
 symptom:`TaxTest > appliesVat > 100 -> 20 PASSED
TaxTest > appliesVat > 200 -> 40 PASSED
TaxTest > appliesVat(int, int) FAILED
  ParameterResolutionException: No ParameterResolver registered for parameter [int arg0]`,
 file:`TaxTest.java`,lang:`java`,code:`@Test // look here: extra @Test beside @ParameterizedTest
@ParameterizedTest(name = "{0} -> {1}")
@CsvSource({"100, 20", "200, 40"})
void appliesVat(int net, int expectedVat) {
    assertThat(tax.vat(net)).isEqualTo(expectedVat);
}`,
 opts:[
  `@CsvSource values are always parsed as Strings unless @ConvertWith is added to each parameter`,
  `JUnit Jupiter requires @ExtendWith(ParameterResolverExtension.class) on every parameterized class`,
  `The display name pattern "{0} -> {1}" consumed both arguments before the method body ran`,
  `Combining @Test with @ParameterizedTest registers a second unparameterized test invocation`
 ],ans:3,
 exp:`@ParameterizedTest already marks the method as a test. Adding @Test creates a second plain test descriptor with no arguments, causing ParameterResolutionException. Delete @Test.`},

{id:'javatesting-d-09',title:`CI test suite slowed from 20 seconds to 6 minutes after adding 20 tests`,
 symptom:`Logs show "Started OrderApp in 4.8 seconds" repeated 42 times during one Gradle run.
CPU and memory spike while Spring repeatedly creates Hikari pools and Flyway checks.`,
 file:`InvoiceControllerIT.java`,lang:`java`,code:`@SpringBootTest
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS) // look here: evicts cache
class InvoiceControllerIT {
    @MockitoBean AuditClient auditClient;
}`,
 opts:[
  `@DirtiesContext and divergent @MockitoBean configs defeated Spring's TestContext cache`,
  `JUnit 5 parallel execution always boots one full Spring ApplicationContext per @Test method`,
  `HikariCP refuses to share connections across two classes unless @TestInstance(PER_CLASS) is set`,
  `Spring Boot 3 disables TestContext caching whenever AssertJ is declared as a test dependency`
 ],ans:0,
 exp:`Spring reuses ApplicationContexts across classes that share the same configuration. Remove @DirtiesContext, move controller/repo checks to @WebMvcTest/@DataJpaTest slices, and standardize @MockitoBean setups in a shared base class.`},

{id:'javatesting-d-10',title:`Renaming an internal helper breaks 24 unit tests with unchanged outputs`,
 symptom:`Wanted but not invoked:
  discountCalculator.lookupTierRate("GOLD");
Actual invocations have different signatures:
  discountCalculator.resolvePolicy(CustomerTier.GOLD);`,
 file:`CheckoutServiceTest.java`,lang:`java`,code:`@Test void appliesGoldDiscount() {
    given(discountCalculator.lookupTierRate("GOLD")).willReturn(15); // look here: mocks internal domain logic
    int total = checkoutService.price(goldOrder);
    verify(discountCalculator).lookupTierRate("GOLD");
    verifyNoMoreInteractions(discountCalculator);
}`,
 opts:[
  `Mockito cannot verify methods whose parameter type was refactored from String to an enum`,
  `The test over-mocked an internal domain collaborator instead of asserting final price`,
  `Strict stubbing forbids using verify() on any collaborator already configured with given()`,
  `JUnit 5 requires @Nested classes whenever a service delegates to a second domain helper`
 ],ans:1,
 exp:`DiscountCalculator is pure domain logic, not an external I/O boundary. Instantiate the real DiscountCalculator inside CheckoutServiceTest and assert the resulting price so internal refactors keep the suite green.`}
];
