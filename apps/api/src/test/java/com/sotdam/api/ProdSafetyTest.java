package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.payment.PgGateway;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.UserRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * 운영 배포(deploy/gcp)에서 켜는 안전장치: 시연 계정 없음(콘텐츠 작성자는 잠금) · 첫 마스터는 파일로 한 번 · 키 없는 결제 막기 ·
 * 상태 확인 · 서버 안 DB 백업(토큰). 운영과 같은 H2 파일 DB 로 확인한다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "sotdam.seed.demo-accounts=false",
        "sotdam.pg.dev-gateway=false",
        "sotdam.backup.token=test-backup-token-0123456789abcdef0123"})
class ProdSafetyTest {
    static Path tmp;
    static Path masterFile;

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) throws Exception {
        tmp = Files.createTempDirectory("sotdam-prod-safety");
        masterFile = tmp.resolve("bootstrap-master");
        Files.writeString(masterFile, "owner@example.com\nvery-long-owner-pass!\n", StandardCharsets.UTF_8);
        r.add("spring.datasource.url", () -> "jdbc:h2:file:" + tmp.resolve("db/sotdam").toString().replace('\\', '/')
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY;DB_CLOSE_ON_EXIT=FALSE");
        r.add("sotdam.backup.dir", () -> tmp.resolve("backups").toString());
        r.add("sotdam.storage.dir", () -> tmp.resolve("uploads").toString());
        r.add("sotdam.bootstrap.master-file", () -> masterFile.toString());
    }

    @LocalServerPort int port;
    @Autowired UserRepository users;
    @Autowired RecipeRepository recipes;
    @Autowired PgGateway gateway;
    final HttpClient http = HttpClient.newHttpClient();

    record Res(int status, JsonNode body) {}

    Res call(String method, String path, Map<String, String> headers, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Content-Type", "application/json");
        if (headers != null) headers.forEach(b::header);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode n = r.body().isBlank() || !r.headers().firstValue("Content-Type").orElse("").contains("json") ? null : Json.MAPPER.readTree(r.body());
        return new Res(r.statusCode(), n);
    }

    @Test
    void noDemoAccountsButContentAndLockedAuthors() throws Exception {
        assertThat(users.findByEmailIgnoreCase("master@sotdam.dev")).isEmpty();
        assertThat(users.findByEmailIgnoreCase("user@sotdam.dev")).isEmpty();
        assertThat(users.findByEmailIgnoreCase("free@sotdam.dev")).isEmpty();
        assertThat(users.findByEmailIgnoreCase("creator@sotdam.dev")).isPresent();
        assertThat(recipes.findBySlug("kimchi-fried-rice")).isPresent();
        for (String email : new String[] {"creator@sotdam.dev", "business@sotdam.dev", "nuruk@sotdam.dev"}) {
            assertThat(call("POST", "/api/v1/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).status()).as(email).isEqualTo(401);
        }
    }

    @Test
    void masterBootstrapFromFileOnce() throws Exception {
        assertThat(Files.exists(masterFile)).isFalse(); // 읽은 뒤 지운다
        var u = users.findByEmailIgnoreCase("owner@example.com").orElseThrow();
        assertThat(u.roleList()).contains("SUPER_MASTER", "ADMIN", "USER");
        Res login = call("POST", "/api/v1/auth/login", null, Map.of("email", "owner@example.com", "password", "very-long-owner-pass!"));
        assertThat(login.status()).isEqualTo(200);
    }

    @Test
    void paymentsDisabledWithoutKeys() {
        assertThat(gateway.provider()).isEqualTo("DISABLED");
    }

    @Test
    void healthAndInternalBackup() throws Exception {
        Res h = call("GET", "/api/v1/health", null, null);
        assertThat(h.status()).isEqualTo(200);
        assertThat(h.body().get("ok").asBoolean()).isTrue();

        assertThat(call("POST", "/internal/backup", null, null).status()).isEqualTo(403);
        assertThat(call("POST", "/internal/backup", Map.of("X-Backup-Token", "wrong"), null).status()).isEqualTo(403);
        Res b = call("POST", "/internal/backup?tag=test", Map.of("X-Backup-Token", "test-backup-token-0123456789abcdef0123"), null);
        assertThat(b.status()).as(String.valueOf(b.body())).isEqualTo(200);
        Path f = Path.of(b.body().get("file").asText());
        assertThat(f.getFileName().toString()).startsWith("sotdam-").endsWith("-test.zip");
        assertThat(Files.size(f)).isPositive();
    }
}
