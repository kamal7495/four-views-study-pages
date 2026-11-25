/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'why',short:'Why',title:'The problem Spring solves',
 body:[
  'Real applications are graphs of objects: a controller needs a service, the service needs a repository, the repository needs a data source. Written by hand, you own the construction order, the configuration and the shutdown.',
  'Spring takes over that job. Each class states what it needs, and the container builds the graph and hands each object its collaborators. That reversal is called Inversion of Control (IoC).'],
 analogy:'The container is a build system for objects. Your classes declare dependencies like a package manifest, and Spring resolves the graph the way a build tool orders modules.',
 codes:[{file:'Without a framework',code:`var dataSource = new HikariDataSource(config);
var repository = new BookRepository(dataSource);
var service    = new BookService(repository);
var controller = new BookController(service);
// ...and you still own threads, config files and shutdown`}],
 fin:`Trading and collateral services are object graphs with dozens of integrations (pricing, custodians, Calypso adapters). Letting the container own construction is what makes them testable: a reviewer should see constructors that declare collaborators, not code that builds them.`,
 say:'IoC means the framework creates and wires my objects. Dependency injection is how it hands them to me.'},

{id:'beans',short:'Beans',title:'Beans and the container',
 body:[
  'A bean is an object the container creates and manages. The container is the [[ApplicationContext]], which keeps beans by name and type.',
  'Mark your own classes with [[@Component]] or its specializations [[@Service]], [[@Repository]] and [[@Controller]]. For classes you cannot annotate, such as a library type, write a [[@Bean]] method inside a [[@Configuration]] class.'],
 analogy:'A typed registry: roughly a Map<Class, Object> with factories behind it, plus lifecycle hooks.',
 codes:[{file:'AppConfig.java',code:`@Configuration
class AppConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();   // library type, so no annotation on the class itself
    }
}`}],
 fin:`In a bank the classes you do not own are the ones that matter most: JDBC drivers, HTTP clients to the custodian, Kafka producers. Each becomes a [[@Bean]] with its timeouts and credentials set in one place, which is also where auditors will look.`,
 say:'@Component for my own classes, @Bean for classes I do not own.'},

{id:'di',short:'Injection',title:'Dependency injection',
 body:[
  'Prefer constructor injection. With a single constructor, Spring injects it without [[@Autowired]].',
  'Fields can be [[final]], the class works with a plain [[new]] in unit tests, and a missing or circular dependency fails at startup instead of at the first request.',
  'If two beans match one type, injection fails with [[NoUniqueBeanDefinitionException]]. Pick a default with [[@Primary]] or choose by name with [[@Qualifier]].'],
 analogy:'Constructor parameters are the class\'s declared interface to the outside world. Field injection hides them, like reading globals.',
 codes:[{file:'InvoiceService.java',code:`@Service
public class InvoiceService {

    private final TaxClient taxClient;

    public InvoiceService(TaxClient taxClient) {   // no @Autowired needed
        this.taxClient = taxClient;
    }
}

// In a unit test, no Spring at all:
var service = new InvoiceService(new FakeTaxClient());`}],
 fin:`Constructor injection is what lets you unit-test a margin calculation with a fake repository and a fixed clock, no container needed. Field injection hides dependencies and is the usual reason a service cannot be tested without Spring.`,
 say:'I use constructor injection because dependencies are explicit, final and testable without a container.'},

{id:'scope',short:'Scope',title:'Scope and lifecycle',
 body:[
  'Beans are singletons by default: one instance per container, shared by every thread. Keep them stateless or thread-safe. Other scopes include [[prototype]] (a new instance per injection) and web scopes such as [[request]] and [[session]].',
  'Lifecycle: the constructor runs, dependencies are injected, [[@PostConstruct]] runs, the bean serves, then [[@PreDestroy]] runs on shutdown.'],
 analogy:'The Singleton pattern with the container as owner instead of a static getInstance(). One per context, not one per JVM.',
 codes:[{file:'PriceCache.java',code:`@Service
public class PriceCache {

    // shared by every request thread, so it must be thread-safe
    private final Map<String, BigDecimal> prices = new ConcurrentHashMap<>();

    @PostConstruct
    void warmUp() { /* runs once, after injection */ }

    @PreDestroy
    void flush() { /* runs on shutdown */ }
}`}],
 fin:`A mutable field on a singleton is a classic production incident in trading systems: a cached rate or a running total shared across requests. Review every field on a [[@Service]]; it should be final and stateless.`,
 say:'Singleton beans are shared across requests, so a mutable field is a concurrency bug.'},

{id:'proxy',short:'Proxies',title:'Proxies and AOP',
 body:[
  'Annotations like [[@Transactional]], [[@Cacheable]] and [[@Async]] work because Spring wraps your bean in a proxy. Callers receive the proxy, and the proxy adds behavior around your method.',
  'Two consequences. A call from one method to another inside the same class skips the proxy, so the annotation on the inner method does nothing. And private or final methods are not intercepted.'],
 analogy:'The Decorator and Proxy patterns. The container generates the wrapper class for you.',
 codes:[{file:'Conceptual: what the injected proxy does',code:`class OrderService$$Proxy extends OrderService {

    @Override
    public void save(Order order) {
        tx.begin();
        try {
            super.save(order);          // your real method
            tx.commit();
        } catch (RuntimeException e) {
            tx.rollback();
            throw e;
        }
    }
}`}],
 fin:`[[@Transactional]] decides whether a trade and its ledger entry commit together. Self-invocation silently removes that guarantee, which is exactly the kind of bug a reconciliation finds months later. Chapter 4 of the Spring lesson is a worked case.`,
 say:'Transactions are applied by a proxy, so a self-invocation bypasses them.'},

