package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.ferment.BatchScheduler;
import com.sotdam.api.jobs.JobService;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/** v3 B3: 발효 통계·스타터 알림 · 학습(진도→과제→채점→수료) · 팀 이용권 · 채용 · 데이터 API · 캠페인 성과 · B2B 마감 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v3pro;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.billing.instant-web-checkout=false",
        "sotdam.storage.dir=target-b3/test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class V3ProTest {
    @LocalServerPort int port;
    @Autowired BatchScheduler batchScheduler;
    @Autowired JobService jobService;
    @Autowired JdbcTemplate jdbc;
    final HttpClient http = HttpClient.newHttpClient();

    static final Map<String, Object> state = new HashMap<>();

    record Res(int status, JsonNode body, HttpResponse<String> raw) {}

    Res call(String method, String path, String token, Object body) throws Exception { return call(method, path, token, body, Map.of()); }

    Res call(String method, String path, String token, Object body, Map<String, String> headers) throws Exception {
        String base = path.startsWith("/partner") ? "" : "/api/v1";
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + base + path)).header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        headers.forEach(b::header);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode n = null;
        if (!r.body().isBlank() && r.headers().firstValue("Content-Type").orElse("").contains("json")) n = Json.MAPPER.readTree(r.body());
        return new Res(r.statusCode(), n, r);
    }

    JsonNode upload(String token, String purpose) throws Exception {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 'I', 'H', 'D', 'R', 0, 0, 0, 1};
        String boundary = "----sotdam" + UUID.randomUUID();
        var out = new ByteArrayOutputStream();
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"purpose\"\r\n\r\n" + purpose + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.png\"\r\nContent-Type: application/octet-stream\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(png);
        out.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/uploads"))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary).header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray())).build();
        HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).isEqualTo(200);
        return Json.MAPPER.readTree(r.body());
    }

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText();
    }

    long uid(String email) { return jdbc.queryForObject("select id from users where email = ?", Long.class, email); }

    long notes(String email, String type) {
        return jdbc.queryForObject("select count(*) from notifications where user_id = ? and type = ?", Long.class, uid(email), type);
    }

    long imbalance() throws Exception { return call("GET", "/master/ledger/check", login("master@sotdam.dev"), null).body().get("imbalance").asLong(); }

    /** 웹 결제(DEV PG): 의도 → 승인. 승인 결과(View)를 돌려준다 */
    JsonNode pay(String token, Map<String, Object> req, long expectAmount) throws Exception {
        Res pi = call("POST", "/payments/checkout", token, req);
        assertThat(pi.status()).as(String.valueOf(pi.body())).isEqualTo(200);
        assertThat(pi.body().get("amountKrw").asLong()).isEqualTo(expectAmount);
        Res done = call("POST", "/payments/confirm", token, Map.of("orderNo", pi.body().get("orderNo").asText(), "paymentKey", "dev_" + UUID.randomUUID(),
                "amount", expectAmount));
        assertThat(done.status()).as(String.valueOf(done.body())).isEqualTo(200);
        assertThat(done.body().get("status").asText()).isEqualTo("DONE");
        return done.body();
    }

    long classId(String prefix) throws Exception {
        for (JsonNode x : call("GET", "/classes", null, null).body()) if (x.get("title").asText().startsWith(prefix)) return x.get("id").asLong();
        throw new AssertionError(prefix);
    }

    // ───────── 1. 발효 배치 ─────────

    @Test @Order(1)
    void 배치_통계_스타터_먹이_단계_알림() throws Exception {
        String u = login("user@sotdam.dev"), f = login("free@sotdam.dev");
        // 시드: 사워도우 스타터 + 막걸리(비중·온도·pH 기록)
        JsonNode list = call("GET", "/me/batches", u, null).body();
        assertThat(list.findValuesAsString("kind")).contains("SOURDOUGH_STARTER", "MAKGEOLLI");
        for (JsonNode b : list) if ("MAKGEOLLI".equals(b.get("kind").asText())) {
            assertThat(b.get("stats").get("trend").asText()).isEqualTo("ACTIVE");
            assertThat(b.get("stats").get("abvEstimate").asDouble()).isEqualTo(6.6); // (1.080−1.030)×131.25
            assertThat(b.get("stats").get("sugarBreakReached").asBoolean()).isTrue();
            assertThat(b.get("logs").get(0).get("ph").asDouble()).isEqualTo(6.0);
        }

        // 새 미드 배치: 직접 적은 일정(0일째)
        JsonNode mead = call("POST", "/me/batches", u, Map.of("name", "꿀술 1호", "kind", "MEAD", "og", 1.100, "targetFg", 1.010,
                "timeline", List.of(Map.of("afterDays", 0, "text", "영양제 1차 넣기"), Map.of("afterDays", 2, "text", "영양제 2차")))).body();
        long id = mead.get("id").asLong();
        assertThat(mead.get("kind").asText()).isEqualTo("MEAD");
        assertThat(mead.get("stats").get("trend").asText()).isEqualTo("NO_DATA");
        assertThat(mead.get("timeline").size()).isEqualTo(2);
        assertThat(call("POST", "/me/batches", u, Map.of("name", "x", "kind", "VODKA")).status()).isEqualTo(422);

        call("POST", "/me/batches/" + id + "/logs", u, Map.of("gravity", 1.100, "tempC", 20));
        JsonNode photo = upload(u, "BATCH_PHOTO");
        JsonNode after = call("POST", "/me/batches/" + id + "/logs", u, Map.of("gravity", 1.060, "tempC", 30, "ph", 3.6, "note", "거품이 많아요",
                "photoUploadId", photo.get("id").asText())).body();
        JsonNode st = after.get("stats");
        assertThat(st.get("abvEstimate").asDouble()).isEqualTo(5.3);
        assertThat(st.get("attenuationPct").asDouble()).isEqualTo(40.0);
        assertThat(st.get("sugarBreakReached").asBoolean()).isTrue(); // 1.100 − (1.100−1.010)/3 = 1.070
        assertThat(st.get("trend").asText()).isEqualTo("ACTIVE");
        assertThat(st.get("trendText").asText()).isNotBlank();
        assertThat(st.get("lastTempC").asDouble()).isEqualTo(30.0);
        assertThat(st.get("tempWarning").asText()).contains("16~24");
        JsonNode last = after.get("logs").get(1);
        assertThat(last.get("ph").asDouble()).isEqualTo(3.6);
        assertThat(last.get("photoUrl").asText()).contains("sig=");
        assertThat(call("POST", "/me/batches/" + id + "/logs", u, Map.of("photoUploadId", upload(f, "BATCH_PHOTO").get("id").asText())).status()).isEqualTo(403);

        // 단계 알림: 시간이 된 단계는 한 번만
        batchScheduler.runDue(Instant.now().plusSeconds(5));
        assertThat(notes("user@sotdam.dev", "BATCH_STEP")).isGreaterThanOrEqualTo(1);
        long steps = notes("user@sotdam.dev", "BATCH_STEP");
        batchScheduler.runDue(Instant.now().plusSeconds(10));
        assertThat(notes("user@sotdam.dev", "BATCH_STEP")).isEqualTo(steps);

        // 스타터: 먹이 시간이 지나면 주기마다 한 번 알림 → 먹이 주면 다시 시작
        JsonNode starter = call("POST", "/me/batches", u, Map.of("name", "호밀 발효종", "kind", "SOURDOUGH_STARTER", "feedEveryHours", 1,
                "startedAt", Instant.now().minus(Duration.ofHours(2)).toString())).body();
        long sid = starter.get("id").asLong();
        assertThat(starter.get("feedEveryHours").asInt()).isEqualTo(1);
        long feeds0 = notes("user@sotdam.dev", "STARTER_FEED");
        batchScheduler.runDue(Instant.now());
        long feeds1 = notes("user@sotdam.dev", "STARTER_FEED");
        assertThat(feeds1).isEqualTo(feeds0 + 1);
        batchScheduler.runDue(Instant.now());
        assertThat(notes("user@sotdam.dev", "STARTER_FEED")).isEqualTo(feeds1); // 같은 주기에는 한 번만
        JsonNode fed = call("POST", "/me/batches/" + sid + "/feed", u, Map.of("flourG", 50, "waterG", 50)).body();
        assertThat(fed.get("logs").get(fed.get("logs").size() - 1).get("kind").asText()).isEqualTo("FEED");
        assertThat(Instant.parse(fed.get("nextFeedAt").asText())).isAfter(Instant.now().plus(Duration.ofMinutes(50)));
        batchScheduler.runDue(Instant.now());
        assertThat(notes("user@sotdam.dev", "STARTER_FEED")).isEqualTo(feeds1);
        batchScheduler.runDue(Instant.now().plus(Duration.ofHours(2)));
        assertThat(notes("user@sotdam.dev", "STARTER_FEED")).isEqualTo(feeds1 + 1);

        // 단계 완료 · 끝내기(별점) · 조회 · 남의 배치
        JsonNode done = call("POST", "/me/batches/" + id + "/timeline/1/done", u, null).body();
        assertThat(done.get("timeline").get(1).get("done").asBoolean()).isTrue();
        assertThat(call("POST", "/me/batches/" + id + "/timeline/9/done", u, null).status()).isEqualTo(404);
        JsonNode fin = call("POST", "/me/batches/" + id + "/finish", u, Map.of("rating", 5, "note", "꽃향이 좋아요")).body();
        assertThat(fin.get("status").asText()).isEqualTo("DONE");
        assertThat(fin.get("rating").asInt()).isEqualTo(5);
        assertThat(fin.get("finishNote").asText()).isEqualTo("꽃향이 좋아요");
        assertThat(call("GET", "/me/batches/" + id, u, null).body().get("name").asText()).isEqualTo("꿀술 1호");
        assertThat(call("GET", "/me/batches/" + id, f, null).status()).isEqualTo(404);
        // 옛 클라이언트(v2 모양)도 그대로
        JsonNode legacy = call("POST", "/me/batches", u, Map.of("name", "옛 방식 병")).body();
        assertThat(legacy.get("kind").asText()).isEqualTo("OTHER");
        assertThat(call("POST", "/me/batches/" + legacy.get("id").asLong() + "/finish", u, null).body().get("status").asText()).isEqualTo("DONE");
    }

    // ───────── 2. 학습 ─────────

    @Test @Order(2)
    void 진도_과제_채점_수료_공개확인() throws Exception {
        String c = login("creator@sotdam.dev"), f = login("free@sotdam.dev"), baker = login("baker@sotdam.dev");
        long knife = classId("기초 칼질");
        JsonNode ls = call("GET", "/classes/" + knife + "/lessons", f, null).body();
        assertThat(ls.get("access").asText()).isEqualTo("OWNED");
        assertThat(ls.get("progress").get("total").asInt()).isEqualTo(8);
        assertThat(ls.get("lessons").get(1).get("assignment").asText()).isNotBlank(); // 시드 과제
        assertThat(ls.get("lessons").get(1).get("submission").get("status").asText()).isEqualTo("PENDING"); // 시드 제출
        long l2 = ls.get("lessons").get(1).get("id").asLong(), l3 = ls.get("lessons").get(2).get("id").asLong();

        // 크리에이터가 3강에 과제 추가(전용 경로) · 남의 클래스는 불가
        assertThat(call("PUT", "/studio/classes/" + knife + "/lessons/" + l3 + "/assignment", c, Map.of("assignment", "깍둑썰기 사진")).status()).isEqualTo(200);
        assertThat(call("PUT", "/studio/classes/" + knife + "/lessons/" + l3 + "/assignment", baker, Map.of("assignment", "x")).status()).isEqualTo(403);

        // 진도: 권한 없는 사람은 미리보기 외 불가
        assertThat(call("POST", "/classes/" + knife + "/lessons/" + l2 + "/progress", baker, Map.of("completed", true)).status()).isEqualTo(403);
        for (JsonNode l : ls.get("lessons"))
            assertThat(call("POST", "/classes/" + knife + "/lessons/" + l.get("id").asLong() + "/progress", f, Map.of("completed", true)).status()).isEqualTo(204);
        JsonNode prog = call("GET", "/classes/" + knife + "/lessons", f, null).body().get("progress");
        assertThat(prog.get("completed").asInt()).isEqualTo(8);
        assertThat(prog.get("percent").asInt()).isEqualTo(100);

        // 과제가 남아 수료 불가(409 NOT_ELIGIBLE, 남은 수)
        Res no = call("POST", "/classes/" + knife + "/certificate", f, null);
        assertThat(no.status()).isEqualTo(409);
        assertThat(no.body().get("code").asText()).isEqualTo("NOT_ELIGIBLE");
        assertThat(no.body().get("fields").get("remaining").asText()).isEqualTo("2");

        // 3강 과제 제출 → 크리에이터 알림
        long submitted0 = notes("creator@sotdam.dev", "ASSIGNMENT_SUBMITTED");
        JsonNode sub3 = call("POST", "/classes/" + knife + "/lessons/" + l3 + "/submissions", f,
                Map.of("photoUploadId", upload(f, "ASSIGNMENT").get("id").asText(), "note", "깍둑썰기")).body();
        assertThat(sub3.get("status").asText()).isEqualTo("PENDING");
        assertThat(sub3.get("photoUrl").asText()).contains("sig=");
        assertThat(sub3.get("student").get("displayName").asText()).isEqualTo("이초보");
        assertThat(notes("creator@sotdam.dev", "ASSIGNMENT_SUBMITTED")).isEqualTo(submitted0 + 1);

        // 채점: 2강(시드) 다시 하기 → 재제출 → 통과, 3강 통과
        JsonNode pending = call("GET", "/studio/submissions?status=PENDING", c, null).body();
        assertThat(pending.size()).isEqualTo(2);
        long seedSub = 0;
        for (JsonNode s : pending) if (s.get("lessonId").asLong() == l2) seedSub = s.get("id").asLong();
        JsonNode retry = call("POST", "/studio/submissions/" + seedSub + "/grade", c, Map.of("score", 55, "passed", false, "feedback", "두께를 더 고르게")).body();
        assertThat(retry.get("status").asText()).isEqualTo("RETRY");
        assertThat(notes("free@sotdam.dev", "ASSIGNMENT_GRADED")).isEqualTo(1);
        assertThat(call("POST", "/studio/submissions/" + seedSub + "/grade", baker, Map.of("score", 1, "passed", true, "feedback", "x")).status()).isEqualTo(404);
        JsonNode again = call("POST", "/classes/" + knife + "/lessons/" + l2 + "/submissions", f, Map.of("photoUploadId", upload(f, "ASSIGNMENT").get("id").asText())).body();
        for (long sid : List.of(again.get("id").asLong(), sub3.get("id").asLong()))
            assertThat(call("POST", "/studio/submissions/" + sid + "/grade", c, Map.of("score", 90, "passed", true, "feedback", "좋아요")).body()
                    .get("status").asText()).isEqualTo("PASSED");
        assertThat(call("GET", "/classes/" + knife + "/submissions/mine", f, null).body().size()).isEqualTo(3);
        assertThat(call("GET", "/studio/submissions?status=ALL", c, null).body().size()).isEqualTo(3);
        assertThat(call("POST", "/classes/" + knife + "/lessons/" + l3 + "/submissions", f, Map.of("photoUploadId", upload(f, "ASSIGNMENT").get("id").asText())).status())
                .isEqualTo(409); // 이미 통과

        // 수료 확인서 발급(멱등) → 공개 확인
        JsonNode cert = call("POST", "/classes/" + knife + "/certificate", f, null).body();
        String code = cert.get("code").asText();
        assertThat(code).startsWith("SD-");
        assertThat(cert.get("notice").asText()).contains("공인 자격이 아니에요");
        assertThat(cert.get("lessons").asInt()).isEqualTo(8);
        assertThat(cert.get("creatorName").asText()).isEqualTo("한솥 셰프");
        assertThat(call("POST", "/classes/" + knife + "/certificate", f, null).body().get("code").asText()).isEqualTo(code);
        assertThat(notes("free@sotdam.dev", "CERTIFICATE_ISSUED")).isEqualTo(1);
        JsonNode pub = call("GET", "/certificates/" + code, null, null).body();
        assertThat(pub.get("userName").asText()).isEqualTo("이초보");
        assertThat(pub.get("verifyUrl").asText()).endsWith("/certificates/" + code);
        assertThat(call("GET", "/certificates/SD-NONE-0000", null, null).status()).isEqualTo(404);
        assertThat(call("GET", "/me/certificates", f, null).body().size()).isEqualTo(1);
        assertThat(call("GET", "/classes/" + knife + "/lessons", f, null).body().get("progress").get("certificateCode").asText()).isEqualTo(code);
        state.put("certCode", code);
    }

    // ───────── 3. 팀 이용권 ─────────

    @Test @Order(3)
    void 팀좌석_결제_초대_수락_TEAM_권한() throws Exception {
        String b = login("business@sotdam.dev"), u = login("user@sotdam.dev"), c = login("creator@sotdam.dev");
        Map<String, Object> req = Map.of("kind", "TEAM_SEATS", "seats", 2, "months", 3);
        assertThat(call("POST", "/payments/checkout", c, req).status()).isEqualTo(403); // 사업자만
        assertThat(call("POST", "/payments/checkout", b, Map.of("kind", "TEAM_SEATS", "seats", 2, "months", 3, "returnTo", "app")).status()).isEqualTo(422);
        assertThat(call("POST", "/payments/checkout", b, Map.of("kind", "TEAM_SEATS", "seats", 2, "months", 2)).status()).isEqualTo(422);
        assertThat(call("POST", "/payments/checkout", b, Map.of("kind", "TEAM_SEATS", "seats", 201, "months", 1)).status()).isEqualTo(422);
        long gross = Math.round(19_900L * 2 * 3 * 0.95); // 113,430
        JsonNode done = pay(b, req, gross);
        state.put("teamOrderNo", done.get("orderNo").asText());

        JsonNode team = call("GET", "/studio/team", b, null).body();
        assertThat(team.get("seats").asInt()).isEqualTo(2);
        assertThat(team.get("used").asInt()).isEqualTo(1); // 시드: free@ 팀원
        assertThat(team.get("pricePerSeatMonthlyKrw").asLong()).isEqualTo(19_900);
        assertThat(Instant.parse(team.get("expiresAt").asText())).isAfter(Instant.now().plus(Duration.ofDays(85)));

        team = call("POST", "/studio/team/members", b, Map.of("email", "user@sotdam.dev")).body();
        assertThat(team.get("used").asInt()).isEqualTo(2);
        assertThat(notes("user@sotdam.dev", "TEAM_INVITE")).isEqualTo(1);
        assertThat(call("POST", "/studio/team/members", b, Map.of("email", "someone@example.com")).status()).isEqualTo(409); // 좌석 다 참

        assertThat(call("GET", "/me/team", u, null).body().get("status").asText()).isEqualTo("INVITED");
        long sour = classId("사워도우 마스터");
        assertThat(call("GET", "/classes/" + sour + "/lessons", u, null).body().get("access").asText()).isEqualTo("NONE");
        assertThat(call("POST", "/me/team/accept", u, null).status()).isEqualTo(204);
        JsonNode mine = call("GET", "/me/team", u, null).body();
        assertThat(mine.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(mine.get("studio").asText()).isEqualTo("솔뫼 양조장");
        assertThat(call("GET", "/me/team", c, null).raw().body()).isEqualTo("null");

        JsonNode lessons = call("GET", "/classes/" + sour + "/lessons", u, null).body();
        assertThat(lessons.get("access").asText()).isEqualTo("TEAM");
        long l1 = lessons.get("lessons").get(1).get("id").asLong();
        assertThat(call("POST", "/classes/" + sour + "/lessons/" + l1 + "/progress", u, Map.of("completed", true)).status()).isEqualTo(204);
        assertThat(call("POST", "/classes/" + sour + "/watch", u, Map.of("minutes", 20)).status()).isEqualTo(204);
        assertThat(jdbc.queryForObject("select coalesce(sum(minutes), 0) from team_watches where user_id = ?", Long.class, uid("user@sotdam.dev"))).isEqualTo(20);
        JsonNode member = null;
        for (JsonNode m : call("GET", "/studio/team", b, null).body().get("members")) if ("user@sotdam.dev".equals(m.get("email").asText())) member = m;
        assertThat(member.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(member.get("completedLessons").asLong()).isEqualTo(1);
        assertThat(imbalance()).isZero();
    }

    // ───────── 4. 채용 ─────────

    static Map<String, Object> jobInput(String title) {
        return Map.of("title", title, "role", "COOK", "employment", "FULL_TIME", "region", "서울 마포", "salaryText", "월 300만 원",
                "description", "주방 라인 쿡을 찾아요", "requirements", List.of("경력 1년"), "benefits", List.of("식사 제공"));
    }

    @Test @Order(4)
    void 채용_402_공고결제_지원_상태_이용권_만료() throws Exception {
        String b = login("business@sotdam.dev"), f = login("free@sotdam.dev"), u = login("user@sotdam.dev"), m = login("master@sotdam.dev");
        assertThat(call("POST", "/studio/jobs", u, jobInput("x")).status()).isEqualTo(403);
        assertThat(call("POST", "/studio/jobs", login("creator@sotdam.dev"), jobInput("x")).status()).isEqualTo(403); // 개인 크리에이터
        assertThat(call("GET", "/studio/hiring", b, null).body().has("planActiveUntil")).isFalse();
        JsonNode job = call("POST", "/studio/jobs", b, jobInput("라인 쿡")).body();
        long id = job.get("id").asLong();
        assertThat(job.get("status").asText()).isEqualTo("DRAFT");
        assertThat(call("GET", "/jobs/" + id, f, null).status()).isEqualTo(404); // 초안은 비공개
        Res pub = call("POST", "/studio/jobs/" + id + "/publish", b, null);
        assertThat(pub.status()).isEqualTo(402);
        assertThat(pub.body().get("code").asText()).isEqualTo("PAYMENT_REQUIRED");

        pay(b, Map.of("kind", "JOB_POST", "jobId", id), 29_000);
        JsonNode open = call("GET", "/jobs/" + id, f, null).body();
        assertThat(open.get("status").asText()).isEqualTo("OPEN");
        assertThat(open.get("featured").asBoolean()).isFalse();
        assertThat(open.get("appliedByMe").asBoolean()).isFalse();
        assertThat(Instant.parse(open.get("closesAt").asText())).isAfter(Instant.now().plus(Duration.ofDays(29)));
        JsonNode list = call("GET", "/jobs", null, null).body();
        assertThat(list.get("total").asInt()).isEqualTo(3); // 시드 2 + 결제 1
        assertThat(list.get("items").get(0).get("featured").asBoolean()).isTrue(); // 상단 노출 먼저
        assertThat(call("GET", "/jobs?role=BREWER", null, null).body().get("total").asInt()).isEqualTo(1);
        assertThat(call("GET", "/jobs?q=라인", null, null).body().get("total").asInt()).isEqualTo(1);

        // 지원(내 수료 확인서 첨부) → 사업자 알림, 중복 불가, 남의 확인서 불가
        String code = (String) state.get("certCode");
        assertThat(call("POST", "/jobs/" + id + "/apply", u, Map.of("message", "x", "certificateCodes", List.of(code))).status()).isEqualTo(422);
        JsonNode app = call("POST", "/jobs/" + id + "/apply", f, Map.of("message", "칼질 수료했어요", "portfolioUrl", "https://example.com/me",
                "certificateCodes", List.of(code))).body();
        assertThat(app.get("status").asText()).isEqualTo("SUBMITTED");
        assertThat(app.get("certificates").get(0).get("code").asText()).isEqualTo(code);
        assertThat(app.get("job").get("studio").get("handle").asText()).isEqualTo("solmoe");
        assertThat(call("POST", "/jobs/" + id + "/apply", f, Map.of("message", "다시")).status()).isEqualTo(409);
        assertThat(notes("business@sotdam.dev", "JOB_APPLICATION")).isEqualTo(1);
        assertThat(call("GET", "/jobs/" + id, f, null).body().get("appliedByMe").asBoolean()).isTrue();
        assertThat(call("GET", "/me/applications", f, null).body().size()).isEqualTo(1);
        JsonNode apps = call("GET", "/studio/jobs/" + id + "/applications", b, null).body();
        assertThat(apps.size()).isEqualTo(1);
        JsonNode moved = call("POST", "/studio/applications/" + apps.get(0).get("id").asLong() + "/status", b, Map.of("status", "INTERVIEW")).body();
        assertThat(moved.get("status").asText()).isEqualTo("INTERVIEW");
        assertThat(notes("free@sotdam.dev", "APPLICATION_STATUS")).isEqualTo(1);
        assertThat(call("GET", "/studio/jobs", b, null).body().get(0).get("applicationCount").asLong()).isEqualTo(1);

        // 공고 결제 취소 → 공고 마감, 원장 균형
        long id2 = call("POST", "/studio/jobs", b, jobInput("홀 매니저")).body().get("id").asLong();
        JsonNode paid2 = pay(b, Map.of("kind", "JOB_POST", "jobId", id2), 29_000);
        assertThat(call("POST", "/master/payments/" + paid2.get("orderNo").asText() + "/cancel", m, Map.of("reason", "잘못 결제")).status()).isEqualTo(200);
        assertThat(call("GET", "/jobs/" + id2, null, null).body().get("status").asText()).isEqualTo("CLOSED");
        assertThat(imbalance()).isZero();

        // 채용 이용권 → 바로 OPEN + 상단 노출
        pay(b, Map.of("kind", "HIRING_PLAN"), 99_000);
        JsonNode hiring = call("GET", "/studio/hiring", b, null).body();
        assertThat(hiring.get("planActiveUntil").asText()).isNotBlank();
        assertThat(hiring.get("planMonthlyKrw").asLong()).isEqualTo(99_000);
        long id3 = call("POST", "/studio/jobs", b, jobInput("페이스트리 셰프")).body().get("id").asLong();
        JsonNode featured = call("POST", "/studio/jobs/" + id3 + "/publish", b, null).body();
        assertThat(featured.get("status").asText()).isEqualTo("OPEN");
        assertThat(featured.get("featured").asBoolean()).isTrue();

        // 기간 끝난 공고는 매일 EXPIRED
        jdbc.update("update jobs set closes_at = ? where id = ?", java.sql.Timestamp.from(Instant.now().minusSeconds(60)), id);
        assertThat(jobService.expire(Instant.now())).isEqualTo(1);
        assertThat(call("GET", "/jobs/" + id, null, null).body().get("status").asText()).isEqualTo("EXPIRED");
        assertThat(call("GET", "/master/jobs", m, null).body().size()).isEqualTo(5);
        assertThat(call("GET", "/master/jobs", f, null).status()).isEqualTo(403);
        assertThat(imbalance()).isZero();
    }

    // ───────── 5. 데이터 API ─────────

    @Test @Order(5)
    void API키_계량_429_PRO레시피는_동의만() throws Exception {
        String b = login("business@sotdam.dev");
        JsonNode created = call("POST", "/studio/api-keys", b, Map.of("name", "테스트 키")).body();
        String key = created.get("key").asText();
        assertThat(key).startsWith("sd_live_");
        assertThat(key).startsWith(created.get("prefix").asText());
        for (JsonNode k : call("GET", "/studio/api-keys", b, null).body()) assertThat(k.has("key")).isFalse(); // 전체 키는 만들 때 한 번만
        assertThat(jdbc.queryForObject("select count(*) from api_keys where key_hash = ?", Long.class, key)).isZero(); // 원문 저장 안 함

        assertThat(call("GET", "/partner/v1/recipes", null, null).status()).isEqualTo(401);
        assertThat(call("GET", "/partner/v1/recipes", null, null, Map.of("X-Api-Key", "sd_live_nope")).status()).isEqualTo(401);
        Map<String, String> h = Map.of("X-Api-Key", key);
        Res free = call("GET", "/partner/v1/recipes", null, null, h);
        assertThat(free.status()).isEqualTo(403); // FREE는 재료·영양만
        assertThat(free.body().get("code").asText()).isEqualTo("PLAN_REQUIRED");
        assertThat(free.raw().headers().firstValue("X-Attribution").orElse("")).contains("SOTDAM");
        JsonNode usage = call("GET", "/studio/api-usage", b, null).body();
        assertThat(usage.get("plan").asText()).isEqualTo("FREE");
        assertThat(usage.get("limit").asLong()).isEqualTo(1_000);
        assertThat(usage.get("calls").asLong()).isEqualTo(1);
        assertThat(usage.get("byDay").get(0).get("calls").asLong()).isEqualTo(1);

        // FREE: 재료·영양(B1 재료 사전 위임)
        Res ing = call("GET", "/partner/v1/ingredients?q=" + java.net.URLEncoder.encode("두부", StandardCharsets.UTF_8), null, null, h);
        assertThat(ing.status()).isEqualTo(200);
        assertThat(ing.raw().headers().firstValue("X-Attribution").orElse("")).contains("SOTDAM");
        if (ing.body().size() > 0) {
            String slug = ing.body().get(0).get("slug").asText();
            assertThat(call("GET", "/partner/v1/ingredients/" + slug, null, null, h).body().get("slug").asText()).isEqualTo(slug);
        }
        Res nut = call("POST", "/partner/v1/nutrition/analyze", null, Map.of("lines", List.of(Map.of("name", "두부", "grams", 150)), "servings", 2), h);
        assertThat(nut.status()).isEqualTo(200);
        assertThat(nut.body().has("totals")).isTrue();
        assertThat(call("GET", "/studio/api-usage", b, null).body().get("calls").asLong()).isGreaterThanOrEqualTo(3);

        // 한도: 이번 달 1,000회를 쓰면 429
        long biz = uid("business@sotdam.dev");
        jdbc.update("update api_usage_daily set calls = 1000 where owner_id = ?", biz);
        Res limited = call("GET", "/partner/v1/recipes", null, null, h);
        assertThat(limited.status()).isEqualTo(429);
        assertThat(limited.body().get("code").asText()).isEqualTo("RATE_LIMITED");
        jdbc.update("update api_usage_daily set calls = 3 where owner_id = ?", biz);

        // PRO 결제 → 레시피(동의 크리에이터의 공개·무료 레시피만, 출처·링크 포함)
        assertThat(call("POST", "/payments/checkout", b, Map.of("kind", "API_PLAN", "plan", "BASIC")).status()).isEqualTo(422);
        JsonNode paid = pay(b, Map.of("kind", "API_PLAN", "plan", "PRO"), 99_000);
        state.put("apiOrderNo", paid.get("orderNo").asText());
        assertThat(call("GET", "/studio/api-usage", b, null).body().get("limit").asLong()).isEqualTo(100_000);
        Res pro = call("GET", "/partner/v1/recipes", null, null, h);
        assertThat(pro.status()).isEqualTo(200);
        assertThat(pro.raw().headers().firstValue("X-Api-Plan").orElse("")).isEqualTo("PRO");
        JsonNode items = pro.body().get("items");
        assertThat(items.size()).isPositive();
        for (JsonNode r : items) {
            assertThat(r.get("creator").get("handle").asText()).isNotEqualTo("solmoe"); // 미동의 사업자 레시피는 없음
            assertThat(r.get("attribution").asText()).contains("솥담");
            assertThat(r.get("link").asText()).contains("/recipes/" + r.get("slug").asText());
        }
        assertThat(items.findValuesAsString("slug")).doesNotContain("home-makgeolli", "country-sourdough"); // 미동의 · 구독 전용
        assertThat(jdbc.queryForObject("select coalesce(sum(recipes), 0) from api_recipe_serves", Long.class)).isEqualTo(items.size());

        // 폐기한 키는 401
        call("DELETE", "/studio/api-keys/" + created.get("id").asLong(), b, null);
        assertThat(call("GET", "/partner/v1/recipes", null, null, h).status()).isEqualTo(401);
        assertThat(imbalance()).isZero();
    }

    // ───────── 6. 캠페인 성과 ─────────

    @Test @Order(6)
    void 캠페인_리포트_노출_클릭_구매_ROAS() throws Exception {
        String f = login("free@sotdam.dev"), b = login("business@sotdam.dev");
        long campaign = 0;
        for (JsonNode c : call("GET", "/studio/campaigns", b, null).body()) if (c.get("name").asText().equals("누룩 체험 패키지")) campaign = c.get("id").asLong();
        JsonNode before = call("GET", "/studio/campaigns/" + campaign + "/report", b, null).body();
        assertThat(before.get("totals").get("orders").asLong()).isEqualTo(1); // 시드: 클릭 → 누룩 2개 주문
        assertThat(before.get("totals").get("orderRevenueKrw").asLong()).isEqualTo(18_000);

        Res ad = call("GET", "/ads/serve?placement=FEED", f, null);
        assertThat(ad.status()).isEqualTo(200);
        assertThat(ad.body().get("campaignId").asLong()).isEqualTo(campaign);
        assertThat(call("POST", "/ads/" + ad.body().get("impressionId").asText() + "/click", f, null).status()).isEqualTo(204);
        long nuruk = ad.body().get("landingProductId").asLong();
        pay(f, Map.of("kind", "ORDER", "items", List.of(Map.of("productId", nuruk, "qty", 1))), 9_000);
        // 클릭하지 않은 사람(user@)의 구매는 성과가 아님
        pay(login("user@sotdam.dev"), Map.of("kind", "ORDER", "items", List.of(Map.of("productId", nuruk, "qty", 1))), 9_000);

        JsonNode r = call("GET", "/studio/campaigns/" + campaign + "/report", b, null).body();
        JsonNode t = r.get("totals");
        assertThat(t.get("impressions").asLong()).isEqualTo(before.get("totals").get("impressions").asLong() + 1);
        assertThat(t.get("clicks").asLong()).isEqualTo(2);
        assertThat(t.get("orders").asLong()).isEqualTo(2);
        assertThat(t.get("orderRevenueKrw").asLong()).isEqualTo(27_000);
        assertThat(t.get("spentKrw").asLong()).isPositive();
        assertThat(r.get("rates").get("purchaseRate").asDouble()).isEqualTo(1.0);
        assertThat(r.get("rates").get("ctr").asDouble()).isPositive();
        assertThat(r.get("rates").get("roas").asDouble()).isEqualTo(Math.round(27_000.0 / t.get("spentKrw").asLong() * 10_000) / 10_000.0);
        assertThat(r.get("attributionWindowDays").asInt()).isEqualTo(7);
        assertThat(r.get("daily").size()).isGreaterThanOrEqualTo(1);
        assertThat(call("GET", "/studio/campaigns/" + campaign + "/report", login("creator@sotdam.dev"), null).status()).isEqualTo(404);
    }

    // ───────── 7. 마스터 B2B 요약 ─────────

    @Test @Order(7)
    void 마스터_B2B_요약() throws Exception {
        String m = login("master@sotdam.dev");
        JsonNode s = call("GET", "/master/b2b", m, null).body();
        assertThat(s.get("month").asText()).isEqualTo(Months.currentYm());
        assertThat(s.get("hiringKrw").asLong()).isEqualTo(29_000 + 99_000); // 취소한 공고 결제는 제외
        assertThat(s.get("teamSeatsKrw").asLong()).isEqualTo(Math.round(19_900L * 5) + 113_430); // 시드 5석 1개월 + 테스트
        assertThat(s.get("apiKrw").asLong()).isEqualTo(99_000);
        assertThat(s.get("activeTeams").asLong()).isEqualTo(1);
        assertThat(s.get("openJobs").asLong()).isEqualTo(3);
        assertThat(s.get("apiCalls").asLong()).isGreaterThanOrEqualTo(4);
        assertThat(call("GET", "/master/b2b", login("business@sotdam.dev"), null).status()).isEqualTo(403);
    }

    // ───────── 8. 월 마감: TEAM_POOL · DATA_API ─────────

    @Test @Order(8)
    void 지난달_마감_TEAM_POOL_DATA_API_원장균형() throws Exception {
        String m = login("master@sotdam.dev");
        String prev = YearMonth.now(Months.KST).minusMonths(1).toString();
        // 테스트에서 만든 팀 결제·시청·API 결제·레시피 호출을 지난달로 옮겨 마감한다
        var prevAt = java.sql.Timestamp.from(YearMonth.parse(prev).atDay(10).atStartOfDay(Months.KST).toInstant());
        jdbc.update("update purchases set ym = ?, paid_at = ? where payment_order_no in (?, ?)", prev, prevAt, state.get("teamOrderNo"), state.get("apiOrderNo"));
        jdbc.update("update team_watches set ym = ?", prev);
        jdbc.update("update api_recipe_serves set ym = ?", prev);

        assertThat(call("POST", "/master/settlements/close", m, Map.of("month", prev)).status()).isEqualTo(200);
        long baker = uid("baker@sotdam.dev");
        long supply = Math.round(113_430 / 1.1);                          // 103,118
        long firstMonth = supply / 3 + (supply % 3 > 0 ? 1 : 0);          // 34,373 (나머지 원은 앞달부터)
        long pool = Math.round(firstMonth * 0.5);                         // 17,187
        assertThat(jdbc.queryForObject("select coalesce(sum(amount), 0) from earning_lines where stream = 'TEAM_POOL' and ym = ? and payee_id = ?",
                Long.class, prev, baker)).isEqualTo(pool);
        assertThat(jdbc.queryForObject("select coalesce(sum(credit - debit), 0) from ledger_entries where account = 'REVENUE:TEAM_SEATS'", Long.class))
                .isEqualTo(firstMonth);
        long apiPool = Math.round(Math.round(99_000 / 1.1) * 0.5);        // 45,000
        assertThat(jdbc.queryForObject("select coalesce(sum(amount), 0) from earning_lines where stream = 'DATA_API' and ym = ?", Long.class, prev))
                .isEqualTo(apiPool);
        assertThat(jdbc.queryForObject("select count(*) from earning_lines where stream = 'DATA_API' and payee_id = ?", Long.class,
                uid("business@sotdam.dev"))).isZero();
        assertThat(imbalance()).isZero();

        boolean teamLine = false;
        for (JsonNode s : call("GET", "/master/settlements?month=" + prev, m, null).body())
            for (JsonNode l : s.get("lines")) if ("TEAM_POOL".equals(l.get("stream").asText())) teamLine = true;
        assertThat(teamLine).isTrue();

        // 팀 결제 취소: 마감한 달 인식분은 환불(REFUND), 나머지는 선수수익을 지운다 → 균형
        assertThat(call("POST", "/master/payments/" + state.get("teamOrderNo") + "/cancel", m, Map.of("reason", "테스트 환불")).status()).isEqualTo(200);
        assertThat(jdbc.queryForObject("select coalesce(sum(debit - credit), 0) from ledger_entries where account = 'DEFERRED_REVENUE:TEAM_SEATS' and ref like 'REFUND:%'",
                Long.class)).isEqualTo(supply - firstMonth);
        assertThat(imbalance()).isZero();
    }
}
