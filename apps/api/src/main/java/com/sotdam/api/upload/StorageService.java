package com.sotdam.api.upload;

import com.sotdam.api.common.ApiException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * 업로드 저장소(개발: 로컬 디스크). 운영에서는 같은 인터페이스로 S3·R2 + CDN 서명 URL로 바꾼다.
 * - 확장자·Content-Type을 믿지 않고 파일 머리 바이트로 형식을 판별한다.
 * - 저장 키는 무작위 UUID. 요리 사진·강의 영상은 서명된 URL(기본 60분)로만 열린다.
 */
@Service
public class StorageService {
    public interface Files_ extends JpaRepository<StoredFile, String> {
        Optional<StoredFile> findByStorageKey(String storageKey);
        long countByPurposeAndCreatedAtAfter(String purpose, Instant since);
    }

    public static final Set<String> PURPOSES = Set.of("RECIPE_COVER", "RECIPE_STEP", "COOK_PHOTO", "AVATAR", "PRODUCT", "EXPERIENCE",
            "CLASS_COVER", "CAMPAIGN", "LESSON_VIDEO",
            "BATCH_PHOTO", "ASSIGNMENT", // v3 B3
            "COOK_VIDEO", "COMMUNITY", "IMPORT_IMAGE", "GUIDE", // v3 B2
            "TASTING", // v4 S2 시음 기록 사진(비공개)
            "LIVE_COVER", "MAGAZINE", "TESTER_REVIEW", "PRODUCT_REVIEW", // v4 S1 라이브 표지·매거진(스튜디오·마스터, 공개) · 체험단·구매자 리뷰 사진(공개)
            "STEP_VIDEO", // AI 로 만든 조리 단계 영상(서버가 만든다 · 공개)
            "STEP_IMAGE"); // AI 로 만든 조리 단계 그림(서버가 만든다 · 공개)
    /** 서버만 만드는 파일: 올리기로는 받지 않는다 */
    private static final Set<String> SERVER_ONLY = Set.of("STEP_VIDEO", "STEP_IMAGE");
    // 서명 URL로만 열리는 개인 파일. COOK_VIDEO도 비공개 기록일 수 있어 서명(공개 후기·숏폼 응답마다 새 서명 URL을 내려줌).
    // COMMUNITY(Q&A 사진)·GUIDE(가이드 그림)는 공개 URL.
    private static final Set<String> PRIVATE = Set.of("COOK_PHOTO", "LESSON_VIDEO", "BATCH_PHOTO", "ASSIGNMENT", "COOK_VIDEO", "IMPORT_IMAGE",
            "TASTING"); // v4 S2
    private static final Set<String> STUDIO_ONLY = Set.of("RECIPE_COVER", "RECIPE_STEP", "PRODUCT", "EXPERIENCE", "CLASS_COVER", "CAMPAIGN", "LESSON_VIDEO", "GUIDE",
            "LIVE_COVER", "MAGAZINE"); // v4 S1
    private static final Set<String> VIDEO_PURPOSES = Set.of("LESSON_VIDEO", "COOK_VIDEO");
    private static final long IMAGE_MAX = 10L * 1024 * 1024;
    private static final long VIDEO_MAX = 500L * 1024 * 1024;
    private static final long COOK_VIDEO_MAX = 100L * 1024 * 1024;
    private static final Map<String, String> EXT = Map.of("image/jpeg", "jpg", "image/png", "png", "image/webp", "webp", "image/heic", "heic", "video/mp4", "mp4");

    private final Files_ files;
    private final Path root;
    private final String baseUrl;
    private final byte[] signKey;
    private final long signedMinutes;

    public StorageService(Files_ files, @Value("${sotdam.storage.dir}") String dir, @Value("${sotdam.files-base-url}") String baseUrl,
                          @Value("${sotdam.jwt.secret}") String secret, @Value("${sotdam.storage.signed-url-minutes}") long signedMinutes) throws IOException {
        this.files = files;
        this.root = Path.of(dir).toAbsolutePath().normalize();
        Files.createDirectories(root);
        this.baseUrl = baseUrl.replaceAll("/$", "");
        this.signKey = ("files:" + secret).getBytes(StandardCharsets.UTF_8);
        this.signedMinutes = signedMinutes;
    }

