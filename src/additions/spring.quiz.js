{short:`Dirty checking`,
 q:`Inside a [[@Transactional]] method you load an entity and call [[setName("New")]], but never call [[save]]. What happens at commit?`,
 opts:[`The change is lost`,`Hibernate detects the change and writes an UPDATE at commit`,`An exception is thrown because [[save]] was not called`,`Only the in-memory object changes`],ans:1,
 exp:`An entity loaded inside a transaction is managed. At flush time Hibernate compares it with the state it loaded and issues the UPDATE itself. Outside a transaction, or for a detached entity, you would need [[save]].`},
{short:`The N+1 problem`,
 q:`[[books]] is a lazy collection. How many SQL queries does this run?`,
 file:`Library report`,code:`List<Author> authors = authorRepo.findAll();      // 50 authors
for (Author a : authors) {
    System.out.println(a.getBooks().size());      // touches the lazy collection
}`,
 opts:[`1`,`2`,`51`,`50`],ans:2,
 exp:`One query loads the authors, then one more runs for each author the first time its lazy collection is touched: 1 + 50. A [[join fetch]] query, an [[@EntityGraph]] or a batch size loads the books together.`},
{short:`REQUIRES_NEW`,
 q:`[[placeOrder()]] is [[@Transactional]] and calls [[auditService.log()]], a method on another bean annotated [[@Transactional(propagation = Propagation.REQUIRES_NEW)]]. Later, [[placeOrder]] throws a [[RuntimeException]]. What happens to the audit row?`,
 opts:[`It is rolled back with the order`,`It stays committed, because it ran in its own transaction`,`It is never written`,`Spring refuses to start a nested transaction`],ans:1,
 exp:`[[REQUIRES_NEW]] suspends the caller's transaction and runs a separate one that commits on its own. The order rolls back and the audit row survives. This only works because [[log]] is on another bean, so the call goes through that bean's proxy.`},
{short:`Grouped configuration`,
 q:`You have six related settings under [[library.*]]. What does Spring Boot recommend for reading them?`,
 opts:[`Six [[@Value]] fields`,`One [[@ConfigurationProperties("library")]] record or class, bound and validated as a single object`,`Reading [[System.getenv]] directly`,`A constants class`],ans:1,
 exp:`[[@ConfigurationProperties]] binds a group of keys into one typed object, supports relaxed binding and validation, and keeps the names in one place. [[@Value]] is fine for one or two single values.`},
{short:`Repository test slice`,
 q:`You want to test a repository's custom query against a real schema without starting the web layer. Which annotation fits?`,
 opts:[`[[@WebMvcTest]]`,`[[@DataJpaTest]]`,`[[@SpringBootTest]]`,`[[@JsonTest]]`],ans:1,
 exp:`[[@DataJpaTest]] loads only the JPA parts (entities, repositories and a DataSource) and rolls each test back at the end. [[@SpringBootTest]] would start the whole application context, which is slower.`}
