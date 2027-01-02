package com.sotdam.api.pantry;

import com.sotdam.api.common.ApiException;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 정밀 분석 호출 한도: 사용자(또는 비로그인은 IP)마다 1분에 N번(기본 30). 넘으면 429 LIMIT_REACHED. 서버 한 대 기준 메모리 창. */
@Component
public class CookableLimiter {
    private static final long WINDOW_MS = 60_000;
    private final int perMinute;
    private final String what;
    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    @Autowired
    public CookableLimiter(@Value("${sotdam.cookable.per-minute:30}") int perMinute) { this(perMinute, "재료 분석은"); }

    /** 다른 기능에서 같은 방식으로 쓸 때(what = "…은") */
    public CookableLimiter(int perMinute, String what) { this.perMinute = perMinute; this.what = what; }

    public void check(String key) {
        long now = System.currentTimeMillis();
        if (hits.size() > 10_000) hits.entrySet().removeIf(e -> { synchronized (e.getValue()) { return e.getValue().isEmpty() || now - e.getValue().peekLast() > WINDOW_MS; } });
        Deque<Long> q = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && now - q.peekFirst() >= WINDOW_MS) q.pollFirst();
            if (q.size() >= perMinute) throw ApiException.limit("잠시 후 다시 해 주세요. " + what + " 1분에 " + perMinute + "번까지 할 수 있어요");
            q.addLast(now);
        }
    }
}
