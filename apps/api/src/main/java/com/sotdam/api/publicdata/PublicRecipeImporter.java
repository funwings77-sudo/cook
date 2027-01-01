package com.sotdam.api.publicdata;

import com.sotdam.api.common.Json;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.publicdata.PublicImportEntities.Candidate;
import com.sotdam.api.publicdata.PublicImportEntities.Run;
import com.sotdam.api.publicdata.PublicRecipeFile.Item;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.recipe.SafetyChecker;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import jakarta.persistence.EntityManager;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.*;
import java.util.zip.GZIPInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * v6 공개 레시피 가져오기: 정규화 파일 → 시스템 계정 "솥담 공개 레시피"의 공개(무료) 레시피.
 * - 멱등: 출처 id(source_original_id)로 한 번만 넣고, 내용 해시가 바뀐 것만 고친다. 마스터가 숨긴 레시피는 숨긴 채로 둔다.
 * - 파일에서 빠진 레시피(중복 판단·변환 규칙이 바뀐 것)는 숨긴다(지우지 않는다 — 저장·후기가 남아 있을 수 있어서).
 * - 재료 사전 연결·알레르기·식단·재료비·재료 무게는 저장 훅(RecipeDerivation)이 크리에이터 레시피와 같은 규칙으로 계산한다.
 * - 안전 규칙(독성 원료·증류)에 걸리면 넣지 않는다.
 * - 200개씩 한 트랜잭션.
 */
@Service
public class PublicRecipeImporter {
    private static final Logger log = LoggerFactory.getLogger(PublicRecipeImporter.class);
    public static final String SYSTEM_HANDLE = "sotdam-public";
    public static final String SYSTEM_EMAIL = "public-recipes@system.sotdam";
    public static final String SYSTEM_NAME = "솥담 공개 레시피";
    static final int BATCH = 200;
    static final Set<String> CATEGORIES = Set.of("COOKING", "BAKING", "FERMENTATION");
    static final Set<String> LEVELS = Set.of("EASY", "MEDIUM", "CHALLENGE");
    static final Map<String, String> COURSE_KO = Map.ofEntries(Map.entry("RICE", "밥"), Map.entry("NOODLE", "면"), Map.entry("MAIN", "일품"),
            Map.entry("SIDE", "반찬"), Map.entry("SOUP", "국·찌개"), Map.entry("SALAD", "샐러드"), Map.entry("BREAD", "빵"),
            Map.entry("DESSERT", "후식"), Map.entry("DRINK", "음료"), Map.entry("SAUCE", "소스"), Map.entry("PRESERVE", "저장 음식"));

    public record Result(int created, int updated, int unchanged, int removed, int failed, long durationMs, List<Map<String, String>> failures) {}

    private final EntityManager em;
    private final TransactionTemplate tx;
    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final PasswordEncoder encoder;
    private final IngredientService dict;
    private final PublicImportEntities.Candidates candidates;
    private final PublicImportEntities.Runs runs;
    private final ResourceLoader resources;
    private final String filesBase;
    private final String defaultFile;
    private final String originalsFile;

    public PublicRecipeImporter(EntityManager em, TransactionTemplate tx, UserRepository users, CreatorProfileRepository profiles,
                                PasswordEncoder encoder, IngredientService dict, PublicImportEntities.Candidates candidates,
                                PublicImportEntities.Runs runs, ResourceLoader resources,
                                @Value("${sotdam.files-base-url}") String filesBase,
                                @Value("${sotdam.import.public-recipes-file:classpath:import/public-recipes.json}") String defaultFile,
                                @Value("${sotdam.import.original-recipes-file:}") String originalsFile) {
        this.em = em;
        this.tx = tx;
        this.users = users;
        this.profiles = profiles;
        this.encoder = encoder;
        this.dict = dict;
        this.candidates = candidates;
        this.runs = runs;
        this.resources = resources;
        this.filesBase = filesBase.replaceAll("/$", "");
        this.defaultFile = defaultFile;
        this.originalsFile = originalsFile;
    }

    public String defaultFile() { return defaultFile; }

    /** 설정된 파일(기본 classpath:import/public-recipes.json)을 읽어 가져온다 */
    public Result run() {
        return run(resources.getResource(defaultFile), originalsFile == null || originalsFile.isBlank() ? null : resources.getResource(originalsFile));
    }

