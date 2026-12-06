package com.sotdam.api.security;

import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 첫 슈퍼 마스터 계정 만들기 · 비밀번호 다시 정하기 (운영에는 알려진 비밀번호의 시드 계정이 없다).
 * <p>
 * 서버에서 deploy/gcp/create-master.sh 가 화면에 안 보이게 입력받은 이메일 · 비밀번호를 sotdam.bootstrap.master-file
 * (운영 기본 /srv/sotdam-data/bootstrap-master, 권한 600) 에 두 줄로 쓰고 API 를 재시작한다. 시작할 때 이 파일을 읽어
 * <ul>
 *   <li>그 이메일 계정이 없으면 USER,ADMIN,SUPER_MASTER 로 만들고</li>
 *   <li>있으면 비밀번호를 바꾸고 ADMIN · SUPER_MASTER 역할을 더한 뒤</li>
 * </ul>
 * 파일을 바로 지운다(성공 · 실패 모두). 비밀번호는 로그에 남기지 않는다.
 * 시드(@Order 10~70)가 끝난 뒤 돈다.
 */
@Component
@Order(200)
public class MasterBootstrap implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(MasterBootstrap.class);
    static final int MIN_PASSWORD = 12;
    static final int MAX_PASSWORD = 64;

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String file;

    public MasterBootstrap(UserRepository users, PasswordEncoder encoder, @Value("${sotdam.bootstrap.master-file:}") String file) {
        this.users = users;
        this.encoder = encoder;
        this.file = file;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (file == null || file.isBlank()) return;
        Path p = Path.of(file);
        if (!Files.isRegularFile(p)) return;
        try {
            List<String> lines = Files.readAllLines(p, StandardCharsets.UTF_8);
            String email = lines.isEmpty() ? "" : lines.get(0).trim();
            String password = lines.size() < 2 ? "" : lines.get(1).replace("\r", "");
            apply(email, password);
        } catch (IOException | RuntimeException e) {
            log.error("첫 마스터 계정 파일을 처리하지 못했어요: {}", e.getMessage());
        } finally {
            try { Files.deleteIfExists(p); } catch (IOException e) { log.error("마스터 계정 파일을 지우지 못했어요 — 손으로 지워 주세요: {}", p); }
        }
    }

    void apply(String email, String password) {
        if (!email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) throw new IllegalArgumentException("이메일 형식이 아니에요");
        if (password.length() < MIN_PASSWORD || password.length() > MAX_PASSWORD)
            throw new IllegalArgumentException("비밀번호는 " + MIN_PASSWORD + "~" + MAX_PASSWORD + "자예요");
        User u = users.findByEmailIgnoreCase(email).orElse(null);
        boolean created = u == null;
        if (created) {
            u = new User();
            u.setEmail(email);
            u.setDisplayName("운영 마스터");
            u.setAdultVerified(false);
        }
        Set<String> roles = new LinkedHashSet<>();
        if (u.getRoles() != null) for (String r : u.getRoles().split(",")) if (!r.isBlank()) roles.add(r.trim());
        roles.addAll(List.of("USER", "ADMIN", "SUPER_MASTER"));
        u.setRoles(String.join(",", roles));
        u.setPasswordHash(encoder.encode(password));
        u.setSuspended(false);
        users.save(u);
        log.warn("마스터 계정 {}: {} (역할 {})", created ? "만듦" : "비밀번호 바꿈", email, u.getRoles());
    }
}
