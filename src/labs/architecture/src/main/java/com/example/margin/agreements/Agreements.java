package com.example.margin.agreements;

import com.example.margin.agreements.internal.AgreementRepository;
import org.springframework.stereotype.Service;

/** The only entry point other modules use. */
@Service
public class Agreements {
    private final AgreementRepository repository;
    Agreements(AgreementRepository repository) { this.repository = repository; }

    public AgreementTerms terms(long id) { return repository.findTerms(id); }
}
