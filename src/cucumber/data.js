/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'bdd',short:'What BDD is',title:`Behaviour-driven development`,
 body:[
  `BDD is a way of agreeing what software should do before building it, by talking through concrete examples. A product owner, a developer and a tester (the [[Three Amigos]]) take one user story and ask "what would happen if…?" until the rules and the edge cases are clear.`,
  `The examples are then written down in a structured, plain-language format (Gherkin) and automated, so they become tests that also serve as up-to-date documentation, often called [[living documentation]]. [[Cucumber]] is the tool that runs those examples against your code.`,
  `BDD is the conversation; Cucumber is one tool for automating its output. Teams that skip the conversation and only write Gherkin end up with slow, verbose UI tests and none of the benefit.`],
 analogy:`BDD is test-first development for requirements: just as a failing unit test pins down what a function must do, an agreed example pins down what a feature must do, in words the business can read.`,
 codes:[{file:'From a conversation to an example',lang:'log',code:`Story:   As a member I want to borrow books so that I can read at home.
Rule:    A member may hold at most 3 books.
Question from the tester: "What happens if Alice already has 3?"
Example: Alice has 3 books on loan. She tries to borrow Middlemarch. The loan is refused.`}],
 say:`BDD is collaboration on concrete examples first; Cucumber automates those examples so they stay true as executable documentation.`},

{id:'gherkin',short:'Gherkin',title:`Gherkin: Feature, Scenario, Given, When, Then`,
 body:[
  `A [[.feature]] file describes one capability. Each [[Scenario]] is one example with three parts: [[Given]] the context, [[When]] the action, [[Then]] the observable outcome. [[And]] and [[But]] continue the previous kind of step.`,
  `A [[Background]] runs before every scenario in the file, for shared context. [[Rule]] (Gherkin 6+) groups the scenarios that illustrate one business rule. Tags such as [[@smoke]] or [[@wip]] label scenarios so you can select or skip them.`,
  `Write scenarios [[declaratively]]: describe what the user achieves in business terms, not how they click through the screen. That keeps them short, readable by non-developers, and stable when the UI changes.`],
 analogy:`Given, When, Then is Arrange, Act, Assert in plain language. A scenario is a unit test whose name and body a product owner can read.`,
 codes:[
  {file:'Imperative (avoid): a UI script',lang:'gherkin',code:`Scenario: Borrow a book
  Given I open "https://library.example/login"
  And I type "alice" into the "username" field
  And I click the "Log in" button
  And I click on "Dune"
  When I click the "Borrow" button
  Then I should see the text "Due back on 24 Nov 2026"`},
  {file:'Declarative (prefer): the behaviour',lang:'gherkin',code:`Scenario: A member borrows an available book
  Given today is 2026-11-10
  When "alice" borrows "Dune"
  Then the loan is accepted
  And the book is due back on 2026-11-24`}],
 say:`One scenario, one behaviour: Given the context, When one action, Then the business outcome, written declaratively so it survives UI changes.`},

{id:'examples',short:'Examples',title:`Example mapping, Scenario Outlines and data tables`,
 body:[
  `[[Example mapping]] is a 25-minute workshop for one story. Write the story on a yellow card, each business rule on a blue card, concrete examples under each rule on green cards, and open questions on red cards. Many red cards mean the story is not ready.`,
  `In Gherkin, a [[Scenario Outline]] (also called Scenario Template) runs once per row of its [[Examples]] table, filling in [[<placeholders>]]. Use it when only the data changes. A [[data table]] passes a list or table to a single step, and a [[doc string]] (text between triple quotes) passes a block of text such as JSON.`],
 analogy:`A Scenario Outline is a parameterised test (JUnit's @ParameterizedTest with a CSV source), and a data table is a builder argument passed in one call.`,
 codes:[{file:'borrowing.feature (excerpt)',lang:'gherkin',code:`Rule: A member may hold at most 3 books at a time

  Scenario Outline: Borrowing with <held> books already on loan
    Given "alice" already has <held> books on loan
    When "alice" borrows "Middlemarch"
    Then the loan is <outcome>

    Examples:
      | held | outcome  |
      | 0    | accepted |
      | 2    | accepted |
      | 3    | refused  |`}],
 say:`I run example mapping to find rules and questions, then use Scenario Outlines only for the boundary values of a rule, not for every combination.`},

