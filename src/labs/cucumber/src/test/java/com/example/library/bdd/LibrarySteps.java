package com.example.library.bdd;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.library.*;
import io.cucumber.datatable.DataTable;
import io.cucumber.java.Before;
import io.cucumber.java.en.*;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

public class LibrarySteps {
    private final BookRepository books;
    private final LoanRepository loans;
    private final TestClock clock;
    private final ScenarioState state;
    private final RestClient http;

    public LibrarySteps(BookRepository books, LoanRepository loans, TestClock clock,
                        ScenarioState state, @LocalServerPort int port) {
        this.books = books; this.loans = loans; this.clock = clock; this.state = state;
        this.http = RestClient.create("http://localhost:" + port);
    }

    @Before
    public void cleanDatabase() {                       // every scenario starts from an empty library
        loans.deleteAll();
        books.deleteAll();
    }

    @Given("the library has these books:")
    public void theLibraryHas(DataTable table) {
        for (Map<String, String> row : table.asMaps()) {
            Book saved = books.save(new Book(row.get("title"), row.get("author")));
            state.rememberBook(row.get("title"), saved.getId());
        }
    }

    @Given("today is {localDate}")
    public void todayIs(LocalDate day) { clock.setToday(day); }

    @Given("{string} has borrowed {string}")
    public void hasBorrowed(String member, String title) {
        borrow(member, title);
        assertThat(state.status()).isEqualTo(201);
    }

    @Given("{string} already has {int} books on loan")
    public void alreadyHas(String member, int count) {
        String[] titles = {"Dune", "Neuromancer", "Emma"};
        for (int i = 0; i < count; i++) hasBorrowed(member, titles[i]);
    }

    @When("{string} borrows {string}")
    public void borrows(String member, String title) { borrow(member, title); }

    @Then("the loan is accepted")
    public void accepted() { assertThat(state.status()).as(state.body()).isEqualTo(201); }

    @Then("the loan is refused")
    public void refused() { assertThat(state.status()).isEqualTo(409); }

    @Then("the loan is refused because {string}")
    public void refusedBecause(String reason) {
        assertThat(state.status()).isEqualTo(409);
        assertThat(state.body()).contains(reason);
    }

    @Then("the book is due back on {localDate}")
    public void dueOn(LocalDate due) { assertThat(state.body()).contains("\"dueDate\":\"" + due + "\""); }

    private void borrow(String member, String title) {
        String json = "{\"bookId\":" + state.bookId(title) + ",\"member\":\"" + member + "\"}";
        http.post().uri("/api/loans").contentType(MediaType.APPLICATION_JSON).body(json)
            .exchange((req, res) -> {
                state.response(res.getStatusCode().value(), new String(res.getBody().readAllBytes()));
                return null;
            });
    }
}