    /** 파일 머리만 읽기(마스터 현황 — 아직 한 번도 가져오지 않았을 때) */
    public PublicRecipeFile readHeader() {
        Resource res = resources.getResource(defaultFile);
        if (!res.exists()) return null;
        try (InputStream in = res.getInputStream()) {
            return Json.read(new String(in.readAllBytes(), StandardCharsets.UTF_8), PublicRecipeFile.class).header();
        } catch (IOException e) {
            return null;
        }
    }

    public Result run(Resource res) { return run(res, null); }

    /** originals: 번역하지 않은 원문 레시피(한 줄에 하나씩인 .jsonl.gz, 첫 줄은 출처 머리말). 커서 한꺼번에 올리지 않고 묶음씩 읽어 넣는다 */
    public synchronized Result run(Resource res, Resource originals) {
        long t0 = System.nanoTime();
        Instant started = Instant.now();
        byte[] bytes;
        try (InputStream in = res.getInputStream()) {
            bytes = in.readAllBytes();
        } catch (IOException e) {
            throw new IllegalStateException("공개 레시피 파일을 읽지 못했어요: " + res, e);
        }
        PublicRecipeFile file = Json.read(new String(bytes, StandardCharsets.UTF_8), PublicRecipeFile.class);
        if (!dict.ready()) dict.reload(); // 사전 색인이 있어야 저장 훅이 재료 연결·무게를 계산한다
        long creatorId = systemCreator();
        Map<String, PublicRecipeFile.SourceMeta> metas = new HashMap<>();
        if (file.sources() != null) for (var m : file.sources()) metas.put(m.key(), m);

        // 이미 넣은 것: 출처 id → [id, hash]
        Map<String, Object[]> existing = new HashMap<>();
        for (Object[] row : em.createQuery("select r.sourceOriginalId, r.id, r.sourceHash, r.status from Recipe r where r.sourceOriginalId is not null",
                Object[].class).getResultList()) existing.put((String) row[0], row);

        List<Item> items = file.recipes() == null ? List.of() : file.recipes();
        List<Item> todo = new ArrayList<>();
        Set<String> inFile = new HashSet<>();
        int unchanged = 0;
        for (Item it : items) {
            if (it == null || it.originalId() == null || !inFile.add(it.originalId())) continue;
            Object[] ex = existing.get(it.originalId());
            if (ex != null && Objects.equals(ex[2], it.hash()) && it.hash() != null) unchanged++;
            else todo.add(it);
        }
        int[] counts = new int[3]; // created, updated, failed
        List<Map<String, String>> failures = new ArrayList<>();
        for (int from = 0; from < todo.size(); from += BATCH)
            save(todo.subList(from, Math.min(from + BATCH, todo.size())), existing, metas, creatorId, counts, failures);
        PublicRecipeFile header = file.header();
        if (originals != null && originals.exists()) {
            try (BufferedReader in = new BufferedReader(new InputStreamReader(new GZIPInputStream(originals.getInputStream(), 1 << 16), StandardCharsets.UTF_8))) {
                PublicRecipeFile head = Json.read(in.readLine(), PublicRecipeFile.class);
                for (var m : head.sources()) metas.put(m.key(), m);
                header = merge(header, head);
                List<Item> batch = new ArrayList<>(BATCH);
                for (String line; (line = in.readLine()) != null; ) {
                    if (line.isBlank()) continue;
                    Item it = Json.read(line, Item.class);
                    if (it.originalId() == null || !inFile.add(it.originalId())) continue;
                    Object[] ex = existing.get(it.originalId());
                    if (ex != null && it.hash() != null && Objects.equals(ex[2], it.hash())) { unchanged++; continue; }
                    batch.add(it);
                    if (batch.size() == BATCH) {
                        save(batch, existing, metas, creatorId, counts, failures);
                        batch.clear();
                    }
                }
                if (!batch.isEmpty()) save(batch, existing, metas, creatorId, counts, failures);
            } catch (IOException e) { // 읽다 멈추면 나머지를 '파일에서 빠진 것'으로 숨기지 않게 여기서 그만둔다
                throw new IllegalStateException("원문 레시피 파일을 읽지 못했어요: " + originals, e);
            }
        }
        // 파일에서 빠진 것은 숨긴다
        List<String> gone = existing.keySet().stream().filter(k -> !inFile.contains(k)).filter(k -> "PUBLISHED".equals(existing.get(k)[3])).sorted().toList();
        int removed = 0;
        if (!gone.isEmpty()) {
            Integer n = tx.execute(s -> em.createQuery("update Recipe r set r.status = 'HIDDEN', r.rejectReason = :why where r.sourceOriginalId in :ids")
                    .setParameter("why", "공개 레시피 파일에서 빠짐(중복·변환 규칙 변경)").setParameter("ids", gone).executeUpdate());
            removed = n == null ? 0 : n;
            com.sotdam.api.recipe.RecipeIndex.invalidate(); // 일괄 수정은 엔티티 리스너를 거치지 않는다
        }
        if (counts[0] + counts[1] + removed > 0 || candidates.count() == 0) rebuildCandidates(items);

        long ms = (System.nanoTime() - t0) / 1_000_000;
        Result result = new Result(counts[0], counts[1], unchanged, removed, counts[2], ms, List.copyOf(failures));
        Run run = new Run();
        run.setStartedAt(started);
        run.setFinishedAt(Instant.now());
        run.setFileHash(sha256(bytes));
        run.setCreatedCount(result.created());
        run.setUpdatedCount(result.updated());
        run.setUnchangedCount(result.unchanged());
        run.setRemovedCount(result.removed());
        run.setFailedCount(result.failed());
        run.setDurationMs(ms);
        run.setSummaryJson(Json.write(header));
        run.setFailuresJson(Json.write(failures));
        tx.executeWithoutResult(s -> runs.save(run));
        log.info("공개 레시피 가져오기: 새로 {} · 고침 {} · 그대로 {} · 숨김 {} · 실패 {} ({}ms)", result.created(), result.updated(),
                result.unchanged(), result.removed(), result.failed(), ms);
        if (!failures.isEmpty()) log.info("가져오지 못한 레시피(처음 20개): {}", failures.subList(0, Math.min(20, failures.size())));
        return result;
    }