{id:'web',short:'Web',title:'A web request, end to end',
 body:['Spring MVC is built around one front controller. This is the path of a single request:'],
 steps:[
  'Tomcat receives the HTTP request and hands it to the [[DispatcherServlet]].',
  'A [[HandlerMapping]] finds the controller method for the URL and HTTP verb.',
  'Argument resolvers build the parameters: [[@PathVariable]], [[@RequestParam]], and [[@RequestBody]] (JSON converted by Jackson). [[@Valid]] runs validation.',
  'Your method runs and returns an object.',
  'A message converter writes the object as JSON and the status is set. Exceptions are routed to [[@ExceptionHandler]] methods.'],
 analogy:'A front controller is a router plus a middleware chain, the same shape as the dispatch loop in any HTTP framework.',
 codes:[{file:'BookController.java',code:`@RestController
@RequestMapping("/api/books")
class BookController {

    @GetMapping("/{id}")
    Book one(@PathVariable Long id) {   // id is parsed from the URL
        return service.get(id);         // the returned object is serialized to JSON
    }
}`}],
 fin:`Every input that reaches a controller from a desk tool or a counterparty API is untrusted: validate with [[@Valid]], return [[ProblemDetail]] for errors, and never let a stack trace or an entity leak into a response.`,
 say:'@RestController is @Controller plus @ResponseBody, so return values are written to the response body.'},

{id:'boot',short:'Boot',title:'What Spring Boot adds',
 body:['Spring is the framework. Spring Boot removes the setup around it with four ideas:',
  `Spring Boot 4 changed the baseline, and some of it is worth knowing in an interview (from the Spring Boot 4.0 and 4.1 release notes and the Spring Framework reference; the versions and the three web items were also run in the lab on Spring Boot 4.1.2). The lab's classpath resolved to Spring Framework 7.0.10, Hibernate 7.4.13, Tomcat 11.0.27, Jakarta Servlet 6.1 and Jakarta Persistence 3.2, and it used Jackson 3 (the tools.jackson packages were present and com.fasterxml.jackson.databind was absent from the classpath; the release notes say Jackson 2 support ships only in deprecated form). Spring Security core resolved to 7.1.2 in a test-scoped dependency. The notes also list Spring Data 2025.1, Spring gRPC support and an InetAddressFilter for HTTP clients (SSRF hardening); the lab did not run those, and a scan of the 41 Spring Boot jars it downloaded found no class with that name, so check which module provides it before relying on it. New in the web layer: HTTP service clients (a plain interface annotated with @HttpExchange gets a generated implementation), API versioning in Spring MVC and WebFlux (the version is read from a header, query parameter, media-type parameter or path segment, a mapping declares the version it serves, a missing or unsupported version gives 400 by default, and Deprecation and Sunset headers can be sent), and RestTestClient for tests against MockMvc or a running server. In the lab's test, a controller with two @GetMapping versions answered 'hello v1' with no header (a default of 1 was configured), 'hello v2' with X-API-Version: 2 and HTTP 400 for the unsupported version 9; an @HttpExchange interface with one @GetExchange method, wrapped by HttpServiceProxyFactory over a RestClient, returned 'hello v1'; and RestTestClient bound to the running server asserted the status and body in one fluent chain. Boot 4.1 adds Spring gRPC support and an InetAddressFilter on HTTP clients to block requests to chosen addresses (SSRF hardening), and deprecates Derby.`],
 items:[
  '[[Starters]]: one dependency pulls in a tested set of libraries for web, data access or testing.',
  '[[Auto-configuration]]: Boot inspects the classpath and your beans, registers sensible defaults, and backs off when you define your own.',
  '[[Embedded server]]: the app is a plain jar with Tomcat inside, started with [[java -jar]].',
  '[[Externalized configuration]]: properties, YAML, environment variables and profiles.'],
 analogy:'Convention over configuration: a base config with defaults, where your own beans take precedence, like overriding a method in a subclass.',
 codes:[
  {file:'LibraryApplication.java',code:`@SpringBootApplication   // = @SpringBootConfiguration + @EnableAutoConfiguration + @ComponentScan
public class LibraryApplication {

    public static void main(String[] args) {
        SpringApplication.run(LibraryApplication.class, args);
    }
}`},
  {file:'Simplified idea behind an auto-configuration',code:`@AutoConfiguration
@ConditionalOnClass(DataSource.class)       // only if the library is on the classpath
class DataSourceSketch {

    @Bean
    @ConditionalOnMissingBean               // backs off if you define your own
    DataSource dataSource() {
        // build from spring.datasource.* properties
    }
}`}],
 fin:`Auto-configuration is why a Boot service starts with sensible defaults, and why a surprising bean sometimes appears. Run with [[--debug]] to read the condition evaluation report before overriding anything in a regulated system.`,
 say:'@SpringBootApplication scans from its own package downward and enables auto-configuration that backs off when I define my own bean.'},

