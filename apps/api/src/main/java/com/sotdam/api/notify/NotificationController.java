package com.sotdam.api.notify;

import com.sotdam.api.common.Json;
import com.sotdam.api.security.CurrentUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.core.type.TypeReference;

@RestController
@RequestMapping("/api/v1/me")
public class NotificationController {
    private final NotificationService service;
    private final NotificationService.Notifications notifications;

    public NotificationController(NotificationService service, NotificationService.Notifications notifications) {
        this.service = service;
        this.notifications = notifications;
    }

    /** locale: 기기의 화면 언어(없으면 Accept-Language 머리말) — 한국어가 아니면 푸시를 그 말의 안내로 보낸다 */
    public record DeviceBody(String token, String platform, String provider, String locale) {}

    @PostMapping("/devices")
    public ResponseEntity<Void> register(@RequestBody DeviceBody b, @RequestHeader(value = "Accept-Language", required = false) String acceptLanguage) {
        service.register(CurrentUser.id(), b.token(), b.platform(), b.provider() == null ? "EXPO" : b.provider(),
                b.locale() != null && !b.locale().isBlank() ? b.locale() : acceptLanguage);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/devices/{token}")
    public ResponseEntity<Void> unregister(@PathVariable String token) {
        service.unregister(CurrentUser.id(), token);
        return ResponseEntity.noContent().build();
    }

    /**
     * title·body: 한국어로 채운 문장(늘 있음). titleKey·bodyKey + params: 한국어 원문 틀과 값 — 있으면 웹·앱이
     * t(틀, 값)으로 화면 언어에 맞춰 보여 준다(옛 알림·자유 문장은 null).
     */
    public record View(long id, String type, String title, String body, String link, boolean read, String createdAt,
                       String titleKey, Map<String, String> titleParams, String bodyKey, Map<String, String> bodyParams) {
        static View of(Notification n) {
            return new View(n.getId(), n.getType(), n.getTitle(), n.getBody(), n.getLink(), n.getReadAt() != null, n.getCreatedAt().toString(),
                    n.getTitleKey(), params(n.getTitleParams()), n.getBodyKey(), params(n.getBodyParams()));
        }

        private static Map<String, String> params(String json) {
            if (json == null || json.isBlank()) return null;
            try {
                return Json.read(json, new TypeReference<Map<String, String>>() {});
            } catch (RuntimeException e) {
                return null;
            }
        }
    }

    public record PageView(List<View> items, int page, int size, long total) {}

    @GetMapping("/notifications")
    @Transactional(readOnly = true)
    public PageView list(@RequestParam(defaultValue = "0") int page) {
        var p = notifications.findByUserIdOrderByCreatedAtDesc(CurrentUser.id(), PageRequest.of(Math.max(page, 0), 30));
        return new PageView(p.map(View::of).getContent(), p.getNumber(), p.getSize(), p.getTotalElements());
    }

    @GetMapping("/notifications/unread")
    @Transactional(readOnly = true)
    public Map<String, Long> unread() { return Map.of("count", notifications.countByUserIdAndReadAtIsNull(CurrentUser.id())); }

    public record ReadBody(List<Long> ids) {}

    @PostMapping("/notifications/read")
    @Transactional
    public ResponseEntity<Void> read(@RequestBody(required = false) ReadBody b) {
        long uid = CurrentUser.id();
        if (b == null || b.ids() == null || b.ids().isEmpty()) notifications.markAllRead(uid, Instant.now());
        else notifications.markRead(uid, b.ids(), Instant.now());
        return ResponseEntity.noContent().build();
    }
}
