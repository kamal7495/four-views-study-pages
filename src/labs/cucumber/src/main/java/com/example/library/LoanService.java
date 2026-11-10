package com.example.library;

import java.time.Clock;
import java.time.LocalDate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LoanService {
    private final LoanRepository loans;
    private final BookRepository books;
    private final Clock clock;
    private final int maxLoans;
    private final int maxLoanDays;

    public LoanService(LoanRepository loans, BookRepository books, Clock clock,
                       @Value("${library.max-loans:3}") int maxLoans,
                       @Value("${library.max-loan-days:14}") int maxLoanDays) {
        this.loans = loans; this.books = books; this.clock = clock;
        this.maxLoans = maxLoans; this.maxLoanDays = maxLoanDays;
    }

    @Transactional
    public Loan borrow(Long bookId, String member) {
        Book book = books.findById(bookId).orElseThrow(() -> new BookNotFoundException(bookId));
        if (loans.existsByBookIdAndReturnedFalse(bookId)) throw new LoanRefusedException(book.getTitle() + " is already on loan");
        if (loans.countByMemberAndReturnedFalse(member) >= maxLoans)
            throw new LoanRefusedException(member + " already has " + maxLoans + " books on loan");
        return loans.save(new Loan(bookId, member, LocalDate.now(clock).plusDays(maxLoanDays)));
    }
}