    /** 한 묶음을 한 트랜잭션으로 저장 */
    private void save(List<Item> batch, Map<String, Object[]> existing, Map<String, PublicRecipeFile.SourceMeta> metas, long creatorId,
                      int[] counts, List<Map<String, String>> failures) {
        tx.executeWithoutResult(s -> {
            for (Item it : batch) {
                try {
                    Object[] ex = existing.get(it.originalId());
                    String why = upsert(it, ex == null ? null : (Long) ex[1], creatorId, metas.get(it.sourceKey()));
                    if (why != null) {
                        counts[2]++;
                        failures.add(Map.of("id", it.originalId(), "reason", why));
                    } else counts[ex == null ? 0 : 1]++;
                } catch (RuntimeException e) {
                    counts[2]++;
                    failures.add(Map.of("id", it.originalId(), "reason", "ERROR: " + String.valueOf(e.getMessage()).lines().findFirst().orElse("")));
                    log.warn("공개 레시피 가져오기 실패 {}: {}", it.originalId(), e.toString());
                }
            }
            em.flush();
            em.clear();
        });
    }

    /** 두 파일의 출처·집계를 한 머리말로(출처 화면·마스터 현황이 함께 쓴다) */
    private static PublicRecipeFile merge(PublicRecipeFile a, PublicRecipeFile b) {
        List<PublicRecipeFile.SourceMeta> sources = new ArrayList<>(a.sources() == null ? List.of() : a.sources());
        sources.addAll(b.sources());
        Map<String, PublicRecipeFile.SourceSummary> summary = new LinkedHashMap<>(a.summary() == null ? Map.of() : a.summary());
        if (b.summary() != null) summary.putAll(b.summary());
        return new PublicRecipeFile(a.format(), sources, summary, a.dropped(), a.skipped(), null);
    }

