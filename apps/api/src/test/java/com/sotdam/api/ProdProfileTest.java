package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.payment.PgGateway;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** application-prod.yml 이 운영 .env 값(env.example 과 같은 이름)만으로 뜨는지 — 경로 · 포트만 테스트용으로 바꾼다 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "SOTDAM_JWT_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "SOTDAM_RC_WEBHOOK_SECRET=1123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "SOTDAM_PG_WEBHOOK_SECRET=2123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "SOTDAM_BACKUP_TOKEN=3123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "SOTDAM_CORS_ORIGINS=https://sotdam.example.com,https://console.sotdam.example.com",
        "SOTDAM_WEB_URL=https://sotdam.example.com",
        "SOTDAM_FILES_URL=https://sotdam.example.com",
        "SOTDAM_IMPORT_PUBLIC=false",
        "sotdam.import.public-recipes=false"})
@ActiveProfiles("prod")
class ProdProfileTest {
    static Path tmp;

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) throws Exception {
        tmp = Files.createTempDirectory("sotdam-prod-profile");
        r.add("SOTDAM_DB_PATH", () -> tmp.resolve("db/sotdam").toString().replace(java.io.File.separatorChar, '/'));
        r.add("SOTDAM_UPLOAD_DIR", () -> tmp.resolve("uploads").toString());
        r.add("SOTDAM_BACKUP_DIR", () -> tmp.resolve("backups").toString());
        r.add("SOTDAM_MASTER_FILE", () -> tmp.resolve("bootstrap-master").toString());
    }

    @LocalServerPort int port;
    @Autowired PgGateway gateway;
    @Value("${spring.datasource.url}") String dbUrl;
    @Value("${sotdam.seed.demo-accounts}") boolean demo;

    @Test
    void startsWithProdSettings() throws Exception {
        assertThat(dbUrl).startsWith("jdbc:h2:file:").contains("MODE=PostgreSQL");
        assertThat(demo).isFalse();
        assertThat(gateway.provider()).isEqualTo("DISABLED");
        var http = HttpClient.newHttpClient();
        var ready = http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/actuator/health/readiness")).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(ready.statusCode()).isEqualTo(200);
        assertThat(ready.body()).contains("UP");
    }
}
