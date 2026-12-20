package com.sotdam.api.security;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * 탈퇴한 회원 id. 로그인 토큰은 서버에 저장하지 않으므로(72시간 유효) 탈퇴한 뒤 남은 토큰을 여기서 막는다.
 * 서버가 한 대라 메모리로 충분하다. 처음 확인할 때 DB 에서 한 번 읽는다.
 */
@Component
public class RevokedUsers {
    private final JdbcTemplate jdbc;
    private volatile Set<Long> ids;

    public RevokedUsers(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public boolean contains(long uid) { return load().contains(uid); }

    public void add(long uid) { load().add(uid); }

    private Set<Long> load() {
        Set<Long> s = ids;
        if (s == null) {
            synchronized (this) {
                if (ids == null) {
                    Set<Long> fresh = ConcurrentHashMap.newKeySet();
                    fresh.addAll(jdbc.queryForList("select id from users where deleted_at is not null", Long.class));
                    ids = fresh;
                }
                s = ids;
            }
        }
        return s;
    }
}