    public record Stored(String id, String url, String purpose, String contentType, long bytes) {}

    @Transactional
    public Stored store(long ownerId, boolean studio, String purpose, MultipartFile file) {
        if (purpose == null || !PURPOSES.contains(purpose)) throw ApiException.invalid("purpose가 올바르지 않아요");
        if (SERVER_ONLY.contains(purpose)) throw ApiException.invalid("purpose가 올바르지 않아요");
        if (STUDIO_ONLY.contains(purpose) && !studio) throw ApiException.forbidden("크리에이터·사업자만 올릴 수 있는 파일이에요");
        if (file == null || file.isEmpty()) throw ApiException.invalid("파일이 비어 있어요");
        boolean video = VIDEO_PURPOSES.contains(purpose);
        long max = "COOK_VIDEO".equals(purpose) ? COOK_VIDEO_MAX : video ? VIDEO_MAX : IMAGE_MAX;
        if (file.getSize() > max) throw ApiException.invalid(video ? "영상은 " + (max / 1024 / 1024) + "MB까지 올릴 수 있어요" : "사진은 10MB까지 올릴 수 있어요");
        String type;
        try (InputStream in = file.getInputStream()) { type = sniff(in.readNBytes(16)); }
        catch (IOException e) { throw ApiException.invalid("파일을 읽을 수 없어요"); }
        if (type == null || video != "video/mp4".equals(type))
            throw ApiException.invalid(video ? "영상은 mp4만 올릴 수 있어요" : "사진은 jpg·png·webp·heic만 올릴 수 있어요");
        String id = UUID.randomUUID().toString().replace("-", "");
        String key = UUID.randomUUID().toString().replace("-", "") + "." + EXT.get(type);
        try { file.transferTo(root.resolve(key)); }
        catch (IOException e) { throw new IllegalStateException("파일 저장 실패", e); }
        StoredFile f = new StoredFile();
        f.setId(id); f.setOwnerId(ownerId); f.setPurpose(purpose); f.setStorageKey(key); f.setContentType(type); f.setBytes(file.getSize());
        files.save(f);
        return new Stored(id, urlFor(f), purpose, type, f.getBytes());
    }

    /** 서버가 만든 파일(AI 단계 영상 등)을 저장한다. 올리기 경로가 아니라 검사 대신 형식만 확인한다 */
    @Transactional
    public Stored storeGenerated(long ownerId, String purpose, byte[] data) {
        if (purpose == null || !PURPOSES.contains(purpose)) throw new IllegalArgumentException("purpose");
        String type = sniff(java.util.Arrays.copyOf(data, Math.min(16, data.length)));
        if (type == null) throw new IllegalArgumentException("알 수 없는 파일 형식");
        String id = UUID.randomUUID().toString().replace("-", "");
        String key = UUID.randomUUID().toString().replace("-", "") + "." + EXT.get(type);
        try { Files.write(root.resolve(key), data); }
        catch (IOException e) { throw new IllegalStateException("파일 저장 실패", e); }
        StoredFile f = new StoredFile();
        f.setId(id); f.setOwnerId(ownerId); f.setPurpose(purpose); f.setStorageKey(key); f.setContentType(type); f.setBytes(data.length);
        files.save(f);
        return new Stored(id, urlFor(f), purpose, type, f.getBytes());
    }

    /** 내려받은 바이트의 형식(jpg · png · webp · heic · mp4, 모르면 null) */
    public static String sniffType(byte[] data) { return sniff(java.util.Arrays.copyOf(data, Math.min(16, data.length))); }

