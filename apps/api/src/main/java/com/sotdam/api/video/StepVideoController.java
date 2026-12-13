package com.sotdam.api.video;

import com.sotdam.api.common.ApiException;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 마스터: AI 조리 단계 영상 상태 보기 · 레시피 하나 바로 만들기(/master/** 는 ADMIN · SUPER_MASTER 만) */
@RestController
@RequestMapping("/api/v1/master")
public class StepVideoController {
    private final StepVideoService videos;

    public StepVideoController(StepVideoService videos) { this.videos = videos; }

    @GetMapping("/step-videos")
    public StepVideoService.Status status() { return videos.status(); }

    @PostMapping("/recipes/{id}/step-videos")
    public ResponseEntity<Map<String, Object>> make(@PathVariable long id) {
        if (!videos.enabled()) throw ApiException.invalid("영상 AI 키(GEMINI_API_KEY)가 없어요");
        if (!videos.startRecipe(id)) throw ApiException.invalid("이미 영상을 만들고 있어요. 끝난 뒤 다시 눌러 주세요");
        return ResponseEntity.accepted().body(Map.of("started", true, "recipeId", id));
    }
}