{id:'steps',short:'Step definitions',title:`Step definitions and Cucumber Expressions`,
 body:[
  `A [[step definition]] is a Java method annotated with [[@Given]], [[@When]] or [[@Then]]. Cucumber matches each step's text against the expressions and calls the method, passing the captured values as arguments. The keyword does not matter for matching: "Given x" and "When x" match the same definition.`,
  `[[Cucumber Expressions]] are simpler than regular expressions: [[{int}]], [[{float}]], [[{word}]], [[{string}]] (text in quotes) and your own types. A custom [[@ParameterType]] turns text into a domain object, such as a LocalDate. Set [[useForSnippets = true]] if Cucumber should use it when it suggests code for undefined steps.`,
  `Keep step definitions thin: translate words into a call to your application or a test helper, then assert. Business logic in step definitions is untested code.`],
 analogy:`Step definitions are a router for sentences: the expression is the route pattern, the captured groups are path variables, and the method is the controller.`,
 codes:[{file:'LibrarySteps.java and ParameterTypes.java (excerpt)',code:`@When("{string} borrows {string}")
public void borrows(String member, String title) { borrow(member, title); }

@Then("the book is due back on {localDate}")
public void dueOn(LocalDate due) {
    assertThat(state.body()).contains("\\"dueDate\\":\\"" + due + "\\"");
}

@ParameterType("\\\\d{4}-\\\\d{2}-\\\\d{2}")
public LocalDate localDate(String text) { return LocalDate.parse(text); }`}],
 say:`Step definitions translate words into calls; I use Cucumber Expressions with custom parameter types and keep logic out of the glue.`},

{id:'runner',short:'Running it',title:`Running Cucumber on the JUnit Platform (Cucumber 8)`,
 body:[
  `Cucumber JVM 8 runs as a [[JUnit Platform engine]] ([[cucumber-junit-platform-engine]]), next to JUnit Jupiter, so Maven Surefire, Gradle and IDEs run it like any other tests. The older JUnit 4 runner ([[cucumber-junit]]) and TestNG module are deprecated for removal. Cucumber 8 needs Java 17 or newer.`,
  `A [[@Suite]] class selects the engine and the features: [[@IncludeEngines("cucumber")]] and [[@SelectPackages("features")]] for feature files in src/test/resources/features. Configuration parameters set the glue package, plugins (reports) and tag filters; they can also live in [[junit-platform.properties]] or be passed with [[-D]] on the command line.`],
 analogy:`The suite class is a test runner's main method: it says which engine to start, where the specifications live and which packages hold the glue.`,
 codes:[
  {file:'pom.xml (test dependencies)',lang:'xml',code:`<dependencyManagement><dependencies>
  <dependency>
    <groupId>io.cucumber</groupId><artifactId>cucumber-bom</artifactId>
    <version>8.0.4</version><type>pom</type><scope>import</scope>
  </dependency>
</dependencies></dependencyManagement>

<dependency><groupId>io.cucumber</groupId><artifactId>cucumber-java</artifactId><scope>test</scope></dependency>
<dependency><groupId>io.cucumber</groupId><artifactId>cucumber-spring</artifactId><scope>test</scope></dependency>
<dependency><groupId>io.cucumber</groupId><artifactId>cucumber-junit-platform-engine</artifactId><scope>test</scope></dependency>
<dependency><groupId>org.junit.platform</groupId><artifactId>junit-platform-suite</artifactId><scope>test</scope></dependency>`},
  {file:'RunCucumberTest.java',code:`@Suite
@IncludeEngines("cucumber")
@SelectPackages("features")
@ConfigurationParameter(key = GLUE_PROPERTY_NAME, value = "com.example.library.bdd")
@ConfigurationParameter(key = PLUGIN_PROPERTY_NAME, value = "pretty, html:target/cucumber-report.html")
public class RunCucumberTest { }`}],
 say:`On Cucumber 8 I run features through the JUnit Platform engine with a @Suite class, so they sit beside JUnit tests in Maven, Gradle and CI.`},

{id:'state',short:'Hooks and state',title:`Hooks, state between steps, and isolation`,
 body:[
  `[[Hooks]] run around scenarios: [[@Before]] and [[@After]] for each scenario, [[@BeforeStep]] and [[@AfterStep]] around steps, and static [[@BeforeAll]] and [[@AfterAll]] once per run. Hooks can be limited to tags, for example [[@Before("@db")]].`,
  `Steps in one scenario often need to share data (the last response, the ids created). Cucumber creates fresh step-definition objects for every scenario and wires them with a dependency-injection module: [[cucumber-picocontainer]] for plain Java, or [[cucumber-spring]], where a class annotated [[@ScenarioScope]] gets a new instance per scenario.`,
  `Every scenario must be able to run alone and in any order: reset the database or create unique data in a [[@Before]] hook. Never let one scenario depend on data left by another.`],
 analogy:`A scenario-scoped bean is request scope for tests: one instance per scenario, injected into every step class that asks for it.`,
 codes:[{file:'ScenarioState.java',code:`@Component
@ScenarioScope
public class ScenarioState {
    private final Map<String, Long> bookIds = new HashMap<>();
    private int status;
    private String body = "";

    public void rememberBook(String title, Long id) { bookIds.put(title, id); }
    public Long bookId(String title) { return bookIds.get(title); }
    public void response(int status, String body) { this.status = status; this.body = body; }
    public int status() { return status; }
    public String body() { return body; }
}`}],
 say:`Scenarios are isolated: hooks reset data, and shared state lives in a scenario-scoped object, accessed through methods because Spring injects it as a proxy.`},

