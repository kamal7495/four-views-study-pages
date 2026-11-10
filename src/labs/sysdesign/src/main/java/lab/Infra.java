package lab;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Properties;
import org.apache.kafka.clients.admin.AdminClientConfig;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.apache.kafka.common.serialization.StringSerializer;
import redis.clients.jedis.RedisClient;

/** Connections to the three containers in compose.yaml, and the schema. */
final class Infra {
    static final String JDBC = "jdbc:postgresql://localhost:55432/margin";
    static final String KAFKA = "localhost:59092";

    static HikariDataSource pool(int size, long connectionTimeoutMs) {
        HikariConfig c = new HikariConfig();
        c.setJdbcUrl(JDBC);
        c.setUsername("margin");
        c.setPassword("localdev");
        c.setMaximumPoolSize(size);
        c.setConnectionTimeout(connectionTimeoutMs);
        return new HikariDataSource(c);
    }

    static RedisClient redis() { return RedisClient.create("localhost", 56379); }

    static Properties producer() {
        Properties p = new Properties();
        p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA);
        p.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
        p.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
        p.put(ProducerConfig.ACKS_CONFIG, "all");
        p.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, "true");
        return p;
    }

    static Properties consumer(String group) {
        Properties p = new Properties();
        p.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA);
        p.put(ConsumerConfig.GROUP_ID_CONFIG, group);
        p.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        p.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, "false");
        p.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class.getName());
        p.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class.getName());
        return p;
    }

    static Properties admin() {
        Properties p = new Properties();
        p.put(AdminClientConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA);
        return p;
    }

    static void schema(HikariDataSource ds) throws SQLException {
        try (Connection c = ds.getConnection(); Statement s = c.createStatement()) {
            s.execute("""
                CREATE TABLE IF NOT EXISTS agreements (
                  id INT PRIMARY KEY, counterparty TEXT NOT NULL, threshold NUMERIC(18,2) NOT NULL);
                CREATE TABLE IF NOT EXISTS margin_calls (
                  id BIGSERIAL PRIMARY KEY, idempotency_key TEXT UNIQUE,
                  counterparty TEXT NOT NULL, amount NUMERIC(18,2) NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
                CREATE TABLE IF NOT EXISTS outbox (
                  id BIGSERIAL PRIMARY KEY, message_id TEXT NOT NULL, msg_key TEXT NOT NULL, payload TEXT NOT NULL,
                  published BOOLEAN NOT NULL DEFAULT false);
                CREATE TABLE IF NOT EXISTS processed_messages (message_id TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS collateral_balances (counterparty TEXT PRIMARY KEY, balance NUMERIC(18,2) NOT NULL);
                """);
        }
    }

    private Infra() { }
}
