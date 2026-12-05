package com.sotdam.api.partner;

import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 사업자 스튜디오: 데이터 API 키(만들 때 한 번만 전체 키) · 사용량 */
@RestController
@RequestMapping("/api/v1/studio")
public class StudioApiController {
    private final ApiKeyService keys;

    public StudioApiController(ApiKeyService keys) { this.keys = keys; }

    @GetMapping("/api-keys")
    public List<ApiKeyService.ApiKeyInfo> list() { return keys.list(CurrentUser.id()); }

    public record CreateBody(String name) {}

    @PostMapping("/api-keys")
    public ApiKeyService.ApiKeyInfo create(@RequestBody(required = false) CreateBody b) { return keys.create(CurrentUser.id(), b == null ? null : b.name()); }

    @DeleteMapping("/api-keys/{id}")
    public ResponseEntity<Void> revoke(@PathVariable long id) {
        keys.revoke(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api-usage")
    public ApiKeyService.ApiUsage usage(@RequestParam(required = false) String month) { return keys.usage(CurrentUser.id(), month); }
}
