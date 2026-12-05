package com.sotdam.api.notify;

import com.sotdam.api.security.CurrentUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/me")
public class NotificationController {
    private final NotificationService service;
    private final NotificationService.Notifications notifications;

    public NotificationController(NotificationService service, NotificationService.Notifications notifications) {
        this.service = service;
        this.notifications = notifications;
    }

    public record DeviceBody(String token, String platform, String provider) {}

    @PostMapping("/devices")
    public ResponseEntity<Void> register(@RequestBody DeviceBody b) {
        service.register(CurrentUser.id(), b.token(), b.platform(), b.provider() == null ? "EXPO" : b.provider());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/devices/{token}")
    public ResponseEntity<Void> unregister(@PathVariable String token) {
        service.unregister(CurrentUser.id(), token);
        return ResponseEntity.noContent().build();
    }

    public record View(long id, String type, String title, String body, String link, boolean read, String createdAt) {
        static View of(Notification n) {
            return new View(n.getId(), n.getType(), n.getTitle(), n.getBody(), n.getLink(), n.getReadAt() != null, n.getCreatedAt().toString());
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
