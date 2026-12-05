package com.sotdam.api.discovery;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.discovery.DiscoveryDtos.Guide;
import com.sotdam.api.discovery.DiscoveryDtos.GuideCard;
import com.sotdam.api.discovery.DiscoveryDtos.GuideInput;
import com.sotdam.api.discovery.DiscoveryDtos.GuideSection;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 가이드: 기법·손질·발효 기초·민속주 아카이브·안전.
 * 민속주(FOLK_DRINK)는 술 빚기 내용이라 성인 인증 계정에만 보인다(LEGAL_GUARDRAILS 4장). 증류 방법은 다루지 않는다.
 */
@Service
public class GuideService {
    public static final List<String> TYPES = List.of("TECHNIQUE", "INGREDIENT_PREP", "FOLK_DRINK", "FERMENT_BASICS", "SAFETY");
    /** 가이드 본문에 들어가면 안 되는 독성 원료(SafetyChecker와 같은 목록) */
    static final List<String> FORBIDDEN = List.of("백선피", "만병초", "초오", "자리공");

    private final GuideEntity.Repo guides;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;

    public GuideService(GuideEntity.Repo guides, RecipeRepository recipes, RecipeMapper mapper, UserRepository users) {
        this.guides = guides;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
    }

    static boolean adultOnly(GuideEntity g) { return "FOLK_DRINK".equals(g.getType()); }

    boolean isAdult(Long viewerId) {
        return viewerId != null && users.findById(viewerId).map(u -> u.isAdultVerified()).orElse(false);
    }

    public GuideCard card(GuideEntity g) {
        return new GuideCard(g.getSlug(), g.getType(), g.getTitle(), g.getSummary(), g.getCoverUrl(), g.getRegion(), g.getMinutes(),
                g.getTags(), adultOnly(g) ? Boolean.TRUE : null);
    }

    Guide full(GuideEntity g, boolean adult, boolean forMaster) {
        List<RecipeDtos.RecipeCard> related = relatedCards(g.getRelatedRecipeIds(), adult || forMaster);
        return new Guide(g.getSlug(), g.getType(), g.getTitle(), g.getSummary(), g.getCoverUrl(), g.getRegion(), g.getMinutes(), g.getTags(),
                adultOnly(g) ? Boolean.TRUE : null, g.getSections(), related, g.getSources(), g.getUpdatedAt().toString(),
                g.getStatus(), forMaster ? g.getRelatedRecipeIds() : null);
    }

