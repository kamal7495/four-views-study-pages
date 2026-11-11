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
 say:'@RestController is @Controller plus @ResponseBody, so return values are written to the response body.'},

{id:'boot',short:'Boot',title:'What Spring Boot adds',
 body:['Spring is the framework. Spring Boot removes the setup around it with four ideas:'],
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
 opts:['[[@ComponentScan]]','[[@EnableAutoConfiguration]]','[[@SpringBootConfiguration]]','[[@EnableTransactionManagement]]'],ans:3,
 exp:'[[@SpringBootApplication]] combines [[@SpringBootConfiguration]] (a [[@Configuration]]), [[@EnableAutoConfiguration]] and [[@ComponentScan]]. Transaction management is switched on by an auto-configuration, not by the annotation itself.'},
{id:'spring-q-02',short:'Circular constructor dependency',
 q:'What happens at startup with Spring Boot 2.6 or newer and default settings?',
 file:'A.java and B.java',code:`@Service
class A { A(B b) { } }

@Service
class B { B(A a) { } }`,
 opts:['It starts, and Spring injects half-built beans','It fails to start with a circular reference error','It starts and fails on the first request','It starts, and B quietly becomes a prototype'],ans:1,
 exp:'Boot 2.6 turned circular references off by default ([[spring.main.allow-circular-references=false]]). A constructor cycle can never resolve anyway, because neither object can be built first. Fix the design by extracting the shared logic into a third bean.'},
{id:'spring-q-03',short:'Two beans, one type',
 q:'Two beans implement [[PaymentGateway]]: [[StripeGateway]] and [[PaypalGateway]]. A service takes a [[PaymentGateway gateway]] constructor parameter. Neither bean is [[@Primary]] and there is no [[@Qualifier]]. What happens?',
 opts:['Spring picks the one that comes first alphabetically','Spring picks the one declared first in the source file','Startup fails with [[NoUniqueBeanDefinitionException]]','Both are injected as a list automatically'],ans:2,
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
 opts:['Each request gets its own [[Counter]], so every user sees 1','There is one shared [[Counter]], and [[++count]] is not atomic, so updates can be lost','Spring synchronizes singleton methods automatically','The first call creates the bean and later calls fail'],ans:1,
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
 opts:['It is rolled back, because [[save]] is [[@Transactional]]','It stays persisted: the self-call skips the proxy, so only the repository\'s own transaction applied','It is rolled back, because [[placeOrder]] is public','Spring throws [[IllegalStateException]] about nested transactions'],ans:1,
 exp:'[[@Transactional]] works through a proxy. [[placeOrder]] calls [[save]] on [[this]], so the proxy never sees the call. [[repo.save]] commits in its own transaction. Put the transactional method on another bean, or annotate [[placeOrder]].'},
{id:'spring-q-06',short:'Rollback rules',
 q:'What happens to the row saved by [[repo.save]]?',
 file:'ImportService.java',code:`@Transactional
public void load(File f) throws IOException {
    repo.save(new Row(f.getName()));
    throw new IOException("disk full");
}`,
 opts:['It is rolled back, because any exception rolls back','It is committed: by default only unchecked exceptions and Errors trigger a rollback','It is rolled back only if the method is private','It depends on the isolation level'],ans:1,
 exp:'The default rule rolls back on [[RuntimeException]] and [[Error]]. For a checked exception, add [[rollbackFor = IOException.class]].'},
{id:'spring-q-07',short:'Property precedence',
 q:'[[application.properties]] sets [[server.port=8080]]. The app starts with the environment variable [[SERVER_PORT=9090]]. Which port does it use?',
 opts:['8080, because the file is loaded first','9090, because environment variables override packaged properties','Startup fails with a duplicate property error','A random port'],ans:1,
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
 opts:['Works, because Spring intercepts [[new]] for annotated classes','Throws [[NullPointerException]]: only container-created beans get injection','Compile error','Returns 0'],ans:1,
 exp:'Spring injects only into objects it creates. An instance made with [[new]] is a plain object, so [[repo]] stays null. Constructor injection would have made this a compile error, which is a good reason to prefer it.'},
{id:'spring-q-09',short:'Auto-configuration backs off',
 q:'You declare your own [[DataSource]] bean. What does Boot\'s auto-configured [[DataSource]] do?',
 opts:['Creates a second one, so injection becomes ambiguous','Backs off, because its definition is conditional on a missing bean','Overwrites yours using [[spring.datasource.*]] values','Fails startup with a conflict'],ans:1,
 exp:'Auto-configuration classes use conditions such as [[@ConditionalOnMissingBean]]. Define your own bean of the type and the default steps aside. This is how you customize Boot without fighting it.'},
{id:'spring-q-10',short:'Component scan boundary',
 q:'What does [[GET /products]] return?',
 file:'Project layout',lang:'log',code:`com.acme.app.ShopApplication      @SpringBootApplication
com.acme.web.ProductController    @RestController, GET /products`,
 opts:['200 with JSON','404: scanning starts in [[com.acme.app]], so the controller is never registered','500: duplicate mapping','Startup fails because no controller was found'],ans:1,
 exp:'Component scanning covers the main class\'s package and its sub-packages only. [[com.acme.web]] is a sibling, so the controller is invisible. Move it under [[com.acme.app]] or set [[scanBasePackages]].'},
{id:'spring-q-11',short:`Dirty checking`,
 q:`Inside a [[@Transactional]] method you load an entity and call [[setName("New")]], but never call [[save]]. What happens at commit?`,
 opts:[`The change is lost`,`Hibernate detects the change and writes an UPDATE at commit`,`An exception is thrown because [[save]] was not called`,`Only the in-memory object changes`],ans:1,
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
 opts:[`It is rolled back with the order`,`It stays committed, because it ran in its own transaction`,`It is never written`,`Spring refuses to start a nested transaction`],ans:1,
 exp:`[[REQUIRES_NEW]] suspends the caller's transaction and runs a separate one that commits on its own. The order rolls back and the audit row survives. This only works because [[log]] is on another bean, so the call goes through that bean's proxy.`},
{id:'spring-q-14',short:`Grouped configuration`,
 q:`You have six related settings under [[library.*]]. What does Spring Boot recommend for reading them?`,
 opts:[`Six [[@Value]] fields`,`One [[@ConfigurationProperties("library")]] record or class, bound and validated as a single object`,`Reading [[System.getenv]] directly`,`A constants class`],ans:1,
 exp:`[[@ConfigurationProperties]] binds a group of keys into one typed object, supports relaxed binding and validation, and keeps the names in one place. [[@Value]] is fine for one or two single values.`},
{id:'spring-q-15',short:`Repository test slice`,
 q:`You want to test a repository's custom query against a real schema without starting the web layer. Which annotation fits?`,
 opts:[`[[@WebMvcTest]]`,`[[@DataJpaTest]]`,`[[@SpringBootTest]]`,`[[@JsonTest]]`],ans:1,
 exp:`[[@DataJpaTest]] loads only the JPA parts (entities, repositories and a DataSource) and rolls each test back at the end. [[@SpringBootTest]] would start the whole application context, which is slower.`}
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
 opts:['[[StripeGateway]] is not registered as a bean. It needs [[@Component]] or a [[@Bean]] method','[[CheckoutService]] needs [[@Autowired]] on its constructor','[[PaymentGateway]] must be an abstract class','The app needs [[@EnableAutoConfiguration]]'],ans:0,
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
 opts:['Make both beans prototype scope','Mark one [[@Primary]] or inject with [[@Qualifier("stripeGateway")]]','Rename the interface','Remove [[@Component]] from both and call [[new]]'],ans:1,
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
 opts:['Objects made with [[new]] are not managed, so nothing is injected. Inject [[ReportService]] into the controller instead','Add [[@Lazy]] to the field','Make [[repo]] static','Add [[@Scope("prototype")]] to the controller'],ans:0,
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
 opts:['[[@Transactional]] only works on interfaces','The method is private and called from inside the class, so the proxy cannot intercept it. Put the annotation on a public method of a bean that is called from outside','Add [[@EnableTransactionManagement]]','Switch the method to [[@Async]]'],ans:1,
 exp:'Proxies intercept calls that come in from other beans. A private method called on [[this]] never passes through the proxy. Boot already enables transaction management.'},
{id:'spring-d-05',title:'Controller not found',
 symptom:`GET /api/users  ->  404 Not Found

Startup log shows request mappings for /error only.`,
 file:'Project layout',lang:'log',code:`com.shop.core.ShopApplication     @SpringBootApplication
com.shop.api.UserController       @RestController, @RequestMapping("/api/users")`,
 opts:['Add [[@EnableWebMvc]] to the application class','The controller is outside the scanned packages. Move it under [[com.shop.core]] or set [[scanBasePackages]]','Make the controller implement an interface','Another process is using the port'],ans:1,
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
 opts:['Add [[@EnableJpaRepositories]]','Data JPA needs a [[DataSource]] but has no driver or URL. Add H2 for in-memory use, or set [[spring.datasource.*]] for a real database','Upgrade the Java version','Rename [[application.properties]]'],ans:1,
 exp:'The JPA starter triggers DataSource auto-configuration. With no embedded driver on the classpath and no URL, there is nothing to configure, so Boot stops with this message.'},
{id:'spring-d-07',title:'Port already in use',
 symptom:`Web server failed to start. Port 8080 was already in use.

Action: Identify and stop the process that's listening on port 8080
or configure this application to listen on another port.`,
 opts:['Tomcat\'s jar is corrupt','Another process holds port 8080. Stop it, or set [[server.port=8081]] (or [[server.port=0]] for a random free port)','A bean has the wrong scope','Add [[@PostConstruct]] to the main class'],ans:1,
 exp:'Boot\'s failure analyzer prints the fix. A second copy of your own app is the most common culprit. Use a different port, or port 0 in tests.'}
];
