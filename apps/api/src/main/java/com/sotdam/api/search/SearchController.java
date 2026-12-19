package com.sotdam.api.search;

import com.sotdam.api.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 찾기 자동완성 · 인기 검색어 · 기록(로그인 없이도). 언어는 Accept-Language(화면 언어). */
@RestController
@RequestMapping("/api/v1/search")
public class SearchController {
    private final SearchService service;

    public SearchController(SearchService service) { this.service = service; }

    @GetMapping("/autocomplete")
    public SearchService.Autocomplete autocomplete(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "6") int size) {
        return service.autocomplete(q, size, CurrentUser.idOptional().orElse(null));
    }

    @GetMapping("/trending")
    public SearchService.Trending trending() {
        return service.trending(CurrentUser.idOptional().orElse(null));
    }

    /** 검색어를 확정했거나(QUERY) 검색으로 레시피를 골랐을 때(PICK, recipeId) */
    @PostMapping("/log")
    public ResponseEntity<Void> log(@RequestBody SearchService.LogBody b, HttpServletRequest req) {
        service.log(b, CurrentUser.idOptional().orElse(null), req.getRemoteAddr(), req.getHeader("User-Agent"));
        return ResponseEntity.noContent().build();
    }
}