{id:'spring',short:'With Spring Boot',title:`Cucumber with Spring Boot`,
 body:[
  `[[cucumber-spring]] lets step classes receive Spring beans by constructor. Exactly one glue class carries [[@CucumberContextConfiguration]] together with a Spring test annotation such as [[@SpringBootTest]]; without it every scenario fails with "Please annotate a glue class with some context configuration."`,
  `With [[webEnvironment = RANDOM_PORT]] the real application starts on a free port, and steps call it over HTTP using [[@LocalServerPort]]. The Spring context is created once and reused by every scenario, which keeps the suite fast, so reset the data per scenario instead of restarting the context.`,
  `Make time and randomness controllable. The lab injects a [[Clock]] into the service and replaces it in tests with a settable clock, so "today is 2026-11-10" is true on every run.`],
 analogy:`@CucumberContextConfiguration is the bridge between two containers: Cucumber creates the step objects, and Spring supplies their dependencies.`,
 codes:[{file:'CucumberSpringConfiguration.java',code:`@CucumberContextConfiguration
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public class CucumberSpringConfiguration {

    @TestConfiguration
    static class Clocks {
        @Bean @Primary
        TestClock testClock() { return new TestClock(); }   // replaces the system clock in tests
    }
}`}],
 say:`One class carries @CucumberContextConfiguration with @SpringBootTest; the context is shared, data is reset per scenario, and time comes from an injectable Clock.`},

{id:'layers',short:'Where to test',title:`Choosing the level: API, UI or domain`,
 body:[
  `A scenario describes behaviour; it does not say how to test it. The same Gherkin can drive the domain layer directly (fastest), the REST API (as in this lab), or the browser through Playwright or Selenium (slowest, most brittle). Choose the lowest level that proves the behaviour.`,
  `Keep the test pyramid in mind: many unit tests, fewer API scenarios, a handful of end-to-end UI journeys. For UI steps, put page knowledge in page objects or the Screenplay pattern so step definitions stay one or two lines.`,
  `Not everything needs Gherkin. Use it where business people care about the wording of the rule; technical edge cases are often clearer as plain JUnit tests.`],
 analogy:`Gherkin is an interface and the step definitions are its implementation: you can swap a slow UI driver for a fast API driver without touching the specification.`,
 codes:[{file:'One step, two drivers',code:`@When("{string} borrows {string}")
public void borrows(String member, String title) {
    library.borrow(member, title);   // ApiLibraryDriver in CI, PlaywrightLibraryDriver for the few UI journeys
}`}],
 say:`I automate scenarios at the lowest level that proves the behaviour, usually the API, and keep only a few journeys end to end through the UI.`},

{id:'reports',short:'Reports and CI',title:`Tags, reports, parallel runs and CI`,
 body:[
  `Run a subset with a tag expression: [[-Dcucumber.filter.tags="@smoke and not @wip"]]. Plugins write reports: [[pretty]] to the console, [[html:target/cucumber-report.html]] for a readable report, [[junit:]] XML for CI dashboards, and [[message:]] or [[json:]] for other tools.`,
  `Enable parallel execution with [[cucumber.execution.parallel.enabled=true]]; it only works if scenarios are isolated. A [[dry run]] ([[cucumber.execution.dry-run=true]]) checks that every step has a definition without running anything, which is a quick check in CI.`,
  `Guard against an empty run: a tag filter that matches nothing can finish green. Cucumber JVM 8.1.0 (released 15 November 2026, after this page's lab ran on 8.0.4) added a --fail-if-no-tests option to the command-line runner, which exits with status 2 when no scenarios run (from the project changelog; not run in this lab). Whatever the runner, make CI fail when the expected scenario count is zero.`],
 analogy:`Tags are test categories and the HTML report is living documentation: the specification and its last result on one page.`,
 codes:[{file:'src/test/resources/junit-platform.properties',lang:'props',code:`cucumber.plugin=pretty, html:target/cucumber-report.html, junit:target/cucumber-junit.xml
cucumber.filter.tags=not @wip
cucumber.execution.parallel.enabled=true`}],
 say:`I tag scenarios for smoke and work in progress, publish HTML and JUnit reports from CI, and run in parallel once scenarios are isolated.`},

