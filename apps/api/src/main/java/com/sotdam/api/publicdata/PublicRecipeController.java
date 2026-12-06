package com.sotdam.api.publicdata;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import jakarta.persistence.EntityManager;
import java.time.Duration;
import java.util.*;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.core.type.TypeReference;

/**
 * v6: 레시피 출처(공개) · 공개 레시피 가져오기 현황(마스터) · 레시피 숨기기/다시 보이기(마스터).
 * /api/v1/master/** 는 SecurityConfig에서 ADMIN·SUPER_MASTER만.
 */
@RestController
@RequestMapping("/api/v1")
public class PublicRecipeController {
    public record RecipeCredit(String kind, String name, String license, String url, String attribution, long count) {}

    public record SourceStatus(String key, String kind, String name, String license, String url, int input, int kept, int droppedDuplicates,
                               Map<String, Integer> skipped, long inDb, long published, long hidden) {}

    public record LastRun(String startedAt, String finishedAt, int created, int updated, int unchanged, int removed, int failed,
                          long durationMs, List<Map<String, String>> failures) {}

    public record CandidateView(String name, int count, List<Long> sampleRecipeIds, boolean nowMatched) {}

    public record ImportStatus(List<SourceStatus> sources, List<PublicRecipeFile.Dropped> dropped, List<PublicRecipeFile.Skipped> skipped,
                               LastRun lastRun, List<CandidateView> candidates, long candidateTotal) {}

    public record HideResult(long id, String status) {}

    private final EntityManager em;
    private final PublicRecipeImporter importer;
    private final PublicImportEntities.Runs runs;
    private final PublicImportEntities.Candidates candidates;
    private final RecipeRepository recipes;
    private final IngredientService dict;

    public PublicRecipeController(EntityManager em, PublicRecipeImporter importer, PublicImportEntities.Runs runs,
                                  PublicImportEntities.Candidates candidates, RecipeRepository recipes, IngredientService dict) {
        this.em = em;
        this.importer = importer;
        this.runs = runs;
        this.candidates = candidates;
        this.recipes = recipes;
        this.dict = dict;
    }