{id:'startup',short:'Startup',title:'What happens when main() runs',
 body:['The startup sequence explains most startup errors you will ever read:'],
 steps:[
  '[[SpringApplication.run]] creates the context and loads configuration from properties, environment variables and arguments.',
  'Component scanning walks the main class\'s package and everything below it, registering annotated classes.',
  'Auto-configuration checks its conditions against the classpath and the beans you defined.',
  'The container creates singleton beans in dependency order, injecting constructors and running [[@PostConstruct]].',
  'The embedded web server starts and registers the [[DispatcherServlet]].',
  'Runners execute, and the log prints the final line.'],
 codes:[{file:'Console (shape of the output)',lang:'log',code:`Starting LibraryApplication using Java 21
Tomcat initialized with port 8080 (http)
Started LibraryApplication in 2.1 seconds`}],
 fin:`Startup failures in a deployment pipeline almost always trace to scanning, auto-configuration or a missing bean. Knowing the four phases turns a wall of stack trace into a five-minute fix during a release window.`,
 say:'Scan, auto-configure, create beans, start the server. A failure at startup almost always points to one of those four.'},

{id:'config',short:'Config',title:'Configuration and profiles',
 body:[
  'Property sources are layered. From highest to lowest (simplified): command-line arguments, environment variables, profile files such as [[application-dev.properties]], then [[application.properties]]. The same key in a higher layer wins.',
  'Profiles switch whole sets of config and beans. Activate one with [[--spring.profiles.active=dev]].'],
 analogy:'Like the CSS cascade or 12-factor environment overrides: one artifact, different values per environment, no rebuild.',
 codes:[
  {file:'application.properties and application-dev.properties',lang:'props',code:`# application.properties
server.port=8080
library.max-loan-days=14

# application-dev.properties
server.port=8081`},
  {file:'LoanPolicy.java',code:`@Component
class LoanPolicy {

    private final int maxLoanDays;

    LoanPolicy(@Value("\${library.max-loan-days:14}") int maxLoanDays) {   // 14 is the fallback
        this.maxLoanDays = maxLoanDays;
    }
}`}],
 fin:`Secrets and environment-specific values (database URLs, custodian endpoints, API keys) must come from the environment or a vault, never from a packaged file. Profiles keep dev, UAT and production configuration separate and reviewable.`,
 say:'Environment variables beat packaged properties, which is how the same jar runs unchanged in every environment.'},

