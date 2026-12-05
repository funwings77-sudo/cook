package com.sotdam.api.pantry;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.pantry.PantryDtos.*;
import com.sotdam.api.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.web.bind.annotation.*;

/** v5 "지금 만들 수 있는 요리": 정밀 분석·재료 알아보기(로그인 선택), 두는 곳·양·기한을 담은 내 냉장고(로그인) */
@RestController
@RequestMapping("/api/v1")
public class PantryController {
    private final CookableService cookable;
    private final PantryRecognizer recognizer;
    private final PantryEntryService entries;
    private final CookableLimiter limiter;

    public PantryController(CookableService cookable, PantryRecognizer recognizer, PantryEntryService entries, CookableLimiter limiter) {
        this.cookable = cookable;
        this.recognizer = recognizer;
        this.entries = entries;
        this.limiter = limiter;
    }

    @PostMapping("/pantry/cookable")
    public CookableResult cookable(@RequestBody(required = false) CookableQuery q, HttpServletRequest req) {
        Long uid = CurrentUser.idOptional().orElse(null);
        limiter.check(uid != null ? "u:" + uid : "ip:" + req.getRemoteAddr());
        return cookable.analyze(uid, q);
    }

    @PostMapping("/pantry/recognize")
    public List<PantryRecognize> recognize(@RequestBody(required = false) RecognizeBody b) {
        List<String> in = b == null || b.inputs() == null ? List.of() : b.inputs();
        if (in.size() > 100) throw ApiException.invalid("한 번에 100개까지 알아볼 수 있어요");
        return in.stream().map(s -> recognizer.recognize(s == null ? "" : s.length() > 80 ? s.substring(0, 80) : s)).toList();
    }

    @GetMapping("/me/pantry/entries")
    public List<PantryEntry> entries() { return entries.entries(CurrentUser.id()); }

    @PutMapping("/me/pantry/entries")
    public List<PantryEntry> saveEntries(@RequestBody(required = false) EntriesBody b) {
        return entries.save(CurrentUser.id(), b == null ? List.of() : b.items());
    }
}
