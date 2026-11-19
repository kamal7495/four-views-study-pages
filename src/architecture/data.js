/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'what',short:'What it is',title:`What software architecture is`,
 body:[
  `Architecture is the set of decisions that are expensive to change later: how the system is split, how the parts talk, where data lives, and which qualities (availability, security, changeability) it is built to deliver. Code-level choices can be refactored in an afternoon; a shared database or a synchronous call chain across ten services cannot.`,
  `The architect's job is less drawing boxes than making and explaining [[trade-offs]]: every option buys one quality by spending another. Good architects write the trade-off down, pick the simplest thing that meets the requirements, and keep options open where uncertainty is high.`],
 analogy:`Architecture is the public API of a codebase's structure: once other teams and systems depend on it, changing it needs a migration plan, not a refactor.`,
 codes:[{file:'Architecture versus design',lang:'log',code:`Architecture (hard to reverse)              Design (easy to reverse)
modular monolith or microservices           class names, method splits
synchronous calls or events                 which library parses JSON
who owns the collateral data                internal data structures
money stored as decimal everywhere          formatting of log lines`}],
 say:`Architecture is the decisions that are costly to change; my job is to make those trade-offs explicit and keep them reversible where I can.`},

{id:'qualities',short:'Quality attributes',title:`Quality attributes and trade-offs`,
 body:[
  `Requirements say what the system does; [[quality attributes]] say how well: performance, availability, security, modifiability, testability, operability, cost, compliance. They drive the architecture far more than features do, and they conflict: encryption and audit cost latency, high availability costs money and complexity.`,
  `Make them testable with [[quality attribute scenarios]]: a source, a stimulus, the environment, the response and a [[measure]]. Rank them with the business; a short ranked list ("correctness of money first, then availability during the 09:00 margin run, then cost") settles most design arguments.`],
 analogy:`Quality attribute scenarios are acceptance tests for non-functional requirements: without a measure, "highly available" is as untestable as "works well".`,
 codes:[{file:'Two quality attribute scenarios for the margin platform',lang:'log',code:`Availability: an availability zone fails (stimulus) during the 09:00 margin run (environment);
  margin calls continue (response) with under 2 minutes of disruption and no lost calls (measure).
Modifiability: the desk asks for a new eligible collateral type (stimulus) in normal development;
  only the collateral module changes (response), shipped within one sprint (measure).`}],
 say:`I turn quality attributes into measurable scenarios, rank them with the business, and use that ranking to decide between designs.`},

{id:'styles',short:'Architecture styles',title:`Architecture styles and when they fit`,
 body:[`Each style is a set of constraints that buys certain qualities:`],
 items:[
  `[[Layered]]: presentation, business, data. Simple and familiar; tends to spread one feature across every layer.`,
  `[[Hexagonal]] (ports and adapters): the domain sits in the middle, with interfaces (ports) for the outside world and adapters for databases, queues and HTTP. The domain becomes easy to test and independent of frameworks.`,
  `[[Modular monolith]]: one deployable, divided into modules with enforced boundaries. Simple to run and refactor; the right default for most new systems and small teams.`,
  `[[Microservices]]: independently deployable services, each owning its data. They buy team autonomy and independent scaling at the cost of distributed-systems complexity: network failures, eventual consistency, observability, platform work.`,
  `[[Event-driven]]: components react to events instead of calling each other. Loose coupling and easy fan-out; harder to follow and to debug.`],
 after:[`Choose by team size, rate of change and quality priorities, not by fashion. A common path is a modular monolith first, then extracting a module into a service when it has a real reason to deploy or scale on its own.`],
 analogy:`A modular monolith is microservices with in-process calls: the same boundaries, without paying network costs until a boundary earns them.`,
 codes:[{file:'Rough guide',lang:'log',code:`1-3 teams, one domain, changing fast    -> modular monolith
many teams, separate release cadences   -> microservices along team boundaries
fan-out of facts to many consumers      -> event-driven integration
complex domain rules, many integrations -> hexagonal core inside any of the above`}],
 say:`I default to a modular monolith with enforced boundaries, and extract services only when a module needs independent deployment, scaling or ownership.`},

{id:'ddd',short:'Boundaries and DDD',title:`Finding boundaries with domain-driven design`,
 body:[
  `Good boundaries follow the business, not the technical layers. Domain-driven design gives the vocabulary: a [[bounded context]] is a part of the business with its own model and language ([[ubiquitous language]]); inside it, the same word means one thing. "Exposure" in the margin context and "exposure" in market risk are different models, and that is fine.`,
  `Between contexts, a [[context map]] says how they relate: one is upstream of another, they share a published language, or one protects itself with an [[anti-corruption layer]] that translates a foreign model (such as Calypso's trade and agreement codes) into its own. Inside a context, an [[aggregate]] is a cluster of objects changed together in one transaction, such as a margin call and its status history.`],
 analogy:`A bounded context is a package with a strict public API and its own naming conventions; the anti-corruption layer is the adapter you write so a messy third-party library does not leak into your code.`,
 codes:[{file:'Contexts in the margin platform',lang:'log',code:`Agreements   CSA terms: thresholds, minimum transfer, eligible collateral   (upstream)
Exposure     valuation of positions per agreement                          (uses Agreements)
Margin       decides and issues margin calls                               (uses Exposure)
Collateral   expected and received collateral, the ledger                  (listens to Margin)
Reporting    regulatory and management reports                             (listens to Margin)
Calypso      legacy system of record for trades   -> anti-corruption layer in Exposure`}],
 say:`I draw boundaries around bounded contexts with their own language, and protect each one from foreign models with an anti-corruption layer.`},

