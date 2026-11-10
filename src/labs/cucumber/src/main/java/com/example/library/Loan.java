package com.example.library;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
public class Loan {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long bookId;
    private String member;
    private LocalDate dueDate;
    private boolean returned;

    protected Loan() { }
    public Loan(Long bookId, String member, LocalDate dueDate) {
        this.bookId = bookId; this.member = member; this.dueDate = dueDate;
    }
    public Long getId() { return id; }
    public Long getBookId() { return bookId; }
    public String getMember() { return member; }
    public LocalDate getDueDate() { return dueDate; }
    public boolean isReturned() { return returned; }
    void markReturned() { this.returned = true; }
}