    /** 파일 머리 바이트로 형식 판별 */
    static String sniff(byte[] h) {
        if (h.length >= 3 && (h[0] & 0xff) == 0xFF && (h[1] & 0xff) == 0xD8 && (h[2] & 0xff) == 0xFF) return "image/jpeg";
        if (h.length >= 8 && (h[0] & 0xff) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') return "image/png";
        if (h.length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F' && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') return "image/webp";
        if (h.length >= 12 && h[4] == 'f' && h[5] == 't' && h[6] == 'y' && h[7] == 'p') {
            String brand = new String(h, 8, 4, StandardCharsets.US_ASCII);
            if (Set.of("heic", "heix", "hevc", "mif1", "msf1").contains(brand)) return "image/heic";
            if (Set.of("isom", "iso2", "mp41", "mp42", "avc1", "M4V ", "dash").contains(brand)) return "video/mp4";
        }
        return null;
    }

    public Optional<StoredFile> find(String id) { return id == null ? Optional.empty() : files.findById(id); }

    /** 내 파일이고 목적이 맞는지 확인(남의 업로드 id를 붙이는 것을 막는다) */
    public StoredFile requireOwned(String id, long ownerId, String... purposes) {
        StoredFile f = find(id).orElseThrow(() -> ApiException.notFound("업로드 파일"));
        if (f.getOwnerId() != ownerId) throw ApiException.forbidden("내가 올린 파일만 쓸 수 있어요");
        if (purposes.length > 0 && !Set.of(purposes).contains(f.getPurpose())) throw ApiException.invalid("이 용도로 올린 파일이 아니에요");
        return f;
    }

    public String urlFor(StoredFile f) {
        String url = baseUrl + "/files/" + f.getStorageKey();
        if (!PRIVATE.contains(f.getPurpose())) return url;
        long exp = Instant.now().plusSeconds(signedMinutes * 60).getEpochSecond();
        return url + "?exp=" + exp + "&sig=" + sign(f.getStorageKey(), exp);
    }

    public Instant signedExpiry() { return Instant.now().plusSeconds(signedMinutes * 60); }

    public Optional<String> urlForId(String id) { return find(id).map(this::urlFor); }

    /** 파일과 기록을 지운다(회원 탈퇴 등). 없으면 조용히 넘어간다 */
    public void delete(String id) {
        find(id).ifPresent(f -> {
            Path p = root.resolve(f.getStorageKey()).normalize();
            if (p.startsWith(root)) {
                try { Files.deleteIfExists(p); }
                catch (IOException e) { throw new IllegalStateException("file not removed: " + f.getId(), e); }
            }
            files.delete(f);
        });
    }

    /** 서버 안에서 파일 내용 읽기(AI 사진 분석 등). 호출하는 쪽이 소유자 확인을 먼저 한다 */
    public byte[] readBytes(StoredFile f) {
        Path p = root.resolve(f.getStorageKey()).normalize();
        if (!p.startsWith(root)) throw ApiException.notFound("업로드 파일");
        try { return Files.readAllBytes(p); }
        catch (IOException e) { throw ApiException.notFound("업로드 파일"); }
    }

    String sign(String key, long exp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signKey, "HmacSHA256"));
            byte[] d = mac.doFinal((key + ":" + exp).getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(d);
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    /** 공개 파일이거나 서명이 맞으면 경로를 돌려준다 */
    public record Served(Path path, String contentType) {}

    public Optional<Served> resolveForServe(String key, Long exp, String sig) {
        if (!key.matches("[0-9a-f]{32}\\.(jpg|png|webp|heic|mp4)")) return Optional.empty();
        Path p = root.resolve(key).normalize();
        if (!p.startsWith(root) || !Files.exists(p)) return Optional.empty();
        StoredFile f = files.findByStorageKey(key).orElse(null);
        if (f == null) return Optional.empty();
        if (PRIVATE.contains(f.getPurpose())) {
            if (exp == null || sig == null || exp < Instant.now().getEpochSecond()) return Optional.empty();
            if (!MessageDigest.isEqual(sign(key, exp).getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8))) return Optional.empty();
        }
        return Optional.of(new Served(p, f.getContentType()));
    }
}
