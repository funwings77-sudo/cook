package com.sotdam.api.play;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/** 오늘의 한 솥 · 세계 한 솥 여권 · 우리 동네 재료로 바꾸기 · 공개 레시피 잠금 금지 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:play;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.import.public-recipes=false", "sotdam.play.easy-percent=0", "sotdam.ai.anthropic-key=", "sotdam.storage.dir=target-play/test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PlayTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired PuzzleService service;
    final HttpClient http = HttpClient.newHttpClient();
    static final String G = "11111111-2222-3333-4444-555555555555";

    record Res(int status, JsonNode body, String raw) {}

    Res call(String method, String path, String token, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()), r.body());
    }

    String login(String email) throws Exception { return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText(); }

    @Test @Order(1)
    void 점수와_연속_기록_규칙() {
        assertThat(java.util.stream.IntStream.range(0, 6).map(h -> PuzzleRules.score(h, 0)).toArray()).containsExactly(100, 85, 70, 55, 40, 25);
        assertThat(PuzzleRules.score(5, 1)).as("재료를 다 보고 틀려도 20점이 줄고 최소 10점").isEqualTo(10);
        assertThat(PuzzleRules.score(1, 1)).isEqualTo(65);
        assertThat(PuzzleRules.shown(1, 1)).isEqualTo(3);
        LocalDate t = LocalDate.of(2027, 1, 20);
        assertThat(PuzzleRules.streak(List.of(t.minusDays(2), t.minusDays(1), t), t).current()).isEqualTo(3);
        assertThat(PuzzleRules.streak(List.of(t.minusDays(2), t.minusDays(1)), t).current()).as("오늘 아직 안 풀어도 이어짐").isEqualTo(2);
        var s = PuzzleRules.streak(List.of(t.minusDays(3), t.minusDays(2), t), t);
        assertThat(s.current()).as("하루 빠짐은 한 달에 한 번 지켜 준다").isEqualTo(3);
        assertThat(s.shieldUsed()).isTrue();
        assertThat(PuzzleRules.streak(List.of(t.minusDays(6), t.minusDays(4), t.minusDays(3), t.minusDays(1), t), t).current()).as("같은 달 두 번째는 끊긴다").isEqualTo(2);
        assertThat(PuzzleRules.streak(List.of(t.minusDays(3)), t).current()).isZero();
    }

    @Test @Order(2)
    void 레시피가_없으면_문제를_내지_않는다() throws Exception {
        assertThat(jdbc.queryForObject("select count(*) from puzzles where status = 'APPROVED'", Integer.class)).isEqualTo(30);
        assertThat(call("GET", "/puzzles/today?guest=" + G, null, null).status()).isEqualTo(204);
        jdbc.update("update puzzles set recipe_ref = 'kimchi-fried-rice'");
    }

    @Test @Order(3)
    void 비회원이_풀고_로그인하면_기록이_옮겨진다() throws Exception {
        Res r = call("GET", "/puzzles/today?guest=" + G, null, null);
        JsonNode s = r.body();
        assertThat(s.get("state").asText()).isEqualTo("READY");
        assertThat(s.get("clues")).hasSize(1);
        assertThat(s.get("options")).hasSize(6);
        String answer = jdbc.queryForObject("select z.answer from puzzle_days d join puzzles z on z.id = d.puzzle_id", String.class);
        assertThat(s.get("answer") == null).as("끝나기 전에는 정답을 내려 주지 않는다").isTrue();
        assertThat(r.raw()).doesNotContain("kimchi-fried-rice").doesNotContain("story\":\"");
        String date = s.get("date").asText();

        s = call("POST", "/puzzles/today/hint", null, Map.of("guest", G, "date", date, "shown", 1)).body();
        assertThat(s.get("clues")).hasSize(2);
        assertThat(s.get("score").asInt()).isEqualTo(85);
        s = call("POST", "/puzzles/today/hint", null, Map.of("guest", G, "date", date, "shown", 1)).body();
        assertThat(s.get("clues")).as("두 번 눌려도 한 번만").hasSize(2);

        String wrong = null;
        for (JsonNode o : s.get("options")) if (!o.asText().equals(answer)) { wrong = o.asText(); break; }
        s = call("POST", "/puzzles/today/guess", null, Map.of("guest", G, "date", date, "choice", wrong)).body();
        assertThat(s.get("clues")).hasSize(3);
        assertThat(s.get("score").asInt()).isEqualTo(65);
        assertThat(s.get("triesLeft").asInt()).isEqualTo(2);
        s = call("POST", "/puzzles/today/guess", null, Map.of("guest", G, "date", date, "choice", answer)).body();
        assertThat(s.get("state").asText()).isEqualTo("WON");
        assertThat(s.get("score").asInt()).isEqualTo(65);
        assertThat(s.get("clues")).hasSize(6);
        assertThat(s.get("answer").get("recipe").get("slug").asText()).isEqualTo("kimchi-fried-rice");
        assertThat(call("POST", "/puzzles/today/open", null, Map.of("guest", G, "date", date)).status()).isEqualTo(204);

        assertThat(call("POST", "/puzzles/today/guess", null, Map.of("guest", G, "date", "2020-01-01", "choice", answer)).status()).isEqualTo(409);
        assertThat(call("POST", "/puzzles/today/guess", null, Map.of("guest", G, "date", date, "choice", "없는 요리")).status()).isEqualTo(422);
        assertThat(call("POST", "/puzzles/today/hint", null, Map.of("date", date)).status()).isEqualTo(422);

        String f = login("free@sotdam.dev");
        s = call("GET", "/puzzles/today?guest=" + G, f, null).body();
        assertThat(s.get("state").asText()).isEqualTo("WON");
        assertThat(s.get("streak").get("current").asInt()).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from puzzle_plays where guest_key is not null", Integer.class)).isZero();
    }

    @Test @Order(4)
    void 세_번_틀리면_정답을_알려_준다() throws Exception {
        String g = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
        JsonNode s = call("GET", "/puzzles/today?guest=" + g, null, null).body();
        String answer = jdbc.queryForObject("select z.answer from puzzle_days d join puzzles z on z.id = d.puzzle_id", String.class);
        for (JsonNode o : s.get("options")) {
            if (o.asText().equals(answer) || "LOST".equals(s.get("state").asText())) continue;
            s = call("POST", "/puzzles/today/guess", null, Map.of("guest", g, "choice", o.asText())).body();
        }
        assertThat(s.get("state").asText()).isEqualTo("LOST");
        assertThat(s.get("score").asInt()).isZero();
        assertThat(s.get("answer").get("name").asText()).isEqualTo(answer);
    }

    @Test @Order(5)
    void 날마다_겹치지_않고_요일_난이도를_따른다() {
        LocalDate mon = LocalDate.of(2031, 1, 6);
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 28; i++) {
            Puzzle z = service.puzzleOf(mon.plusDays(i)).orElseThrow();
            assertThat(seen.add(z.getCode())).as("28일 동안 같은 문제가 없다").isTrue();
            if (i == 0) assertThat(z.getDifficulty()).isEqualTo(1);
            if (i == 4) assertThat(z.getDifficulty()).isEqualTo(5);
        }
        assertThat(service.puzzleOf(mon).orElseThrow().getCode()).isEqualTo(service.puzzleOf(mon).orElseThrow().getCode());
        jdbc.update("delete from puzzle_days where play_date >= ?", mon);
    }

    @Test @Order(6)
    void 여권은_사진을_남긴_나라만_찍힌다() throws Exception {
        String f = login("free@sotdam.dev");
        long uid = jdbc.queryForObject("select id from users where email = 'free@sotdam.dev'", Long.class);
        jdbc.update("delete from cook_logs where user_id = ?", uid);
        long id = call("GET", "/recipes/kimchi-fried-rice", f, null).body().get("id").asLong();
        call("POST", "/me/cooks", f, Map.of("recipeId", id));
        JsonNode p = call("GET", "/me/passport", f, null).body();
        assertThat(p.get("stamps")).isEmpty();
        assertThat(p.get("waiting").get(0).asText()).isEqualTo("KR");
        jdbc.update("update cook_logs set photo_file_id = 'x' where user_id = ?", uid);
        p = call("GET", "/me/passport", f, null).body();
        assertThat(p.get("stamps")).hasSize(1);
        assertThat(p.get("stamps").get(0).get("country").asText()).isEqualTo("KR");
        assertThat(p.get("waiting")).isEmpty();
        assertThat(p.get("totalCountries").asInt()).isPositive();
        assertThat(call("GET", "/me/passport", null, null).status()).isEqualTo(401);
    }

    @Test @Order(7)
    void 공개_데이터_레시피는_잠기지_않는다() throws Exception {
        jdbc.update("update recipes set access_type = 'PREMIUM', source_kind = 'PUBLIC_DATA' where slug = 'kimchi-fried-rice'");
        assertThat(call("GET", "/recipes/kimchi-fried-rice", null, null).body().get("locked").asBoolean()).isFalse();
        jdbc.update("update recipes set access_type = 'FREE', source_kind = null where slug = 'kimchi-fried-rice'");
    }

    @Test @Order(8)
    void 낯선_재료를_동네_재료로() throws Exception {
        LocalSwaps w = new LocalSwaps(null);
        assertThat(w.find("타마린드 즙").get(0).name()).contains("식초");
        assertThat(w.find("샬롯(작은 양파)")).isNotEmpty();
        assertThat(w.find("양파")).isEmpty();
        assertThat(w.find("고수씨 가루").get(0).name()).as("고수 잎과 고수 씨는 다르다").contains("커민");
        assertThat(w.find("생고수").get(0).name()).contains("미나리");
        assertThat(w.find("딜").get(0).name()).contains("미나리");
        assertThat(w.find("레드 딜리셔스 사과")).as("이름이 우연히 겹치는 재료").isEmpty();
        assertThat(w.find("고기")).isEmpty();
        assertThat(w.find("다시마 육수")).isEmpty();
        assertThat(w.find("고수 가루").get(0).name()).contains("커민");
        long id = call("GET", "/recipes/kimchi-fried-rice", null, null).body().get("id").asLong();
        assertThat(call("GET", "/recipes/" + id + "/swaps", null, null).status()).isEqualTo(200);
    }

    @Test @Order(9)
    void 콘솔_수치와_검수() throws Exception {
        String m = null;
        for (String e : List.of("master@sotdam.dev", "admin@sotdam.dev", "super@sotdam.dev")) {
            Res r = call("POST", "/auth/login", null, Map.of("email", e, "password", "sotdam1234!"));
            if (r.status() == 200) { m = r.body().get("accessToken").asText(); break; }
        }
        assertThat(m).isNotNull();
        JsonNode s = call("GET", "/master/puzzles/stats", m, null).body();
        assertThat(s.get("started").asInt()).isEqualTo(2);
        assertThat(s.get("finished").asInt()).isEqualTo(2);
        assertThat(s.get("won").asInt()).isEqualTo(1);
        assertThat(s.get("openedRecipe").asInt()).isEqualTo(1);
        JsonNode list = call("GET", "/master/puzzles", m, null).body();
        assertThat(list).hasSize(30);
        long fresh = -1;
        for (JsonNode z : list) if (z.get("days").isEmpty()) { fresh = z.get("id").asLong(); break; }
        assertThat(call("PUT", "/master/puzzles/" + fresh, m, Map.of("clues", List.of("가", "나"))).status()).isEqualTo(422);
        assertThat(call("PUT", "/master/puzzles/" + fresh, m, Map.of("story", "새 이야기")).body().get("story").asText()).isEqualTo("새 이야기");
        assertThat(call("POST", "/master/puzzles/" + fresh + "/hide", m, null).status()).isEqualTo(204);
        assertThat(call("POST", "/master/puzzles/" + fresh + "/approve", m, null).body().get("status").asText()).isEqualTo("APPROVED");
        assertThat(call("GET", "/master/puzzles/stats", login("free@sotdam.dev"), null).status()).isEqualTo(403);
    }

    // ───────── 다른 언어 · 한 줄 대화 · 완성 사진 · 콘솔에서 켜는 기능 ─────────

    Res in(String lang, String path) throws Exception {
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Accept-Language", lang).build(), HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()), r.body());
    }
    Long user(String email) { return jdbc.queryForObject("select id from users where email = ?", Long.class, email); }
    /** 어제 문제를 하나 정해 둔다 */
    String yesterday() {
        LocalDate y = PuzzleService.today().minusDays(1);
        if (jdbc.queryForObject("select count(*) from puzzle_days where play_date = ?", Integer.class, y) == 0)
            jdbc.update("insert into puzzle_days(play_date, puzzle_id) values (?, (select min(id) from puzzles where code = 'shakshuka'))", y);
        return y.toString();
    }

    @Test @Order(20)
    void 다른_언어에서는_보이는_낱말만_옮긴다() throws Exception {
        String g = "20202020-2222-3333-4444-555555555555";
        JsonNode s = in("en", "/puzzles/today?guest=" + g).body();
        assertThat(s.get("words").size()).as("첫 재료 1개 + 보기 6개만. 안 연 재료는 새지 않는다").isEqualTo(7);
        s.get("words").properties().forEach(e -> assertThat(e.getValue().asText()).doesNotContainPattern("[가-힣]"));
        assertThat(in("ko", "/puzzles/today?guest=" + g).body().get("words")).isNull();
        JsonNode all = Json.MAPPER.readTree(new org.springframework.core.io.ClassPathResource("play/words.json").getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        JsonNode pot = Json.MAPPER.readTree(new org.springframework.core.io.ClassPathResource("play/daily-pot.json").getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
        assertThat(all.size()).isEqualTo(14);
        for (var lang : all.properties()) for (JsonNode z : pot) {
            JsonNode w = lang.getValue();
            String answer = w.get("dishes").get(z.get("answer").asText()).asText().toLowerCase();
            Set<String> opts = new HashSet<>();
            for (JsonNode o : z.get("options")) opts.add(w.get("dishes").get(o.asText()).asText());
            assertThat(opts).as(lang.getKey() + " " + z.get("code")).hasSize(6);
            for (JsonNode c : z.get("clues")) assertThat(answer).as(lang.getKey() + " 이름에 재료가 드러나지 않는다").doesNotContain(w.get("clues").get(c.asText()).asText().toLowerCase());
            assertThat(w.get("stories").get(z.get("code").asText()).asText()).isNotBlank();
        }
    }

    @Test @Order(21)
    void 한_줄_대화는_끝까지_푼_사람만() throws Exception {
        String t = login("master@sotdam.dev"), d = PuzzleService.today().toString();
        long uid = user("master@sotdam.dev");
        jdbc.update("delete from puzzle_plays where user_id = ? and play_date = ?", uid, PuzzleService.today());
        assertThat(call("GET", "/puzzles/talk?date=" + d, t, null).status()).isEqualTo(403);
        assertThat(call("POST", "/puzzles/talk", null, Map.of("date", d, "body", "맛있어요")).status()).isEqualTo(401);
        assertThat(call("POST", "/puzzles/talk", t, Map.of("date", d, "body", "맛있어요")).status()).isEqualTo(403);
        call("GET", "/puzzles/today", t, null);
        String answer = jdbc.queryForObject("select z.answer from puzzle_days d join puzzles z on z.id = d.puzzle_id where d.play_date = ?", String.class, PuzzleService.today());
        assertThat(call("POST", "/puzzles/today/guess", t, Map.of("date", d, "choice", answer)).body().get("state").asText()).isEqualTo("WON");
        assertThat(call("POST", "/puzzles/talk", t, Map.of("date", d, "body", "가".repeat(201))).status()).isEqualTo(422);
        JsonNode talk = call("POST", "/puzzles/talk", t, Map.of("date", d, "body", "저는 매콤하게 먹어요")).body();
        assertThat(talk.get("items")).hasSize(1);
        assertThat(call("POST", "/puzzles/talk", t, Map.of("date", d, "body", "둘째 줄")).body().get("items").get(0).get("body").asText()).as("새 글이 위로").isEqualTo("둘째 줄");
        assertThat(jdbc.queryForObject("select count(*) from puzzle_talks", Integer.class)).as("하루에 글 하나").isEqualTo(1);
        assertThat(call("GET", "/community/threads", null, null).raw()).contains("오늘의 한 솥 이야기").doesNotContain(answer);
    }

    @Test @Order(22)
    void 지난_문제는_켠_뒤_하루_하나_구독은_모두() throws Exception {
        String y = yesterday(), g = "22222222-2222-3333-4444-555555555555", m = login("master@sotdam.dev");
        jdbc.update("insert into puzzle_days(play_date, puzzle_id) values (?, (select min(id) from puzzles where code = 'paella'))", LocalDate.parse(y).minusDays(1));
        assertThat(call("GET", "/puzzles/past?guest=" + g, null, null).body().get("items")).as("처음에는 꺼짐").isEmpty();
        assertThat(call("GET", "/puzzles/today?guest=" + g + "&past=" + y, null, null).status()).isEqualTo(404);
        assertThat(call("PUT", "/master/puzzles/switches/PAST", null, Map.of("name", "PAST", "enabled", true)).status()).isEqualTo(401);
        assertThat(call("PUT", "/master/puzzles/switches/PAST", m, Map.of("name", "PAST", "enabled", true)).status()).isEqualTo(200);
        Res list = call("GET", "/puzzles/past?guest=" + g, null, null);
        assertThat(list.body().get("leftToday").asInt()).isEqualTo(1);
        assertThat(list.raw()).as("안 푼 정답은 보이지 않는다").doesNotContain("샥슈카");
        assertThat(call("GET", "/puzzles/today?guest=" + g + "&past=" + PuzzleService.today(), null, null).status()).isEqualTo(404);
        JsonNode s = call("POST", "/puzzles/today/guess", null, Map.of("guest", g, "date", y, "choice", "샥슈카", "past", true)).body();
        assertThat(s.get("state").asText()).isEqualTo("WON");
        assertThat(s.get("date").asText()).isEqualTo(y);
        String y2 = LocalDate.parse(y).minusDays(1).toString();
        assertThat(call("POST", "/puzzles/today/hint", null, Map.of("guest", g, "date", y2, "shown", 1, "past", true)).status()).as("무료는 하루 하나").isEqualTo(429);
        assertThat(jdbc.queryForObject("select count(*) from puzzle_plays where guest_key = ? and late = true", Integer.class, g)).isEqualTo(1);
        assertThat(call("GET", "/master/puzzles/stats", m, null).raw()).as("지난 문제는 기준 수치에서 뺀다").doesNotContain("\"date\":\"" + y + "\"");
        String paid = login("user@sotdam.dev");
        long uid = user("user@sotdam.dev");
        boolean plus = call("GET", "/puzzles/past", paid, null).body().get("unlimited").asBoolean();
        int a = call("POST", "/puzzles/today/hint", paid, Map.of("date", y, "shown", 1, "past", true)).status(), b = call("POST", "/puzzles/today/hint", paid, Map.of("date", y2, "shown", 1, "past", true)).status();
        assertThat(a).isEqualTo(200);
        assertThat(b).isEqualTo(plus ? 200 : 429);
        assertThat(jdbc.queryForObject("select count(*) from puzzle_plays where user_id = ? and late = true", Integer.class, uid)).isEqualTo(plus ? 2 : 1);
    }

    @Test @Order(23)
    void 이번_주_모임과_완성_사진() throws Exception {
        assertThat(call("GET", "/puzzles/extras", null, null).body().get("week")).as("처음에는 꺼짐").isNull();
        LocalDate mon = PuzzleService.today().with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        jdbc.update("delete from puzzle_days where play_date = ?", mon.minusDays(3));
        jdbc.update("insert into puzzle_days(play_date, puzzle_id) values (?, (select min(id) from puzzles where code = 'harira'))", mon.minusDays(3));
        call("PUT", "/master/puzzles/switches/WEEK", login("master@sotdam.dev"), Map.of("name", "WEEK", "enabled", true));
        JsonNode w = call("GET", "/puzzles/extras", null, null).body().get("week");
        assertThat(w.get("from").asText()).isEqualTo(mon.toString());
        assertThat(w.get("recipe").get("slug").asText()).isEqualTo("kimchi-fried-rice");
        assertThat(call("GET", "/puzzles/extras", null, null).body().get("week").get("name").asText()).as("한 주 동안 같은 요리").isEqualTo(w.get("name").asText());
        assertThat(call("GET", "/community/photos", null, null).status()).isEqualTo(200);
    }

    @Test @Order(24)
    void 뒤죽박죽_조리법은_확인한_것만_서버가_판정() throws Exception {
        String m = login("master@sotdam.dev");
        call("PUT", "/master/puzzles/switches/SCRAMBLE", m, Map.of("name", "SCRAMBLE", "enabled", true));
        jdbc.update("insert into scrambles(recipe_id, steps_json, status, created_at) values ((select id from recipes where slug = 'kimchi-fried-rice'), '[\"하나\",\"둘\",\"셋\",\"넷\"]', 'DRAFT', now())");
        long id = jdbc.queryForObject("select id from scrambles", Long.class);
        assertThat(call("GET", "/puzzles/scramble", null, null).status()).as("확인 전에는 나가지 않는다").isEqualTo(204);
        assertThat(call("PUT", "/master/puzzles/scrambles/" + id, m, Map.of("steps", List.of("하나", "둘"), "status", "APPROVED")).status()).isEqualTo(422);
        assertThat(call("PUT", "/master/puzzles/scrambles/" + id, m, Map.of("status", "APPROVED")).status()).isEqualTo(200);
        JsonNode s = call("GET", "/puzzles/scramble", null, null).body();
        List<String> mixed = new ArrayList<>();
        s.get("steps").forEach(x -> mixed.add(x.asText()));
        List<String> right = List.of("하나", "둘", "셋", "넷");
        assertThat(mixed).containsExactlyInAnyOrderElementsOf(right).isNotEqualTo(right);
        JsonNode no = call("POST", "/puzzles/scramble/" + id, null, Map.of("order", List.of(0, 1, 2, 3))).body();
        assertThat(no.get("done").asBoolean()).isFalse();
        assertThat(no.get("recipe")).isNull();
        JsonNode ok = call("POST", "/puzzles/scramble/" + id, null, Map.of("order", right.stream().map(mixed::indexOf).toList())).body();
        assertThat(ok.get("done").asBoolean()).isTrue();
        assertThat(ok.get("recipe").get("slug").asText()).isEqualTo("kimchi-fried-rice");
        assertThat(call("POST", "/puzzles/scramble/" + id, null, Map.of("order", List.of(0, 0, 1, 2))).status()).isEqualTo(422);
    }
}
