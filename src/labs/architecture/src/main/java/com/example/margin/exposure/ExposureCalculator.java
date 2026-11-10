package com.example.margin.exposure;

import com.example.margin.agreements.Agreements;
import com.example.margin.agreements.AgreementTerms;
import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service
public class ExposureCalculator {
    private final Agreements agreements;
    ExposureCalculator(Agreements agreements) { this.agreements = agreements; }

    /** Amount to call: exposure above threshold, if it reaches the minimum transfer amount. */
    public BigDecimal callAmount(long agreementId, BigDecimal exposure) {
        AgreementTerms t = agreements.terms(agreementId);
        BigDecimal excess = exposure.subtract(t.threshold());
        return excess.compareTo(t.minimumTransfer()) >= 0 ? excess : BigDecimal.ZERO;
    }
}
