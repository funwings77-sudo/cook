package com.sotdam.api.ai;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.ferment.BatchController;
import com.sotdam.api.ferment.FermentBatch;
import com.sotdam.api.kitchen.IngredientBridge;
import com.sotdam.api.kitchen.RecipeFacts;
import com.sotdam.api.kitchen.RecipeImporter;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.upload.StoredFile;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

/**
 * AI 도우미. 키가 있으면 Claude, 없으면 규칙 엔진 — 응답 형태는 같고 engine 필드로 구분한다.
 * 사용 횟수는 성공한 요청만 센다(한도 확인은 먼저).
 */
@Service
public class AiService {
    public record Count(int used, int limit) {}
    public record Usage(String plan, Count pantryRecipe, Count fermentHelp, @com.fasterxml.jackson.annotation.JsonProperty("import") Count importImage,
                        Count importVideo, boolean aiReady, boolean speechReady) {}

    public record IdeaView(String title, String summary, Integer servings, Integer minutes, String category, String country, String course,
                           List<RecipeImporter.DraftIngredient> ingredients, List<RecipeImporter.DraftStep> steps, List<String> missing) {}
    public record PantryResult(List<RecipeDtos.RecipeCard> matches, IdeaView idea, String engine, int remaining) {}
    public record FermentResult(String severity, String answer, List<String> checks, String engine, int remaining, String disclaimer) {}
    public record SubOption(String name, String slug, String ratio, String note) {}
    public record SubstituteResult(String ingredient, List<SubOption> options, String engine) {}

    private final ClaudeClient claude;
    private com.sotdam.api.extract.MediaTools media;
    private com.sotdam.api.extract.Transcriber transcriber;

    /** AI 없이도 영상 받아쓰기를 쓸 수 있는지(ffmpeg + 받아쓰기 키) 화면에 알리기 위해 */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setSpeech(com.sotdam.api.extract.MediaTools media, com.sotdam.api.extract.Transcriber transcriber) {
        this.media = media;
        this.transcriber = transcriber;
    }

    private boolean speechReady() { return media != null && transcriber != null && media.available() && transcriber.enabled(); }
    private final AiUsageService usage;
    private final EntitlementService entitlements;
    private final UserRepository users;
    private final RecipeService recipeService;
    private final RecipeRepository recipes;
    private final RecipeFacts facts;
    private final StorageService storage;
    private final BatchController.Repo batches;
    private final IngredientBridge dictionary;

    public AiService(ClaudeClient claude, AiUsageService usage, EntitlementService entitlements, UserRepository users, RecipeService recipeService,
                     RecipeRepository recipes, RecipeFacts facts, StorageService storage, BatchController.Repo batches, IngredientBridge dictionary) {
        this.claude = claude;
        this.usage = usage;
        this.entitlements = entitlements;
        this.users = users;
        this.recipeService = recipeService;
        this.recipes = recipes;
        this.facts = facts;
        this.storage = storage;
        this.batches = batches;
        this.dictionary = dictionary;
    }

    private User user(long uid) { return users.findById(uid).orElseThrow(ApiException::unauthorized); }

    public Usage usage(long uid) {
        var p = usage.usage(uid, AiUsageService.PANTRY);
        var f = usage.usage(uid, AiUsageService.FERMENT);
        var i = usage.usage(uid, AiUsageService.IMPORT_IMAGE);
        var v = usage.usage(uid, AiUsageService.IMPORT_VIDEO);
        return new Usage(entitlements.planOf(uid), new Count(p.used(), p.limit()), new Count(f.used(), f.limit()), new Count(i.used(), i.limit()),
                new Count(v.used(), v.limit()), claude.enabled(), speechReady());
    }

    // ───────── 가진 재료로 레시피 ─────────
    private static final Map<String, Object> IDEA_SCHEMA = ClaudeClient.obj(new LinkedHashMap<>(Map.of(
            "title", ClaudeClient.str(),
            "summary", ClaudeClient.str(),
            "minutes", ClaudeClient.integer(),
            "ingredients", ClaudeClient.arr(ClaudeClient.obj(new LinkedHashMap<>(Map.of("name", ClaudeClient.str(), "household", ClaudeClient.str())))),
            "steps", ClaudeClient.arr(ClaudeClient.str()),
            "missing", ClaudeClient.arr(ClaudeClient.str()))));

