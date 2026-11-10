package lab;

import com.zaxxer.hikari.HikariDataSource;
import java.math.BigDecimal;
import java.sql.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.apache.kafka.clients.admin.Admin;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.clients.producer.KafkaProducer;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.clients.producer.RecordMetadata;
import redis.clients.jedis.RedisClient;
import redis.clients.jedis.params.SetParams;

/** System design experiments for the margin-call service. Run: ./mvnw -q exec:java -Dexec.args=<name> */
public class Main {

    public static void main(String[] args) throws Exception {
        String exp = args.length > 0 ? args[0] : "help";
        switch (exp) {
            case "seed" -> seed();
            case "cache" -> cache();
            case "stampede" -> stampede();
            case "idempotency" -> idempotency();
            case "outbox" -> outbox();
            case "partitions" -> partitions();
            case "ratelimit" -> rateLimit();
            case "pool" -> pool();
            default -> System.out.println("experiments: seed cache stampede idempotency outbox partitions ratelimit pool");
        }
        System.exit(0);
    }

    /* ---------------------------------------------------------------- seed */
    static void seed() throws Exception {
        try (HikariDataSource ds = Infra.pool(4, 5000); Connection c = ds.getConnection()) {
            Infra.schema(ds);
            try (Statement s = c.createStatement()) {
                s.execute("TRUNCATE agreements, margin_calls, outbox, processed_messages, collateral_balances");
                s.execute("INSERT INTO agreements SELECT g, 'CP-' || (g % 500), 1000000 FROM generate_series(1, 10000) g");
                s.execute("INSERT INTO collateral_balances VALUES ('CP-7', 0)");
            }
            System.out.println("seeded 10000 agreements for 500 counterparties");
        }
        try (RedisClient r = Infra.redis()) { r.flushAll(); }
    }

