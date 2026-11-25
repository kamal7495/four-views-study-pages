package com.example.library.boot4;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {"spring.mvc.apiversion.use.header=X-API-Version", "spring.mvc.apiversion.default=1", "spring.mvc.apiversion.supported=1,2"})
class Boot4FeaturesTest {

    @RestController
    static class Hello {
        @GetMapping(path = "/hello", version = "1") String v1() { return "hello v1"; }
        @GetMapping(path = "/hello", version = "2") String v2() { return "hello v2"; }
    }

    @HttpExchange("/hello")
    interface HelloClient {
        @GetExchange String hello();
    }

    @TestConfiguration
    static class Config {
        @Bean Hello hello() { return new Hello(); }
    }

    @LocalServerPort int port;

    @Test
    void apiVersioningByHeader() {
        RestClient rc = RestClient.create("http://localhost:" + port);
        String none = rc.get().uri("/hello").retrieve().body(String.class);
        String v2 = rc.get().uri("/hello").header("X-API-Version", "2").retrieve().body(String.class);
        int status;
        try { rc.get().uri("/hello").header("X-API-Version", "9").retrieve().body(String.class); status = 200; }
        catch (org.springframework.web.client.RestClientResponseException e) { status = e.getStatusCode().value(); }
        System.out.println("VERSIONING no header -> " + none + " | header 2 -> " + v2 + " | header 9 (unsupported) -> HTTP " + status);
        assertThat(v2).isEqualTo("hello v2");
    }

    @Test
    void httpServiceClient() {
        RestClient rc = RestClient.create("http://localhost:" + port);
        HelloClient client = HttpServiceProxyFactory.builderFor(RestClientAdapter.create(rc)).build().createClient(HelloClient.class);
        String body = client.hello();
        System.out.println("HTTPEXCHANGE interface method hello() returned: " + body);
        assertThat(body).isEqualTo("hello v1");
    }

    @Test
    void restTestClient() {
        RestTestClient c = RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
        c.get().uri("/hello").exchange().expectStatus().isOk().expectBody(String.class).isEqualTo("hello v1");
        System.out.println("RESTTESTCLIENT GET /hello -> 200 'hello v1' asserted with expectStatus().isOk().expectBody(String.class)");
    }
}