{id:'data',short:'Data',title:`Data access and transactions`,
 body:[
  `Spring Data JPA turns a repository interface into a working class at startup. Method names such as [[findByLastName]] become queries, and [[@Query]] covers the rest. Underneath, Hibernate maps entities to tables and tracks every entity it loads in a persistence context.`,
  `[[@Transactional]] on a service method makes one unit of work: commit on success, rollback on a runtime exception. The default propagation, [[REQUIRED]], joins a transaction that is already running; [[REQUIRES_NEW]] suspends it and starts its own. Inside a transaction, changes to a loaded entity are written at commit without calling [[save]]. This is called dirty checking.`,
  `Watch for the N+1 problem: loading 50 authors and then touching each one's lazy [[books]] collection runs 51 queries. Load what you need in one query with [[join fetch]] or an [[@EntityGraph]].`],
 analogy:`The persistence context is a write-back cache scoped to the transaction. Reads fill it, changes mark entries dirty, and commit flushes the dirty entries to the database.`,
 codes:[{file:'AuthorRepository.java and AuthorService.java',code:`public interface AuthorRepository extends JpaRepository<Author, Long> {

    List<Author> findByLastName(String lastName);               // query derived from the name

    @Query("select a from Author a join fetch a.books")        // one query, no N+1
    List<Author> findAllWithBooks();
}

@Service
public class AuthorService {

    private final AuthorRepository repo;

    public AuthorService(AuthorRepository repo) {
        this.repo = repo;
    }

    @Transactional
    public void rename(Long id, String name) {
        Author author = repo.findById(id).orElseThrow();
        author.setName(name);          // no save(): the change is flushed at commit
    }
}`}],
 fin:`Money and positions live in the database, so transaction boundaries, dirty checking and N+1 queries decide both correctness and the 09:00 batch's runtime. Put [[@Transactional]] on the service method that represents one business action.`,
 say:`I put @Transactional on service methods, rely on dirty checking inside the transaction, and fetch associations explicitly to avoid N+1 queries.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:'Generate the project',
 what:'Open start.spring.io. Choose Maven, Java 17 or newer, and add four dependencies: [[Spring Web]], [[Spring Data JPA]], [[H2 Database]] and [[Validation]]. Download, unzip and open it in your IDE.',
 files:[{name:'LibraryApplication.java',code:`package com.example.library;

@SpringBootApplication
public class LibraryApplication {

    public static void main(String[] args) {
        SpringApplication.run(LibraryApplication.class, args);
    }
}`}],
 hood:'[[@SpringBootApplication]] turns on component scanning from [[com.example.library]] and every package below it. Put all your classes inside that package tree or Spring will not find them. Verified with Spring Boot 4.1 (November 2026): [[Spring Web]] now adds [[spring-boot-starter-webmvc]], which Boot 3 called [[spring-boot-starter-web]], and start.spring.io also adds a matching [[-test]] starter for each dependency.',
 run:{cmd:`$ ./mvnw spring-boot:run
...
Tomcat started on port 8080 (http)
Started LibraryApplication in 1.9 seconds`}},

{title:'Model: the Book entity',
 what:'An entity is a class mapped to a table. Keep it small: an id, a title and an author.',
 files:[{name:'Book.java',code:`@Entity
public class Book {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;
    private String author;

    protected Book() { }                       // JPA needs a no-arg constructor

    public Book(String title, String author) {
        this.title = title;
        this.author = author;
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getAuthor() { return author; }
}`}],
 hood:'H2 is on the classpath, so Boot auto-configures an in-memory [[DataSource]] and Hibernate creates the table from this class at startup. You wrote no XML and no connection settings.'},

{title:'Repository: no implementation',
 what:'Declare an interface. Spring Data supplies the class.',
 files:[{name:'BookRepository.java',code:`public interface BookRepository extends JpaRepository<Book, Long> {

    List<Book> findByAuthorIgnoreCase(String author);
}`}],
 hood:'At startup Spring Data builds a proxy that implements this interface, and parses [[findByAuthorIgnoreCase]] into a query from the method name. You get [[save]], [[findById]], [[findAll]] and [[delete]] for free, with zero SQL.'},

{title:'Service: business logic',
 what:'The service holds the rules. It asks for its repository in the constructor and throws a domain exception when a book is missing.',
 files:[
  {name:'BookService.java',code:`@Service
public class BookService {

    private final BookRepository repository;

    public BookService(BookRepository repository) {   // injected by the container
        this.repository = repository;
    }

    public List<Book> findAll() {
        return repository.findAll();
    }

    public Book get(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new BookNotFoundException(id));
    }

    @Transactional
    public Book add(Book book) {
        return repository.save(book);
    }
}`},
  {name:'BookNotFoundException.java',code:`public class BookNotFoundException extends RuntimeException {

    public BookNotFoundException(Long id) {
        super("Book " + id + " not found");
    }
}`}],
 hood:'The container finds the single [[BookRepository]] bean and passes it to the constructor. [[@Transactional]] is applied by a proxy, so callers must reach [[add]] through the injected [[BookService]] and not through a call inside the same class.'},

{title:'Controller: the HTTP API',
 what:'Map URLs to methods. A request record holds the input and carries the validation rules.',
 files:[
  {name:'BookRequest.java',code:`public record BookRequest(@NotBlank String title, @NotBlank String author) { }`},
  {name:'BookController.java',code:`@RestController
@RequestMapping("/api/books")
public class BookController {

    private final BookService service;

    public BookController(BookService service) {
        this.service = service;
    }

    @GetMapping
    public List<Book> all() {
        return service.findAll();
    }

    @GetMapping("/{id}")
    public Book one(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Book create(@Valid @RequestBody BookRequest request) {
        return service.add(new Book(request.title(), request.author()));
    }
}`}],
 hood:'Jackson turns the JSON body into a [[BookRequest]], [[@Valid]] checks it before your method runs, and the returned [[Book]] is serialized back to JSON. A blank title never reaches your code: it gets a 400 Bad Request. JSON field order can differ between Jackson versions (Boot 4 ships Jackson 3) and does not matter to clients.',
 run:{cmd:`$ curl -X POST localhost:8080/api/books -H "Content-Type: application/json" -d '{"title":"Dune","author":"Frank Herbert"}'
{"title":"Dune","author":"Frank Herbert","id":1}

$ curl localhost:8080/api/books/1
{"title":"Dune","author":"Frank Herbert","id":1}`}},

{title:'Configuration',
 what:'Move settings out of code. Change the port, print the SQL that Spring Data generates, and add a custom property.',
 files:[
  {name:'application.properties',lang:'props',code:`server.port=8081
spring.jpa.show-sql=true
library.max-loan-days=14`},
  {name:'LoanPolicy.java',code:`@Component
class LoanPolicy {

    private final int maxLoanDays;

    LoanPolicy(@Value("\${library.max-loan-days:14}") int maxLoanDays) {
        this.maxLoanDays = maxLoanDays;
    }

    int maxLoanDays() { return maxLoanDays; }
}`}],
 hood:'Boot reads [[application.properties]] at startup and binds the keys it knows. [[spring.jpa.show-sql]] prints each SQL statement, which is how you see what your repository method really runs. For a group of related settings, use a [[@ConfigurationProperties]] class instead of many [[@Value]] fields.',
 run:{cmd:`$ ./mvnw spring-boot:run
...
Tomcat started on port 8081 (http)

$ curl localhost:8081/api/books/1
{"title":"Dune","author":"Frank Herbert","id":1}`}},

{title:'Errors in one place',
 what:'Turn exceptions into proper HTTP responses with a single advice class.',
 files:[{name:'ApiExceptionHandler.java',code:`@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(BookNotFoundException.class)
    ProblemDetail notFound(BookNotFoundException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    }
}`}],
 hood:'When a controller method throws, the [[DispatcherServlet]] looks for a matching [[@ExceptionHandler]]. [[ProblemDetail]] is the standard problem+json response shape that Spring 6 and later supports. The [[type]] field is left out when it is the default, [[about:blank]].',
 run:{cmd:`$ curl -i localhost:8081/api/books/99
HTTP/1.1 404
{"detail":"Book 99 not found","instance":"/api/books/99","status":404,"title":"Not Found"}`}},

{title:'Test the web layer',
 what:'Test the controller without starting the whole app.',
 files:[{name:'BookControllerTest.java',code:`// static imports: BDDMockito.given, MockMvcRequestBuilders.get, MockMvcResultMatchers.*

@WebMvcTest(BookController.class)
class BookControllerTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    BookService service;                       // replaces the real bean in this slice

    @Test
    void returnsBookById() throws Exception {
        given(service.get(1L)).willReturn(new Book("Dune", "Frank Herbert"));

        mvc.perform(get("/api/books/1"))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.title").value("Dune"));
    }

    @Test
    void unknownBookIs404() throws Exception {
        given(service.get(99L)).willThrow(new BookNotFoundException(99L));

        mvc.perform(get("/api/books/99"))
           .andExpect(status().isNotFound());
    }
}`}],
 hood:'[[@WebMvcTest]] loads only the web slice: controllers, advice and converters, not services or the database. That is why it starts fast. [[@MockitoBean]] swaps [[BookService]] for a mock inside that context (Boot 3.4 and later; older projects use [[@MockBean]]). In Boot 4 the test slices live in separate modules: import [[org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest]] and keep the [[spring-boot-starter-webmvc-test]] dependency that start.spring.io adds. Boot 3 used [[org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest]]. The run also includes the context-load test that start.spring.io generates.',
 run:{cmd:`$ ./mvnw test
Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'spring-q-01',short:'What @SpringBootApplication contains',
 q:'Which of these is NOT part of [[@SpringBootApplication]]?',
 opts:["[[@ComponentScan]] with a base package set","[[@EnableAutoConfiguration]] on the main class","[[@SpringBootConfiguration]] on the main class","[[@EnableTransactionManagement]]"],ans:3,
 exp:'[[@SpringBootApplication]] combines [[@SpringBootConfiguration]] (a [[@Configuration]]), [[@EnableAutoConfiguration]] and [[@ComponentScan]]. Transaction management is switched on by an auto-configuration, not by the annotation itself.'},
{id:'spring-q-02',short:'Circular constructor dependency',
 q:'What happens at startup with Spring Boot 2.6 or newer and default settings?',
 file:'A.java and B.java',code:`@Service
class A { A(B b) { } }

@Service
class B { B(A a) { } }`,
 opts:["It starts, and Spring injects half-built beans into both","It fails to start with a circular reference error","It starts, then fails on the first request that uses A","It starts, and B is quietly switched to prototype scope"],ans:1,
 exp:'Boot 2.6 turned circular references off by default ([[spring.main.allow-circular-references=false]]). A constructor cycle can never resolve anyway, because neither object can be built first. Fix the design by extracting the shared logic into a third bean.'},
{id:'spring-q-03',short:'Two beans, one type',
 q:'Two beans implement [[PaymentGateway]]: [[StripeGateway]] and [[PaypalGateway]]. A service takes a [[PaymentGateway gateway]] constructor parameter. Neither bean is [[@Primary]] and there is no [[@Qualifier]]. What happens?',
 opts:["Spring picks the one that comes first alphabetically","Spring picks the one declared first in the source file","Startup fails with [[NoUniqueBeanDefinitionException]]","Both are injected as a [[List]] without any extra configuration"],ans:2,
 exp:'Spring cannot choose between two candidates and fails. Fix it with [[@Primary]] on one bean, [[@Qualifier]] at the injection point, or by injecting [[List<PaymentGateway>]] when you want all of them. (Spring can fall back to matching the parameter name against a bean name, but [[gateway]] matches neither.)'},
{id:'spring-q-04',short:'Shared state in a singleton',
 q:'Several users call [[next()]] at the same time across many requests. Which statement is true?',
 file:'Counter.java',code:`@Service
public class Counter {
    private int count = 0;

    public int next() {
        return ++count;
    }
}`,
 opts:["Each request gets its own [[Counter]], so every user sees 1 and totals are never shared","One shared [[Counter]], and [[++count]] is not atomic, so updates can be lost","Spring synchronizes every singleton method, so the count is exact but requests queue","The first call creates the bean; later calls fail because the scope is already fixed"],ans:1,
 exp:'Beans are singletons by default, so every request thread shares the same instance. The increment is a read-modify-write, which is a race condition. Use [[AtomicInteger]] or keep state out of singleton beans.'},
{id:'spring-q-05',short:'Self-invocation and @Transactional',
 q:'A controller calls [[orderService.placeOrder(o)]]. [[audit.log]] throws a [[RuntimeException]]. What happens to the saved order?',
 file:'OrderService.java',code:`@Service
public class OrderService {

    public void placeOrder(Order o) {
        save(o);                       // call on this, not on the proxy
    }

    @Transactional
    public void save(Order o) {
        repo.save(o);
        audit.log(o);                  // throws RuntimeException
    }
}`,
 opts:["It is rolled back, because [[save]] is [[@Transactional]] and the exception propagates through it","It stays persisted: the self-call skips the proxy, so only the repository's transaction applied","It is rolled back, because [[placeOrder]] is public and public methods are proxied by default","Spring throws [[IllegalStateException]] because a transaction was nested inside another one"],ans:1,
 exp:'[[@Transactional]] works through a proxy. [[placeOrder]] calls [[save]] on [[this]], so the proxy never sees the call. [[repo.save]] commits in its own transaction. Put the transactional method on another bean, or annotate [[placeOrder]].'},
{id:'spring-q-06',short:'Rollback rules',
 q:'What happens to the row saved by [[repo.save]]?',
 file:'ImportService.java',code:`@Transactional
public void load(File f) throws IOException {
    repo.save(new Row(f.getName()));
    throw new IOException("disk full");
}`,
 opts:["It is rolled back, because any exception thrown from a transactional method rolls back","It is committed: by default only unchecked exceptions and Errors trigger a rollback","It is rolled back only if the method is private, because private methods bypass the proxy","It depends on the isolation level configured on the [[@Transactional]] annotation"],ans:1,
 exp:'The default rule rolls back on [[RuntimeException]] and [[Error]]. For a checked exception, add [[rollbackFor = IOException.class]].'},
{id:'spring-q-07',short:'Property precedence',
 q:'[[application.properties]] sets [[server.port=8080]]. The app starts with the environment variable [[SERVER_PORT=9090]]. Which port does it use?',
 opts:["8080, because the packaged file is loaded first and wins","9090, because environment variables override packaged properties","Startup fails with a duplicate property error for [[server.port]]","A random port, because the two sources conflict and Boot falls back"],ans:1,
 exp:'Environment variables outrank [[application.properties]], and relaxed binding maps [[SERVER_PORT]] to [[server.port]]. A command-line [[--server.port=7070]] would beat both.'},
{id:'spring-q-08',short:'Field injection and new',
 q:'What does [[new ReportService().count()]] do?',
 file:'ReportService.java',code:`@Service
public class ReportService {

    @Autowired
    private ReportRepository repo;

    public int count() {
        return repo.findAll().size();
    }
}

// elsewhere:
int n = new ReportService().count();`,
 opts:["It works, because Spring intercepts [[new]] for annotated classes","It throws [[NullPointerException]]: only container-created beans get injection","It fails to compile, because [[@Service]] classes cannot be instantiated directly","It returns 0, because the uninjected repository behaves as an empty store"],ans:1,
 exp:'Spring injects only into objects it creates. An instance made with [[new]] is a plain object, so [[repo]] stays null. Constructor injection would have made this a compile error, which is a good reason to prefer it.'},
{id:'spring-q-09',short:'Auto-configuration backs off',
 q:'You declare your own [[DataSource]] bean. What does Boot\'s auto-configured [[DataSource]] do?',
 opts:["It creates a second one, so injection of [[DataSource]] becomes ambiguous","It backs off, because its definition is conditional on a missing bean","It overwrites yours with one built from the [[spring.datasource.*]] values","It fails startup with a bean definition override conflict"],ans:1,
 exp:'Auto-configuration classes use conditions such as [[@ConditionalOnMissingBean]]. Define your own bean of the type and the default steps aside. This is how you customize Boot without fighting it.'},
{id:'spring-q-10',short:'Component scan boundary',
 q:'What does [[GET /products]] return?',
 file:'Project layout',lang:'log',code:`com.acme.app.ShopApplication      @SpringBootApplication
com.acme.web.ProductController    @RestController, GET /products`,
 opts:["200 with JSON, because every [[@RestController]] on the classpath is registered","404: scanning starts in [[com.acme.app]], so the controller is never registered","500: duplicate mapping, because the controller is registered twice","Startup fails because Boot found no controller in the scanned packages"],ans:1,
 exp:'Component scanning covers the main class\'s package and its sub-packages only. [[com.acme.web]] is a sibling, so the controller is invisible. Move it under [[com.acme.app]] or set [[scanBasePackages]].'},
{id:'spring-q-11',short:`Dirty checking`,
 q:`Inside a [[@Transactional]] method you load an entity and call [[setName("New")]], but never call [[save]]. What happens at commit?`,
 opts:["The change is lost, because nothing was saved before the method returned","Hibernate detects the change and writes an UPDATE at commit","An exception is thrown because [[save]] was not called before the commit","Only the in-memory object changes; the row is updated on the next read"],ans:1,
 exp:`An entity loaded inside a transaction is managed. At flush time Hibernate compares it with the state it loaded and issues the UPDATE itself. Outside a transaction, or for a detached entity, you would need [[save]].`},
{id:'spring-q-12',short:`The N+1 problem`,
 q:`[[books]] is a lazy collection. How many SQL queries does this run?`,
 file:`Library report`,code:`List<Author> authors = authorRepo.findAll();      // 50 authors
for (Author a : authors) {
    System.out.println(a.getBooks().size());      // touches the lazy collection
}`,
 opts:[`1`,`2`,`51`,`50`],ans:2,
 exp:`One query loads the authors, then one more runs for each author the first time its lazy collection is touched: 1 + 50. A [[join fetch]] query, an [[@EntityGraph]] or a batch size loads the books together.`},
{id:'spring-q-13',short:`REQUIRES_NEW`,
 q:`[[placeOrder()]] is [[@Transactional]] and calls [[auditService.log()]], a method on another bean annotated [[@Transactional(propagation = Propagation.REQUIRES_NEW)]]. Later, [[placeOrder]] throws a [[RuntimeException]]. What happens to the audit row?`,
 opts:["It is rolled back together with the order, as part of one transaction","It stays committed, because it ran in its own transaction","It is never written, because the caller's rollback cancels the pending insert","Spring refuses to start a nested transaction and throws at the call"],ans:1,
 exp:`[[REQUIRES_NEW]] suspends the caller's transaction and runs a separate one that commits on its own. The order rolls back and the audit row survives. This only works because [[log]] is on another bean, so the call goes through that bean's proxy.`},
{id:'spring-q-14',short:`Grouped configuration`,
 q:`You have six related settings under [[library.*]]. What does Spring Boot recommend for reading them?`,
 opts:["Six [[@Value]] fields, one per setting, each with its own default value in the annotation","One [[@ConfigurationProperties(\"library\")]] class, bound and validated as a unit","Reading [[System.getenv]] directly, so the values are never cached","A constants class with the six values and their defaults"],ans:1,
 exp:`[[@ConfigurationProperties]] binds a group of keys into one typed object, supports relaxed binding and validation, and keeps the names in one place. [[@Value]] is fine for one or two single values.`},
{id:'spring-q-15',short:`Repository test slice`,
 q:`You want to test a repository's custom query against a real schema without starting the web layer. Which annotation fits?`,
 opts:[`[[@WebMvcTest]]`,`[[@DataJpaTest]]`,`[[@SpringBootTest]]`,`[[@JsonTest]]`],ans:1,
 exp:`[[@DataJpaTest]] loads only the JPA parts (entities, repositories and a DataSource) and rolls each test back at the end. [[@SpringBootTest]] would start the whole application context, which is slower.`},
{id:'spring-q-16',short:`Bean vs Component`,q:`Which fits: a bean for a library class you cannot edit, versus one for your own service class?`,
 opts:["[[@Component]] on both, because scanning finds every class on the classpath","[[@Bean]] on both, because annotations on your own classes are optional","A [[@Bean]] method for the library class, [[@Component]] on your own class","[[@Autowired]] on the library class, [[@Service]] on your own class"],ans:2,
 exp:`You cannot add an annotation to code you do not own, so a [[@Bean]] method in a configuration class constructs it. Your own classes are found by scanning, so [[@Component]] (or [[@Service]]) is the lighter choice.`},
{id:'spring-q-17',short:`API versioning`,q:`A Spring MVC app versions its API by header and declares versions 1 and 2 only. What does a request with X-API-Version: 9 get?`,
 opts:["The latest version, since unknown versions fall forward", "HTTP 404, since no controller method has that path", "HTTP 500, since the resolver throws an unhandled error", "HTTP 400, because the version is not supported"],ans:3,
 exp:`The lab returned 400 for the unsupported version 9, 'hello v2' for header 2 and the configured default (v1) with no header.`},
{id:'spring-q-18',short:`RestTestClient`,q:`What is RestTestClient in Spring Boot 4 used for?`,
 opts:["Fluent HTTP assertions in tests, on MockMvc or a server", "Calling remote services from production code, with retries", "Generating OpenAPI documents from the controller classes", "Replacing JUnit as the test runner for the web layer"],ans:0,
 exp:`The lab bound it to a running server and asserted status and body in one fluent chain.`},
{id:'spring-q-19',short:`Jackson 3`,q:`On the lab's Spring Boot 4.1.2 classpath, which Jackson packages were present?`,
 opts:["com.fasterxml.jackson only, as in Boot 3", "Both versions, side by side, with Jackson 2 preferred", "tools.jackson (Jackson 3), not the old packages", "Neither, since Boot 4 uses its own JSON parser"],ans:2,
 exp:`The tools.jackson ObjectMapper was present and com.fasterxml.jackson.databind was absent; Jackson 2 support is only kept in deprecated form.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'spring-d-01',title:'Missing bean',
 symptom:`APPLICATION FAILED TO START

Parameter 0 of constructor in CheckoutService required a bean of type
'PaymentGateway' that could not be found.`,
 file:'Checkout.java',code:`public interface PaymentGateway { void charge(Money amount); }

public class StripeGateway implements PaymentGateway {   // look here
    public void charge(Money amount) { /* ... */ }
}

@Service
public class CheckoutService {
    public CheckoutService(PaymentGateway gateway) { /* ... */ }
}`,
 opts:["[[StripeGateway]] is not registered as a bean","[[CheckoutService]] needs [[@Autowired]] on its constructor, because it has one parameter","[[PaymentGateway]] must be an abstract class, not an interface, to be injected","The app needs [[@EnableAutoConfiguration]] to detect the implementation"],ans:0,
 exp:'Spring only injects beans it knows about, and [[StripeGateway]] has no stereotype annotation. A single constructor needs no [[@Autowired]], and auto-configuration is already on.'},
{id:'spring-d-02',title:'Ambiguous beans',
 symptom:`APPLICATION FAILED TO START

Parameter 0 of constructor in CheckoutService required a single bean,
but 2 were found: paypalGateway, stripeGateway`,
 file:'Gateways.java',code:`@Component
public class StripeGateway implements PaymentGateway { }

@Component
public class PaypalGateway implements PaymentGateway { }

@Service
public class CheckoutService {
    public CheckoutService(PaymentGateway gateway) { }
}`,
 opts:["Make both beans prototype scope so each injection gets a fresh instance","Mark one [[@Primary]] or inject with [[@Qualifier(\"stripeGateway\")]]","Rename the interface so the two implementations no longer share a type","Remove [[@Component]] from both and construct the one you want with [[new]]"],ans:1,
 exp:'Two candidates match one type. [[@Primary]] sets a default; [[@Qualifier]] picks by name at the injection point. Scope has nothing to do with it.'},
{id:'spring-d-03',title:'Unmanaged object',
 symptom:`java.lang.NullPointerException: Cannot invoke "ReportRepository.findAll()"
because "this.repo" is null
    at ReportService.build(ReportService.java:9)
    at ReportController.report(ReportController.java:7)`,
 file:'Report.java',code:`@RestController
class ReportController {

    @GetMapping("/report")
    String report() {
        ReportService service = new ReportService();   // look here
        return service.build();
    }
}

@Service
class ReportService {
    @Autowired
    private ReportRepository repo;

    String build() { return repo.findAll().toString(); }
}`,
 opts:["Objects made with [[new]] are not managed, so nothing is injected into them","Add [[@Lazy]] to the field so the repository is resolved on first use","Make [[repo]] static so the container can set it once for every instance","Add [[@Scope(\"prototype\")]] to the controller so each request builds the service"],ans:0,
 exp:'The container injects fields only into beans it creates. Ask for [[ReportService]] in the controller\'s constructor and Spring hands over a fully wired instance.'},
{id:'spring-d-04',title:'Transaction that never starts',
 symptom:`No exception from Spring. The log shows no transaction activity,
and after a failure halfway through run(), half of the rows are still in the database.`,
 file:'ImportService.java',code:`@Service
class ImportService {

    public void run(List<Row> rows) {
        saveAll(rows);                 // look here
    }

    @Transactional
    private void saveAll(List<Row> rows) {
        rows.forEach(repo::save);      // throws on row 3
    }
}`,
 opts:["[[@Transactional]] only works on methods declared in an interface","The method is private and self-invoked, so the proxy never intercepts it","Add [[@EnableTransactionManagement]]; Boot does not enable it by default","Switch the method to [[@Async]] so it runs on a thread with its own transaction"],ans:1,
 exp:'Proxies intercept calls that come in from other beans. A private method called on [[this]] never passes through the proxy. Boot already enables transaction management.'},
{id:'spring-d-05',title:'Controller not found',
 symptom:`GET /api/users  ->  404 Not Found

Startup log shows request mappings for /error only.`,
 file:'Project layout',lang:'log',code:`com.shop.core.ShopApplication     @SpringBootApplication
com.shop.api.UserController       @RestController, @RequestMapping("/api/users")`,
 opts:["Add [[@EnableWebMvc]] to the application class so that controllers are registered on startup","The controller sits outside the scanned packages, so it is never registered","Make the controller implement an interface so the proxy can expose it","Another process is using the port, so the mapping never became active"],ans:1,
 exp:'Scanning starts at the package of the [[@SpringBootApplication]] class and goes down. [[com.shop.api]] is a sibling, so nothing registers the controller and the URL has no mapping.'},
{id:'spring-d-06',title:'No database configured',
 symptom:`APPLICATION FAILED TO START

Failed to configure a DataSource: 'url' attribute is not specified
and no embedded database driver could be found.`,
 file:'pom.xml',lang:'xml',code:`<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
<!-- no database driver, and no spring.datasource.url in application.properties -->`,
 opts:["Add [[@EnableJpaRepositories]] with the repository's base package","Data JPA needs a [[DataSource]], but there is no driver or URL to build one","Upgrade the Java version; the JPA starter needs a newer runtime","Rename [[application.properties]] to [[application.yml]] so it is picked up"],ans:1,
 exp:'The JPA starter triggers DataSource auto-configuration. With no embedded driver on the classpath and no URL, there is nothing to configure, so Boot stops with this message.'},
{id:'spring-d-07',title:'Port already in use',
 symptom:`Web server failed to start. Port 8080 was already in use.

Action: Identify and stop the process that's listening on port 8080
or configure this application to listen on another port.`,
 opts:["Tomcat's jar is corrupt, so the embedded server cannot bind any port","Another process already holds port 8080","A bean has the wrong scope, so the web server is created twice","Add [[@PostConstruct]] to the main class so the port is claimed earlier"],ans:1,
 exp:'Boot\'s failure analyzer prints the fix. A second copy of your own app is the most common culprit. Use a different port, or port 0 in tests.'}
];
