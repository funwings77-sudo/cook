package com.sotdam.api.notify;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JsonNode;

/**
 * 알림함 + Expo 푸시. 알림은 항상 DB에 남기고(앱·웹·콘솔 알림함), 푸시는 트랜잭션이 커밋된 뒤에만 보낸다
 * (롤백된 결제에 "결제 완료" 푸시가 나가지 않도록).
 */
@Service
public class NotificationService {
    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private static final URI EXPO_PUSH = URI.create("https://exp.host/--/api/v2/push/send");

    public interface Devices extends JpaRepository<DeviceToken, Long> {
        Optional<DeviceToken> findByToken(String token);
        List<DeviceToken> findByUserId(Long userId);
        void deleteByToken(String token);
    }

    public interface Notifications extends JpaRepository<Notification, Long> {
        Page<Notification> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable p);
        long countByUserIdAndReadAtIsNull(Long userId);
        @Modifying
        @Query("update Notification n set n.readAt = :at where n.userId = :uid and n.readAt is null")
        int markAllRead(Long uid, Instant at);
        @Modifying
        @Query("update Notification n set n.readAt = :at where n.userId = :uid and n.id in :ids and n.readAt is null")
        int markRead(Long uid, List<Long> ids, Instant at);
    }

    private final Devices devices;
    private final Notifications notifications;
    private final boolean expoEnabled;
    private final String expoToken;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public NotificationService(Devices devices, Notifications notifications, @Value("${sotdam.push.expo-enabled}") boolean expoEnabled,
                               @Value("${sotdam.push.expo-access-token:}") String expoToken) {
        this.devices = devices;
        this.notifications = notifications;
        this.expoEnabled = expoEnabled;
        this.expoToken = expoToken;
    }

    /** 자유 문장 알림(화면 언어로 바꿀 틀이 없음 — 저장된 한국어 그대로 보인다). 가능하면 틀을 받는 notify를 쓴다 */
    @Transactional
    public Notification notify(long userId, String type, String title, String body, String link) {
        return save(userId, type, title, body, link, null, null, null, null);
    }

    /**
     * 틀 알림(2026-12-08: 알림이 화면 언어로 보이게). titleKey·bodyKey는 한국어 원문 틀('{who}님이 팔로우해요')이고
     * 웹·앱의 t(틀, 값) 열쇠와 똑같아야 한다. 저장하는 title·body는 지금처럼 한국어로 채운 문장이다(옛 화면·콘솔용).
     */
    @Transactional
    public Notification notify(long userId, String type, String titleKey, Map<String, String> titleParams,
                               String bodyKey, Map<String, String> bodyParams, String link) {
        return save(userId, type, render(titleKey, titleParams), render(bodyKey, bodyParams), link,
                titleKey, paramsJson(titleParams), bodyKey, paramsJson(bodyParams));
    }

    /** 제목만 틀이고 본문은 자유 문장(예: 발효 할 일 글)인 알림 */
    @Transactional
    public Notification notifyTitle(long userId, String type, String titleKey, Map<String, String> titleParams, String body, String link) {
        return save(userId, type, render(titleKey, titleParams), body, link, titleKey, paramsJson(titleParams), null, null);
    }

    /** 틀에 채울 값: p("who", "솥담", "title", "김치찌개"). null은 빈 글로 */
    public static Map<String, String> p(Object... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(String.valueOf(kv[i]), kv[i + 1] == null ? "" : String.valueOf(kv[i + 1]));
        return m;
    }

    /** '{who}님이 팔로우해요' + {who: 솥담} → '솥담님이 팔로우해요'. 웹·앱 t()와 같은 규칙 */
    static String render(String template, Map<String, String> params) {
        if (template == null) return "";
        String out = template;
        if (params != null) for (var e : params.entrySet()) out = out.replace("{" + e.getKey() + "}", e.getValue() == null ? "" : e.getValue());
        return out;
    }

    private static String paramsJson(Map<String, String> params) { return params == null || params.isEmpty() ? null : Json.write(params); }

    private Notification save(long userId, String type, String title, String body, String link,
                              String titleKey, String titleParams, String bodyKey, String bodyParams) {
        Notification n = new Notification();
        n.setUserId(userId); n.setType(type); n.setTitle(title); n.setBody(body); n.setLink(link);
        n.setTitleKey(titleKey); n.setTitleParams(titleParams); n.setBodyKey(bodyKey); n.setBodyParams(bodyParams);
        notifications.save(n);
        if (expoEnabled) {
            Runnable send = () -> Thread.ofVirtual().start(() -> push(n.getId(), userId, title, body, link));
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override public void afterCommit() { send.run(); }
                });
            } else send.run();
        }
        return n;
    }

    @Transactional
    public void register(long userId, String token, String platform, String provider) { register(userId, token, platform, provider, null); }

    /** locale: 기기의 화면 언어(ko·en…). 모르는 값이면 한국어로 본다(null) */
    @Transactional
    public void register(long userId, String token, String platform, String provider, String locale) {
        if (token == null || token.isBlank() || token.length() > 300) throw com.sotdam.api.common.ApiException.invalid("푸시 토큰이 올바르지 않아요");
        if (!"EXPO".equals(provider)) throw com.sotdam.api.common.ApiException.invalid("지원하는 푸시 제공자는 EXPO예요");
        if (!List.of("IOS", "ANDROID", "WEB").contains(platform)) throw com.sotdam.api.common.ApiException.invalid("platform은 IOS·ANDROID·WEB이에요");
        DeviceToken d = devices.findByToken(token).orElseGet(DeviceToken::new);
        d.setToken(token); d.setUserId(userId); d.setPlatform(platform); d.setProvider(provider); d.setLastSeenAt(Instant.now()); // 기기 주인이 바뀌면 새 사용자로 옮김
        d.setLocale(PushText.normalize(locale));
        devices.save(d);
    }

    @Transactional
    public void unregister(long userId, String token) {
        devices.findByToken(token).filter(d -> d.getUserId() == userId).ifPresent(devices::delete);
    }

    private void push(long notificationId, long userId, String title, String body, String link) {
        try {
            List<DeviceToken> targets = devices.findByUserId(userId);
            if (targets.isEmpty()) return;
            List<Map<String, Object>> messages = new ArrayList<>();
            for (DeviceToken d : targets) {
                // 한국어 기기는 지금처럼 그 문장, 다른 언어 기기는 그 말의 짧은 안내(자세한 글은 앱 알림함에서 화면 언어로)
                boolean ko = d.getLocale() == null || "ko".equals(d.getLocale());
                messages.add(Map.of("to", d.getToken(), "title", ko ? title : PushText.title(d.getLocale()), "body", ko ? body : PushText.body(d.getLocale()),
                        "sound", "default", "data", link == null ? Map.of() : Map.of("link", link)));
            }
            var req = HttpRequest.newBuilder(EXPO_PUSH).timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json").header("Accept", "application/json");
            if (!expoToken.isBlank()) req.header("Authorization", "Bearer " + expoToken);
            HttpResponse<String> res = http.send(req.POST(HttpRequest.BodyPublishers.ofString(Json.write(messages))).build(), HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 != 2) { log.warn("Expo 푸시 실패 {}: {}", res.statusCode(), res.body()); return; }
            JsonNode data = Json.MAPPER.readTree(res.body()).path("data");
            for (int i = 0; i < data.size() && i < targets.size(); i++) {
                JsonNode t = data.get(i);
                if ("error".equals(t.path("status").asText()) && "DeviceNotRegistered".equals(t.path("details").path("error").asText()))
                    devices.delete(targets.get(i)); // 앱 삭제된 기기 정리
            }
            notifications.findById(notificationId).ifPresent(n -> { n.setPushed(true); notifications.save(n); });
        } catch (Exception e) {
            log.warn("Expo 푸시 오류: {}", e.toString());
        }
    }
}