{id:'antipatterns',short:'Anti-patterns',title:`Anti-patterns and how to review a feature file`,
 body:[
  `Common problems: [[imperative UI scripts]] (click, type, wait); [[conjunction steps]] that do several things ("Given I log in and add a book and borrow it"); [[incidental details]] that do not affect the outcome; scenarios that [[depend on each other]]; and Then steps that check internals (database rows) instead of observable behaviour.`,
  `Review a feature file like code. Can a product owner read it? Does each scenario show one rule with the minimum data? Is the title a summary of the behaviour? Would it still be true if the UI changed tomorrow?`],
 analogy:`An anti-pattern scenario is like a unit test that asserts on private fields: it passes today and breaks on every refactor without telling you anything useful.`,
 codes:[
  {file:'Before: incidental details and a conjunction step',lang:'gherkin',code:`Scenario: Test 7
  Given a member "alice" with email "alice@example.com", phone "555-0100" and address "1 High St"
  And I log in as "alice" and search for "Dune" and click "Borrow"
  Then the loans table has a row with member_id 42 and status "ACTIVE"`},
  {file:'After: one rule, observable outcome',lang:'gherkin',code:`Scenario: A member borrows an available book
  When "alice" borrows "Dune"
  Then the loan is accepted`}],
 say:`I review feature files for business language, one rule per scenario, minimal data and observable outcomes, and I treat them as code.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Add Cucumber to the project`,
 what:`Start from the Library API on the Spring page (Spring Boot 4) and add the loan feature: [[Loan]], [[LoanService]] with a 3-book limit and an injected [[Clock]], and [[POST /api/loans]]. Then add the Cucumber test dependencies through the BOM.`,
 files:[{name:'pom.xml',lang:'xml',code:`<properties>
  <java.version>21</java.version>
  <cucumber.version>8.0.4</cucumber.version>
</properties>

<dependencyManagement><dependencies>
  <dependency>
    <groupId>io.cucumber</groupId><artifactId>cucumber-bom</artifactId>
    <version>\${cucumber.version}</version><type>pom</type><scope>import</scope>
  </dependency>
</dependencies></dependencyManagement>

<!-- test scope -->
cucumber-java, cucumber-spring, cucumber-junit-platform-engine, junit-platform-suite`}],
 hood:`The BOM keeps every Cucumber module on the same version. [[cucumber-java]] provides the annotations, [[cucumber-spring]] connects step classes to the Spring context, and the JUnit Platform engine lets Maven Surefire discover the scenarios. Spring Boot already manages the JUnit Platform version.`,
 run:{cmd:`$ ./mvnw -B dependency:tree -Dincludes=io.cucumber
[INFO] +- io.cucumber:cucumber-java:jar:8.0.4:test
[INFO] +- io.cucumber:cucumber-spring:jar:8.0.4:test
[INFO] \\- io.cucumber:cucumber-junit-platform-engine:jar:8.0.4:test`}},

{title:`Write the feature first`,
 what:`Turn the example-mapping cards into [[src/test/resources/features/borrowing.feature]]: a Background with the catalogue and today's date, two scenarios, and a Rule with a Scenario Outline for the loan limit.`,
 files:[{name:'borrowing.feature',lang:'gherkin',code:`Feature: Borrowing books
  Members borrow books from the library. A book can be on loan to one member
  at a time, and a member may hold at most 3 books.

  Background:
    Given the library has these books:
      | title         | author          |
      | Dune          | Frank Herbert   |
      | Neuromancer   | William Gibson  |
      | Emma          | Jane Austen     |
      | Middlemarch   | George Eliot    |
    And today is 2026-11-10

  Scenario: A member borrows an available book
    When "alice" borrows "Dune"
    Then the loan is accepted
    And the book is due back on 2026-11-24

  Scenario: A book that is already on loan cannot be borrowed
    Given "bob" has borrowed "Dune"
    When "alice" borrows "Dune"
    Then the loan is refused because "Dune is already on loan"

  Rule: A member may hold at most 3 books at a time

    Scenario Outline: Borrowing with <held> books already on loan
      Given "alice" already has <held> books on loan
      When "alice" borrows "Middlemarch"
      Then the loan is <outcome>

      Examples:
        | held | outcome  |
        | 0    | accepted |
        | 2    | accepted |
        | 3    | refused  |`}],
 hood:`The feature is written before any step definition exists. The Scenario Outline expands into three scenarios at run time, one per Examples row. The refusal message names the book, not its database id, because ids change between runs.`},

{title:`Run it and let Cucumber suggest the glue`,
 what:`Run the scenarios before writing step definitions. Cucumber reports undefined steps and prints snippets you can paste.`,
 files:[{name:'Terminal',lang:'sh',code:`./mvnw test -Dtest=RunCucumberTest`}],
 hood:`An undefined step is not a failure of your code; it means no step definition matches the text. The snippets use built-in types. Notice the date became [[{int}-{int}-{int}]]: Cucumber only uses a custom parameter type in snippets when it is declared with [[useForSnippets = true]].`,
 run:{cmd:`io.cucumber.junit.platform.engine.UndefinedStepException:
The step '"alice" borrowed "Dune" on 2026-10-01' and 2 other step(s) are undefined.
You can implement these steps using the snippet(s) below:
@Given("{string} borrowed {string} on {int}-{int}-{int}")
public void borrowed_on(String string, String string2, Integer int1, Integer int2, Integer int3) {
    // Write code here that turns the phrase above into concrete actions
    throw new io.cucumber.java.PendingException();
}`}},

