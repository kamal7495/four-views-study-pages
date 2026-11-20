package ledger.domain;

import java.time.Instant;

/** A closed set of events: the compiler knows every case (sealed, Java 17). */
public sealed interface LedgerEvent permits LedgerEvent.Deposit, LedgerEvent.Withdrawal, LedgerEvent.Transfer, LedgerEvent.Rejected {
    String id();
    Instant at();

    record Deposit(String id, Instant at, String account, long cents, String currency) implements LedgerEvent {
        public Deposit {                                   // compact constructor: validate at construction
            if (cents <= 0) throw new IllegalArgumentException("deposit must be positive: " + cents);
        }
    }
    record Withdrawal(String id, Instant at, String account, long cents, String currency) implements LedgerEvent { }
    record Transfer(String id, Instant at, String from, String to, long cents, String currency) implements LedgerEvent { }
    record Rejected(String id, Instant at, String reason) implements LedgerEvent { }
}
