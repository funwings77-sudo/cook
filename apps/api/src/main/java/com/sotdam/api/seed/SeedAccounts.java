package com.sotdam.api.seed;

import java.security.SecureRandom;
import java.util.HexFormat;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * 시드 계정 규칙.
 * <ul>
 *   <li>개발(sotdam.seed.demo-accounts=true, 기본): 시드 계정 비밀번호는 {@link DataSeeder#PASSWORD} — 시연·테스트용</li>
 *   <li>운영(false): 비밀번호를 알려진 값으로 만들지 않는다. 콘텐츠 작성자 계정(레시피·상품의 주인)은 아무도 모르는 무작위 비밀번호로 잠가 두고,
 *       시연용 회원·마스터 계정과 가짜 거래는 만들지 않는다. 첫 마스터는 MasterBootstrap(서버에서 직접 입력한 비밀번호)으로 만든다.</li>
 * </ul>
 */
@Component
public class SeedAccounts {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final boolean demo;
    private final PasswordEncoder encoder;

    public SeedAccounts(@Value("${sotdam.seed.demo-accounts:true}") boolean demo, PasswordEncoder encoder) {
        this.demo = demo;
        this.encoder = encoder;
    }

    /** 시연용 계정 · 가짜 거래를 만들어도 되는지 */
    public boolean demo() { return demo; }

    /** 시드 계정의 비밀번호 해시: 개발은 알려진 시연 비밀번호, 운영은 버려지는 무작위 값(로그인 불가) */
    public String passwordHash() {
        if (demo) return encoder.encode(DataSeeder.PASSWORD);
        byte[] b = new byte[32];
        RANDOM.nextBytes(b);
        return encoder.encode(HexFormat.of().formatHex(b));
    }
}