    @Transactional
    public PantryResult pantryRecipe(long uid, List<String> ingredients, Integer maxMinutes, Integer servings, List<String> diets) {
        User u = user(uid);
        List<String> have = (ingredients == null || ingredients.isEmpty() ? u.getPantry() : ingredients).stream()
                .map(String::trim).filter(s -> !s.isEmpty()).distinct().limit(30).toList();
        if (have.isEmpty()) throw ApiException.invalid("먼저 가진 재료를 담아 주세요");
        if (servings != null && (servings < 1 || servings > 20)) throw ApiException.invalid("인분은 1~20이에요");
        usage.check(uid, AiUsageService.PANTRY);
        List<RecipeDtos.RecipeCard> matches = recipeService.search(new RecipeService.Query(null, null, null, null, maxMinutes, have, null, 0, 12), uid).items();
        if (diets != null && !diets.isEmpty())
            matches = matches.stream().filter(c -> recipes.findById(c.id()).map(r -> facts.of(r).diets().containsAll(diets)).orElse(false)).toList();
        matches = matches.stream().limit(6).toList();
        boolean goodMatch = matches.stream().anyMatch(c -> c.haveCount() != null && c.haveCount() * 2 >= c.totalIngredients());
        IdeaView idea = null;
        String engine = "RULES";
        String lang = AiLang.current();
        if (!goodMatch) {
            if (claude.enabled()) {
                Optional<JsonNode> ai = claude.text(
                        "너는 한국 가정 요리 도우미야. 사용자가 가진 재료로 30분 안팎에 만들 수 있는 집밥 한 가지를 제안해. 모든 문장은 쉬운 한국어 존댓말 한 문장씩. "
                                + "missing에는 사용자가 갖고 있지 않은 꼭 필요한 재료만 적어. 술 증류·위험한 조리법은 제안하지 마."
                                + AiLang.instruction(lang),
                        "가진 재료: " + String.join(", ", have) + "\n인분: " + (servings == null ? 2 : servings)
                                + (maxMinutes == null ? "" : "\n최대 조리 시간(분): " + maxMinutes)
                                + (diets == null || diets.isEmpty() ? "" : "\n식단 조건: " + String.join(", ", diets)),
                        IDEA_SCHEMA, 4000);
                if (ai.isPresent()) {
                    idea = ideaFromAi(ai.get(), servings, lang);
                    engine = "AI";
                }
            }
            if (idea == null) {
                var r = RulesEngine.pantryIdea(have, servings, maxMinutes);
                var d = r.draft();
                idea = new IdeaView(d.title(), d.summary(), d.servings(), d.minutes(), d.category(), d.country(), d.course(), d.ingredients(), d.steps(), r.missing());
            }
        }
        int remaining = usage.consume(uid, AiUsageService.PANTRY);
        return new PantryResult(matches, idea, engine, remaining);
    }

    private static IdeaView ideaFromAi(JsonNode n, Integer servings, String lang) {
        List<RecipeImporter.DraftIngredient> ings = new ArrayList<>();
        for (JsonNode i : n.path("ingredients")) {
            String name = i.path("name").asText("").trim();
            if (!name.isEmpty() && ings.size() < 30) ings.add(new RecipeImporter.DraftIngredient(cut(name, 80), cut(i.path("household").asText("적당량"), 60), null, null));
        }
        List<RecipeImporter.DraftStep> steps = new ArrayList<>();
        for (JsonNode s : n.path("steps")) if (!s.asText("").isBlank() && steps.size() < 20) steps.add(new RecipeImporter.DraftStep(steps.size() + 1, cut(s.asText(), 500), null));
        List<String> missing = new ArrayList<>();
        n.path("missing").forEach(m -> { if (missing.size() < 15) missing.add(cut(m.asText(), 60)); });
        int minutes = n.path("minutes").asInt(20);
        return new IdeaView(cut(n.path("title").asText(AiLang.ideaTitle(lang)), 160), cut(n.path("summary").asText(""), 300), servings == null ? 2 : servings,
                minutes > 0 && minutes < 1440 ? minutes : 20, "COOKING", "KR", null, ings, steps, missing);
    }

    private static String cut(String s, int max) { return s == null ? "" : s.length() > max ? s.substring(0, max) : s; }

    // ───────── 발효 도우미 ─────────
    private static final Map<String, Object> FERMENT_SCHEMA = ClaudeClient.obj(new LinkedHashMap<>(Map.of(
            "severity", ClaudeClient.oneOf("OK", "WATCH", "DISCARD"),
            "answer", ClaudeClient.str(),
            "checks", ClaudeClient.arr(ClaudeClient.str()))));

