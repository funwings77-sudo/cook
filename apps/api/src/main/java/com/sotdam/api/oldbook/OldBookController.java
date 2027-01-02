package com.sotdam.api.oldbook;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 요리책 시간 여행(로그인 없이 · 읽기만) */
@RestController
@RequestMapping("/api/v1")
public class OldBookController {
    private final OldBookService service;
    public OldBookController(OldBookService service) { this.service = service; }

    @GetMapping("/old-books")
    public OldBookService.Shelf shelf() { return service.shelf(); }

    @GetMapping("/old-books/{code}")
    public OldBookService.Opened book(@PathVariable String code, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "24") int size) { return service.book(code, page, size); }

    @GetMapping("/recipes/{id}/old-measures")
    public ResponseEntity<OldBookService.Measures> measures(@PathVariable long id) {
        var m = service.measures(id);
        return m == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(m);
    }
}
