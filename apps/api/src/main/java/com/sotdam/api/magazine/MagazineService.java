package com.sotdam.api.magazine;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.billing.SubscriptionRepository;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;

/**
 * A5 월간 매거진. 마스터가 호별로 편집(섹션 = 제목·본문·레시피·가이드). FREE(비로그인 포함)는 첫 섹션만 보고 locked=true, 구독 회원은 전체.
 * 처음 공개할 때 유료 구독 회원에게 MAGAZINE_ISSUE 알림.
 */
@Service
public class MagazineService {
    private static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9-]{1,78}[a-z0-9]");
    private static final Pattern MONTH = Pattern.compile("\\d{4}-(0[1-9]|1[0-2])");

    @Entity(name = "MagazineIssue")
    @Table(name = "magazine_issues")
    @Getter
    @Setter
    public static class Issue {
        @Id
        private String slug;
        private String title;
        private String month;
        private String coverUrl;
        private String intro;
        private boolean published;
        private Instant publishedAt;
        @Column(name = "sections_json")
        private String sectionsJson = "[]";
        private Instant updatedAt = Instant.now();
    }

    public interface Repo extends JpaRepository<Issue, String> {
        List<Issue> findByPublishedTrue();
    }

    public record SectionInput(String heading, String body, List<Long> recipeIds, List<String> guideSlugs) {}
    public record MagazineInput(String slug, String title, String month, String coverUploadId, String intro, Boolean published, List<SectionInput> sections,
                                String coverUrl) {}
    public record Card(String slug, String title, String month, String coverUrl, String intro, String publishedAt, Boolean published) {}
    public record Section(String heading, String body, List<RecipeDtos.RecipeCard> recipes, List<String> guideSlugs) {}
    public record IssueView(String slug, String title, String month, String coverUrl, String intro, String publishedAt, List<Section> sections, boolean locked) {}

    private final Repo repo;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final EntitlementService entitlements;
    private final UserRepository users;
    private final SubscriptionRepository subs;
    private final StorageService storage;
    private final NotificationService notifications;

    public MagazineService(Repo repo, RecipeRepository recipes, RecipeMapper mapper, EntitlementService entitlements, UserRepository users,
                           SubscriptionRepository subs, StorageService storage, NotificationService notifications) {
        this.repo = repo;
        this.recipes = recipes;
        this.mapper = mapper;
        this.entitlements = entitlements;
        this.users = users;
        this.subs = subs;
        this.storage = storage;
        this.notifications = notifications;
    }

    static List<SectionInput> sections(Issue i) { return Json.read(i.getSectionsJson(), new TypeReference<List<SectionInput>>() {}); }

    Card card(Issue i, boolean master) {
        return new Card(i.getSlug(), i.getTitle(), i.getMonth(), i.getCoverUrl(), i.getIntro(), i.getPublishedAt() == null ? null : i.getPublishedAt().toString(),
                master ? i.isPublished() : null);
    }

    @Transactional(readOnly = true)
    public List<Card> list() {
        return repo.findByPublishedTrue().stream().sorted(Comparator.comparing(Issue::getMonth).reversed()).map(i -> card(i, false)).toList();
    }

    @Transactional(readOnly = true)
    public IssueView get(String slug, Long uid) {
        Issue i = repo.findById(slug).filter(Issue::isPublished).orElseThrow(() -> ApiException.notFound("매거진"));
        boolean locked = "FREE".equals(entitlements.planOf(uid));
        boolean adult = uid != null && users.findById(uid).map(User::isAdultVerified).orElse(false);
        List<SectionInput> all = sections(i);
        List<Section> out = new ArrayList<>();
        for (SectionInput s : locked ? all.stream().limit(1).toList() : all) {
            List<RecipeDtos.RecipeCard> cards = (s.recipeIds() == null ? List.<Long>of() : s.recipeIds()).stream()
                    .map(id -> recipes.findById(id).orElse(null)).filter(Objects::nonNull)
                    .filter(r -> "PUBLISHED".equals(r.getStatus()) && (adult || !r.isAdultOnly()))
                    .map(r -> mapper.card(r, null)).toList();
            out.add(new Section(s.heading(), s.body(), cards, s.guideSlugs() == null ? List.of() : s.guideSlugs()));
        }
        return new IssueView(i.getSlug(), i.getTitle(), i.getMonth(), i.getCoverUrl(), i.getIntro(),
                i.getPublishedAt() == null ? null : i.getPublishedAt().toString(), out, locked && all.size() > 1);
    }

    // ───────── 마스터 ─────────

    @Transactional(readOnly = true)
    public List<Card> masterList() {
        return repo.findAll().stream().sorted(Comparator.comparing(Issue::getMonth).reversed()).map(i -> card(i, true)).toList();
    }

    @Transactional(readOnly = true)
    public MagazineInput masterGet(String slug) {
        Issue i = repo.findById(slug).orElseThrow(() -> ApiException.notFound("매거진"));
        return new MagazineInput(i.getSlug(), i.getTitle(), i.getMonth(), null, i.getIntro(), i.isPublished(), sections(i), i.getCoverUrl());
    }

    @Transactional
    public Card save(String slug, MagazineInput in, long editorId) {
        if (in == null) throw ApiException.invalid("내용을 채워 주세요");
        if (slug == null || !SLUG.matcher(slug).matches()) throw ApiException.invalid("주소 이름(slug)은 영문 소문자·숫자·- 3~80자예요");
        if (in.slug() != null && !slug.equals(in.slug())) throw ApiException.invalid("주소의 slug와 본문의 slug가 달라요");
        if (in.month() == null || !MONTH.matcher(in.month()).matches()) throw ApiException.invalid("월은 YYYY-MM 형식이에요");
        if (in.sections() == null || in.sections().isEmpty() || in.sections().size() > 20) throw ApiException.invalid("섹션은 1~20개예요");
        List<SectionInput> clean = new ArrayList<>();
        for (SectionInput s : in.sections()) {
            String heading = req(s.heading(), "섹션 제목", 120), body = req(s.body(), "섹션 본문", 8000);
            List<Long> ids = s.recipeIds() == null ? List.of() : s.recipeIds().stream().distinct().toList();
            if (ids.size() > 12) throw ApiException.invalid("섹션마다 레시피는 12개까지예요");
            for (Long id : ids)
                recipes.findById(id).filter(r -> "PUBLISHED".equals(r.getStatus())).orElseThrow(() -> ApiException.invalid("공개된 레시피만 넣을 수 있어요: " + id));
            List<String> guides = s.guideSlugs() == null ? List.of() : s.guideSlugs().stream().filter(g -> g != null && !g.isBlank()).distinct().limit(12).toList();
            clean.add(new SectionInput(heading, body, ids, guides));
        }
        Issue i = repo.findById(slug).orElseGet(() -> { Issue n = new Issue(); n.setSlug(slug); return n; });
        boolean firstPublish = !i.isPublished() && Boolean.TRUE.equals(in.published()) && i.getPublishedAt() == null;
        i.setTitle(req(in.title(), "제목", 120));
        i.setMonth(in.month());
        i.setIntro(req(in.intro(), "소개", 1000));
        if (in.coverUploadId() != null && !in.coverUploadId().isBlank())
            i.setCoverUrl(storage.urlFor(storage.requireOwned(in.coverUploadId(), editorId, "MAGAZINE")));
        i.setSectionsJson(Json.write(clean));
        i.setPublished(Boolean.TRUE.equals(in.published()));
        if (i.isPublished() && i.getPublishedAt() == null) i.setPublishedAt(Instant.now());
        i.setUpdatedAt(Instant.now());
        repo.save(i);
        if (firstPublish) {
            Instant now = Instant.now();
            subs.findAll().stream().filter(s -> s.entitled(now) && !"FREE".equals(s.getPlan())).forEach(s ->
                    notifications.notify(s.getUserId(), "MAGAZINE_ISSUE", "이달의 매거진이 나왔어요", null, "'{title}'", NotificationService.p("title", i.getTitle()), "/magazine/" + i.getSlug()));
        }
        return card(i, true);
    }

    @Transactional
    public void delete(String slug) {
        if (!repo.existsById(slug)) throw ApiException.notFound("매거진");
        repo.deleteById(slug);
    }

    private static String req(String s, String field, int max) {
        if (s == null || s.isBlank()) throw ApiException.invalid(field + "을(를) 적어 주세요");
        if (s.trim().length() > max) throw ApiException.invalid(field + "은(는) " + max + "자까지예요");
        return s.trim();
    }

    /** 시드용 */
    public boolean exists(String slug) { return repo.existsById(slug); }
}
