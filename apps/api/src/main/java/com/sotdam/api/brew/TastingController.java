package com.sotdam.api.brew;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.ferment.BatchController;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.upload.StorageService;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * v4 B4 시음·발효 음식 기록장(본인만 보는 비공개 기록). 술 종류는 성인 인증 사용자만(403 ADULT_REQUIRED).
 * 사진은 업로드 용도 TASTING(비공개 — 응답마다 새 서명 URL).
 */
@RestController
@RequestMapping("/api/v1/me/tastings")
public class TastingController {
    public static final List<String> KINDS = List.of("MAKGEOLLI", "YAKJU", "FRUIT_WINE", "WINE", "BEER", "CIDER", "MEAD", "KOMBUCHA", "KIMCHI",
            "JANG", "BREAD", "OTHER");
    public static final Set<String> ALCOHOLIC = Set.of("MAKGEOLLI", "YAKJU", "FRUIT_WINE", "WINE", "BEER", "CIDER", "MEAD");
    static final int PAGE_SIZE = 20;

    public record Scores(int sweet, int sour, int body, int fizz, int aroma) {}
    public record AvgScores(double sweet, double sour, double body, double fizz, double aroma) {}
    public record NoteView(long id, String name, String kind, String maker, Double abv, int rating, Scores scores, String notes, String photoUrl,
                           Long batchId, String tastedAt) {}
    public record NoteInput(String name, String kind, String maker, Double abv, Integer rating, Scores scores, String notes, Long batchId,
                            String tastedAt, String photoUploadId) {}
    public record KindStat(String kind, long count, double avgRating) {}
    public record Stats(long total, List<KindStat> byKind, List<NoteView> topRated, AvgScores avgScores) {}
    public record PageView<T>(List<T> items, int page, int size, long total) {}

    private final TastingNote.Repo repo;
    private final BatchController.Repo batches;
    private final StorageService storage;
    private final Viewers viewers;

    public TastingController(TastingNote.Repo repo, BatchController.Repo batches, StorageService storage, Viewers viewers) {
        this.repo = repo;
        this.batches = batches;
        this.storage = storage;
        this.viewers = viewers;
    }

    NoteView view(TastingNote n) {
        String photo = n.getPhotoUploadId() == null ? null : storage.urlForId(n.getPhotoUploadId()).orElse(null);
        return new NoteView(n.getId(), n.getName(), n.getKind(), n.getMaker(), n.getAbv(), n.getRating(),
                new Scores(n.getScoreSweet(), n.getScoreSour(), n.getScoreBody(), n.getScoreFizz(), n.getScoreAroma()),
                n.getNotes(), photo, n.getBatchId(), n.getTastedAt().toString());
    }

    @GetMapping
    @Transactional(readOnly = true)
    public PageView<NoteView> list(@RequestParam(required = false) String kind, @RequestParam(defaultValue = "0") int page) {
        long uid = CurrentUser.id();
        boolean adult = viewers.adult(uid);
        PageRequest pr = PageRequest.of(Math.max(0, page), PAGE_SIZE);
        Page<TastingNote> p;
        if (kind != null && !kind.isBlank()) {
            if (!KINDS.contains(kind)) throw ApiException.invalid("알 수 없는 종류예요: " + kind);
            if (ALCOHOLIC.contains(kind) && !adult) throw ApiException.adultRequired();
            p = repo.findByUserIdAndKindOrderByTastedAtDescIdDesc(uid, kind, pr);
        } else {
            p = adult ? repo.findByUserIdOrderByTastedAtDescIdDesc(uid, pr) : repo.findByUserIdAndKindNotInOrderByTastedAtDescIdDesc(uid, ALCOHOLIC, pr);
        }
        return new PageView<>(p.getContent().stream().map(this::view).toList(), pr.getPageNumber(), PAGE_SIZE, p.getTotalElements());
    }