    private static final List<String> SEVERITY = List.of("OK", "WATCH", "DISCARD");

    @Transactional
    public FermentResult fermentHelp(long uid, Long batchId, String symptom, String photoUploadId) {
        if (symptom == null || symptom.isBlank()) throw ApiException.invalid("어떤 상태인지 적어 주세요");
        if (symptom.length() > 1000) throw ApiException.invalid("설명은 1,000자까지예요");
        FermentBatch batch = null;
        if (batchId != null) batch = batches.findById(batchId).filter(b -> b.getUserId() == uid).orElseThrow(() -> ApiException.notFound("발효 기록"));
        StoredFile photo = photoUploadId == null ? null : storage.requireOwned(photoUploadId, uid, "BATCH_PHOTO", "COMMUNITY", "COOK_PHOTO");
        usage.check(uid, AiUsageService.FERMENT);
        RulesEngine.Ferment rules = RulesEngine.ferment(symptom);
        String severity = rules.severity(), answer = rules.answer();
        List<String> checks = rules.checks();
        String engine = "RULES";
        if (claude.enabled()) {
            String context = (batch == null ? "" : "발효 종류: " + batch.getKind() + ", 이름: " + cut(batch.getName(), 60) + ", 시작: " + batch.getStartedAt() + "\n")
                    + "증상: " + symptom;
            String system = "너는 가정 발효(막걸리·김치·장·사워도우·콤부차) 안전 도우미야. 색이 있거나 털이 있는 곰팡이, 썩은 냄새는 반드시 DISCARD. "
                    + "하얗고 평평한 막(산막효모)은 WATCH. 시큼한 냄새와 기포는 정상(OK). 확실하지 않으면 더 안전한 쪽을 골라. 쉬운 한국어 존댓말로 짧게."
                    + AiLang.instruction(AiLang.current());
            Optional<JsonNode> ai = photo != null && isImage(photo)
                    ? claude.vision(system, context, List.of(new ClaudeClient.Image(photo.getContentType(), storage.readBytes(photo))), FERMENT_SCHEMA, 2000)
                    : claude.text(system, context, FERMENT_SCHEMA, 2000);
            if (ai.isPresent() && SEVERITY.contains(ai.get().path("severity").asText())) {
                String s = ai.get().path("severity").asText();
                // 안전 규칙: 규칙 엔진이 더 위험하다고 본 경우 낮추지 않는다
                severity = SEVERITY.indexOf(s) >= SEVERITY.indexOf(rules.severity()) ? s : rules.severity();
                answer = cut(ai.get().path("answer").asText(answer), 1000);
                List<String> c = new ArrayList<>();
                ai.get().path("checks").forEach(x -> { if (c.size() < 8) c.add(cut(x.asText(), 200)); });
                if (!c.isEmpty()) checks = c;
                if (!severity.equals(s)) answer = rules.answer();
                engine = "AI";
            }
        }
        int remaining = usage.consume(uid, AiUsageService.FERMENT);
        return new FermentResult(severity, answer, checks, engine, remaining, RulesEngine.DISCLAIMER);
    }

    private static boolean isImage(StoredFile f) { return List.of("image/jpeg", "image/png", "image/webp").contains(f.getContentType()); }

    // ───────── 대체 재료 ─────────
    private static final Map<String, Object> SUB_SCHEMA = ClaudeClient.obj(new LinkedHashMap<>(Map.of(
            "options", ClaudeClient.arr(ClaudeClient.obj(new LinkedHashMap<>(Map.of("name", ClaudeClient.str(), "ratio", ClaudeClient.str(), "note", ClaudeClient.str())))))));

    @Transactional(readOnly = true)
    public SubstituteResult substitute(long uid, Long recipeId, String ingredient) {
        if (ingredient == null || ingredient.isBlank() || ingredient.length() > 80) throw ApiException.invalid("바꿀 재료 이름을 적어 주세요");
        Recipe r = recipeId == null ? null : facts.usable(recipeId, uid);
        List<SubOption> options = new ArrayList<>();
        dictionary.substitutes(ingredient).forEach(s -> options.add(new SubOption(s.name(), s.slug(), s.ratio(), s.note())));
        if (options.isEmpty()) RulesEngine.substitutes(ingredient).forEach(s -> options.add(new SubOption(s.name(), null, s.ratio(), s.note())));
        if (!options.isEmpty() || !claude.enabled()) return new SubstituteResult(ingredient, options, "RULES");
        Optional<JsonNode> ai = claude.text("너는 한국 가정 요리 도우미야. 재료 대체안을 최대 3개, 비율과 맛 차이를 쉬운 한국어로 알려 줘. 알레르기·안전에 문제가 될 대체는 빼." + AiLang.instruction(AiLang.current()),
                "레시피: " + (r == null ? "(없음)" : r.getTitle()) + "\n바꿀 재료: " + ingredient, SUB_SCHEMA, 1500);
        if (ai.isEmpty()) return new SubstituteResult(ingredient, options, "RULES");
        ai.get().path("options").forEach(o -> {
            if (options.size() < 3) options.add(new SubOption(cut(o.path("name").asText(), 80), null, cut(o.path("ratio").asText(), 120), cut(o.path("note").asText(), 200)));
        });
        return new SubstituteResult(ingredient, options, "AI");
    }

