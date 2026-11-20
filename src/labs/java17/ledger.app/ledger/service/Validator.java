package ledger.service;

import ledger.domain.LedgerEvent;
import ledger.domain.LedgerEvent.*;

import java.time.Clock;
import java.time.Duration;
import java.util.Optional;

/** Validation returns Optional<Rejected>: empty means valid. The Clock is injected so tests can fix the time. */
public final class Validator {
    private static final Duration MAX_SKEW = Duration.ofMinutes(5);
    private final Clock clock;

    public Validator(Clock clock) { this.clock = clock; }

    public Optional<Rejected> check(LedgerEvent e) {
        if (e.at().isAfter(clock.instant().plus(MAX_SKEW))) return Optional.of(new Rejected(e.id(), e.at(), "timestamp in the future"));
        if (e instanceof Transfer t && t.from().equals(t.to())) return Optional.of(new Rejected(e.id(), e.at(), "transfer to the same account"));
        if (e instanceof Withdrawal w && w.cents() <= 0) return Optional.of(new Rejected(e.id(), e.at(), "non-positive withdrawal"));
        return Optional.empty();
    }
}
