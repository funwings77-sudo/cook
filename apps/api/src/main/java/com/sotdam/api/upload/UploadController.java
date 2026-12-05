package com.sotdam.api.upload;

import com.sotdam.api.security.CurrentUser;
import java.util.concurrent.TimeUnit;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class UploadController {
    private final StorageService storage;

    public UploadController(StorageService storage) { this.storage = storage; }

    @PostMapping(path = "/api/v1/uploads", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public StorageService.Stored upload(@RequestParam("file") MultipartFile file, @RequestParam("purpose") String purpose) {
        boolean studio = CurrentUser.hasRole("CREATOR") || CurrentUser.hasRole("BUSINESS") || CurrentUser.hasRole("SUPER_MASTER");
        return storage.store(CurrentUser.id(), studio, purpose, file);
    }

    /** 업로드 파일 제공. 영상은 Range 요청(구간 재생)을 Spring이 처리한다. */
    @GetMapping("/files/{key}")
    public ResponseEntity<Resource> file(@PathVariable String key, @RequestParam(required = false) Long exp, @RequestParam(required = false) String sig) {
        return storage.resolveForServe(key, exp, sig)
                .map(s -> ResponseEntity.ok()
                        .contentType(MediaType.parseMediaType(s.contentType()))
                        .cacheControl(exp == null ? CacheControl.maxAge(30, TimeUnit.DAYS).cachePublic() : CacheControl.maxAge(5, TimeUnit.MINUTES).cachePrivate())
                        .header("X-Content-Type-Options", "nosniff")
                        .body((Resource) new FileSystemResource(s.path())))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
