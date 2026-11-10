package com.example.library.bdd;

import io.cucumber.spring.ScenarioScope;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Shared between step classes for one scenario only. Injected as a proxy, so use methods, not fields. */
@Component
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
}
