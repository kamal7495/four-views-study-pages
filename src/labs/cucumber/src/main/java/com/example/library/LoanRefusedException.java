package com.example.library;

public class LoanRefusedException extends RuntimeException {
    public LoanRefusedException(String message) { super(message); }
}