{title:`Implement the step definitions`,
 what:`Write one thin method per step. Steps call the running API over HTTP with Spring's [[RestClient]] and record the response for the Then steps.`,
 files:[
  {name:'LibrarySteps.java (excerpt)',code:`@Given("the library has these books:")
public void theLibraryHas(DataTable table) {
    for (Map<String, String> row : table.asMaps()) {
        Book saved = books.save(new Book(row.get("title"), row.get("author")));
        state.rememberBook(row.get("title"), saved.getId());
    }
}

@Given("today is {localDate}")
public void todayIs(LocalDate day) { clock.setToday(day); }

@When("{string} borrows {string}")
public void borrows(String member, String title) { borrow(member, title); }

@Then("the loan is refused because {string}")
public void refusedBecause(String reason) {
    assertThat(state.status()).isEqualTo(409);
    assertThat(state.body()).contains(reason);
}`},
  {name:'ParameterTypes.java',code:`public class ParameterTypes {
    @ParameterType("\\\\d{4}-\\\\d{2}-\\\\d{2}")
    public LocalDate localDate(String text) { return LocalDate.parse(text); }
}`}],
 hood:`[[table.asMaps()]] turns the data table into one map per row, keyed by the header. The custom [[{localDate}]] type converts text to a LocalDate once, so step methods receive domain types instead of strings. The Given steps set up data directly through repositories, which is fast; the When step goes through the real HTTP API.`},

{title:`Connect Cucumber to Spring Boot`,
 what:`Add one class with [[@CucumberContextConfiguration]] and [[@SpringBootTest]], and replace the system clock with a settable test clock.`,
 files:[
  {name:'CucumberSpringConfiguration.java',code:`@CucumberContextConfiguration
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public class CucumberSpringConfiguration {
    @TestConfiguration
    static class Clocks {
        @Bean @Primary
        TestClock testClock() { return new TestClock(); }
    }
}`},
  {name:'TestClock.java',code:`public class TestClock extends Clock {
    private Instant now = Instant.now();
    private final ZoneId zone = ZoneId.of("UTC");
    public void setToday(LocalDate day) { now = day.atStartOfDay(zone).toInstant(); }
    @Override public ZoneId getZone() { return zone; }
    @Override public Clock withZone(ZoneId z) { return this; }
    @Override public Instant instant() { return now; }
}`}],
 hood:`The application starts once on a random port and stays up for all scenarios. [[LoanService]] asks for a Clock; in tests the [[@Primary]] TestClock wins, so the due date is always 14 days after the date the scenario sets.`,
 run:{cmd:`(without @CucumberContextConfiguration)
io.cucumber.core.backend.CucumberBackendException: Please annotate a glue class with some context configuration.`}},

{title:`Share state and isolate scenarios`,
 what:`Hold per-scenario data in a [[@ScenarioScope]] bean, and clean the database in a [[@Before]] hook.`,
 files:[
  {name:'LibrarySteps.java (hook)',code:`@Before
public void cleanDatabase() {          // every scenario starts from an empty library
    loans.deleteAll();
    books.deleteAll();
}`},
  {name:'The first version, with public fields',code:`@Component @ScenarioScope
public class ScenarioState {
    final Map<String, Long> bookIds = new HashMap<>();   // read directly as state.bookIds
}`}],
 hood:`The first run of the lab failed in every scenario: [[state.bookIds]] was null. A scenario-scoped bean is injected as a proxy, a generated subclass whose own fields are empty; only method calls are forwarded to the real instance for the current scenario. Accessing state through methods (see the Learn view) fixed it.`,
 run:{cmd:`NullPointer Cannot invoke "java.util.Map.put(Object, Object)" because "this.state.bookIds" is null`}},

{title:`Add the suite runner and run everything`,
 what:`Create the [[@Suite]] class and run the build. Use [[@SelectPackages]] for feature files.`,
 files:[{name:'RunCucumberTest.java',code:`@Suite
@IncludeEngines("cucumber")
@SelectPackages("features")
@ConfigurationParameter(key = GLUE_PROPERTY_NAME, value = "com.example.library.bdd")
@ConfigurationParameter(key = PLUGIN_PROPERTY_NAME, value = "pretty, html:target/cucumber-report.html")
public class RunCucumberTest { }`}],
 hood:`The first version used [[@SelectClasspathResource("features")]]; Cucumber 8 warns that a package selector is expected for a folder of features. The pretty plugin prints every step with its glue method, and the HTML report is written to target.`,
 run:{cmd:`$ ./mvnw -B test
Scenario: A member borrows an available book # classpath:features/borrowing.feature:14
  ✔ Given the library has these books:
  ✔ And today is 2026-11-10
  ✔ When "alice" borrows "Dune"
  ✔ Then the loan is accepted
  ✔ And the book is due back on 2026-11-24
…
Scenario Outline: Borrowing with 3 books already on loan # classpath:features/borrowing.feature:35
  ✔ Then the loan is refused
[INFO] Tests run: 5, Failures: 0, Errors: 0, Skipped: 0 -- in com.example.library.bdd.RunCucumberTest
[INFO] BUILD SUCCESS`}},