    private List<RecipeDtos.RecipeCard> relatedCards(Collection<Long> ids, boolean adult) {
        if (ids == null || ids.isEmpty()) return List.of();
        List<RecipeDtos.RecipeCard> out = new ArrayList<>();
        for (Long id : ids) {
            recipes.findById(id).filter(r -> "PUBLISHED".equals(r.getStatus()) && (adult || !r.isAdultOnly()))
                    .ifPresent(r -> out.add(mapper.card(r, null)));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<GuideCard> list(String type, String q, Long viewerId) {
        boolean adult = isAdult(viewerId);
        String k = q == null ? "" : q.replace(" ", "").toLowerCase(Locale.ROOT);
        return guides.findAllByOrderByTypeAscTitleAsc().stream()
                .filter(g -> "PUBLISHED".equals(g.getStatus()))
                .filter(g -> adult || !adultOnly(g))
                .filter(g -> type == null || type.isBlank() || type.equals(g.getType()))
                .filter(g -> k.isEmpty() || text(g).contains(k))
                .map(this::card).toList();
    }

    private static String text(GuideEntity g) {
        return (g.getTitle() + "|" + g.getSummary() + "|" + String.join("|", g.getTags())).replace(" ", "").toLowerCase(Locale.ROOT);
    }

    @Transactional(readOnly = true)
    public Guide get(String slug, Long viewerId) {
        GuideEntity g = guides.findById(slug).filter(x -> "PUBLISHED".equals(x.getStatus())).orElseThrow(() -> ApiException.notFound("가이드"));
        boolean adult = isAdult(viewerId);
        if (adultOnly(g) && !adult) throw ApiException.adultRequired();
        return full(g, adult, false);
    }

    /** 낱말(재료 이름·절기 음식)과 태그·제목이 겹치는 공개 가이드 */
    @Transactional(readOnly = true)
    public List<GuideCard> related(Collection<String> words, Long viewerId, int limit) {
        boolean adult = isAdult(viewerId);
        List<String> ws = words.stream().filter(w -> w != null && w.length() >= 2).map(w -> w.replace(" ", "").toLowerCase(Locale.ROOT)).toList();
        return guides.findAllByOrderByTypeAscTitleAsc().stream()
                .filter(g -> "PUBLISHED".equals(g.getStatus()) && (adult || !adultOnly(g)))
                .filter(g -> { String t = text(g); return ws.stream().anyMatch(t::contains); })
                .limit(limit).map(this::card).toList();
    }

    // ───────── 마스터 편집 ─────────

    @Transactional(readOnly = true)
    public List<Guide> masterList() {
        return guides.findAllByOrderByTypeAscTitleAsc().stream().map(g -> full(g, true, true)).toList();
    }

    @Transactional
    public Guide save(String slug, GuideInput in) {
        if (in == null) throw ApiException.invalid("가이드 내용을 보내 주세요");
        if (slug == null || !slug.matches("[a-z0-9][a-z0-9-]{1,118}")) throw ApiException.invalid("slug는 영문 소문자·숫자·-로 2자 이상 적어 주세요");
        if (in.slug() != null && !in.slug().isBlank() && !in.slug().equals(slug)) throw ApiException.invalid("주소의 slug와 본문 slug가 달라요");
        if (in.type() == null || !TYPES.contains(in.type())) throw ApiException.invalid("가이드 종류를 골라 주세요");
        if (in.title() == null || in.title().isBlank()) throw ApiException.invalid("제목을 적어 주세요");
        if (in.summary() == null || in.summary().isBlank()) throw ApiException.invalid("한 줄 소개를 적어 주세요");
        List<GuideSection> sections = in.sections() == null ? List.of() : in.sections().stream()
                .filter(s -> s != null && s.heading() != null && !s.heading().isBlank() && s.text() != null && !s.text().isBlank()).toList();
        if (sections.isEmpty()) throw ApiException.invalid("본문 문단을 한 개 이상 적어 주세요");
        String status = in.status() == null ? "PUBLISHED" : in.status();
        if (!List.of("DRAFT", "PUBLISHED").contains(status)) throw ApiException.invalid("상태는 DRAFT 또는 PUBLISHED예요");
        // 독성 원료는 '쓰지 말라'는 경고 문단에서만 언급할 수 있다
        List<String> parts = new ArrayList<>(List.of(in.title() + " " + in.summary()));
        sections.forEach(s -> parts.add(s.text() + " " + (s.tip() == null ? "" : s.tip())));
        for (String part : parts) for (String w : FORBIDDEN) {
            boolean warning = part.contains("않") || part.contains("금지") || part.contains("절대");
            if (part.contains(w) && !warning) throw new ApiException(org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT,
                    "SAFETY_BLOCKED", "독성 원료 '" + w + "'는 가이드에 쓸 수 없어요");
        }
        List<Long> ids = in.relatedRecipeIds() == null ? List.of() : in.relatedRecipeIds().stream().distinct().toList();
        for (Long id : ids) if (!recipes.existsById(id)) throw ApiException.invalid("없는 레시피 번호예요: " + id);

        GuideEntity g = guides.findById(slug).orElseGet(GuideEntity::new);
        g.setSlug(slug);
        g.setType(in.type());
        g.setTitle(in.title().trim());
        g.setSummary(in.summary().trim());
        g.setCoverUrl(blankToNull(in.coverUrl()));
        g.setRegion(blankToNull(in.region()));
        g.setMinutes(in.minutes() == null || in.minutes() < 1 ? 5 : Math.min(in.minutes(), 600));
        g.setTags(in.tags() == null ? new ArrayList<>() : new ArrayList<>(in.tags().stream().filter(t -> t != null && !t.isBlank()).map(String::trim).toList()));
        g.setSections(new ArrayList<>(sections));
        g.setRelatedRecipeIds(new ArrayList<>(ids));
        g.setSources(in.sources() == null || in.sources().isEmpty() ? new ArrayList<>(List.of("SOTDAM 편집팀 직접 작성")) : new ArrayList<>(in.sources()));
        g.setStatus(status);
        g.setUpdatedAt(Instant.now());
        return full(guides.save(g), true, true);
    }

    @Transactional
    public void delete(String slug) {
        if (!guides.existsById(slug)) throw ApiException.notFound("가이드");
        guides.deleteById(slug);
    }

    public long count() { return guides.count(); }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    /** 시드용: 레시피 slug → id */
    public List<Long> idsForSlugs(List<String> slugs) {
        if (slugs == null) return List.of();
        return slugs.stream().map(s -> recipes.findBySlug(s).map(Recipe::getId).orElse(null)).filter(x -> x != null).toList();
    }
}
