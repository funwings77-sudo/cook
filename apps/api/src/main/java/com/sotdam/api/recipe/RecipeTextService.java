package com.sotdam.api.recipe;

import static com.sotdam.api.ai.ClaudeClient.arr;
import static com.sotdam.api.ai.ClaudeClient.obj;
import static com.sotdam.api.ai.ClaudeClient.str;

import com.sotdam.api.ai.ClaudeClient;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;

/**
 * 요리 모드 '두 언어로 보기·읽어 주기'(2026-12-07 사용자 요청: "원언어 및 선택한 언어 노출, 음성도 요리 국가 언어·선택한 언어로").
 * 레시피 본문은 한국어로 저장돼 있으니, 한국어는 그대로 주고 다른 언어는 AI로 옮겨 recipe_texts 에 둔다(한 번 만들면 다시 쓴다).
 * 원문이 있는 번역 레시피(일본어·영어)는 원문을 함께 넘겨 원래 말맛을 살린다. 단계 수·준비물 수는 한국어와 꼭 같아야 한다(화면에서 짝을 맞춘다).
 */
@Service
public class RecipeTextService {
    private static final Logger log = LoggerFactory.getLogger(RecipeTextService.class);
    /** 화면 언어(packages/shared i18n LOCALES)와 같은 목록 */
    public static final Map<String, String> LANGS = Map.ofEntries(Map.entry("ko", "Korean"), Map.entry("en", "English"), Map.entry("ja", "Japanese"),
            Map.entry("zh", "Simplified Chinese"), Map.entry("es", "Spanish"), Map.entry("fr", "French"), Map.entry("it", "Italian"),
            Map.entry("de", "German"), Map.entry("pt", "Brazilian Portuguese"), Map.entry("ru", "Russian"), Map.entry("tr", "Turkish"), Map.entry("th", "Thai"),
            Map.entry("zh-Hant", "Traditional Chinese (Taiwan)"), Map.entry("hi", "Hindi"), Map.entry("fil", "Filipino"));
    /** 새로 만드는 번역은 서버 전체에서 1분에 이만큼까지(같은 레시피·언어는 저장본을 쓰니 비용이 쌓이지 않는다) */
    static final int NEW_PER_MINUTE = 30;
    private static final Map<String, Object> SCHEMA = obj(Map.of("title", str(), "summary", str(), "creatorName", str(),
            "ingredients", arr(obj(Map.of("name", str(), "note", str()))), "tips", arr(str()),
            "steps", arr(obj(Map.of("text", str(), "needs", arr(str()), "timerLabel", str())))));

    public record StepText(String text, List<String> needs, String timerLabel) {
        public StepText(String text, List<String> needs) { this(text, needs, null); }
    }
    public record IngredientText(String name, String note) {}
    /** source: CONTENT(저장된 한국어 본문) · AI(AI 번역 — 화면에 표시). 레시피 화면 전체(제목·설명·재료·팁·크리에이터 이름)와 요리 모드 단계 */
    public record Text(String lang, String source, String title, List<StepText> steps,
                       String summary, List<IngredientText> ingredients, List<String> tips, String creatorName) {}

    private final RecipeService recipes;
    private final RecipeText.Repo texts;
    private final ClaudeClient claude;
    private final RecipeRepository recipeRepo;
    private final RecipeTitles titles;
    private long windowStart = 0;
    private int madeInWindow = 0;

    public RecipeTextService(RecipeService recipes, RecipeText.Repo texts, ClaudeClient claude, RecipeRepository recipeRepo, RecipeTitles titles) {
        this.recipes = recipes;
        this.texts = texts;
        this.claude = claude;
        this.recipeRepo = recipeRepo;
        this.titles = titles;
    }