    // ───────── 사진으로 레시피 가져오기(AI 전용) ─────────
    private static final Map<String, Object> IMPORT_SCHEMA = ClaudeClient.obj(new LinkedHashMap<>(Map.of(
            "title", ClaudeClient.str(),
            "servings", ClaudeClient.integer(),
            "minutes", ClaudeClient.integer(),
            "ingredients", ClaudeClient.arr(ClaudeClient.obj(new LinkedHashMap<>(Map.of("name", ClaudeClient.str(), "household", ClaudeClient.str())))),
            "steps", ClaudeClient.arr(ClaudeClient.str()))));

    @Transactional
    public RecipeImporter.ImportResult importImage(long uid, String uploadId) {
        StoredFile f = storage.requireOwned(uploadId, uid, "IMPORT_IMAGE");
        if (!claude.enabled())
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_UNAVAILABLE", "지금은 사진으로 가져오기를 쓸 수 없어요. 레시피 글을 복사해 '글 붙여넣기'로 가져와 주세요");
        if (!isImage(f)) throw ApiException.invalid("사진은 jpg·png·webp만 읽을 수 있어요(heic는 jpg로 바꿔 주세요)");
        usage.check(uid, AiUsageService.IMPORT_IMAGE);
        Optional<JsonNode> ai = claude.vision(
                "너는 손글씨·요리책 사진에서 레시피를 옮겨 적는 도우미야. 사진에 보이는 내용만 적고 지어내지 마. 읽을 수 없는 부분은 빼. "
                        + "재료는 이름과 분량(예: '2큰술')으로 나누고, 순서는 한 단계에 한 문장. 알 수 없는 숫자는 0."
                        + AiLang.instruction(AiLang.current()),
                "이 사진의 레시피를 옮겨 적어 줘.", List.of(new ClaudeClient.Image(f.getContentType(), storage.readBytes(f))), IMPORT_SCHEMA, 8000);
        if (ai.isEmpty())
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_UNAVAILABLE", "사진을 읽지 못했어요. 잠시 뒤 다시 시도하거나 글로 가져와 주세요");
        JsonNode n = ai.get();
        List<RecipeImporter.DraftIngredient> ings = new ArrayList<>();
        for (JsonNode i : n.path("ingredients")) {
            String name = i.path("name").asText("").trim();
            if (!name.isEmpty() && ings.size() < 100)
                ings.add(RecipeImporter.parseIngredient(name + " " + i.path("household").asText("")) instanceof RecipeImporter.DraftIngredient d ? d
                        : new RecipeImporter.DraftIngredient(cut(name, 80), "적당량", null, null));
        }
        List<RecipeImporter.DraftStep> steps = new ArrayList<>();
        for (JsonNode s : n.path("steps")) if (!s.asText("").isBlank() && steps.size() < 100) steps.add(new RecipeImporter.DraftStep(steps.size() + 1, cut(s.asText(), 1000), null));
        int servings = n.path("servings").asInt(0), minutes = n.path("minutes").asInt(0);
        usage.consume(uid, AiUsageService.IMPORT_IMAGE);
        List<String> warnings = new ArrayList<>(List.of("AI가 읽은 내용이라 틀릴 수 있어요. 저장 전에 확인해 주세요", "개인용으로만 저장돼요(공개·판매 불가)"));
        return new RecipeImporter.ImportResult(new RecipeImporter.Draft(cut(n.path("title").asText("사진에서 가져온 레시피"), 160), null,
                servings > 0 && servings <= 50 ? servings : null, minutes > 0 && minutes < 10_000 ? minutes : null, "COOKING", null, null, ings, steps, null, null),
                "IMAGE", "AI", warnings);
    }
}