    /** 레시피 하나 넣기/고치기. 넣지 않을 이유가 있으면 그 이유 */
    private String upsert(Item it, Long existingId, long creatorId, PublicRecipeFile.SourceMeta meta) {
        if (it.title() == null || it.title().isBlank()) return "NO_TITLE";
        if (it.ingredients() == null || it.ingredients().isEmpty()) return "NO_INGREDIENTS";
        if (it.steps() == null || it.steps().isEmpty()) return "NO_STEPS";
        Recipe r = existingId == null ? null : em.find(Recipe.class, existingId);
        boolean fresh = r == null;
        if (fresh) {
            r = new Recipe();
            String base = it.originalId().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9-]+", "-");
            // 한글 같은 글자가 빠져 같은 주소가 되지 않게(기존 주소는 그대로): 그런 글자가 있으면 짧은 해시를 붙인다
            if (!it.originalId().matches("[!-~]+")) base = base.replaceAll("-+$", "") + "-" + sha256(it.originalId().getBytes(StandardCharsets.UTF_8)).substring(0, 8);
            r.setSlug("pub-" + base);
            r.setCreatorId(creatorId);
            r.setStatus("PUBLISHED");
            r.setPublishedAt(Instant.now());
            r.setCreatedAt(Instant.now());
        }
        PublicRecipeFile.Source src = it.source();
        r.setTitle(cut(it.title().trim(), 160));
        r.setCountry(it.country() != null && it.country().matches("[A-Z]{2}") ? it.country() : "ZZ");
        // 나라 안 지역: 원본에 없어서 이름에 지역이 분명할 때만 붙인다(사람이 정한 지역은 그대로 둔다)
        if (it.region() != null && !it.region().isBlank()) r.setRegion(cut(it.region().trim(), 60));
        else if (r.getRegion() == null || r.getRegion().isBlank()) r.setRegion(RegionGuess.guess(r.getCountry(), r.getTitle()));
        r.setThemes(com.sotdam.api.recipe.RecipeThemes.encode(it.themes() == null ? List.of()
                : it.themes().stream().filter(com.sotdam.api.recipe.RecipeThemes.CODES::contains).toList()));
        r.setCategory(CATEGORIES.contains(it.category()) ? it.category() : "COOKING");
        r.setDifficulty(LEVELS.contains(it.level()) ? it.level() : "MEDIUM");
        r.setTotalMinutes(it.minutes() == null || it.minutes() <= 0 ? 30 : it.minutes());
        r.setMinutesEstimated(Boolean.TRUE.equals(it.minutesEstimated()));
        r.setServings(it.servings() == null || it.servings() <= 0 ? 1 : it.servings());
        r.setCourse(it.course() != null && com.sotdam.api.discovery.RecipeDerivation.COURSES.contains(it.course()) ? it.course() : null);
        r.setCookingMethod(it.cookingMethod() != null && RecipeService.COOKING_METHODS.contains(it.cookingMethod()) ? it.cookingMethod() : null);
        r.setOfficialKcal(it.officialKcal() != null && it.officialKcal() > 0 ? it.officialKcal() : null);
        // 출처가 밝힌 1인분 영양 → 레시피 전체(× 인원). 출처 이름이 붙어 있어 저장 훅이 자동 계산값으로 덮지 않는다
        PublicRecipeFile.OfficialNutrition on = it.officialNutrition();
        int people = it.servings() == null || it.servings() <= 0 ? 1 : it.servings();
        if (on != null && on.kcal() != null && on.kcal() > 0) {
            r.setNutrition(new RecipeDtos.Nutrition(on.kcal() * people, round1(nz(on.carbs()) * people), round1(nz(on.protein()) * people),
                    round1(nz(on.fat()) * people), on.sodiumMg() == null ? 0 : on.sodiumMg() * people, officialSource(meta)));
        } else if (r.getNutrition() != null && r.getNutrition().source() != null && r.getNutrition().source().startsWith(OFFICIAL_PREFIX)) {
            r.setNutrition(null); // 예전에 넣은 공식값이 원본에서 빠졌으면 지운다(저장 훅이 다시 추정)
        }
        r.setCoverUrl(it.cover() == null || it.cover().isBlank() ? null : filesBase + it.cover());
        r.setCoverCredit(coverCredit(it));
        r.setAccessType("FREE");
        r.setPriceKrw(null);
        r.setVerified(false); // 전문가 검수 표시는 하지 않는다(출처 표시로 대신)
        r.setAdultOnly(Boolean.TRUE.equals(it.adultOnly()));
        r.setSummary(it.summary() != null && !it.summary().isBlank() ? it.summary().trim() : defaultSummary(it, meta));
        List<RecipeDtos.Ingredient> ings = new ArrayList<>();
        for (PublicRecipeFile.Ing i : it.ingredients()) {
            if (i == null || i.name() == null || i.name().isBlank()) continue;
            String household = i.amount() == null || i.amount().isBlank() ? null : cut(i.amount().trim(), 80);
            ings.add(new RecipeDtos.Ingredient(cut(i.name().trim(), 80), household, i.grams() != null && i.grams() > 0 ? i.grams() : null,
                    i.note() == null || i.note().isBlank() ? null : cut(i.note().trim(), 120), null, null, role(i)));
        }
        r.setIngredients(ings);
        List<RecipeDtos.Step> steps = new ArrayList<>();
        int order = 1;
        for (PublicRecipeFile.StepIn s : it.steps()) {
            if (s == null || s.text() == null || s.text().isBlank()) continue;
            Integer timer = s.timerSeconds() != null && s.timerSeconds() > 0 && s.timerSeconds() <= 48 * 3600 ? s.timerSeconds() : null;
            String img = s.image() != null && s.image().startsWith("/seed/public/") && !s.image().contains("..") ? filesBase + s.image() : null;
            steps.add(new RecipeDtos.Step(order++, s.text().trim(), List.of(), timer, null, safety(s.text(), it), null, img));
        }
        r.setSteps(steps);
        r.setTips(it.tips() == null ? new ArrayList<>() : new ArrayList<>(it.tips().stream().filter(t -> t != null && !t.isBlank()).toList()));
        String kind = src != null && src.kind() != null ? src.kind() : meta != null ? meta.kind() : "PUBLIC_DATA";
        r.setSourceKind(kind);
        r.setSourceName(cut(src != null && src.name() != null ? src.name() : meta != null ? meta.name() : "공개 레시피", 120));
        r.setSourceUrl(cut(src != null && src.url() != null ? src.url() : meta != null ? meta.url() : null, 300));
        r.setSourceLicense(cut(src != null && src.license() != null ? src.license() : meta != null ? meta.license() : null, 200));
        r.setSourceAttribution(cut(src != null && src.attribution() != null ? src.attribution() : meta != null ? meta.attribution() : null, 4000));
        r.setSourceOriginalId(it.originalId());
        r.setSourceHash(it.hash());
        String lang = src != null && src.originalLanguage() != null ? src.originalLanguage() : "ko";
        r.setOriginalLanguage(lang);
        r.setTextLanguage(it.textLanguage() == null || "ko".equals(it.textLanguage()) ? null : it.textLanguage());
        r.setOriginal("ko".equals(lang) ? null : it.original());
        r.setSources(new ArrayList<>(List.of(r.getSourceAttribution() == null ? r.getSourceName() : r.getSourceAttribution())));
        if (!SafetyChecker.problems(r).isEmpty()) {
            if (!fresh) { r.setStatus("HIDDEN"); r.setRejectReason("안전 규칙"); }
            else em.detach(r);
            return "SAFETY";
        }
        if (fresh) em.persist(r);
        return null;
    }

    private static String role(PublicRecipeFile.Ing i) {
        if (i.role() != null && Set.of("MAIN", "SUB", "SEASONING", "GARNISH", "OPTIONAL").contains(i.role())) return i.role();
        if (i.group() != null && Set.of("장식", "고명", "가니쉬", "토핑", "데코").contains(i.group().replace(" ", ""))) return "GARNISH";
        return null; // 저장 훅(CookRules)이 추정
    }

    private static List<String> safety(String text, Item it) {
        String t = text.toLowerCase(Locale.ROOT);
        List<String> out = new ArrayList<>();
        if (t.contains("튀기") || t.contains("튀겨") || t.contains("기름에 넣") || t.contains("뜨거운 기름")) out.add("HOT");
        if (Boolean.TRUE.equals(it.adultOnly()) && (t.contains("술") || t.contains("와인") || t.contains("럼") || t.contains("맥주"))) out.add("ALCOHOL");
        return out;
    }

    private static String defaultSummary(Item it, PublicRecipeFile.SourceMeta meta) {
        if (it.textLanguage() != null) return Locale.of(it.textLanguage()).getDisplayLanguage(Locale.KOREAN) + "로 적힌 원문 레시피예요. 아직 번역하지 않았어요.";
        String course = COURSE_KO.getOrDefault(it.course(), "요리");
        String main = it.ingredients().stream().limit(2).map(PublicRecipeFile.Ing::name).filter(Objects::nonNull).reduce((a, b) -> a + "·" + b).orElse("");
        String base = main.isEmpty() ? course + " 레시피예요." : main + ro(main) + " 만드는 " + course + " 레시피예요.";
        return it.officialKcal() != null ? base + " 1인분 " + it.officialKcal() + "kcal(공식)." : base;
    }

    /** 받침에 따라 '으로'/'로'(ㄹ 받침은 '로') */
    static String ro(String w) {
        char c = w.charAt(w.length() - 1);
        if (c < 0xAC00 || c > 0xD7A3) return "(으)로";
        int jong = (c - 0xAC00) % 28;
        return jong == 0 || jong == 8 ? "로" : "으로";
    }

    static final String OFFICIAL_PREFIX = "출처 공식값: ";

    private static String officialSource(PublicRecipeFile.SourceMeta meta) {
        return cut(OFFICIAL_PREFIX + (meta != null && meta.name() != null ? meta.name() : "공개 레시피 원본"), 200);
    }

    private static double nz(Double d) { return d == null || d < 0 ? 0 : d; }

    private static double round1(double d) { return Math.round(d * 10) / 10.0; }

    private static String cut(String s, int n) { return s == null ? null : s.length() <= n ? s : s.substring(0, n); }

    /** 시스템 크리에이터 "솥담 공개 레시피"(기관을 사칭하지 않는다). 로그인할 수 없는 계정. */
    long systemCreator() {
        Long id = tx.execute(s -> {
            var p = profiles.findByHandle(SYSTEM_HANDLE);
            if (p.isPresent()) return p.get().getUserId();
            User u = users.findByEmailIgnoreCase(SYSTEM_EMAIL).orElseGet(() -> {
                User n = new User();
                n.setEmail(SYSTEM_EMAIL);
                n.setPasswordHash(encoder.encode(UUID.randomUUID().toString()));
                n.setDisplayName(SYSTEM_NAME);
                n.setRoles("CREATOR");
                return users.save(n);
            });
            CreatorProfile cp = new CreatorProfile();
            cp.setUserId(u.getId());
            cp.setHandle(SYSTEM_HANDLE);
            cp.setKind("SYSTEM");
            cp.setVerified(true);
            cp.setBio("공공데이터(식품의약품안전처 조리식품의 레시피 DB)와 퍼블릭 도메인 레시피를 솥담이 정리·번역해 올려요. 레시피마다 출처를 표시해요.");
            profiles.save(cp);
            return u.getId();
        });
        return Objects.requireNonNull(id);
    }

    /** 새 재료 후보: 파일 전체의 재료 이름 중 사전(이름·다른 이름)으로 못 맞춘 것. 자동으로 사전에 넣지 않는다. */
    void rebuildCandidates(List<Item> items) {
        Map<String, Long> idByOriginal = new HashMap<>();
        for (Object[] row : em.createQuery("select r.sourceOriginalId, r.id from Recipe r where r.sourceOriginalId is not null", Object[].class).getResultList())
            idByOriginal.put((String) row[0], (Long) row[1]);
        Map<String, Boolean> matched = new HashMap<>();
        Map<String, LinkedHashSet<Long>> byName = new TreeMap<>();
        for (Item it : items) {
            Long rid = idByOriginal.get(it.originalId());
            if (rid == null || it.ingredients() == null) continue;
            for (PublicRecipeFile.Ing i : it.ingredients()) {
                if (i == null || i.name() == null || i.name().isBlank()) continue;
                String name = cut(i.name().trim(), 80);
                if (matched.computeIfAbsent(name, n -> dict.matchSlug(n) != null)) continue;
                byName.computeIfAbsent(name, n -> new LinkedHashSet<>()).add(rid);
            }
        }
        tx.executeWithoutResult(s -> {
            em.createQuery("delete from IngredientCandidate").executeUpdate();
            for (var e : byName.entrySet()) {
                Candidate c = new Candidate();
                c.setName(e.getKey());
                c.setRecipeCount(e.getValue().size());
                c.setSampleRecipeIds(String.join(",", e.getValue().stream().limit(5).map(String::valueOf).toList()));
                em.persist(c);
            }
        });
    }

    static String sha256(byte[] b) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b)).substring(0, 32);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** 참고 사진을 둘 수 있는 서버 사진 폴더 → 원본 주소(이 주소로 시작해야 함) · 표시할 사이트 이름(null 이면 파일에 적힌 이름) */
    private record CoverSite(String folder, List<String> sourcePrefixes, String site) {}
    private static final List<CoverSite> COVER_SITES = List.of(
            new CoverSite("/seed/public/commons/", List.of("https://commons.wikimedia.org/"), "Wikimedia Commons"),
            // 사진 없던 레시피를 채운 위키미디어 공용 사진(fetch_fill_covers.py — 같은 요리 · 비슷한 요리 · 요리 종류)
            new CoverSite("/seed/public/fill/", List.of("https://commons.wikimedia.org/"), "Wikimedia Commons"),
            new CoverSite("/seed/public/maff-trad/", List.of("https://www.maff.go.jp/j/keikaku/syokubunka/traditional-foods/"), "農林水産省「にっぽん伝統食図鑑」"),
            new CoverSite("/seed/public/yamanashi/", List.of("https://www.pref.yamanashi.jp/"), "山梨県「特選やまなしの食」"),
            // 나라별 출처 문서(docs/recipe-sources)에서 라이선스를 확인한 실제 사진(Wikibooks 원문 사진 · 위키미디어 · HowToCook 등)
            new CoverSite("/seed/public/photos/", List.of("https://commons.wikimedia.org/", "https://www.pref.yamanashi.jp/",
                    "https://github.com/Anduin2017/HowToCook/"), null));

    /** 참고 사진 출처: 사진이 서버 안 공용 사진 폴더에 있고 원본 주소가 그 폴더의 출처일 때만(다른 주소는 버린다). AI 생성 이미지는 'AI 생성'으로만 */
    static RecipeDtos.CoverCredit coverCredit(PublicRecipeFile.Item it) {
        var c = it.coverCredit();
        if (c == null || it.cover() == null) return null;
        // AI 생성 이미지: 우리 서버에 둔 사본이고 'AI 생성'으로만 표시한다(링크·라이선스 없음)
        if (it.cover().startsWith("/seed/public/ai/") && "AI".equals(c.match()))
            return new RecipeDtos.CoverCredit(cut(c.author() == null || c.author().isBlank() ? "AI" : c.author().trim(), 80), "AI", null, null,
                    cut(c.site() == null || c.site().isBlank() ? "AI" : c.site().trim(), 40), "AI", null);
        CoverSite cs = COVER_SITES.stream().filter(s -> it.cover().startsWith(s.folder())).findFirst().orElse(null);
        if (cs == null) return null;
        if (c.license() == null || c.license().isBlank() || c.sourceUrl() == null || cs.sourcePrefixes().stream().noneMatch(c.sourceUrl()::startsWith)) return null;
        String lu = c.licenseUrl();
        String licUrl = lu != null && (lu.startsWith("https://creativecommons.org/") || lu.startsWith("http://creativecommons.org/")
                || lu.startsWith("https://commons.wikimedia.org/") || lu.startsWith("https://en.wikipedia.org/")
                || lu.startsWith("https://www.digital.go.jp/") || lu.startsWith("https://www.maff.go.jp/")) ? lu.replaceFirst("^http:", "https:") : null;
        String match = "SIMILAR".equals(c.match()) ? "SIMILAR" : "SAME";
        String site = cs.site() != null ? cs.site() : c.sourceUrl().startsWith("https://commons.wikimedia.org/") ? "Wikimedia Commons"
                : cut(c.site() == null || c.site().isBlank() ? "출처" : c.site().trim(), 40);
        return new RecipeDtos.CoverCredit(cut(c.author() == null || c.author().isBlank() ? "작자 미상" : c.author().trim(), 200), cut(c.license().trim(), 60),
                licUrl, cut(c.sourceUrl(), 300), site, match,
                "SIMILAR".equals(match) && c.dish() != null && !c.dish().isBlank() ? cut(c.dish().trim(), 80) : null);
    }
}
