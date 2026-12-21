package com.sotdam.api.extract;

import com.sotdam.api.ai.AiLang;
import com.sotdam.api.security.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * 사진 · 영상으로 레시피 추출. 시작하면 작업(202)을 돌려주고, 화면은 GET /jobs/{id} 로 2초마다 진행 상황을 묻는다.
 * 결과의 draft 를 고쳐 POST /me/recipes 로 저장한다(개인용).
 *  - 사진: 먼저 POST /uploads (purpose=IMPORT_IMAGE)로 올린 id 1~4개
 *  - 영상 링크: 유튜브 · 쇼츠 · 틱톡 · 릴스 공유 주소(영상은 내려받지 않음)
 *  - 영상: 이 주소로 바로 올린다(300MB · 15분 — nginx 는 이 주소만 크게 받는다). 저장하지 않고 다 읽으면 지운다
 */
@RestController
@RequestMapping("/api/v1/me/recipes/extract")
public class RecipeExtractController {
    private final RecipeExtractService service;
    private final ExtractJobs jobs;

    public RecipeExtractController(RecipeExtractService service, ExtractJobs jobs) {
        this.service = service;
        this.jobs = jobs;
    }

    @PostMapping("/photos")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ExtractDtos.JobView photos(@RequestBody ExtractDtos.PhotoBody body) {
        return service.startPhotos(CurrentUser.id(), body, AiLang.requestLang());
    }

    @PostMapping("/transcript")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ExtractDtos.JobView transcript(@RequestBody ExtractDtos.TranscriptBody body) {
        return service.startTranscript(CurrentUser.id(), body);
    }

    @PostMapping("/link")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ExtractDtos.JobView link(@RequestBody ExtractDtos.LinkBody body) {
        return service.startLink(CurrentUser.id(), body, AiLang.requestLang());
    }

    @PostMapping(path = "/video", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ExtractDtos.JobView video(@RequestParam("file") MultipartFile file, @RequestParam(value = "dishHint", required = false) String dishHint) {
        return service.startVideo(CurrentUser.id(), file, dishHint, AiLang.requestLang());
    }

    @GetMapping("/jobs/{id}")
    public ExtractDtos.JobView job(@PathVariable String id) {
        return jobs.get(id, CurrentUser.id());
    }
}
