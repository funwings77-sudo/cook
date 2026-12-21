package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/** 회원 탈퇴: 확인 절차 · 개인정보 지우기 · 남은 토큰 막기 · 같은 이메일 다시 가입 · 관리자는 막기 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:accountdeletion;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.ai.anthropic-key=",
        "sotdam.storage.dir=target-deletion/test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class AccountDeletionTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    final HttpClient http = HttpClient.newHttpClient();

    record Res(int status, JsonNode body) {}

    Res call(String method, String path, String token, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode n = null;
        if (!r.body().isBlank() && r.headers().firstValue("Content-Type").orElse("").contains("json")) n = Json.MAPPER.readTree(r.body());
        return new Res(r.statusCode(), n);
    }

    JsonNode ok(Res r) {
        assertThat(r.status()).as(String.valueOf(r.body())).isBetween(200, 299);
        return r.body();
    }

    Res signup(String email) throws Exception {
        return call("POST", "/auth/signup", null, Map.of("email", email, "password", "goodpass123", "displayName", "지울사람", "over14", true));
    }

    long count(String sql, long uid) { return jdbc.queryForObject(sql, Long.class, uid); }

    @Test
    @Order(1)
    void 확인을_거쳐_탈퇴하면_개인정보가_지워지고_남은_토큰이_막힌다() throws Exception {
        JsonNode s = ok(signup("leave@example.com"));
        String token = s.get("accessToken").asText();
        long uid = s.get("user").get("id").asLong();

        // 개인 기록 만들기: 장보기 · 냉장고 · 팔로우 · 개인 레시피
        ok(call("POST", "/me/shopping/items", token, Map.of("name", "두부", "amount", "1모")));
        ok(call("PUT", "/me/pantry", token, Map.of("items", List.of("김치", "대파"))));
        long creatorId = jdbc.queryForObject("select id from users where email = 'creator@sotdam.dev'", Long.class);
        ok(call("POST", "/creators/" + creatorId + "/follow", token, null));
        jdbc.update("insert into recipes (slug, creator_id, title, title_chosung, summary, country, category, difficulty, total_minutes, servings, access_type, status, ingredient_names, created_at, updated_at) "
                + "values ('my-private-1', ?, '내 비밀 레시피', '', '', 'KR', 'COOKING', 'EASY', 10, 1, 'FREE', 'PRIVATE', '', now(), now())", uid);
        jdbc.update("insert into tester_applications (campaign_id, user_id, answers_json, status, ship_name, ship_phone, ship_address, created_at) "
                + "values (1, ?, '{}', 'SELECTED', '홍길동', '010-0000-0000', '서울시 어딘가', now())", uid);
        assertThat(count("select count(*) from shopping_items where user_id = ?", uid)).isEqualTo(1);

        // 이메일 가입 계정은 비밀번호가 필요하다
        assertThat(ok(call("GET", "/me/deletion", token, null)).get("needsPassword").asBoolean()).isTrue();
        assertThat(call("POST", "/me/deletion", token, Map.of("password", "goodpass123")).status()).as("'탈퇴' 확인 글 없음").isEqualTo(422);
        assertThat(call("POST", "/me/deletion", token, Map.of("password", "wrong-pass", "confirm", "탈퇴")).status()).isEqualTo(403);
        assertThat(count("select count(*) from users where id = ? and deleted_at is null", uid)).as("실패하면 그대로").isEqualTo(1);

        Res done = call("POST", "/me/deletion", token, Map.of("password", "goodpass123", "confirm", "탈퇴"));
        assertThat(done.status()).as(String.valueOf(done.body())).isEqualTo(204);

        // 사용자 줄: id 만 남고 개인정보는 비어 있다
        Map<String, Object> u = jdbc.queryForMap("select email, display_name, birth_date, deleted_at, suspended from users where id = ?", uid);
        assertThat((String) u.get("email")).isEqualTo("deleted-" + uid + "@deleted.invalid");
        assertThat(u.get("display_name")).isEqualTo("탈퇴한 회원");
        assertThat(u.get("birth_date")).isNull();
        assertThat(u.get("deleted_at")).isNotNull();
        // 개인 기록은 지워지고, 남겨야 하는 기록은 개인정보만 비운다
        assertThat(count("select count(*) from shopping_items where user_id = ?", uid)).isZero();
        assertThat(count("select count(*) from follows where follower_id = ?", uid)).isZero();
        assertThat(count("select count(*) from recipes where creator_id = ? and status = 'PRIVATE'", uid)).isZero();
        assertThat(jdbc.queryForObject("select followers from creator_profiles where user_id = ?", Long.class, creatorId)).as("팔로워 수 = 실제 팔로우 수")
                .isEqualTo(jdbc.queryForObject("select count(*) from follows where creator_id = ?", Long.class, creatorId));
        Map<String, Object> app = jdbc.queryForMap("select ship_name, ship_phone, ship_address from tester_applications where user_id = ?", uid);
        assertThat(app.values()).containsOnlyNulls();

        // 남은 토큰은 바로 막히고, 옛 비밀번호로 로그인할 수 없다
        assertThat(call("GET", "/me", token, null).status()).isEqualTo(401);
        assertThat(call("POST", "/auth/login", null, Map.of("email", "leave@example.com", "password", "goodpass123")).status()).isBetween(400, 403);

        // 같은 이메일로 새로 가입할 수 있다(새 계정 · 옛 기록 없음)
        JsonNode again = ok(signup("leave@example.com"));
        assertThat(again.get("user").get("id").asLong()).isNotEqualTo(uid);
        assertThat(count("select count(*) from shopping_items where user_id = ?", again.get("user").get("id").asLong())).isZero();
    }

    @Test
    @Order(2)
    void 관리자는_탈퇴할_수_없고_로그인하지_않으면_401() throws Exception {
        String master = call("POST", "/auth/login", null, Map.of("email", "master@sotdam.dev", "password", "sotdam1234!")).body().get("accessToken").asText();
        Res r = call("POST", "/me/deletion", master, Map.of("password", "sotdam1234!", "confirm", "탈퇴"));
        assertThat(r.status()).isEqualTo(409);
        assertThat(call("GET", "/me", master, null).status()).isEqualTo(200);
        assertThat(call("POST", "/me/deletion", null, Map.of("confirm", "탈퇴")).status()).isEqualTo(401);
    }

    @Test
    @Order(3)
    void 다른_언어_화면은_DELETE_로도_확인한다() throws Exception {
        JsonNode s = ok(signup("leave2@example.com"));
        String token = s.get("accessToken").asText();
        Res r = call("POST", "/me/deletion", token, Map.of("password", "goodpass123", "confirm", " delete "));
        assertThat(r.status()).as(String.valueOf(r.body())).isEqualTo(204);
        assertThat(call("GET", "/me", token, null).status()).isEqualTo(401);
    }

    @Test
    @Order(4)
    void 만14세_이상_확인이_없으면_가입하지_않는다() throws Exception {
        Res r = call("POST", "/auth/signup", null, Map.of("email", "young@example.com", "password", "goodpass123", "displayName", "어린손님"));
        assertThat(r.status()).isEqualTo(422);
        assertThat(jdbc.queryForObject("select count(*) from users where email = 'young@example.com'", Long.class)).isZero();
        JsonNode ok = ok(signup("young@example.com"));
        assertThat(jdbc.queryForObject("select age_confirmed_at is not null from users where id = ?", Boolean.class, ok.get("user").get("id").asLong())).isTrue();
    }
}
