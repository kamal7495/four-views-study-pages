package com.example.margin.margin;

import com.example.margin.exposure.ExposureCalculator;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MarginService {
    private final ExposureCalculator exposure;
    private final ApplicationEventPublisher events;
    private final AtomicLong ids = new AtomicLong(30);

    MarginService(ExposureCalculator exposure, ApplicationEventPublisher events) {
        this.exposure = exposure; this.events = events;
    }

    @Transactional
    public Optional<MarginCallIssued> issueIfDue(long agreementId, BigDecimal currentExposure) {
        BigDecimal amount = exposure.callAmount(agreementId, currentExposure);
        if (amount.signum() == 0) return Optional.empty();
        MarginCallIssued issued = new MarginCallIssued(ids.incrementAndGet(), agreementId, amount);
        events.publishEvent(issued);          // stored in the event publication registry, delivered after commit
        return Optional.of(issued);
    }
}