{id:'integration',short:'Integration',title:`Integration: calls, events and contracts`,
 body:[
  `[[Synchronous calls]] (REST, gRPC) are simple and give an immediate answer, but couple availability: if A calls B calls C, A is only up when all three are. [[Asynchronous events]] decouple in time: the publisher continues, consumers catch up.`,
  `Events come in kinds. [[Event notification]] says something happened and consumers call back for details. [[Event-carried state transfer]] includes the data, so consumers need no call back. [[Event sourcing]] stores the events themselves as the system of record. Whatever the style, treat messages and APIs as [[contracts]]: version them, add fields rather than change them, and test them with consumer-driven contract tests.`],
 analogy:`A synchronous call chain is a deep stack of blocking function calls across machines; an event is a published callback that nobody waits for.`,
 codes:[{file:'Evolving an event safely',lang:'json',code:`{ "type": "MarginCallIssued", "version": 2,
  "callId": 31, "agreementId": 812, "amount": "2500000.00",
  "currency": "EUR" }                     // v2 adds currency; v1 consumers ignore it

// unsafe: renaming "amount" to "callAmount" breaks every v1 consumer`}],
 say:`I use synchronous calls for queries that need an answer now and events for facts others react to, and I version every contract and only make additive changes.`},

{id:'data',short:'Data ownership',title:`Data ownership, CQRS and reporting`,
 body:[
  `Each module or service owns its data; others go through its API or its events. A [[shared database]] between teams looks efficient and becomes the strongest coupling in the estate: any schema change needs every team's agreement, and nobody knows who depends on which column.`,
  `[[CQRS]] separates the model that handles commands from the models that answer queries; read models can be shaped for each screen or report and fed by events. Reporting and analytics usually get their own store, fed by events or change data capture, instead of querying operational databases directly.`],
 analogy:`A shared database is a global mutable variable shared by several teams; data ownership is encapsulation at the system level.`,
 codes:[{file:'Reporting without a shared database',lang:'log',code:`Margin (owns margin_calls)  --MarginCallIssued-->  Kafka  --> Reporting store (read model)
                                                         --> Data platform (history, analytics)
Reporting never reads the margin schema; the event is the contract.`}],
 say:`Every module owns its data; others use its API or events, and reporting gets its own read models instead of a shared database.`},

{id:'adr',short:'Decision records',title:`Architecture decision records`,
 body:[
  `An [[architecture decision record]] (ADR) is a short document for one significant decision: the context, the decision, the options considered and the consequences, with a status (proposed, accepted, superseded). ADRs live with the code, are reviewed like code, and are never edited after acceptance; a later decision supersedes them.`,
  `They answer the question every new joiner and auditor asks: why is it like this? They also stop decisions being reopened every quarter, because the reasoning and its assumptions are written down; if an assumption changes, a new ADR records the new decision.`],
 analogy:`ADRs are commit messages for architecture: the diff is the system, the record says why.`,
 codes:[{file:'docs/adr/0001-modular-monolith.md',lang:'log',code:`# 1. Build the margin platform as a modular monolith
Status: Accepted (2026-11-10)
Context: one team of 6; five bounded contexts; the 09:00 run must be correct before it is fast;
         no current need to scale or deploy modules separately.
Decision: one Spring Boot application with Spring Modulith modules, boundaries verified in CI,
          modules integrated by events.
Consequences: + simple deployment and refactoring, one database transaction where needed
              - one release train; a module can be extracted later along its event boundary
Revisit when: a module needs its own scaling or release cadence.`}],
 say:`I record significant decisions as short ADRs next to the code, with the options and consequences, so the reasoning survives the people who made it.`},

{id:'c4',short:'C4 diagrams',title:`Documenting with the C4 model`,
 body:[
  `The [[C4 model]] describes a system at four zoom levels: [[context]] (the system, its users and neighbouring systems), [[containers]] (deployable units such as applications and databases), [[components]] (the major parts inside one container) and [[code]]. Most teams need the first three; each diagram has a key and a single purpose.`,
  `Keep diagrams current by generating or checking them from the code where you can. In the lab, Spring Modulith writes a C4 component diagram straight from the module structure, so the documentation cannot drift from the code. arc42 is a common template for the written architecture document around the diagrams.`],
 analogy:`C4 is like zooming a map: country, city, street, building. Each level answers a different question for a different reader.`,
 codes:[{file:'target/spring-modulith-docs/components.puml (generated, excerpt)',lang:'log',code:`Component(...Agreements, "Agreements", $techn="Module")
Component(...Exposure, "Exposure", $techn="Module")
Component(...Margin, "Margin", $techn="Module")
Component(...Collateral, "Collateral", $techn="Module")
Component(...Reporting, "Reporting", $techn="Module")
Rel(...Reporting, ...Margin, "listens to")
Rel(...Collateral, ...Margin, "listens to")
Rel(...Margin, ...Exposure, "uses")
Rel(...Exposure, ...Agreements, "uses")`}],
 say:`I document with C4 context, container and component diagrams, generated from code where possible, plus ADRs for the reasoning.`},