    /** Reading an agreement costs a real query plus simulated work (joins, a remote valuation). */
    static String loadAgreement(Connection c, int id, AtomicInteger dbReads) throws SQLException { return loadAgreement(c, id, dbReads, 0.005); }
    static String loadAgreement(Connection c, int id, AtomicInteger dbReads, double seconds) throws SQLException {
        dbReads.incrementAndGet();
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT counterparty || ':' || threshold FROM agreements, pg_sleep(?) WHERE id = ?")) {
            ps.setDouble(1, seconds);
            ps.setInt(2, id);
            try (ResultSet rs = ps.executeQuery()) { rs.next(); return rs.getString(1); }
        }
    }

    /* --------------------------------------------------------------- cache */
    static void cache() throws Exception {
        Random rnd = new Random(42);
        int[] ids = new int[2000];
        for (int i = 0; i < ids.length; i++) ids[i] = 1 + (rnd.nextDouble() < 0.9 ? rnd.nextInt(100) : rnd.nextInt(10000)); // 90% of reads hit 100 hot agreements
        try (HikariDataSource ds = Infra.pool(4, 5000); Connection c = ds.getConnection(); RedisClient r = Infra.redis()) {
            r.flushAll();
            for (String mode : List.of("no cache", "cache-aside")) {
                AtomicInteger dbReads = new AtomicInteger();
                long[] lat = new long[ids.length];
                long start = System.nanoTime();
                for (int i = 0; i < ids.length; i++) {
                    long t0 = System.nanoTime();
                    if (mode.equals("no cache")) {
                        loadAgreement(c, ids[i], dbReads);
                    } else {
                        String key = "agreement:" + ids[i];
                        String v = r.get(key);
                        if (v == null) { v = loadAgreement(c, ids[i], dbReads); r.setex(key, 60, v); }
                    }
                    lat[i] = System.nanoTime() - t0;
                }
                Arrays.sort(lat);
                System.out.printf("%-12s reads=%d  db queries=%d  hit ratio=%.0f%%  p50=%.2f ms  p99=%.2f ms  total=%d ms%n",
                    mode, ids.length, dbReads.get(), 100.0 * (ids.length - dbReads.get()) / ids.length,
                    lat[lat.length / 2] / 1e6, lat[(int) (lat.length * 0.99)] / 1e6, (System.nanoTime() - start) / 1_000_000);
            }
        }
    }

    /* ------------------------------------------------------------ stampede */
    static void stampede() throws Exception {
        try (HikariDataSource ds = Infra.pool(50, 30000); RedisClient r = Infra.redis()) {
            for (String mode : List.of("plain cache-aside", "with a rebuild lock")) {
                r.del("agreement:1", "lock:agreement:1");               // the hot key has just expired
                AtomicInteger dbReads = new AtomicInteger();
                CountDownLatch go = new CountDownLatch(1);
                long start;
                try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
                    List<Future<String>> fs = new ArrayList<>();
                    for (int i = 0; i < 200; i++) fs.add(ex.submit(() -> {
                        go.await();
                        return mode.startsWith("plain") ? plainGet(ds, r, dbReads) : lockedGet(ds, r, dbReads);
                    }));
                    start = System.nanoTime();
                    go.countDown();
                    for (Future<String> f : fs) f.get();
                }
                System.out.printf("%-20s concurrent requests=200  db queries=%d  time=%d ms%n",
                    mode, dbReads.get(), (System.nanoTime() - start) / 1_000_000);
            }
        }
    }
    static String plainGet(HikariDataSource ds, RedisClient r, AtomicInteger dbReads) throws SQLException {
        String v = r.get("agreement:1");
        if (v != null) return v;
        try (Connection c = ds.getConnection()) { v = loadAgreement(c, 1, dbReads, 0.2); }   // a 200 ms rebuild
        r.setex("agreement:1", 60, v);
        return v;
    }
    static String lockedGet(HikariDataSource ds, RedisClient r, AtomicInteger dbReads) throws Exception {
        while (true) {
            String v = r.get("agreement:1");
            if (v != null) return v;
            // only the caller that wins SET NX rebuilds; the lock expires by itself if that caller dies
            if ("OK".equals(r.set("lock:agreement:1", "1", SetParams.setParams().nx().px(2000)))) {
                v = r.get("agreement:1");                          // double-check: someone may have just rebuilt it
                if (v != null) { r.del("lock:agreement:1"); return v; }
                try (Connection c = ds.getConnection()) { v = loadAgreement(c, 1, dbReads, 0.2); }   // a 200 ms rebuild
                r.setex("agreement:1", 60, v);
                r.del("lock:agreement:1");
                return v;
            }
            Thread.sleep(5);                                       // everyone else waits briefly for the cache
        }
    }

    /* --------------------------------------------------------- idempotency */
    static long createCall(Connection c, String key, String cp, BigDecimal amount) throws SQLException {
        String sql = key == null
            ? "INSERT INTO margin_calls (counterparty, amount) VALUES (?, ?) RETURNING id"
            : "INSERT INTO margin_calls (idempotency_key, counterparty, amount) VALUES (?, ?, ?) "
              + "ON CONFLICT (idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key RETURNING id";
        try (PreparedStatement ps = c.prepareStatement(sql)) {
            int i = 1;
            if (key != null) ps.setString(i++, key);
            ps.setString(i++, cp);
            ps.setBigDecimal(i, amount);
            try (ResultSet rs = ps.executeQuery()) { rs.next(); return rs.getLong(1); }
        }
    }
    static void idempotency() throws Exception {
        try (HikariDataSource ds = Infra.pool(20, 5000)) {
            try (Connection c = ds.getConnection(); Statement s = c.createStatement()) { s.execute("TRUNCATE margin_calls"); }
            // the client times out and retries twice: the first two responses were lost
            try (Connection c = ds.getConnection()) {
                for (int attempt = 1; attempt <= 3; attempt++) createCall(c, null, "CP-7", new BigDecimal("2500000.00"));
            }
            System.out.println("without a key, 3 attempts      -> margin calls stored: " + count(ds, "CP-7"));
            try (Connection c = ds.getConnection()) {
                Set<Long> ids = new TreeSet<>();
                for (int attempt = 1; attempt <= 3; attempt++) ids.add(createCall(c, "mc-2026-11-10-CP-8", "CP-8", new BigDecimal("2500000.00")));
                System.out.println("with Idempotency-Key, 3 attempts -> stored: " + count(ds, "CP-8") + ", ids returned: " + ids);
            }
            // 20 concurrent retries with the same key (a client and a proxy both retrying)
            Set<Long> ids = ConcurrentHashMap.newKeySet();
            try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
                for (int i = 0; i < 20; i++) ex.submit(() -> {
                    try (Connection c = ds.getConnection()) { ids.add(createCall(c, "mc-2026-11-10-CP-9", "CP-9", new BigDecimal("750000.00"))); }
                    return null;
                });
            }
            System.out.println("with Idempotency-Key, 20 concurrent -> stored: " + count(ds, "CP-9") + ", distinct ids returned: " + ids.size());
        }
    }
    static int count(HikariDataSource ds, String cp) throws SQLException {
        try (Connection c = ds.getConnection(); PreparedStatement ps = c.prepareStatement("SELECT count(*) FROM margin_calls WHERE counterparty = ?")) {
            ps.setString(1, cp);
            try (ResultSet rs = ps.executeQuery()) { rs.next(); return rs.getInt(1); }
        }
    }

    /* -------------------------------------------------------------- outbox */
    static void outbox() throws Exception {
        String topic = "margin-calls";
        try (Admin admin = Admin.create(Infra.admin())) {
            if (!admin.listTopics().names().get().contains(topic))
                admin.createTopics(List.of(new NewTopic(topic, 3, (short) 1))).all().get();
        }
        try (HikariDataSource ds = Infra.pool(4, 5000)) {
            try (Connection c = ds.getConnection(); Statement s = c.createStatement()) {
                s.execute("TRUNCATE outbox, processed_messages; UPDATE collateral_balances SET balance = 0 WHERE counterparty = 'CP-7'");
            }
            // 1. one local transaction writes the business row AND the event
            String messageId = UUID.randomUUID().toString();
            try (Connection c = ds.getConnection()) {
                c.setAutoCommit(false);
                createCall(c, "mc-outbox-" + messageId, "CP-7", new BigDecimal("2500000.00"));
                try (PreparedStatement ps = c.prepareStatement("INSERT INTO outbox (message_id, msg_key, payload) VALUES (?, 'CP-7', ?)")) {
                    ps.setString(1, messageId);
                    ps.setString(2, "{\"messageId\":\"" + messageId + "\",\"counterparty\":\"CP-7\",\"amount\":2500000.00}");
                    ps.executeUpdate();
                }
                c.commit();
            }
            // 2. the relay publishes, then crashes before marking the row published, restarts and publishes again
            try (KafkaProducer<String, String> p = new KafkaProducer<>(Infra.producer())) {
                for (int run = 1; run <= 2; run++) {
                    try (Connection c = ds.getConnection(); Statement s = c.createStatement();
                         ResultSet rs = s.executeQuery("SELECT id, msg_key, payload FROM outbox WHERE NOT published ORDER BY id")) {
                        while (rs.next()) {
                            RecordMetadata md = p.send(new ProducerRecord<>(topic, rs.getString(2), rs.getString(3))).get();
                            System.out.printf("relay run %d: published outbox row %d to %s-%d @ offset %d%n", run, rs.getLong(1), topic, md.partition(), md.offset());
                            if (run == 2) try (Statement u = c.createStatement()) { u.execute("UPDATE outbox SET published = true WHERE id = " + rs.getLong(1)); }
                        }
                    }
                    if (run == 1) System.out.println("relay crashed before marking the row published; restarting");
                }
            }
            // 3. the consumer applies each message once, using the message id as a dedupe key in the same transaction
            int delivered = 0, applied = 0;
            try (KafkaConsumer<String, String> k = new KafkaConsumer<>(Infra.consumer("collateral-" + messageId))) {
                k.subscribe(List.of(topic));
                long until = System.currentTimeMillis() + 15000;
                while (System.currentTimeMillis() < until && delivered < 2) {
                    for (ConsumerRecord<String, String> rec : k.poll(Duration.ofMillis(500))) {
                        if (!rec.value().contains(messageId)) continue;
                        delivered++;
                        try (Connection c = ds.getConnection()) {
                            c.setAutoCommit(false);
                            int fresh;
                            try (PreparedStatement ps = c.prepareStatement("INSERT INTO processed_messages VALUES (?) ON CONFLICT DO NOTHING")) {
                                ps.setString(1, messageId); fresh = ps.executeUpdate();
                            }
                            if (fresh == 1) {
                                try (Statement s = c.createStatement()) { s.execute("UPDATE collateral_balances SET balance = balance + 2500000.00 WHERE counterparty = 'CP-7'"); }
                                applied++;
                            }
                            c.commit();
                        }
                    }
                    k.commitSync();
                }
            }
            try (Connection c = ds.getConnection(); Statement s = c.createStatement();
                 ResultSet rs = s.executeQuery("SELECT balance FROM collateral_balances WHERE counterparty = 'CP-7'")) {
                rs.next();
                System.out.printf("consumer: delivered=%d applied=%d  CP-7 balance=%s%n", delivered, applied, rs.getBigDecimal(1));
            }
        }
    }

    /* ---------------------------------------------------------- partitions */
    static void partitions() throws Exception {
        try (Admin admin = Admin.create(Infra.admin()); KafkaProducer<String, String> p = new KafkaProducer<>(Infra.producer())) {
            List<String> topics = List.of("exposures-by-cp", "exposures-salted-6", "exposures-salted-24");
            for (String topic : topics) {
                if (admin.listTopics().names().get().contains(topic)) admin.deleteTopics(List.of(topic)).all().get();
            }
            Thread.sleep(1000);
            admin.createTopics(topics.stream().map(t -> new NewTopic(t, 6, (short) 1)).toList()).all().get();
            for (String topic : topics) {
                Random rnd = new Random(7);
                int[] perPartition = new int[6];
                List<Future<RecordMetadata>> fs = new ArrayList<>();
                for (int i = 0; i < 12000; i++) {
                    String cp = rnd.nextDouble() < 0.7 ? "CP-BIGBANK" : "CP-" + rnd.nextInt(499);   // one counterparty is 70% of the flow
                    int buckets = topic.endsWith("-24") ? 24 : topic.endsWith("-6") ? 6 : 1;
                    String key = buckets == 1 ? cp : cp + "#" + (i % buckets);   // salt: spread one key over several
                    fs.add(p.send(new ProducerRecord<>(topic, key, "{\"cp\":\"" + cp + "\"}")));
                }
                for (Future<RecordMetadata> f : fs) perPartition[f.get().partition()]++;
                System.out.printf("%-20s messages per partition: %s%n", topic, Arrays.toString(perPartition));
            }
        }
    }

    /* ----------------------------------------------------------- ratelimit */
    static final String TOKEN_BUCKET = """
        local tokens = tonumber(redis.call('HGET', KEYS[1], 'tokens') or ARGV[1])
        local ts = tonumber(redis.call('HGET', KEYS[1], 'ts') or ARGV[3])
        local now = tonumber(ARGV[3])
        tokens = math.min(tonumber(ARGV[1]), tokens + (now - ts) / 1000 * tonumber(ARGV[2]))
        local allowed = 0
        if tokens >= 1 then tokens = tokens - 1; allowed = 1 end
        redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
        redis.call('PEXPIRE', KEYS[1], 60000)
        return allowed
        """;
    static void rateLimit() throws Exception {
        try (RedisClient r = Infra.redis()) {
            r.del("rl:client-42");
            int allowed = 0, rejected = 0;
            long start = System.currentTimeMillis();
            for (int i = 0; i < 50; i++) {                          // 50 requests spread over one second
                Object ok = r.eval(TOKEN_BUCKET, List.of("rl:client-42"),
                    List.of("10", "5", String.valueOf(System.currentTimeMillis())));   // capacity 10, refill 5 per second
                if (((Long) ok) == 1) allowed++; else rejected++;
                Thread.sleep(20);
            }
            System.out.printf("token bucket (10 burst, 5/s): requests=50 over %d ms  allowed=%d  rejected with 429=%d%n",
                System.currentTimeMillis() - start, allowed, rejected);
        }
    }

    /* ---------------------------------------------------------------- pool */
    static void pool() throws Exception {
        for (String mode : List.of("hold connection during remote call", "remote call first, short transaction")) {
            try (HikariDataSource ds = Infra.pool(5, 1000)) {
                AtomicInteger ok = new AtomicInteger(), timedOut = new AtomicInteger();
                long start = System.nanoTime();
                try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
                    for (int i = 0; i < 50; i++) ex.submit(() -> {
                        try {
                            if (mode.startsWith("hold")) {
                                try (Connection c = ds.getConnection()) {
                                    Thread.sleep(300);                // remote pricing call while holding the connection
                                    c.createStatement().execute("SELECT 1");
                                }
                            } else {
                                Thread.sleep(300);                    // remote pricing call, no connection held
                                try (Connection c = ds.getConnection()) { c.createStatement().execute("SELECT 1"); }
                            }
                            ok.incrementAndGet();
                        } catch (SQLException e) { timedOut.incrementAndGet(); }
                        return null;
                    });
                }
                System.out.printf("%-36s pool=5 requests=50  ok=%d  timed out=%d  time=%d ms%n",
                    mode, ok.get(), timedOut.get(), (System.nanoTime() - start) / 1_000_000);
            }
        }
    }
}
