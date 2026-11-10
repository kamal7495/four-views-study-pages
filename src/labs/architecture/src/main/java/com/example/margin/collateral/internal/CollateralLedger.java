package com.example.margin.collateral.internal;

import java.math.BigDecimal;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Internal to the collateral module. */
@Component
public class CollateralLedger {
    private final Map<Long, BigDecimal> expected = new ConcurrentHashMap<>();
    public void expect(long agreementId, BigDecimal amount) { expected.merge(agreementId, amount, BigDecimal::add); }
    public BigDecimal expectedFor(long agreementId) { return expected.getOrDefault(agreementId, BigDecimal.ZERO); }
}
