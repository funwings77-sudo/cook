package com.sotdam.api.magazine;

import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** A5 월간 매거진 — 공개 조회(FREE는 첫 섹션만) · 마스터 편집 */
@RestController
@RequestMapping("/api/v1")
public class MagazineController {
    private final MagazineService service;

    public MagazineController(MagazineService service) { this.service = service; }

    @GetMapping("/magazine")
    public List<MagazineService.Card> list() { return service.list(); }

    @GetMapping("/magazine/{slug}")
    public MagazineService.IssueView get(@PathVariable String slug) { return service.get(slug, CurrentUser.idOptional().orElse(null)); }

    @GetMapping("/master/magazine")
    public List<MagazineService.Card> master() { return service.masterList(); }

    @GetMapping("/master/magazine/{slug}")
    public MagazineService.MagazineInput masterGet(@PathVariable String slug) { return service.masterGet(slug); }

    @PutMapping("/master/magazine/{slug}")
    public MagazineService.Card save(@PathVariable String slug, @RequestBody MagazineService.MagazineInput in) {
        return service.save(slug, in, CurrentUser.id());
    }

    @DeleteMapping("/master/magazine/{slug}")
    public ResponseEntity<Void> delete(@PathVariable String slug) {
        service.delete(slug);
        return ResponseEntity.noContent().build();
    }
}
