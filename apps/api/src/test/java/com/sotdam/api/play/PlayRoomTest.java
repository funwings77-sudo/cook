package com.sotdam.api.play;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.sql.Timestamp;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.regex.Pattern;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/** 놀이방: 요리 사실 · 끝낸 판 · 상차림 · 도감 · 신고 · 검수 · 오늘의 한 솥 쉬운 버전 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:playroom;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.import.public-recipes=false", "sotdam.play.easy-percent=100", "sotdam.ai.anthropic-key=", "sotdam.storage.dir=target-play/test-uploads2"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PlayRoomTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlayDishes dishes;
    @Autowired PlayRoom room;
    final HttpClient http = HttpClient.newHttpClient();
    static final String G = "33333333-2222-3333-4444-555555555555";

    record Res(int status, JsonNode body, String raw) {}
    Res call(String method, String path, String token, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()), r.body());
    }
    String login(String email) throws Exception { return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText(); }
    Long user(String email) { return jdbc.queryForObject("select id from users where email = ?", Long.class, email); }
    Map<String, Object> done(String id) { return Map.of("guest", G, "id", id, "ms", 30000, "mistakes", 1, "helps", 0, "score", 5, "slow", false, "dish", "bokkeum"); }

    @Test @Order(1)
    void 요리_사실은_레시피가_있을_때만_나간다() throws Exception {
        assertThat(jdbc.queryForObject("select count(*) from play_contents where status = 'LIVE'", Integer.class)).isEqualTo(23);
        assertThat(call("GET", "/play/dishes", null, null).body()).as("레시피가 없으면 내지 않는다").isEmpty();
        jdbc.update("update recipes set cover_url = 'https://example.test/x.jpg' where slug = 'kimchi-fried-rice'");
        jdbc.update("update play_contents set recipe_ref = 'kimchi-fried-rice' where code = 'bokkeum'");
        jdbc.update("update play_contents set recipe_ref = 'kimchi-fried-rice' where code = 'miyeok'"); // 확인한 시간이 레시피와 다르다
        dishes.forget();
        JsonNode d = call("GET", "/play/dishes?guest=" + G, null, null).body();
        assertThat(d).hasSize(1);
        assertThat(d.get(0).get("code").asText()).isEqualTo("bokkeum");
        assertThat(d.get(0).get("slug").asText()).isEqualTo("kimchi-fried-rice");
        assertThat(d.get(0).get("ing")).hasSize(4);
        assertThat(jdbc.queryForObject("select recipe_hash from play_contents where code = 'bokkeum'", String.class)).hasSize(64);
    }

    @Test @Order(2)
    void 재료의_다른_이름을_같은_재료로_본다() {
        assertThat(PlayDishes.hit("계란", "달걀")).isTrue();
        assertThat(PlayDishes.hit("쇠고기 육수", "소고기")).isTrue();
        assertThat(PlayDishes.hit("배추김치", "김치")).isTrue();
        assertThat(PlayDishes.hit("다진마늘", "마늘")).isTrue();
        assertThat(PlayDishes.hit("단무지", "무")).as("한 글자는 똑같을 때만").isFalse();
        assertThat(dishes.usedBy("김치볶음밥", "김치")).isNotEmpty();
    }

    @Test @Order(3)
    void 같은_판을_두_번_보내도_한_번만() throws Exception {
        assertThat(call("POST", "/play/fridge/results", null, done("play-0001")).body().get("first").asBoolean()).isTrue();
        JsonNode s = call("POST", "/play/fridge/results", null, done("play-0001")).body();
        assertThat(s.get("first").asBoolean()).isFalse();
        assertThat(s.get("tray").get("count").asInt()).as("하루에 한 그릇").isEqualTo(1);
        call("POST", "/play/rps/results", null, done("play-0002"));
        assertThat(call("GET", "/play/today?guest=" + G, null, null).body().get("tray").get("count").asInt()).isEqualTo(1);
        assertThat(call("POST", "/play/nope/results", null, done("play-0003")).status()).isEqualTo(404);
        assertThat(call("POST", "/play/rps/results", null, Map.of("id", "play-0004", "dish", "bokkeum")).status()).isEqualTo(422);
        assertThat(call("POST", "/play/rps/results", null, Map.of("guest", G, "id", "play-0005", "dish", "없는요리")).status()).isEqualTo(422);
        assertThat(jdbc.queryForObject("select count(*) from play_results", Integer.class)).isEqualTo(2);
    }

    @Test @Order(4)
    void 상차림은_한국_시간_월요일에_바뀌고_가입하면_그대로_남는다() throws Exception {
        LocalDate mon = Months.today().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(1);
        int i = 0;
        for (Instant at : List.of(Months.startOfDay(mon).minusSeconds(60), Months.startOfDay(mon), Months.startOfDay(mon.plusDays(2)))) // 일 23:59 · 월 0시 · 수
            jdbc.update("insert into play_results(client_play_id, game, guest_key, dish, recipe_id, play_ms, mistakes, helps, slow, to_recipe, finished_at) values (?, 'pop', ?, 'bokkeum', (select id from recipes where slug = 'kimchi-fried-rice'), 1, 0, 0, false, false, ?)", "week-" + i++, G, Timestamp.from(at));
        JsonNode w = call("GET", "/play/record?guest=" + G, null, null).body().get("weeks");
        assertThat(w).hasSize(3);
        assertThat(w.get(1).get("from").asText()).isEqualTo(mon.toString());
        assertThat(w.get(1).get("count").asInt()).isEqualTo(2);
        assertThat(w.get(2).get("days").get(6).get("played").asBoolean()).as("일요일 밤은 그 앞 주").isTrue();

        String t = login("free@sotdam.dev");
        long uid = user("free@sotdam.dev"), rid = jdbc.queryForObject("select id from recipes where slug = 'kimchi-fried-rice'", Long.class);
        jdbc.update("delete from cook_logs where user_id = ?", uid);
        assertThat(call("POST", "/play/merge-guest", null, Map.of("guest", G)).status()).isEqualTo(401);
        assertThat(call("POST", "/play/merge-guest", t, Map.of("guest", G)).body().get("tray").get("count").asInt()).isEqualTo(1);
        assertThat(call("GET", "/play/record", t, null).body().get("weeks")).hasSize(3);
        assertThat(jdbc.queryForObject("select count(*) from play_results where guest_key is not null", Integer.class)).isZero();
        // 만들고 기록한 날만 음식이 담긴 그릇
        call("POST", "/me/cooks", t, Map.of("recipeId", rid));
        JsonNode r = call("GET", "/play/record", t, null).body();
        long filled = 0; for (JsonNode d : r.get("weeks").get(0).get("days")) if (d.get("filled").asBoolean()) filled++;
        assertThat(filled).isEqualTo(1);
        assertThat(r.get("weeks").get(1).get("days").get(0).get("filled").asBoolean()).isFalse();
        assertThat(r.get("dishes").get(0).get("cooked").asBoolean()).isTrue();
        assertThat(r.get("total").asInt()).isEqualTo(1);
    }

    @Test @Order(5)
    void 못_먹는_재료는_서버가_뺀다() throws Exception {
        long uid = user("free@sotdam.dev");
        String old = jdbc.queryForList("select avoid_ingredients from users where id = ?", String.class, uid).get(0);
        jdbc.update("update users set avoid_ingredients = ? where id = ?", old != null && old.startsWith("[") || old == null ? "[\"달걀\",\"돼지고기\"]" : "달걀,돼지고기", uid);
        assertThat(call("GET", "/play/dishes", login("free@sotdam.dev"), null).body()).as("계란 · 달걀을 같은 것으로").isEmpty();
        jdbc.update("update users set avoid_ingredients = ? where id = ?", old, uid);
    }

    @Test @Order(6)
    void 열_사람이_알리면_다시_볼_목록에_오른다() throws Exception {
        for (int i = 0; i < 11; i++) for (int k = 0; k < 2; k++)
            assertThat(call("POST", "/play/contents/bokkeum/reports", null, Map.of("guest", String.format("44444444-0000-0000-0000-%012d", i), "ingredient", "땅콩")).status()).isEqualTo(204);
        assertThat(jdbc.queryForObject("select count(*) from play_reports", Integer.class)).as("한 사람은 한 건").isEqualTo(11);
        assertThat(jdbc.queryForObject("select note from play_contents where code = 'bokkeum'", String.class)).contains("땅콩");
        assertThat(call("POST", "/play/contents/bokkeum/reports", null, Map.of("guest", G, "ingredient", "아무말")).status()).isEqualTo(422);
    }

    @Test @Order(7)
    void 검수는_두_사람이_하고_레시피가_바뀌면_다시_확인() throws Exception {
        String m = login("master@sotdam.dev");
        assertThat(call("GET", "/master/play/contents", login("free@sotdam.dev"), null).status()).isEqualTo(403);
        JsonNode x = null;
        for (JsonNode c : call("GET", "/master/play/contents", m, null).body()) if (c.get("code").asText().equals("bokkeum")) x = c;
        assertThat(x.get("reports").get(0).get("count").asInt()).isEqualTo(11);
        long id = x.get("id").asLong();
        Map<String, Object> f = Json.read(x.get("facts").toString(), new tools.jackson.core.type.TypeReference<LinkedHashMap<String, Object>>() {});
        f.put("not", List.of("김치", "우유"));
        assertThat(call("PUT", "/master/play/contents/" + id, m, f).body().get("problems").toString()).contains("김치");
        assertThat(call("POST", "/master/play/contents/" + id + "/status", m, Map.of("status", "APPROVE")).status()).isEqualTo(422);
        List<String> names = new ArrayList<>();
        call("GET", "/master/play/contents", m, null).body().forEach(c -> { if (c.get("id").asLong() == id) c.get("recipeIngredients").forEach(n -> names.add(n.asText())); });
        f.put("not", List.of("우유", "땅콩"));
        f.put("ing", names.stream().distinct().limit(4).toList());
        call("PUT", "/master/play/contents/" + id, m, f);
        Res one = call("POST", "/master/play/contents/" + id + "/status", m, Map.of("status", "APPROVE"));
        assertThat(one.raw()).contains("\"status\":\"REVIEW\"");
        assertThat(call("POST", "/master/play/contents/" + id + "/status", m, Map.of("status", "APPROVE")).status()).as("같은 사람이 두 번은 안 된다").isEqualTo(409);
        assertThat(call("GET", "/play/dishes", null, null).body()).isEmpty();
        jdbc.update("update play_contents set reviewer_id = 0 where id = ?", id);
        assertThat(call("POST", "/master/play/contents/" + id + "/status", m, Map.of("status", "APPROVE")).body().get("status").asText()).isEqualTo("LIVE");
        assertThat(call("GET", "/play/dishes", null, null).body()).hasSize(1);
        jdbc.update("update play_contents set recipe_hash = 'old' where id = ?", id);
        dishes.forget();
        assertThat(call("GET", "/play/dishes", null, null).body()).isEmpty();
        assertThat(jdbc.queryForObject("select status from play_contents where id = ?", String.class, id)).isEqualTo("STALE");
        jdbc.update("update play_contents set status = 'LIVE', recipe_hash = null where id = ?", id);
        dishes.forget();
    }

    @Test @Order(8)
    void 편성_숨기기_수치() throws Exception {
        String m = login("master@sotdam.dev"), d = Months.today().toString();
        assertThat(call("PUT", "/master/play/schedule", m, Map.of("date", d, "game", "없음")).status()).isEqualTo(404);
        assertThat(call("PUT", "/master/play/schedule", m, Map.of("date", d, "game", "rps")).status()).isEqualTo(200);
        call("PUT", "/master/play/games/ttt", m, Map.of("hidden", true));
        JsonNode t = call("GET", "/play/today", null, null).body();
        assertThat(t.get("game").asText()).isEqualTo("rps");
        assertThat(t.get("hidden").get(0).asText()).isEqualTo("ttt");
        for (int i = 0; i < 3; i++) assertThat(call("POST", "/play/events", null, Map.of("game", "fridge", "event", "start")).status()).isEqualTo(204);
        call("POST", "/play/events", null, Map.of("game", "fridge", "event", "to_recipe", "id", "play-0001"));
        assertThat(call("POST", "/play/events", null, Map.of("game", "fridge", "event", "x")).status()).isEqualTo(422);
        JsonNode s = call("GET", "/master/play/stats", m, null).body();
        for (JsonNode g : s.get("games")) if (g.get("game").asText().equals("fridge")) {
            assertThat(g.get("starts").asInt()).isEqualTo(3); assertThat(g.get("finishes").asInt()).isEqualTo(1);
            assertThat(g.get("toRecipe").asInt()).isEqualTo(1); assertThat(g.get("medianMs").asInt()).isEqualTo(30000);
        }
        assertThat(s.get("cookedIn24h").asInt()).isPositive();
        assertThat(call("POST", "/master/play/contents/candidates?size=3", m, null).status()).isEqualTo(200);
    }

    @Test @Order(9)
    void 오늘의_한_솥_쉬운_버전은_재료_둘_보기_넷() throws Exception {
        jdbc.update("update puzzles set recipe_ref = 'kimchi-fried-rice'");
        String g = "55555555-2222-3333-4444-555555555555";
        JsonNode s = call("GET", "/puzzles/today?guest=" + g, null, null).body();
        assertThat(s.get("easy").asBoolean()).isTrue();
        assertThat(s.get("clues")).hasSize(2);
        assertThat(s.get("options")).hasSize(4);
        assertThat(call("GET", "/puzzles/today", null, null).body().get("easy").asBoolean()).as("열쇠가 없으면 지금대로").isFalse();
        String answer = jdbc.queryForObject("select z.answer from puzzle_days d join puzzles z on z.id = d.puzzle_id", String.class);
        List<String> opts = new ArrayList<>();
        s.get("options").forEach(o -> opts.add(o.asText()));
        assertThat(opts).contains(answer);
        String wrong = opts.stream().filter(o -> !o.equals(answer)).findFirst().orElseThrow();
        s = call("POST", "/puzzles/today/guess", null, Map.of("guest", g, "choice", wrong)).body();
        assertThat(s.get("clues")).hasSize(3);
        List<String> after = new ArrayList<>();
        s.get("options").forEach(o -> after.add(o.asText()));
        assertThat(after).as("보기는 바뀌지 않는다").isEqualTo(opts);
        assertThat(call("POST", "/puzzles/today/guess", null, Map.of("guest", g, "choice", answer)).body().get("state").asText()).isEqualTo("WON");
        assertThat(jdbc.queryForObject("select variant from puzzle_plays where guest_key = ?", String.class, g)).isEqualTo("B");
        assertThat(call("GET", "/play/today?guest=" + g, null, null).body().get("tray").get("count").asInt()).as("한 솥도 상차림에 놓인다").isEqualTo(1);
    }

    @Test @Order(10)
    void 놀이_목록은_화면과_같다() throws Exception {
        Set<String> codes = new HashSet<>();
        for (String f : List.of("adventure", "light", "touch", "merge", "puzzle", "eyes", "quiz")) {
            var x = Pattern.compile("(?:\\n|^)\\s+code: \"(\\w+)\", (?:group|art)").matcher(Files.readString(Path.of("../../packages/shared/src/games/" + f + ".ts")));
            while (x.find()) codes.add(x.group(1));
        }
        assertThat(codes).containsExactlyInAnyOrderElementsOf(PlayRoom.GAMES);
    }

    @Test @Order(11)
    void 오래_쉰_비회원_기록은_지운다() {
        jdbc.update("insert into play_results(client_play_id, game, guest_key, dish, play_ms, mistakes, helps, slow, to_recipe, finished_at) values ('old-play-1', 'pop', 'old-guest-key-000001', 'bokkeum', 1, 0, 0, false, false, ?)", Timestamp.from(Instant.now().minus(Duration.ofDays(91))));
        room.cleanGuests();
        assertThat(jdbc.queryForObject("select count(*) from play_results where guest_key = 'old-guest-key-000001'", Integer.class)).isZero();
    }
}
