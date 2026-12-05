package com.sotdam.api.ads;

import com.sotdam.api.security.CurrentUser;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/ads")
public class AdController {
    private final AdService ads;

    public AdController(AdService ads) { this.ads = ads; }

    @GetMapping("/serve")
    public ResponseEntity<AdService.AdSlot> serve(@RequestParam String placement, @RequestParam(required = false) Long recipeId,
                                                  @RequestHeader(value = "X-Device-Id", required = false) String deviceId) {
        return ads.serve(placement, recipeId, CurrentUser.idOptional().orElse(null), deviceId)
                .map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping("/{impressionId}/click")
    public ResponseEntity<Void> click(@PathVariable String impressionId) {
        ads.click(impressionId);
        return ResponseEntity.noContent().build();
    }
}