{id:'fitness',short:'Fitness functions',title:`Fitness functions: governance that runs in CI`,
 body:[
  `A [[fitness function]] is an automated check that the architecture still has a property you care about: modules do not reach into each other's internals, there are no dependency cycles, money is never a floating-point number, the domain does not depend on web frameworks, p99 latency stays under its budget. They run with every build, so a violation fails fast instead of being found in a review months later.`,
  `Tools: [[Spring Modulith]] verifies module boundaries and cycles; [[ArchUnit]] expresses rules about packages, dependencies, naming and types; performance tests and SLO alerts are fitness functions for runtime qualities. Write rules precisely: a rule that reports false positives gets switched off, as the lab's first money rule showed.`],
 analogy:`Fitness functions are unit tests for the architecture, and architecture review boards are code review: both are useful, but only one runs on every commit.`,
 codes:[{file:'ArchitectureFitnessTests.java',code:`@Test
void moneyIsNeverFloatingPoint() {
    noFields().should().haveRawType(double.class).orShould().haveRawType(float.class)
        .orShould().haveRawType(Double.class).orShould().haveRawType(Float.class)
        .because("binary floating point cannot represent money exactly")
        .check(classes);
}`}],
 say:`I encode architecture rules as fitness functions in CI, with Spring Modulith for boundaries and ArchUnit for the rest, and keep them precise so nobody disables them.`},

{id:'evolution',short:'Evolving legacy',title:`Evolving a legacy estate`,
 body:[
  `Big-bang rewrites of core banking or trading systems usually overrun and often fail, because the old system keeps changing and its hidden behaviour is the specification. Prefer incremental patterns:`],
 items:[
  `[[Strangler fig]]: put a routing layer in front of the legacy system and move one capability at a time to the new system until the old one can be switched off.`,
  `[[Branch by abstraction]]: introduce an interface inside the code, implement it twice (old and new) and switch implementations with a flag.`,
  `[[Anti-corruption layer]]: translate between the legacy model and the new one so legacy concepts do not spread.`,
  `[[Parallel run]]: run old and new side by side on the same inputs and compare outputs before switching, which is standard for margin and risk calculations.`],
 analogy:`A strangler fig migration is a series of small, reversible refactors with feature flags, instead of one huge merge that cannot be rolled back.`,
 codes:[{file:'Moving margin calls off a legacy system',lang:'log',code:`1. Anti-corruption layer reads agreements and trades from the legacy system
2. New platform computes calls in shadow; parallel run compares with legacy daily
3. Breaks investigated until the difference is zero for 20 business days
4. Route one desk's calls to the new platform (feature flag), then the rest
5. Legacy margin module switched off; legacy stays system of record for trades`}],
 say:`I migrate legacy systems incrementally with a strangler fig, an anti-corruption layer and a parallel run, never with a big-bang rewrite.`},

{id:'resilience',short:'Resilience',title:`Architecting for resilience and recovery`,
 body:[
  `Decide recovery targets with the business: [[RTO]] (how long the service may be down) and [[RPO]] (how much data may be lost). They choose the design: backups and restore for hours, a warm standby in another zone for minutes, active-active across regions for near zero, at rising cost and complexity.`,
  `Design for failure inside the system too: spread instances across availability zones, isolate tenants or workloads in [[cells]] or bulkheads so one failure cannot take everything down, degrade gracefully (serve stale exposures rather than nothing), and make observability (logs, metrics, traces) part of the architecture, not an afterthought. Test recovery regularly; an untested backup is a hope.`],
 analogy:`RTO and RPO are SLAs for disasters; cells are the bulkhead pattern applied to whole stacks instead of thread pools.`,
 codes:[{file:'Recovery tiers',lang:'log',code:`RTO hours,   RPO 24 h   -> nightly backup, restore to new infrastructure
RTO ~1 hour, RPO minutes -> warm standby, replicated database, scripted failover
RTO minutes, RPO ~0      -> multi-AZ with synchronous replication, automated failover
RTO ~0,      RPO ~0      -> active-active multi-region: hardest, needs conflict handling`}],
 say:`I agree RTO and RPO per service with the business, choose the cheapest design that meets them, and test failover regularly.`},

