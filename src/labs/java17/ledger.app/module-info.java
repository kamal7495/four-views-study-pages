module ledger.app {
    requires java.net.http;     // HttpClient (Java 11)
    requires jdk.httpserver;    // the lab's local rates server
    exports ledger.domain;      // events are the public API
    // ledger.service and ledger.rates stay hidden from other modules
}
