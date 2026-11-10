package com.example.library;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class LoanPolicy {

    private final int maxLoanDays;

    LoanPolicy(@Value("${library.max-loan-days:14}") int maxLoanDays) {
        this.maxLoanDays = maxLoanDays;
    }

    int maxLoanDays() { return maxLoanDays; }
}
