package com.example.margin.collateral;

import com.example.margin.collateral.internal.CollateralLedger;
import com.example.margin.margin.MarginCallIssued;
import java.math.BigDecimal;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Service;

@Service
public class CollateralExpectations {
    private final CollateralLedger ledger;
    CollateralExpectations(CollateralLedger ledger) { this.ledger = ledger; }

    @ApplicationModuleListener          // async, after the publisher's transaction commits, in its own transaction
    void on(MarginCallIssued event) { ledger.expect(event.agreementId(), event.amount()); }

    public BigDecimal expectedFor(long agreementId) { return ledger.expectedFor(agreementId); }
}