    /** 공개: 레시피 출처(이름·라이선스·주소·표기 문구·공개 레시피 수) — '사진·레시피 출처' 화면 */
    @GetMapping("/credits/recipes")
    @Transactional(readOnly = true)
    public ResponseEntity<List<RecipeCredit>> credits() {
        List<RecipeCredit> out = new ArrayList<>();
        // 레시피마다 원문 주소·제공자 문구가 다른 출처(일본 향토요리·김치 등)도 한 줄로: 출처 이름으로 묶고, 주소·문구는 출처 대표값을 쓴다
        Map<String, PublicRecipeFile.SourceMeta> meta = new HashMap<>();
        var last = runs.findFirstByOrderByIdDesc().orElse(null); // 마지막 가져오기 때 저장한 머리말(큰 파일을 다시 읽지 않게)
        PublicRecipeFile header = last != null && last.getSummaryJson() != null ? Json.read(last.getSummaryJson(), PublicRecipeFile.class) : null;
        if (header != null && header.sources() != null) for (var m : header.sources()) meta.put(m.name(), m);
        for (Object[] row : em.createQuery("select r.sourceKind, r.sourceName, r.sourceLicense, min(r.sourceUrl), min(r.sourceAttribution), count(r) from Recipe r "
                + "where r.sourceKind is not null and r.status = 'PUBLISHED' "
                + "group by r.sourceKind, r.sourceName, r.sourceLicense", Object[].class).getResultList()) {
            var m = meta.get((String) row[1]);
            out.add(new RecipeCredit((String) row[0], (String) row[1], (String) row[2], m != null && m.url() != null ? m.url() : (String) row[3],
                    m != null && m.attribution() != null ? m.attribution() : (String) row[4], ((Number) row[5]).longValue()));
        }
        out.sort(Comparator.comparingLong(RecipeCredit::count).reversed().thenComparing(RecipeCredit::name));
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(10)).cachePublic()).body(out);
    }

    /** 마스터: 공개 레시피 가져오기 현황(출처별 수·중복 제외·건너뜀·마지막 실행·새 재료 후보 상위 100) */
    @GetMapping("/master/public-import")
    @Transactional(readOnly = true)
    public ImportStatus status() {
        var last = runs.findFirstByOrderByIdDesc().orElse(null);
        PublicRecipeFile header = last != null && last.getSummaryJson() != null ? Json.read(last.getSummaryJson(), PublicRecipeFile.class) : importer.readHeader();
        Map<String, long[]> db = new HashMap<>(); // 출처 이름 → [전체, 공개, 숨김]
        for (Object[] row : em.createQuery("select r.sourceName, r.status, count(r) from Recipe r where r.sourceKind is not null group by r.sourceName, r.status",
                Object[].class).getResultList()) {
            long[] c = db.computeIfAbsent((String) row[0], k -> new long[3]);
            long n = ((Number) row[2]).longValue();
            c[0] += n;
            if ("PUBLISHED".equals(row[1])) c[1] += n;
            if ("HIDDEN".equals(row[1])) c[2] += n;
        }
        List<SourceStatus> sources = new ArrayList<>();
        if (header != null && header.sources() != null) for (var m : header.sources()) {
            var s = header.summary() == null ? null : header.summary().get(m.key());
            long[] c = db.getOrDefault(m.name(), new long[3]);
            sources.add(new SourceStatus(m.key(), m.kind(), m.name(), m.license(), m.url(), s == null ? 0 : s.input(), s == null ? 0 : s.kept(),
                    s == null ? 0 : s.droppedDuplicates(), s == null || s.skipped() == null ? Map.of() : s.skipped(), c[0], c[1], c[2]));
        }
        LastRun lr = last == null ? null : new LastRun(String.valueOf(last.getStartedAt()), String.valueOf(last.getFinishedAt()), last.getCreatedCount(),
                last.getUpdatedCount(), last.getUnchangedCount(), last.getRemovedCount(), last.getFailedCount(), last.getDurationMs(),
                last.getFailuresJson() == null ? List.of() : Json.read(last.getFailuresJson(), new TypeReference<List<Map<String, String>>>() {}));
        List<CandidateView> cands = candidates.findTop100ByOrderByRecipeCountDescNameAsc().stream().map(c -> new CandidateView(c.getName(), c.getRecipeCount(),
                Arrays.stream(c.getSampleRecipeIds().split(",")).filter(x -> !x.isBlank()).map(Long::parseLong).toList(),
                dict.matchSlug(c.getName()) != null)).toList();
        return new ImportStatus(sources, header == null || header.dropped() == null ? List.of() : header.dropped(),
                header == null || header.skipped() == null ? List.of() : header.skipped(), lr, cands, candidates.count());
    }

    /** 마스터: 레시피 숨기기(공개 레시피·크리에이터 레시피 모두). 다시 가져와도 숨긴 채로 둔다. */
    @PostMapping("/master/recipes/{id}/hide")
    @Transactional
    public HideResult hide(@PathVariable long id) {
        Recipe r = recipes.findById(id).orElseThrow(() -> ApiException.notFound("레시피"));
        r.setStatus("HIDDEN");
        return new HideResult(id, r.getStatus());
    }

    /** 마스터: 숨긴 레시피 다시 보이기(숨긴 것만) */
    @PostMapping("/master/recipes/{id}/unhide")
    @Transactional
    public HideResult unhide(@PathVariable long id) {
        Recipe r = recipes.findById(id).orElseThrow(() -> ApiException.notFound("레시피"));
        if (!"HIDDEN".equals(r.getStatus())) throw ApiException.invalid("숨긴 레시피만 다시 보이게 할 수 있어요");
        r.setStatus("PUBLISHED");
        r.setRejectReason(null);
        return new HideResult(id, r.getStatus());
    }
}
