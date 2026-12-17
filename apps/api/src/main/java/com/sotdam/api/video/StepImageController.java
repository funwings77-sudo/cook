package com.sotdam.api.video;

import com.sotdam.api.common.ApiException;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 마스터: AI 조리 단계 그림 — 상태 · 레시피 하나 · 모든 레시피 · 멈추기(/master/** 는 ADMIN · SUPER_MASTER 만) */
@RestController
@RequestMapping("/api/v1/master")
public class StepImageController {
    private final StepImageService images;

    public StepImageController(StepImageService images) { this.images = images; }

    @GetMapping("/step-images")
    public StepImageService.Status status() { return images.status(); }

    @PostMapping("/recipes/{id}/step-images")
    public ResponseEntity<Map<String, Object>> make(@PathVariable long id) {
        check();
        if (!images.startRecipe(id)) throw ApiException.invalid("이미 그림을 만들고 있어요. 끝나거나 멈춘 뒤 다시 눌러 주세요");
        return ResponseEntity.accepted().body(Map.of("started", true, "recipeId", id));
    }

    /** 모든 공개 레시피의 그림 없는 단계(별점 많은 순) — max: 이번에 만들 최대 장수 */
    @PostMapping("/step-images/all")
    public ResponseEntity<Map<String, Object>> makeAll(@RequestParam(defaultValue = "1000") int max) {
        check();
        if (max < 1) throw ApiException.invalid("만들 장수는 1 이상이어야 해요");
        if (!images.startAll(max)) throw ApiException.invalid("이미 그림을 만들고 있어요. 끝나거나 멈춘 뒤 다시 눌러 주세요");
        return ResponseEntity.accepted().body(Map.of("started", true, "max", max));
    }

    @PostMapping("/step-images/stop")
    public Map<String, Object> stop() { return Map.of("stopping", images.stop()); }

    private void check() {
        if (!images.enabled()) throw ApiException.invalid("그림 AI 키(GEMINI_API_KEY)가 없어요");
    }
}