{id:'finance',short:'Regulated finance',title:`Architecture in a regulated financial institution`,
 body:[
  `Banks add constraints that shape the architecture. Operational resilience rules such as the EU's [[DORA]] require mapped critical services, tested recovery, ICT risk management and oversight of third-party providers, including cloud. Auditability needs immutable records of who changed what. [[Data residency]] rules decide which region data may live in. [[Segregation of duties]] separates who builds, who approves and who deploys.`,
  `Plan for architecture governance: an architecture review for significant changes, ADRs as evidence, fitness functions as continuous controls, and a clear inventory of systems and their dependencies. Vendor platforms such as Calypso or Murex are usually systems of record; integrate around them with anti-corruption layers and reconciliation rather than modifying them deeply.`],
 analogy:`Regulation adds non-functional requirements with legal force: treat them as top-ranked quality attributes with their own fitness functions and evidence.`,
 codes:[{file:'Evidence an architecture produces for auditors',lang:'log',code:`System inventory and C4 diagrams      -> what exists and how it connects
ADRs                                  -> why it is built this way, who approved
Fitness functions in CI               -> rules are enforced on every change
Recovery test reports (RTO/RPO met)   -> resilience is proven, not assumed
Third-party register (cloud, vendors) -> concentration and exit risk understood`}],
 say:`In a bank I treat resilience, auditability and data residency as top-ranked quality attributes, with ADRs, fitness functions and recovery tests as evidence.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Quality scenarios and the first decision`,
 what:`Before any code, write the ranked quality attribute scenarios for the margin platform and record the style decision as ADR-001.`,
 files:[
  {name:'Quality attribute ranking',lang:'log',code:`1. Correctness: money exact, no duplicate calls (decimal types, idempotency)
2. Availability: margin run survives a zone failure, < 2 min disruption
3. Modifiability: a new collateral type touches only the collateral module
4. Auditability: every call and change traceable for 7 years
5. Cost: one team of 6 can run it`},
  {name:'docs/adr/0001-modular-monolith.md (summary)',lang:'log',code:`Decision: one Spring Boot 4.1 application with Spring Modulith modules,
boundaries verified in CI, modules integrated by events.
Rejected: microservices now (one team, no independent scaling need, adds network failure modes).
Revisit when: a module needs its own release cadence or scaling.`}],
 hood:`The ranking does the arguing for you. Microservices would mostly buy independent deployment and scaling, which nothing in the top three needs, while adding failure modes that threaten correctness. That is why the decision is a modular monolith, written down with the condition that would change it.`},

{title:`Create the project and its modules`,
 what:`Generate a Spring Boot 4.1 project with Spring Modulith and lay out one top-level package per bounded context. Anything in a module's base package is its public API; sub-packages such as [[internal]] are private.`,
 files:[
  {name:'Terminal',lang:'sh',code:`curl -s https://start.spring.io/starter.zip -d bootVersion=4.1.2 \\
  -d dependencies=modulith,data-jpa,h2 -d packageName=com.example.margin -o margin.zip`},
  {name:'Package layout',lang:'log',code:`com.example.margin
├── agreements          Agreements (API), AgreementTerms (API)
│   └── internal        AgreementRepository (private to the module)
├── exposure            ExposureCalculator
├── margin              MarginService, MarginCallIssued (event)
├── collateral          CollateralExpectations (listens to MarginCallIssued)
│   └── internal        CollateralLedger
└── reporting           RegulatoryReport (listens to MarginCallIssued)`}],
 hood:`Start.spring.io picked Spring Modulith 2.1.1 for Boot 4.1.2. Modulith treats each direct sub-package of the application's package as a module. The convention makes boundaries visible in the code layout itself, and the next step turns them into rules the build enforces.`},

{title:`Verify the module structure`,
 what:`Add a test that loads the module model, prints each module's dependencies and calls [[verify()]], which fails on cycles and on access to another module's internals.`,
 files:[{name:'ModularityTests.java',code:`ApplicationModules modules = ApplicationModules.of(MarginplatformApplication.class);

@Test
void verifiesModuleBoundaries() {
    modules.forEach(m -> System.out.println("module " + m.getIdentifier() + " -> depends on " + ...));
    modules.verify();
}`}],
 hood:`The dependency graph is a clean chain: agreements has no dependencies, exposure uses agreements, margin uses exposure, and collateral and reporting depend on margin only by listening to its event. Arrows all point one way, so any module can be understood, tested and later extracted from the leaves upwards.`,
 run:{cmd:`$ ./mvnw test -Dtest=ModularityTests
module agreements -> depends on []
module exposure -> depends on [agreements]
module margin -> depends on [exposure]
module collateral -> depends on [margin]
module reporting -> depends on [margin]
Tests run: 2, Failures: 0, Errors: 0, Skipped: 0`}},