    @GetMapping("/stats")
    @Transactional(readOnly = true)
    public Stats stats() {
        long uid = CurrentUser.id();
        boolean adult = viewers.adult(uid);
        List<TastingNote> all = repo.findByUserId(uid).stream().filter(n -> adult || !ALCOHOLIC.contains(n.getKind())).toList();
        List<KindStat> byKind = new ArrayList<>();
        for (String k : KINDS) {
            List<TastingNote> ofKind = all.stream().filter(n -> k.equals(n.getKind())).toList();
            if (ofKind.isEmpty()) continue;
            byKind.add(new KindStat(k, ofKind.size(), round1(ofKind.stream().mapToInt(TastingNote::getRating).average().orElse(0))));
        }
        byKind.sort(Comparator.comparingLong(KindStat::count).reversed());
        List<NoteView> top = all.stream()
                .sorted(Comparator.comparingInt(TastingNote::getRating).reversed().thenComparing(TastingNote::getTastedAt, Comparator.reverseOrder())
                        .thenComparing(TastingNote::getId, Comparator.reverseOrder()))
                .limit(5).map(this::view).toList();
        AvgScores avg = new AvgScores(avg(all, TastingNote::getScoreSweet), avg(all, TastingNote::getScoreSour), avg(all, TastingNote::getScoreBody),
                avg(all, TastingNote::getScoreFizz), avg(all, TastingNote::getScoreAroma));
        return new Stats(all.size(), byKind, top, avg);
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public NoteView get(@PathVariable long id) { return view(own(id)); }

    @PostMapping
    @Transactional
    public NoteView create(@RequestBody NoteInput in) {
        long uid = CurrentUser.id();
        TastingNote n = new TastingNote();
        n.setUserId(uid);
        apply(n, in, uid);
        return view(repo.save(n));
    }

    @PutMapping("/{id}")
    @Transactional
    public NoteView update(@PathVariable long id, @RequestBody NoteInput in) {
        TastingNote n = own(id);
        apply(n, in, n.getUserId());
        return view(n);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable long id) { repo.delete(own(id)); }

    private void apply(TastingNote n, NoteInput in, long uid) {
        if (in == null) throw ApiException.invalid("기록 내용을 보내 주세요");
        if (in.kind() == null || !KINDS.contains(in.kind())) throw ApiException.invalid("종류를 골라 주세요");
        if (ALCOHOLIC.contains(in.kind())) viewers.requireAdult(uid);
        if (in.name() == null || in.name().isBlank() || in.name().trim().length() > 80) throw ApiException.invalid("이름을 1~80자로 적어 주세요");
        if (in.maker() != null && in.maker().length() > 80) throw ApiException.invalid("만든 곳은 80자까지예요");
        if (in.abv() != null && (in.abv().isNaN() || in.abv() < 0 || in.abv() > 60)) throw ApiException.invalid("도수는 0~60% 사이로 적어 주세요");
        if (in.rating() == null || in.rating() < 1 || in.rating() > 5) throw ApiException.invalid("별점은 1~5예요");
        Scores s = in.scores() == null ? new Scores(0, 0, 0, 0, 0) : in.scores();
        for (int v : new int[]{s.sweet(), s.sour(), s.body(), s.fizz(), s.aroma()})
            if (v < 0 || v > 5) throw ApiException.invalid("맛 점수는 0~5예요");
        if (in.notes() != null && in.notes().length() > 2000) throw ApiException.invalid("메모는 2000자까지예요");
        if (in.batchId() != null) {
            var b = batches.findById(in.batchId()).orElse(null);
            if (b == null || !b.getUserId().equals(uid)) throw ApiException.invalid("내 발효 기록만 연결할 수 있어요");
        }
        LocalDate tasted;
        if (in.tastedAt() == null || in.tastedAt().isBlank()) tasted = Months.today();
        else {
            try {
                tasted = in.tastedAt().length() > 10 ? Instant.parse(in.tastedAt()).atZone(Months.KST).toLocalDate() : LocalDate.parse(in.tastedAt());
            } catch (Exception e) { throw ApiException.invalid("마신 날짜 형식이 올바르지 않아요(YYYY-MM-DD)"); }
        }
        if (tasted.isAfter(Months.today().plusDays(1))) throw ApiException.invalid("마신 날짜가 미래예요");
        if (in.photoUploadId() != null && !in.photoUploadId().isBlank())
            n.setPhotoUploadId(storage.requireOwned(in.photoUploadId(), uid, "TASTING").getId());
        n.setName(in.name().trim());
        n.setKind(in.kind());
        n.setMaker(blank(in.maker()));
        n.setAbv(in.abv());
        n.setRating(in.rating());
        n.setScoreSweet(s.sweet()); n.setScoreSour(s.sour()); n.setScoreBody(s.body()); n.setScoreFizz(s.fizz()); n.setScoreAroma(s.aroma());
        n.setNotes(blank(in.notes()));
        n.setBatchId(in.batchId());
        n.setTastedAt(tasted);
    }

    private TastingNote own(long id) {
        long uid = CurrentUser.id();
        TastingNote n = repo.findById(id).orElseThrow(() -> ApiException.notFound("시음 기록"));
        if (!n.getUserId().equals(uid)) throw ApiException.notFound("시음 기록");
        if (ALCOHOLIC.contains(n.getKind())) viewers.requireAdult(uid);
        return n;
    }

    private static double avg(List<TastingNote> l, java.util.function.ToIntFunction<TastingNote> f) {
        return round1(l.stream().mapToInt(f).average().orElse(0));
    }

    private static double round1(double v) { return Math.round(v * 10) / 10.0; }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s.trim(); }
}
