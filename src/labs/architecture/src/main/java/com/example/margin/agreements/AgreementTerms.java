package com.example.margin.agreements;

import java.math.BigDecimal;

/** Published API of the agreements module: what other modules may know about a CSA. */
public record AgreementTerms(long id, String counterparty, BigDecimal threshold, BigDecimal minimumTransfer) { }
