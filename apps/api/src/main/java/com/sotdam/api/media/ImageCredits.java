package com.sotdam.api.media;

import com.sotdam.api.common.Json;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.type.TypeReference;

/**
 * 시드 사진(Wikimedia Commons 자유 라이선스)과 출처 표기.
 * 파일은 classpath:/static/seed/ 에서 /seed/{file} 로 서빙되고, 출처는 classpath:/seed/image-credits.json 에 있다.
 * CC BY·BY-SA는 작가·라이선스·원본 링크 표시가 의무라서 /api/v1/credits/images 로 내려주고 웹·앱 '사진 출처' 화면이 보여 준다.
 */
@Component
public class ImageCredits {
    /** kind: RECIPE(slug) · CLASS(제목) · GUIDE(slug) */
    public record Entry(String kind, String key, String file, String title, String author, String license, String licenseUrl,
                        String sourceUrl, String note) {}

    public record View(String kind, String key, String imageUrl, String title, String author, String license, String licenseUrl,
                       String sourceUrl, String note) {}

    private final List<Entry> entries;
    private final String baseUrl;

    public ImageCredits(@Value("${sotdam.files-base-url}") String baseUrl) throws IOException {
        this.baseUrl = baseUrl.replaceAll("/$", "");
        try (InputStream in = new ClassPathResource("seed/image-credits.json").getInputStream()) {
            this.entries = List.copyOf(Json.read(new String(in.readAllBytes(), StandardCharsets.UTF_8), new TypeReference<List<Entry>>() {}));
        }
    }

    public List<Entry> entries() { return entries; }

    public String urlOf(Entry e) { return baseUrl + "/seed/" + e.file(); }

    public List<View> views() {
        return entries.stream().map(e -> new View(e.kind(), e.key(), urlOf(e), e.title(), e.author(), e.license(), e.licenseUrl(), e.sourceUrl(), e.note())).toList();
    }

    @RestController
    static class Controller {
        private final ImageCredits credits;
        Controller(ImageCredits credits) { this.credits = credits; }

        /** 공개: 사진 출처 목록 */
        @GetMapping("/api/v1/credits/images")
        ResponseEntity<List<View>> images() {
            return ResponseEntity.ok().cacheControl(CacheControl.maxAge(java.time.Duration.ofHours(1)).cachePublic()).body(credits.views());
        }
    }
}