    public Text text(String idOrSlug, String lang, Long viewerId) {
        if (lang == null || !LANGS.containsKey(lang)) throw ApiException.invalid("지원하지 않는 언어예요");
        RecipeDtos.RecipeDetail d = recipes.detail(idOrSlug, viewerId); // 볼 수 있는지(공개·성인·구독) 여기서 확인
        List<StepText> ko = d.steps().stream().map(s -> new StepText(s.text(), s.needs() == null ? List.of() : s.needs(), s.timerLabel())).toList();
        List<IngredientText> koIng = d.ingredients() == null ? List.of() : d.ingredients().stream().map(i -> new IngredientText(i.name(), i.note())).toList();
        List<String> koTips = d.tips() == null ? List.of() : d.tips();
        String creator = d.creator() == null ? null : d.creator().displayName();
        // 번역하지 않은 원문 레시피: 어느 언어로 물어도 원문 그대로(AI 번역을 부르지 않는다). 번역을 저장해 두면 아래 본문 비교로 그것을 쓴다
        String body = d.source() == null ? null : d.source().textLanguage();
        if (body != null && (body.equals(lang) || "ko".equals(lang) || texts.findByRecipeIdAndLang(d.id(), lang).isEmpty()))
            return new Text(body, "CONTENT", d.title(), ko, d.summary(), koIng, koTips, creator);
        if ("ko".equals(lang)) return new Text("ko", "CONTENT", d.title(), ko, d.summary(), koIng, koTips, creator);
        if (d.locked()) throw ApiException.planRequired(); // 미리 보기 단계만 옮겨 두면 저장본이 반쪽이 된다
        String hash = hash(d.title(), ko, d.summary(), koIng, koTips, creator);
        Optional<RecipeText> saved = texts.findByRecipeIdAndLang(d.id(), lang);
        if (saved.isPresent() && hash.equals(saved.get().getContentHash())) return read(saved.get());
        // 미리 번역해 둔 공개 레시피 글: 번역한 원문(sourceHash)이 지금 레시피와 같으면 그대로
        if (saved.isPresent() && saved.get().getSourceHash() != null) {
            String now = recipeRepo.findById(d.id()).map(Recipe::getSourceHash).orElse(null);
            if (saved.get().getSourceHash().equals(now)) {
                Text pre = read(saved.get());
                if (pre.steps() != null && pre.steps().size() == ko.size()) return pre;
            }
        }
        if (!claude.enabled()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_UNAVAILABLE", "지금은 다른 언어로 볼 수 없어요");
        if (!takeSlot()) throw ApiException.limit("잠시 뒤에 다시 해 봐요");
        Text made = translate(d, ko, koIng, koTips, creator, lang).orElseThrow(() ->
                new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_UNAVAILABLE", "번역을 만들지 못했어요. 잠시 뒤에 다시 해 봐요"));
        RecipeText row = saved.orElseGet(RecipeText::new);
        row.setRecipeId(d.id());
        row.setLang(lang);
        row.setContentHash(hash);
        row.setSourceHash(null);
        row.setTitle(made.title() == null ? null : made.title().length() > 300 ? made.title().substring(0, 300) : made.title());
        row.setBodyJson(Json.write(made));
        row.setCreatedAt(java.time.Instant.now());
        try {
            texts.save(row);
            titles.put(d.id(), lang, row.getTitle());
        } catch (DataIntegrityViolationException e) { // 같은 때 두 사람이 만들면 먼저 저장된 것을 쓴다
            log.debug("recipe text race {} {}", d.id(), lang);
        }
        return made;
    }

    private synchronized boolean takeSlot() {
        long now = System.currentTimeMillis();
        if (now - windowStart > 60_000) { windowStart = now; madeInWindow = 0; }
        if (madeInWindow >= NEW_PER_MINUTE) return false;
        madeInWindow++;
        return true;
    }

    private Optional<Text> translate(RecipeDtos.RecipeDetail d, List<StepText> ko, List<IngredientText> koIng, List<String> koTips,
                                     String creator, String lang) {
        String name = LANGS.get(lang);
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("title", d.title());
        input.put("summary", d.summary() == null ? "" : d.summary());
        input.put("creatorName", creator == null ? "" : creator);
        input.put("ingredients", koIng);
        input.put("tips", koTips);
        input.put("steps", ko);
        RecipeDtos.Original o = d.original();
        if (o != null && o.steps() != null && !o.steps().isEmpty()) {
            input.put("originalLanguage", o.language());
            input.put("originalTitle", o.title());
            input.put("originalSteps", o.steps());
            input.put("originalIngredients", o.ingredients());
        }
        String system = "You translate one Korean home-cooking recipe into " + name + " for a cooking app's step-by-step mode. "
                + "Return exactly the same number of steps in the same order, and for each step exactly the same number of `needs` items in the same order "
                + "(needs are the ingredients/tools that step uses; translate each one as a short noun). Keep numbers, temperatures, times and units as given. "
                + "Write short, natural, friendly instructions a beginner can follow aloud. Do not add or drop information. "
                + (o != null ? "The recipe was translated into Korean from an original in '" + o.language() + "'; when the target language is that original language, "
                + "follow the original wording and dish/ingredient names closely. " : "")
                + "Translate the title as the dish name commonly used in " + name + ". "
                + "Also translate `summary`, each ingredient `name` (as the ingredient name shoppers in that language use) and `note`, every `tips` item and each step's "
                + "`timerLabel` (short, e.g. 'Knead 10 min'), keeping the same counts and order; empty strings stay empty. "
                + "`creatorName` is a cooking channel's display name: translate its meaning naturally if it is a descriptive Korean phrase, otherwise romanize it.";
        int maxTokens = Math.min(12000, 1200 + 250 * ko.size() + 60 * koIng.size() + 80 * koTips.size());
        Optional<JsonNode> out = claude.text(system, Json.write(input), SCHEMA, maxTokens);
        if (out.isEmpty()) return Optional.empty();
        JsonNode steps = out.get().path("steps");
        if (!steps.isArray() || steps.size() != ko.size()) {
            log.warn("recipe text: 단계 수가 달라 버림 recipe={} lang={} {}≠{}", d.id(), lang, steps.size(), ko.size());
            return Optional.empty();
        }
        List<StepText> list = new ArrayList<>();
        for (int i = 0; i < ko.size(); i++) {
            JsonNode s = steps.get(i);
            List<String> needs = new ArrayList<>();
            s.path("needs").forEach(n -> needs.add(n.asText("").trim()));
            if (needs.size() != ko.get(i).needs().size()) needs.clear(); // 짝이 안 맞으면 준비물은 한국어만 보여 준다
            String t = s.path("text").asText("").trim();
            if (t.isEmpty()) return Optional.empty();
            String tl = s.path("timerLabel").asText("").trim();
            list.add(new StepText(t, needs, ko.get(i).timerLabel() == null ? null : (tl.isEmpty() ? ko.get(i).timerLabel() : tl)));
        }
        JsonNode ings = out.get().path("ingredients");
        List<IngredientText> ingList = new ArrayList<>();
        boolean ingOk = ings.isArray() && ings.size() == koIng.size();
        for (int i = 0; i < koIng.size(); i++) { // 수가 안 맞으면 재료는 한국어로
            JsonNode n = ingOk ? ings.get(i) : null;
            String nm = n == null ? "" : n.path("name").asText("").trim();
            String nt = n == null ? "" : n.path("note").asText("").trim();
            ingList.add(new IngredientText(nm.isEmpty() ? koIng.get(i).name() : nm, koIng.get(i).note() == null || koIng.get(i).note().isBlank() ? koIng.get(i).note() : (nt.isEmpty() ? koIng.get(i).note() : nt)));
        }
        JsonNode tipsN = out.get().path("tips");
        List<String> tipList = new ArrayList<>();
        if (tipsN.isArray() && tipsN.size() == koTips.size()) tipsN.forEach(x -> tipList.add(x.asText("").trim()));
        else tipList.addAll(koTips);
        String title = out.get().path("title").asText("").trim();
        String summary = out.get().path("summary").asText("").trim();
        String cn = out.get().path("creatorName").asText("").trim();
        return Optional.of(new Text(lang, "AI", title.isEmpty() ? d.title() : title, list,
                summary.isEmpty() ? d.summary() : summary, ingList, tipList, creator == null ? null : (cn.isEmpty() ? creator : cn)));
    }

    private static Text read(RecipeText row) {
        return Json.MAPPER.readValue(row.getBodyJson(), new TypeReference<Text>() {});
    }

    static String hash(String title, List<StepText> steps, String summary, List<IngredientText> ings, List<String> tips, String creator) {
        try {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("v", 2); // 레시피 화면 전체 번역(설명·재료·팁·크리에이터) — 예전 저장본(제목·단계만)은 다시 만든다
            m.put("t", title);
            m.put("s", steps);
            m.put("m", summary == null ? "" : summary);
            m.put("i", ings);
            m.put("p", tips);
            m.put("c", creator == null ? "" : creator);
            byte[] h = MessageDigest.getInstance("SHA-256").digest(Json.write(m).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(h);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
