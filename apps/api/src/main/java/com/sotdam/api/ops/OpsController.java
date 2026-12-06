package com.sotdam.api.ops;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 운영용 두 가지.
 * <ul>
 *   <li>GET /api/v1/health — 누구에게나 {"ok":true} 만 (밖에서 살아 있는지 보는 용도 · DB 를 건드리지 않는다)</li>
 *   <li>POST /internal/backup — 서버 안(127.0.0.1)에서만: H2 온라인 백업(BACKUP TO) 으로 운영 DB 를 zip 하나로.
 *       deploy/gcp/backup.sh 가 매일(sotdam-backup.timer) · 배포 직전(release.sh) 부른다.
 *       H2 파일 DB 는 API 프로세스가 잠그고 있어 밖에서 파일을 복사하면 쓰는 중인 상태가 섞일 수 있다 → 이 프로세스 안에서 일관된 사본을 만든다.
 *       nginx 는 /internal 을 넘기지 않고(nginx-sotdam.conf), 여기서도 접속 주소가 루프백인지 · X-Backup-Token 이 .env 의
 *       SOTDAM_BACKUP_TOKEN 과 같은지 본다. 토큰이 비어 있으면 404 (개발 · 테스트).</li>
 * </ul>
 */
@RestController
public class OpsController {
    private static final Logger log = LoggerFactory.getLogger(OpsController.class);
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");

    private final JdbcTemplate jdbc;
    private final String token;
    private final String dir;
    private final String dbUrl;

    public OpsController(JdbcTemplate jdbc, @Value("${sotdam.backup.token:}") String token, @Value("${sotdam.backup.dir:./data/backups}") String dir,
                         @Value("${spring.datasource.url:}") String dbUrl) {
        this.jdbc = jdbc;
        this.token = token == null ? "" : token.trim();
        this.dir = dir;
        this.dbUrl = dbUrl == null ? "" : dbUrl;
    }

    @GetMapping("/api/v1/health")
    public Map<String, Object> health() { return Map.of("ok", true); }

    @PostMapping("/internal/backup")
    public synchronized ResponseEntity<Map<String, Object>> backup(@RequestHeader(value = "X-Backup-Token", required = false) String given,
                                                                  @RequestParam(defaultValue = "daily") String tag, HttpServletRequest req) {
        if (token.isEmpty()) return ResponseEntity.notFound().build();
        if (!loopback(req.getRemoteAddr()) || given == null
                || !MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8), given.trim().getBytes(StandardCharsets.UTF_8))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("ok", false));
        }
        if (!tag.matches("^[a-z0-9]{1,20}$")) return ResponseEntity.badRequest().body(Map.of("ok", false, "error", "tag 는 영문 소문자 · 숫자 20자까지"));
        if (!dbUrl.startsWith("jdbc:h2:file:")) return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("ok", false, "error", "H2 파일 DB 가 아니에요"));
        try {
            Path d = Path.of(dir).toAbsolutePath().normalize();
            Files.createDirectories(d);
            Path f = d.resolve("sotdam-" + ZonedDateTime.now(ZoneId.of("Asia/Seoul")).format(STAMP) + "-" + tag + ".zip");
            // 경로는 서버가 만든 값뿐(태그는 위에서 거름) — 작은따옴표만 SQL 규칙대로 두 번
            jdbc.execute("BACKUP TO '" + f.toString().replace("'", "''") + "'");
            long bytes = Files.size(f);
            log.info("DB 백업: {} ({} bytes)", f, bytes);
            return ResponseEntity.ok(Map.of("ok", true, "file", f.toString(), "bytes", bytes));
        } catch (IOException | RuntimeException e) {
            log.error("DB 백업 실패: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("ok", false, "error", String.valueOf(e.getMessage())));
        }
    }

    private static boolean loopback(String addr) {
        try { return addr != null && InetAddress.getByName(addr).isLoopbackAddress(); } catch (IOException e) { return false; }
    }
}
