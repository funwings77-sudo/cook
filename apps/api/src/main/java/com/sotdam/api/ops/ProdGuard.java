package com.sotdam.api.ops;

import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * 운영(prod 프로필) 시작 검사: 개발용 기본값 · 빈 비밀값 · http 주소로는 뜨지 않는다 (systemd 가 실패로 보고 알림).
 * 값은 /srv/sotdam-shared/.env (deploy/gcp/env.example).
 */
@Component
@Profile("prod")
public class ProdGuard {
    private static final Logger log = LoggerFactory.getLogger(ProdGuard.class);

    public ProdGuard(@Value("${sotdam.jwt.secret}") String jwt,
                     @Value("${sotdam.webhooks.revenuecat-secret}") String rc,
                     @Value("${sotdam.webhooks.pg-secret}") String pg,
                     @Value("${sotdam.cors.origins}") List<String> cors,
                     @Value("${sotdam.web-base-url}") String web,
                     @Value("${sotdam.files-base-url}") String files,
                     @Value("${sotdam.backup.token:}") String backup,
                     @Value("${sotdam.seed.demo-accounts:true}") boolean demo,
                     @Value("${sotdam.pg.toss-secret-key:}") String toss) {
        List<String> bad = new ArrayList<>();
        secret(bad, "SOTDAM_JWT_SECRET", jwt, 32);
        secret(bad, "SOTDAM_RC_WEBHOOK_SECRET", rc, 32);
        secret(bad, "SOTDAM_PG_WEBHOOK_SECRET", pg, 32);
        secret(bad, "SOTDAM_BACKUP_TOKEN", backup, 32);
        if (cors.isEmpty()) bad.add("SOTDAM_CORS_ORIGINS 가 비었어요");
        for (String o : cors) if (!o.trim().startsWith("https://")) bad.add("SOTDAM_CORS_ORIGINS 는 https:// 주소만: " + o);
        if (!web.startsWith("https://")) bad.add("SOTDAM_WEB_URL 은 https:// 주소: " + web);
        if (!files.startsWith("https://")) bad.add("SOTDAM_FILES_URL 은 https:// 주소: " + files);
        if (demo) bad.add("운영에서는 시연 계정(sotdam.seed.demo-accounts)을 켤 수 없어요");
        if (!bad.isEmpty()) throw new IllegalStateException("운영 설정 확인 실패 (/srv/sotdam-shared/.env):\n - " + String.join("\n - ", bad));
        if (toss == null || toss.isBlank()) log.warn("토스페이먼츠 키가 없어 웹 결제가 꺼져 있어요 (TOSS_CLIENT_KEY · TOSS_SECRET_KEY)");
    }

    private static void secret(List<String> bad, String name, String v, int min) {
        if (v == null || v.isBlank()) { bad.add(name + " 가 비었어요 (openssl rand -hex 32)"); return; }
        if (v.length() < min) bad.add(name + " 는 " + min + "자 이상 (openssl rand -hex 32)");
        if (v.startsWith("dev-")) bad.add(name + " 가 개발용 기본값이에요");
    }
}