{title:`Break a boundary on purpose`,
 what:`Take the shortcut a busy developer might: let the margin module write straight into collateral's internal ledger instead of publishing an event. Run the verification again.`,
 files:[{name:'MarginService.java (the shortcut)',code:`private final CollateralLedger ledger;   // com.example.margin.collateral.internal
...
ledger.expect(agreementId, amount);       // margin now reaches into collateral's internals`}],
 hood:`The build failed with two findings. The module reached a non-exposed type, and because collateral already depends on margin, the shortcut also created a cycle. Either one would turn two modules into one in practice, and an extraction later would need untangling first. The fix is the design you started with: margin publishes [[MarginCallIssued]] and collateral reacts to it.`,
 run:{cmd:`org.springframework.modulith.core.Violations:
- Cycle detected: Slice collateral ->
                Slice margin ->
                Slice collateral
    - Field <com.example.margin.margin.MarginService.ledger> has type
      <com.example.margin.collateral.internal.CollateralLedger>
- Module 'margin' depends on non-exposed type
  com.example.margin.collateral.internal.CollateralLedger within module 'collateral'!`}},

{title:`Integrate modules with events`,
 what:`Publish an event from margin and handle it in collateral with [[@ApplicationModuleListener]]. Test the flow across modules with Modulith's [[Scenario]] API.`,
 files:[
  {name:'CollateralExpectations.java',code:`@ApplicationModuleListener          // async, after the publisher's transaction commits
void on(MarginCallIssued event) { ledger.expect(event.agreementId(), event.amount()); }`},
  {name:'MarginToCollateralScenarioTests.java',code:`@ApplicationModuleTest(mode = BootstrapMode.ALL_DEPENDENCIES, extraIncludes = "collateral")
class MarginToCollateralScenarioTests {
    @Test
    void marginCallCreatesCollateralExpectation(Scenario scenario) {
        scenario.stimulate(() -> margin.issueIfDue(812, new BigDecimal("3750000.00")))
            .andWaitForStateChange(() -> collateral.expectedFor(812), v -> v.signum() > 0)
            .andVerify(v -> assertThat(v).isEqualByComparingTo("2750000.00"));
    }
}`}],
 hood:`The first version of the test lived in the collateral module and bootstrapped "collateral and its dependencies"; it failed with "No qualifying bean of type MarginService". A dependency that exists only through listening to an event type does not pull the publisher's beans into the test, which is a sign of how loose the coupling is. Testing from the margin module with collateral as an extra include works. With the JPA starter, Modulith also stores each event publication until its listener completes, which is a built-in transactional outbox.`,
 run:{cmd:`$ ./mvnw test -Dtest=MarginToCollateralScenarioTests
collateral expected for agreement 812: 2750000.00
Tests run: 1, Failures: 0, Errors: 0, Skipped: 0`}},

{title:`Fitness functions with ArchUnit`,
 what:`Encode two rules: money is never floating point, and domain modules never depend on web frameworks.`,
 files:[
  {name:'First attempt (too broad)',code:`fields().that().haveNameMatching("(?i).*(amount|exposure|threshold|transfer|balance).*")
    .should().haveRawType(BigDecimal.class)`},
  {name:'ArchitectureFitnessTests.java (final)',code:`noFields().should().haveRawType(double.class).orShould().haveRawType(float.class)
    .orShould().haveRawType(Double.class).orShould().haveRawType(Float.class)
    .because("binary floating point cannot represent money exactly").check(classes);

noClasses().that().resideInAnyPackage("..margin.margin..", "..margin.exposure..", "..margin.collateral..")
    .should().dependOnClassesThat().resideInAnyPackage("org.springframework.web..", "jakarta.servlet..")
    .check(classes);`}],
 hood:`The first rule matched on field names and immediately failed on [[MarginService.exposure]], a reference to the exposure service, not an amount. A rule with false positives teaches people to ignore or delete it. Banning floating-point types outright is both simpler and exact. To check it bites, the lab then added a [[double fee]] to the event.`,
 run:{cmd:`First attempt:
Field <com.example.margin.margin.MarginService.exposure> does not have raw type java.math.BigDecimal

Final rule, after adding "double fee" to MarginCallIssued:
Architecture Violation [Priority: MEDIUM] - Rule 'no fields should have raw type double or ...
because binary floating point cannot represent money exactly' was violated (1 times):
Field <com.example.margin.margin.MarginCallIssued.fee> has raw type double`}},

{title:`Generate C4 documentation from the code`,
 what:`Ask Spring Modulith's [[Documenter]] to write diagrams and module canvases.`,
 files:[{name:'ModularityTests.java',code:`new Documenter(modules)
    .writeModulesAsPlantUml()
    .writeIndividualModulesAsPlantUml()
    .writeModuleCanvases();`}],
 hood:`The output is a C4 component diagram of the whole application plus one diagram and one canvas (API, events published and listened to, beans) per module. Because it is generated from the same model the verification uses, it is always as current as the last build. Render it with any PlantUML tool or publish it with the build.`,
 run:{cmd:`$ ls target/spring-modulith-docs
components.puml  module-agreements.puml  module-agreements.adoc  module-collateral.puml
module-collateral.adoc  module-exposure.puml  module-exposure.adoc  module-margin.puml
module-margin.adoc  module-reporting.puml  module-reporting.adoc

$ grep Rel target/spring-modulith-docs/components.puml
Rel(...Reporting, ...Margin, "listens to")
Rel(...Collateral, ...Margin, "listens to")
Rel(...Margin, ...Exposure, "uses")
Rel(...Exposure, ...Agreements, "uses")`}},

