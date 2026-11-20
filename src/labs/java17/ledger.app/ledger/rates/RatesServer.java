package ledger.rates;

import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.Executors;

/** A local FX rates endpoint. SGD is deliberately slow, so the client's timeout and fallback have something to do. */
public final class RatesServer implements AutoCloseable {
    private static final Map<String, String> RATES = Map.of("EUR", "1.0000", "USD", "1.0850", "GBP", "0.8540", "SGD", "1.4600");
    private final HttpServer server;
    private java.util.concurrent.ExecutorService pool;

    public RatesServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/rate", ex -> {
            String cur = ex.getRequestURI().getQuery().split("=")[1];
            try { if (cur.equals("SGD")) Thread.sleep(800); else Thread.sleep(15); } catch (InterruptedException ignored) { }
            byte[] body = RATES.getOrDefault(cur, "0").getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, body.length);
            try (var os = ex.getResponseBody()) { os.write(body); }
        });
        pool = Executors.newFixedThreadPool(8, r -> { var t = new Thread(r, "rates-http"); t.setDaemon(true); return t; });
        server.setExecutor(pool);
        server.start();
    }

    public int port() { return server.getAddress().getPort(); }
    @Override public void close() { server.stop(0); pool.shutdownNow(); }
}
