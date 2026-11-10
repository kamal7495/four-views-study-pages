package com.example.library;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LoanRepository extends JpaRepository<Loan, Long> {
    long countByMemberAndReturnedFalse(String member);
    boolean existsByBookIdAndReturnedFalse(Long bookId);
}
