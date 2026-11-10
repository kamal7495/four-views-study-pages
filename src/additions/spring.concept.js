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