{title:`Plan the extraction of a module`,
 what:`Suppose collateral must now be released independently, because a custodian integration changes weekly. Write ADR-002 and the steps to extract it as a service along the event boundary. This step is a design exercise; nothing new was run.`,
 files:[{name:'docs/adr/0002-extract-collateral.md (summary)',lang:'log',code:`Context: custodian integrations change weekly; the rest of the platform releases monthly.
Decision: extract the collateral module as a service; integrate via the MarginCallIssued event on Kafka.
Steps:
  1. Externalise the event: publish MarginCallIssued to Kafka (Modulith event externalisation)
  2. Run the collateral service in shadow, consuming from Kafka; compare with the in-process module
  3. Switch the listener off in the monolith (feature flag); the service is now the owner
  4. Move collateral's tables to the service's own database; no shared tables
Consequences: + independent releases  - a network hop, eventual consistency, a second deployment`}],
 hood:`Steps 3 and 4 of this lab are what make the extraction cheap: collateral already talks to the rest only through one event, so the boundary is already a contract. This is the strangler fig applied inside your own system, and the fitness functions keep the remaining modules from growing new dependencies on collateral while it moves.`}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'software-architecture-q-01',short:`Definition`,q:`Which decision is most clearly architectural?`,
 opts:["Naming a helper method in the margin module","Whether two teams share one database or own their data","Which JSON library to use inside one module of the platform","The format of log messages written by the exposure engine"],ans:1,
 exp:`Architectural decisions are expensive to reverse and affect many parts. A shared database couples teams and schemas for years; the others can be changed locally.`},
{id:'software-architecture-q-02',short:`Quality scenario`,q:`Which is a testable quality attribute requirement?`,
 opts:["The system should be highly available, especially during the morning margin run","If a zone fails during the 09:00 run, margin calls continue within 2 minutes, none lost","The system should use Kubernetes with at least three nodes in different zones","The system should be scalable enough to handle twice today's agreements without any redesign"],ans:1,
 exp:`A scenario names the stimulus, environment, response and a measure, so it can be tested and traded off. "Highly available" alone cannot.`},
{id:'software-architecture-q-03',short:`Default style`,q:`A single team of six starts a new margin platform with five bounded contexts. Which style fits best?`,
 opts:["Microservices, one per bounded context, from day one, so boundaries never erode","A modular monolith with enforced boundaries, extracting services later if needed","A layered monolith with no module boundaries, since one team can coordinate informally","Serverless functions per endpoint, so the team never operates a server at all"],ans:1,
 exp:`It keeps deployment and refactoring simple while keeping boundaries that allow extraction later. Microservices would add distributed-systems cost with no team-autonomy benefit yet.`},
{id:'software-architecture-q-04',short:`Hexagonal`,q:`What is the main benefit of hexagonal (ports and adapters) architecture?`,
 opts:["Fewer classes, because adapters replace the service and repository layers","The domain is independent of frameworks, so it is easy to test and adapters can be swapped","It removes the need for a database, because the domain keeps its own state in memory and replays it","It is required for microservices, which cannot share a domain layer otherwise"],ans:1,
 exp:`The domain depends only on its ports (interfaces); databases, queues and HTTP are adapters at the edge.`},
{id:'software-architecture-q-05',short:`Bounded context`,q:`"Exposure" means different things to the margin team and the market-risk team. What does DDD suggest?`,
 opts:["Force one company-wide definition of exposure, agreed by an architecture board","Model them as separate bounded contexts, each with its own meaning, translated at the boundary","Rename one of them in every system so the two words can never be confused again","Store both in one shared table with a type column that says which kind of exposure each row holds"],ans:1,
 exp:`A bounded context is where a model and its language are consistent. Forcing one model across contexts creates a muddled compromise that fits neither.`},
{id:'software-architecture-q-06',short:`ACL`,q:`Legacy Calypso codes are leaking into every new module. Which pattern stops this?`,
 opts:["A shared kernel, so both sides agree on one model of agreements and trades","An anti-corruption layer that translates the legacy model at the boundary","Event sourcing, so the legacy codes are replayed into the new model over time","A bigger cache in front of the legacy system so its codes are read less often"],ans:1,
 exp:`The anti-corruption layer is the only place that knows the foreign model; everything inside uses the platform's own language.`},
{id:'software-architecture-q-07',short:`Sync chain`,q:`Margin calls collateral synchronously, which calls settlement synchronously. Each is 99.9% available. Roughly what is the chain's availability?`,
 opts:["About 99.9%, the same as each service","About 99.7%, the product of the three","About 99.99%, since the services back each other up","Exactly 100%, because each call is retried"],ans:1,
 exp:`Availabilities of serial dependencies multiply: 0.999^3 is about 0.997. Asynchronous events or caching break the multiplication.`},
{id:'software-architecture-q-08',short:`Contracts`,q:`Which change to a published event is safe for existing consumers?`,
 opts:[`Renaming "amount" to "callAmount"`,`Adding an optional "currency" field`,`Changing "amount" from string to number`,`Removing "agreementId"`],ans:1,
 exp:`Additive, optional changes keep old consumers working. Renames, type changes and removals need a new version and a migration period.`},
{id:'software-architecture-q-09',short:`Shared DB`,q:`Why is a database shared by several teams a problem?`,
 opts:["Databases cannot handle several teams' connection pools at the same time","Every schema change needs every team's agreement, and unknown dependencies break silently","It is always slower, because the teams' queries compete for the same indexes and connection pool","Regulators forbid it, because audit trails must be separated by team"],ans:1,
 exp:`The schema becomes an unversioned, undocumented contract between teams. Own the data and expose it via APIs or events.`},
{id:'software-architecture-q-10',short:`ADR`,q:`What belongs in an architecture decision record?`,
 opts:["Only the final decision, so the record stays short enough to read","The context, the options considered, the decision and its consequences, with a status","The full source code of the change that implemented the decision","Meeting minutes from the review where the decision was taken, with the attendees and the vote"],ans:1,
 exp:`The reasoning and consequences are what future readers need. Accepted ADRs are not edited; a new ADR supersedes them.`},
{id:'software-architecture-q-11',short:`C4`,q:`Which C4 diagram shows deployable units such as the margin application, Postgres and Kafka?`,
 opts:[`Context`,`Container`,`Component`,`Code`],ans:1,
 exp:`Containers are separately runnable or deployable things. Context shows the system among users and other systems; components are inside one container.`},
{id:'software-architecture-q-12',short:`Fitness function`,q:`What is a fitness function?`,
 opts:["A load test run before each release to confirm the latency budget","An automated check, usually in CI, that the architecture keeps a desired property","A health check endpoint that reports whether every module started correctly","A performance review for architects, scored against the quality attributes they were responsible for"],ans:1,
 exp:`Examples: no module cycles, no access to internals, no floating-point money, p99 under budget. They turn review findings into failing builds.`},
{id:'software-architecture-q-13',short:`False positives`,q:`A new ArchUnit rule fails on correct code several times a week. What is the best response?`,
 opts:["Add the failing classes to an ignore list as they appear, with a comment each","Make the rule precise enough to have no false positives, or remove it","Disable the test in CI and run it by hand before each architecture review","Tell developers to rename their fields so the rule stops matching them"],ans:1,
 exp:`Noisy rules train people to ignore all rules. The lab's name-based money rule flagged a service reference; banning floating-point types was exact.`},
{id:'software-architecture-q-14',short:`Legacy`,q:`What is the safest way to replace a legacy margin module in a bank?`,
 opts:["Rewrite it completely and switch over on one weekend when the desk is closed","Strangler fig with an anti-corruption layer and a parallel run before switching","Modify the vendor system directly, since its team knows the calculation best","Freeze all changes for a year so the rewrite can catch up with the legacy system"],ans:1,
 exp:`Incremental replacement with comparison keeps risk small and reversible. Big-bang rewrites chase a moving target and fail late.`},
{id:'software-architecture-q-15',short:`RTO and RPO`,q:`The business accepts 1 hour of downtime and 5 minutes of data loss for margin calls. Which is that?`,
 opts:[`RTO 5 min, RPO 1 h`,`RTO 1 h, RPO 5 min`,`SLA 99.9%`,`MTTR 5 min`],ans:1,
 exp:`RTO is how long recovery may take; RPO is how much recent data may be lost. Together they decide between backups, warm standby and active-active.`},
{id:'software-architecture-q-16',short:`Orchestration vs choreography`,q:`Margin, collateral and notification each react to a call-issued event. Contrast that with one service commanding each step in order. Which is which?`,
 opts:["Both are orchestration, since an event always needs a central coordinator","The event version is orchestration; the commanding service is choreography","Neither: both terms describe how synchronous REST calls are secured","The event version is choreography; the commanding service is orchestration"],ans:3,
 exp:`In choreography each service reacts to events with no central controller. In orchestration one service tells the others what to do and in what order.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'software-architecture-d-01',title:`Cycle in the build`,
 symptom:`org.springframework.modulith.core.Violations:
- Cycle detected: Slice collateral -> Slice margin -> Slice collateral
- Module 'margin' depends on non-exposed type
  com.example.margin.collateral.internal.CollateralLedger within module 'collateral'!`,
 file:`MarginService.java`,lang:`java`,code:`private final CollateralLedger ledger;   // look here
ledger.expect(agreementId, amount);`,
 opts:["Spring Modulith is misconfigured and treats the internal package as a module","Margin reaches into collateral's internals, and collateral already depends on margin","Move [[CollateralLedger]] to a shared utils package that every module may use","Make [[CollateralLedger]] public so the module verification accepts the dependency from margin"],ans:1,
 exp:`This is the lab's real output. A shared utils package or making the type public would only hide the coupling; the event keeps dependencies pointing one way.`},
{id:'software-architecture-d-02',title:`The rule everyone ignores`,
 symptom:`ArchitectureFitnessTests failing on main for 3 weeks.
Field <com.example.margin.margin.MarginService.exposure> does not have raw type java.math.BigDecimal
Team chat: "just skip that test, it's always red"`,
 file:`ArchitectureFitnessTests.java`,lang:`java`,code:`fields().that().haveNameMatching("(?i).*(amount|exposure|threshold).*")   // look here
    .should().haveRawType(BigDecimal.class)`,
 opts:["Rename the service field so it no longer matches the rule's pattern","The rule matches field names, so it flags a service reference called \"exposure\"","Delete all fitness functions, since this one has cost more than it caught","Allow [[double]] for exposure values, which are estimates rather than money and need no exactness"],ans:1,
 exp:`A fitness function with false positives destroys trust in all of them. The precise rule had none and still caught a real double field in the lab.`},
{id:'software-architecture-d-03',title:`The distributed monolith`,
 symptom:`8 microservices, one release train: every release ships all 8 together.
A request to issue a margin call makes 11 synchronous HTTP calls across 6 services.
When reference-data is slow, everything is slow.`,
 opts:["Add more instances of every service so a slow dependency hurts less","The services are split by layer and coupled by sync calls and joint releases","Switch from REST to gRPC so the 11 calls complete fast enough not to matter","Add a service mesh so retries and timeouts are handled outside the services, with no code changes"],ans:1,
 exp:`Independent deployability is the point of microservices. If services must be released together and fail together, the boundaries are wrong; faster protocols do not fix coupling.`},
{id:'software-architecture-d-04',title:`Reporting broke the margin release`,
 symptom:`Release 4.2 renamed margin_calls.amount to call_amount.
Next morning: regulatory report empty, 3 dashboards failing.
None of these teams were in the change review.`,
 opts:["The margin team should never rename columns once a table is in production","Other teams read the margin schema directly, so the schema became an undocumented contract","Add database views for every consumer and keep them forever as the stable interface to the schema","Back up the database more often so a rename can be rolled back within minutes"],ans:1,
 exp:`Data ownership means consumers use the owner's API or events, which are versioned contracts. Views can bridge a migration, but direct schema access remains the root cause.`},
{id:'software-architecture-d-05',title:`Every consumer broke at once`,
 symptom:`v3.1 of the margin service deployed 10:02.
Collateral, reporting and settlement consumers all failing:
  JsonMappingException: Unrecognized field "callAmount"; missing required "amount"`,
 opts:["The consumers are too strict; configure them to ignore unknown fields and to default missing ones","The event's [[amount]] field was renamed, a breaking change to a published contract","Roll forward faster so the consumers are updated before anyone notices the failure","Use XML instead of JSON, where a schema can declare the renamed element"],ans:1,
 exp:`Published events are contracts. Additive changes are safe; renames need a version and a deprecation period, ideally checked by consumer-driven contract tests.`},
{id:'software-architecture-d-06',title:`The rewrite that never shipped`,
 symptom:`Project "Margin 2.0": started 2024, planned 9 months.
Month 26: legacy system received 140 changes since the rewrite began; new system 70% feature complete.
Cut-over date: unknown.`,
 opts:["Add more developers to the rewrite so it reaches feature completeness sooner","A big-bang rewrite chasing a moving legacy target, with no incremental cut-over","Freeze legacy changes until the rewrite finishes, so the target stops moving","Ship the 70% now and fix the rest later, once the legacy system is switched off"],ans:1,
 exp:`Incremental migration delivers value early and limits risk. Freezing legacy is rarely possible in a bank, and adding people late rarely speeds up a late project.`},
{id:'software-architecture-d-07',title:`Nobody knows why`,
 symptom:`Architecture review, 2026: "Why does exposure call the agreements service synchronously 2 M times per run?"
Original team left in 2024. Proposal to change it rejected twice "in case it was for a reason".`,
 opts:["Never change old designs, since their reasons may still apply even if unknown","Decisions were never recorded, so nobody can tell a constraint from an accident","Ask the original team on LinkedIn whether the synchronous call was deliberate","Rewrite the exposure module so the question of why it calls agreements goes away"],ans:1,
 exp:`Without recorded reasoning, teams either repeat old mistakes or are afraid to fix them. ADRs make the "why" survive staff turnover.`},
{id:'software-architecture-d-08',title:`The test that could not find a bean`,
 symptom:`MarginToCollateralScenarioTests (in package collateral, mode ALL_DEPENDENCIES):
UnsatisfiedDependency ... No qualifying bean of type
'com.example.margin.margin.MarginService' available`,
 opts:["[[MarginService]] is missing [[@Service]], so Spring never creates the bean","Collateral depends on margin only by listening to its event, so the test never starts margin's beans","Spring Boot 4 broke dependency injection for module tests and needs a workaround until the next release","Make [[MarginService]] static so the test can reach it without a Spring context"],ans:1,
 exp:`This was the lab's real failure. Event-only coupling is so loose that a module test does not need the publisher; when a test drives both sides, include the listener module explicitly.`}
];
