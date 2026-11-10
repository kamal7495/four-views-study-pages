package com.example.margin.agreements.internal;

import com.example.margin.agreements.AgreementTerms;
import java.math.BigDecimal;
import org.springframework.stereotype.Repository;

/** Internal: storage details stay inside the module. */
@Repository
public class AgreementRepository {
    public AgreementTerms findTerms(long id) {
        return new AgreementTerms(id, "CP-7", new BigDecimal("1000000.00"), new BigDecimal("250000.00"));
    }
}