{title:`Filter by tag and run in CI`,
 what:`Tag work in progress with [[@wip]], select scenarios with a tag expression, and publish the reports from CI.`,
 files:[
  {name:'Terminal',lang:'sh',code:`./mvnw test -Dtest=RunCucumberTest -Dcucumber.filter.tags="@wip"
./mvnw test -Dcucumber.filter.tags="not @wip"`},
  {name:'.github/workflows/bdd.yml (excerpt)',lang:'yaml',code:`- run: ./mvnw -B verify -Dcucumber.filter.tags="not @wip"
- uses: actions/upload-artifact@v4
  if: always()
  with:
    name: cucumber-report
    path: target/cucumber-report.html`}],
 hood:`Filtering happens at discovery, so excluded scenarios do not start at all. In the lab, running only [[@wip]] executed the one new scenario and skipped the rest. Uploading the HTML report even when the build fails gives everyone readable living documentation of what passed and what did not. One trap from the lab: after deleting a feature file, its copy in [[target/test-classes]] kept running until [[./mvnw clean test]]; CI should always build clean.`,
 run:{cmd:`$ ./mvnw test -Dtest=RunCucumberTest -Dcucumber.filter.tags="@wip"
@wip
Scenario: A member returns a book late
  ■ Given "alice" borrowed "Dune" on 2026-10-01
  ↷ When she returns it on 2026-10-20
  ↷ Then she owes a late fee of 2.50
Tests run: 6, Failures: 0, Errors: 1, Skipped: 5`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'cucumber-bdd-q-01',short:`BDD vs Cucumber`,q:`What is the most important part of BDD?`,
 opts:["Writing every acceptance test in Gherkin so the business can read the suite","Agreeing concrete examples in conversation, then automating them","Replacing JUnit with Cucumber so tests and documentation are the same files","Testing through the UI so scenarios match what the user actually sees"],ans:1,
 exp:`BDD is about shared understanding reached through examples. Cucumber automates the result; without the conversation, Gherkin is just a verbose test format.`},
{id:'cucumber-bdd-q-02',short:`Three Amigos`,q:`Who are the "Three Amigos"?`,
 opts:["Three developers pair programming on the step definitions together","Business, development and testing perspectives discussing one story","The Feature, Scenario and Step levels that make up one Gherkin file","Given, When and Then: the three keywords every scenario must contain"],ans:1,
 exp:`The three perspectives find different gaps: the business knows the rules, developers see technical constraints, testers ask "what if…?".`},
{id:'cucumber-bdd-q-03',short:`Given When Then`,q:`Which part of a scenario should contain the action under test?`,
 opts:[`Given`,`When`,`Then`,`Background`],ans:1,
 exp:`Given sets up context, When performs the one action being specified, Then checks the observable outcome. It maps to Arrange, Act, Assert.`},
{id:'cucumber-bdd-q-04',short:`Declarative style`,q:`Why prefer "When alice borrows Dune" over steps that click buttons and type into fields?`,
 opts:["It runs faster, because declarative steps skip the browser entirely","It states behaviour in business terms, so it survives UI changes","Cucumber cannot drive buttons and fields, so there is no other choice","It needs no step definitions, because Cucumber infers them from the text"],ans:1,
 exp:`Declarative steps capture intent. How the action happens belongs in the step definition, where it can change without touching the specification.`},
{id:'cucumber-bdd-q-05',short:`Scenario Outline`,q:`When should you use a Scenario Outline?`,
 opts:["For every scenario, to save typing and keep feature files short","When one behaviour must be shown with several data sets, such as boundary values of a rule","To run the scenarios of a feature in parallel across several workers","To share setup between scenarios instead of repeating the same Given steps in each of them"],ans:1,
 exp:`An Outline runs once per Examples row. Use it for meaningful variations (0, 2 and 3 books held); shared setup belongs in a Background.`},
{id:'cucumber-bdd-q-06',short:`Background`,q:`What does a Background do?`,
 opts:["Runs once before the whole feature, like a static setup method","Runs its steps before every scenario in the feature file","Runs after every scenario, to clean up what the scenario created","Defines the glue package that holds the feature's step definitions"],ans:1,
 exp:`A Background is repeated before each scenario (and each Outline example). Keep it short and limited to context every scenario needs.`},
{id:'cucumber-bdd-q-07',short:`Keyword matching`,q:`A step definition is annotated @Given("today is {localDate}"). Can the step "And today is 2026-11-10" use it?`,
 opts:["No: the step must start with Given to match a [[@Given]] definition","Yes: the keyword is ignored when matching, only the text counts","Only inside a Background, where And steps inherit the Given keyword","Only if it is the first step; later steps need their own keyword"],ans:1,
 exp:`Cucumber matches on the step text; Given, When, Then, And and But are for readers. Pick the keyword that fits the scenario's meaning.`},
{id:'cucumber-bdd-q-08',short:`{string}`,q:`What does {string} match in a Cucumber Expression?`,
 opts:["Any single word, with no spaces, up to the next space or the end of the line","Text inside double or single quotes, passed without the quotes","Any number, integer or decimal, converted to a Java type","The rest of the line, from the match to the line end"],ans:1,
 exp:`{string} matches "quoted text" (or 'single quoted') and passes the content. {word} matches one word without spaces.`},
{id:'cucumber-bdd-q-09',short:`Undefined step`,q:`Cucumber reports a step as undefined. What does that mean?`,
 opts:["The application threw an exception while the step was running, so it has no result","No step definition matches the step text in the configured glue","The assertion in the step failed, so the step has no result","The scenario was skipped because a tag filter excluded it"],ans:1,
 exp:`Undefined means Cucumber found no matching method. Either write one (from the snippet) or check that the glue package includes your step classes.`},
{id:'cucumber-bdd-q-10',short:`Ambiguous`,q:`Two step definitions match the same step text. What happens?`,
 opts:["Cucumber picks the first one it finds and logs a warning","The step fails with an exception that lists both matching definitions","Both definitions run, in the order their classes were loaded","The more specific expression wins automatically, as a route with more literal text would"],ans:1,
 exp:`Cucumber refuses to guess. Make one expression more specific, or remove the duplicate.`},
{id:'cucumber-bdd-q-11',short:`Runner`,q:`On Cucumber 8, what is the recommended way to run features with Maven?`,
 opts:["The JUnit 4 [[@RunWith(Cucumber.class)]] runner with a [[@CucumberOptions]] class","The JUnit Platform engine with a [[@Suite]] class that includes it","A main method calling the Cucumber CLI from the Surefire plugin","TestNG only, since the JUnit modules were removed in Cucumber 8"],ans:1,
 exp:`cucumber-junit (JUnit 4) and cucumber-testng are deprecated for removal in 8.0. The JUnit Platform engine is the supported path.`},
{id:'cucumber-bdd-q-12',short:`Spring context`,q:`With cucumber-spring, every scenario fails with "Please annotate a glue class with some context configuration". What is missing?`,
 opts:["A [[@Component]] on each step class so Spring can create them","One glue class with [[@CucumberContextConfiguration]] and a Spring test annotation","The [[spring-boot-starter-web]] dependency, which brings the test context","A [[junit-platform.properties]] file naming the Spring configuration class and the glue package"],ans:1,
 exp:`cucumber-spring needs exactly one class that tells it how to build the Spring test context.`},
{id:'cucumber-bdd-q-13',short:`Isolation`,q:`Scenarios pass one at a time but fail when the whole suite runs. What is the most likely cause?`,
 opts:["Cucumber is flaky under load and needs a retry plugin","Scenarios share state, such as data left in the database by an earlier one","The feature file is too long, so later scenarios time out","The tags are wrong, so the scenarios run in an order that the step definitions do not expect"],ans:1,
 exp:`Each scenario must set up what it needs and not depend on others. Reset data in a @Before hook or create unique data per scenario.`},
{id:'cucumber-bdd-q-14',short:`Time`,q:`A scenario checks that a book is due "14 days from today". How do you make it deterministic?`,
 opts:["Run the suite only at noon, when the date cannot roll over while the scenarios run","Inject a Clock and let the scenario set the date through a test clock","Calculate the expected date in the step with [[LocalDate.now()]]","Remove the check, since dates cannot be asserted reliably"],ans:1,
 exp:`Code that calls LocalDate.now() directly cannot be controlled. With an injected Clock, "Given today is 2026-11-10" makes the outcome exact.`},
{id:'cucumber-bdd-q-15',short:`Level`,q:`A rule about loan limits needs testing. At which level should the scenario usually run?`,
 opts:["Always through the browser, so the scenario proves what users see","At the lowest level that proves the behaviour, usually the API","Only as a manual test, because loan limits involve judgement","In production, against real data, with a feature flag for safety"],ans:1,
 exp:`UI tests are slow and brittle. The same Gherkin can be automated against the API; keep only a few end-to-end UI journeys.`},
{id:'cucumber-bdd-q-16',short:`Background vs Outline`,q:`Three scenarios share the same Given steps; two others repeat one behaviour with different data. What goes where?`,
 opts:["Background for shared Given steps, Scenario Outline for repeated data","Scenario Outline for the shared Given steps, Background for repeated data","A Background for both, since it can also hold an Examples table","A Scenario Outline for both, since every scenario can take Examples"],ans:0,
 exp:`A Background runs the same steps before every scenario in the file. A Scenario Outline runs one behaviour once per row of its Examples table. They solve different repetition problems.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'cucumber-bdd-d-01',title:`Every step is undefined`,
 symptom:`The step 'the library has these books:' and 4 other step(s) are undefined.
You can implement these steps using the snippet(s) below:
…

LibrarySteps.java exists and has a matching @Given("the library has these books:").`,
 file:`RunCucumberTest.java`,lang:`java`,code:`@ConfigurationParameter(key = GLUE_PROPERTY_NAME, value = "com.example.library.steps")   // look here
// LibrarySteps is in package com.example.library.bdd`,
 opts:["The feature file has a typo in every step, so none of the step texts match the definitions","The glue property names the wrong package, so the step classes are never loaded","Spring is not running, so the step classes cannot be instantiated","Step definition methods must be static to be discovered"],ans:1,
 exp:`Cucumber only looks for step definitions and hooks in the glue packages. Point the glue at com.example.library.bdd (or a parent package).`},
{id:'cucumber-bdd-d-02',title:`Null state between steps`,
 symptom:`NullPointer Cannot invoke "java.util.Map.put(Object, Object)" because "this.state.bookIds" is null
  at com.example.library.bdd.LibrarySteps.theLibraryHas(LibrarySteps.java:38)`,
 file:`ScenarioState.java`,lang:`java`,code:`@Component @ScenarioScope
public class ScenarioState {
    final Map<String, Long> bookIds = new HashMap<>();   // read as state.bookIds from LibrarySteps
}`,
 opts:["[[HashMap]] cannot be used inside scenario-scoped beans","The bean is injected as a proxy, so a direct field read sees the proxy, not the state","[[@ScenarioScope]] does not work with Spring Boot 4 and must be replaced by request scope","The field must be static so it survives the proxy's re-creation"],ans:1,
 exp:`Scoped beans are proxies, generated subclasses that forward method calls to the instance for the current scenario. Fields are not forwarded. This exact failure happened in the lab.`},
{id:'cucumber-bdd-d-03',title:`Ambiguous step`,
 symptom:`""alice" borrows "Dune"" matches more than one step definition:
  "{string} borrows {string}" in com.example.library.bdd.LibrarySteps.borrows(String,String)
  "{string} borrows {word}"   in com.example.library.bdd.DuplicateSteps.borrowsAnything(String,String)`,
 opts:["Cucumber picks one definition at random, so results vary between runs","Two expressions match the same text, and Cucumber refuses to guess","The feature must use single quotes for [[{word}]] arguments","Restart the IDE so its index of step definitions is rebuilt"],ans:1,
 exp:`Each step text must match exactly one definition. Shared vocabulary across a team needs a single owner for each phrase.`},
{id:'cucumber-bdd-d-04',title:`No Spring context`,
 symptom:`io.cucumber.core.backend.CucumberBackendException: Please annotate a glue class with some context configuration.
(repeated for every scenario)`,
 file:`CucumberSpringConfiguration.java`,lang:`java`,code:`// @CucumberContextConfiguration        <- commented out during a refactor
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public class CucumberSpringConfiguration { }`,
 opts:["[[@SpringBootTest]] is enough on its own; the exception is a warning that can be ignored","cucumber-spring needs a glue class carrying [[@CucumberContextConfiguration]]","The application class is missing from the test classpath","cucumber-spring must be removed when Spring Boot's own test support is present"],ans:1,
 exp:`@CucumberContextConfiguration tells cucumber-spring which class describes the test context. Exactly one glue class should carry it.`},
{id:'cucumber-bdd-d-05',title:`Passes alone, fails in the suite`,
 symptom:`Run alone:   ✔ Then the loan is refused because "Book 1 is already on loan"
Full suite:  ✘ expected body to contain "Book 1 is already on loan"
             but was {"detail":"Book 5 is already on loan", …}`,
 opts:["The database is corrupted when several scenarios write to the same table in one run","The expected text depends on a database id that changes with run order","Scenarios must run in alphabetical order for ids to be stable","The suite needs a longer timeout so the first insert completes"],ans:1,
 exp:`Generated ids depend on what ran before. The lab changed the message to "Dune is already on loan" so the scenario is independent of order.`},
{id:'cucumber-bdd-d-06',title:`Fails just after midnight`,
 symptom:`Nightly CI at 00:00:03 UTC:
  ✘ And the book is due back on 2026-11-24
    expected "dueDate":"2026-11-24" but was "dueDate":"2026-11-25"
Passes every time during the day.`,
 file:`LoanService.java`,lang:`java`,code:`return loans.save(new Loan(bookId, member, LocalDate.now().plusDays(maxLoanDays)));   // look here`,
 opts:["H2 has a date bug that shifts dates stored around midnight","The service reads the real system clock, so \"today\" depends on when the test runs","Cucumber caches dates between scenarios in the same JVM","The Examples table is wrong and lists a due date that is one day later than the rule gives"],ans:1,
 exp:`Anything that reads the current time must take a Clock. Tests then replace it, and "Given today is 2026-11-10" holds on every machine at every hour.`},
{id:'cucumber-bdd-d-07',title:`Nobody reads the features`,
 symptom:`Review comment from the product owner:
"I can't tell what these test. 'Scenario: Test 7' clicks 14 buttons and checks a database column."
The suite takes 38 minutes and breaks on every UI change.`,
 opts:["Add more scenarios so the product owner can find the one they need","The scenarios are imperative UI scripts full of incidental detail","Switch to TestNG, which has better reporting for business readers","Hide the feature files from the business and share only the reports"],ans:1,
 exp:`Gherkin that only developers can read loses BDD's main benefit. Declarative scenarios are shorter, survive UI changes, and can run against the API for speed.`}
];
