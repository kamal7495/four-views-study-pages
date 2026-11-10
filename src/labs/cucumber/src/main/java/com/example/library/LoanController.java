package com.example.library;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/loans")
public class LoanController {
    public record LoanRequest(@NotNull Long bookId, @NotBlank String member) { }

    private final LoanService service;
    public LoanController(LoanService service) { this.service = service; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Loan borrow(@Valid @RequestBody LoanRequest request) {
        return service.borrow(request.bookId(), request.member());
    }
}
