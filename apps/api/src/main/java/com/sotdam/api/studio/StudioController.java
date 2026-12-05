package com.sotdam.api.studio;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.billing.BillingService;
import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.course.ClassController;
import com.sotdam.api.course.ClassCourse;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.experience.Experience;
import com.sotdam.api.experience.ExperienceService;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.SettlementService;
import com.sotdam.api.revenue.Statement;
import com.sotdam.api.revenue.StatementRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/studio")
public class StudioController {
    private static final long PARTNER_PRO_SUPPLY_KRW = 49_000;
    private static final Set<String> PLACEMENTS = Set.of("FEED", "RECIPE_INGREDIENT", "SEARCH_TOP", "SHORTS"); // SHORTS: v3 숏폼(8개당 1개, FREE만)
    private static final Set<String> BILLING = Set.of("CPM", "CPC", "CPCOOK", "FLAT");
    private static final Set<String> PRODUCT_CATS = Set.of("FOOD", "MEALKIT", "KITCHENWARE", "APPLIANCE", "TRADITIONAL_LIQUOR");

    private final StudioService service;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final StatementRepository statements;
    private final CreatorProfileRepository profiles;
    private final ClassCourseRepository classes;
    private final ClassController classController;
    private final CommerceRepos.Products products;
    private final CommerceRepos.Orders orders;
    private final CommerceController commerceController;
    private final ExperienceService.Experiences experiences;
    private final ExperienceService.Slots slots;
    private final ExperienceService.Bookings bookings;
    private final ExperienceService experienceService;
    private final AdRepos.Campaigns campaigns;
    private final BillingService billing;
    private final com.sotdam.api.revenue.PolicyService policyService;

    public StudioController(StudioService service, RecipeRepository recipes, RecipeMapper mapper, StatementRepository statements,
                            CreatorProfileRepository profiles, ClassCourseRepository classes, ClassController classController,
                            CommerceRepos.Products products, CommerceRepos.Orders orders, CommerceController commerceController,
                            ExperienceService.Experiences experiences, ExperienceService.Slots slots, ExperienceService.Bookings bookings,
                            ExperienceService experienceService, AdRepos.Campaigns campaigns, BillingService billing,
                            com.sotdam.api.revenue.PolicyService policyService) {
        this.service = service;
        this.recipes = recipes;
        this.mapper = mapper;
        this.statements = statements;
        this.profiles = profiles;
        this.classes = classes;
        this.classController = classController;
        this.products = products;
        this.orders = orders;
        this.commerceController = commerceController;
        this.experiences = experiences;
        this.slots = slots;
        this.bookings = bookings;
        this.experienceService = experienceService;
        this.campaigns = campaigns;
        this.billing = billing;
        this.policyService = policyService;
    }

    private CreatorProfile profile() {
        long uid = CurrentUser.id();
        return profiles.findById(uid).orElseGet(() -> {
            CreatorProfile p = new CreatorProfile();
            p.setUserId(uid);
            p.setHandle("c" + uid);
            p.setKind(CurrentUser.hasRole("BUSINESS") ? "BUSINESS" : "INDIVIDUAL");
            return profiles.save(p);
        });
    }

    private void requireBusiness() {
        if (!CurrentUser.hasRole("BUSINESS")) throw ApiException.forbidden("사업자 계정에서만 쓸 수 있어요");
    }

    @GetMapping("/dashboard")
    public Map<String, Object> dashboard(@RequestParam(required = false) String month) {
        return service.dashboard(CurrentUser.id(), StudioService.currentOr(month));
    }

    /** 스튜디오 화면의 설명·미리보기용 읽기 전용 정책(수정은 슈퍼 마스터만). */
    @GetMapping("/policy")
    public com.sotdam.api.revenue.RevenuePolicy policy() { return policyService.current(); }

    // ───────── 레시피 ─────────
    @GetMapping("/recipes")
    @Transactional(readOnly = true)
    public List<RecipeDtos.RecipeCard> recipes() {
        return recipes.findByCreatorIdOrderByUpdatedAtDesc(CurrentUser.id()).stream().filter(r -> !"PRIVATE".equals(r.getStatus())) // 내 레시피(개인용)는 스튜디오에 안 나옴
                .map(r -> mapper.card(r, null)).toList();
    }

    @GetMapping("/recipes/{id}")
    @Transactional(readOnly = true)
    public RecipeDtos.RecipeDetail recipe(@PathVariable long id) {
        return recipes.findById(id).filter(r -> r.getCreatorId() == CurrentUser.id() && !"PRIVATE".equals(r.getStatus())).map(r -> mapper.detail(r, null, false))
                .orElseThrow(() -> ApiException.notFound("레시피"));
    }

    @PostMapping("/recipes")
    @Transactional
    public RecipeDtos.RecipeDetail create(@RequestBody RecipeDtos.RecipeInput in) {
        profile();
        return mapper.detail(service.upsert(CurrentUser.id(), null, in), null, false);
    }

    @PutMapping("/recipes/{id}")
    @Transactional
    public RecipeDtos.RecipeDetail update(@PathVariable long id, @RequestBody RecipeDtos.RecipeInput in) {
        return mapper.detail(service.upsert(CurrentUser.id(), id, in), null, false);
    }

    @PostMapping("/recipes/{id}/submit")
    @Transactional
    public RecipeDtos.RecipeDetail submit(@PathVariable long id) {
        return mapper.detail(service.submit(CurrentUser.id(), id), null, false);
    }

    // ───────── 정산 ─────────
    public record StatementView(long id, String month, long gross, long carriedOver, long adjustments, long total, long withholdingTax, long vat,
                                long payable, String status, String payoutDate, List<SettlementService.Line> lines) {
        public static StatementView of(Statement s) {
            return new StatementView(s.getId(), s.getYm(), s.getGross(), s.getCarriedOver(), s.getAdjustments(), s.getTotal(), s.getWithholdingTax(),
                    s.getVat(), s.getPayable(), s.getStatus(), s.getPayoutDate() == null ? null : s.getPayoutDate().toString(), SettlementService.linesOf(s));
        }
    }

    @GetMapping("/statements")
    @Transactional(readOnly = true)
    public List<StatementView> statements() {
        return statements.findByPayeeIdOrderByYmDesc(CurrentUser.id()).stream().map(StatementView::of).toList();
    }

    @PostMapping("/simulate")
    public Map<String, Object> simulate(@RequestBody StudioService.SimInput in) {
        return service.simulate(in, CurrentUser.hasRole("BUSINESS") && !CurrentUser.hasRole("CREATOR"));
    }

    // ───────── 설정 ─────────
    public record SettingsView(String kind, String handle, String bio, boolean dataLicenseOptIn, boolean partnerPro, String payoutBank,
                               String payoutAccountMasked, String businessRegNo, String liquorLicense) {}

    private static SettingsView settingsOf(CreatorProfile p) {
        return new SettingsView(p.getKind(), p.getHandle(), p.getBio(), p.isDataLicenseOptIn(), p.isPartnerPro(), p.getPayoutBank(),
                p.getPayoutAccountMasked(), p.getBusinessRegNo(), p.getLiquorLicense());
    }

    @GetMapping("/settings")
    @Transactional
    public SettingsView settings() { return settingsOf(profile()); }

    public record SettingsBody(String handle, String bio, Boolean dataLicenseOptIn, Boolean partnerPro, String payoutBank,
                               String payoutAccount, String payoutAccountMasked, String businessRegNo, String liquorLicense) {}

    @PutMapping("/settings")
    @Transactional
    public SettingsView saveSettings(@RequestBody SettingsBody b) {
        CreatorProfile p = profile();
        if (b.handle() != null) {
            String h = b.handle().trim().toLowerCase();
            if (!h.matches("[a-z0-9_.]{3,30}")) throw ApiException.invalid("핸들은 영문 소문자·숫자·_·. 3~30자예요");
            profiles.findByHandle(h).filter(o -> !o.getUserId().equals(p.getUserId())).ifPresent(o -> { throw ApiException.conflict("이미 쓰는 핸들이에요"); });
            p.setHandle(h);
        }
        if (b.bio() != null) p.setBio(b.bio());
        if (b.dataLicenseOptIn() != null) p.setDataLicenseOptIn(b.dataLicenseOptIn());
        if (b.payoutBank() != null) p.setPayoutBank(b.payoutBank());
        String account = b.payoutAccount() != null ? b.payoutAccount() : b.payoutAccountMasked();
        if (account != null && !account.contains("*")) {
            String digits = account.replaceAll("\\D", "");
            if (digits.length() < 8) throw ApiException.invalid("계좌번호를 확인해 주세요");
            p.setPayoutAccountMasked("*".repeat(digits.length() - 4) + digits.substring(digits.length() - 4)); // 원문은 저장하지 않음(운영: 금융사 토큰화)
        }
        if (b.businessRegNo() != null) {
            if (!b.businessRegNo().isBlank() && !b.businessRegNo().replaceAll("\\D", "").matches("\\d{10}")) throw ApiException.invalid("사업자등록번호는 10자리예요");
            p.setBusinessRegNo(b.businessRegNo().replaceAll("\\D", ""));
        }
        if (b.liquorLicense() != null) p.setLiquorLicense(b.liquorLicense().trim());
        if (b.partnerPro() != null && b.partnerPro() != p.isPartnerPro()) {
            if (b.partnerPro()) {
                requireBusiness();
                // 켜기는 결제가 끝나야 반영된다: POST /payments/checkout {kind:"PARTNER_PRO"}
                throw new ApiException(org.springframework.http.HttpStatus.PAYMENT_REQUIRED, "PAYMENT_REQUIRED", "파트너 프로는 결제를 마치면 켜져요");
            }
            p.setPartnerPro(false);
        }
        return settingsOf(p);
    }

    // ───────── 클래스 ─────────
    @GetMapping("/classes")
    @Transactional(readOnly = true)
    public List<ClassController.ClassView> classes() { return classes.findByCreatorIdOrderByIdDesc(CurrentUser.id()).stream().map(classController::view).toList(); }

    public record ClassBody(String title, String coverUrl, Integer lessons, Integer minutes, Long priceKrw, String level, Boolean includedInMaster, String summary) {}

    @PostMapping("/classes")
    @Transactional
    public ClassController.ClassView createClass(@RequestBody ClassBody b) {
        if (b.title() == null || b.title().isBlank()) throw ApiException.invalid("클래스 이름을 적어 주세요");
        if (!com.sotdam.api.billing.PlanCatalog.isTier(b.priceKrw())) throw ApiException.invalid("클래스 가격은 앱스토어 가격 단계(1,900~99,000원) 중에서 골라 주세요");
        ClassCourse c = new ClassCourse();
        c.setCreatorId(CurrentUser.id()); c.setTitle(b.title().trim()); c.setCoverUrl(b.coverUrl());
        c.setLessons(b.lessons() == null ? 1 : b.lessons()); c.setTotalMinutes(b.minutes() == null ? 30 : b.minutes());
        c.setPriceKrw(b.priceKrw()); c.setDifficulty(b.level() == null ? "EASY" : b.level());
        c.setIncludedInMaster(b.includedInMaster() == null || b.includedInMaster()); c.setSummary(b.summary());
        return classController.view(classes.save(c));
    }

    // ───────── 사업자: 상품·주문 ─────────
    @GetMapping("/products")
    @Transactional(readOnly = true)
    public List<CommerceController.ProductView> products() {
        requireBusiness();
        return products.findBySellerIdOrderByIdDesc(CurrentUser.id()).stream().map(commerceController::view).toList();
    }

    public record ProductBody(String title, String imageUrl, Long priceKrw, String category, Boolean adultOnly, Integer stock, List<Long> recipeIds) {}

    @PostMapping("/products")
    @Transactional
    public CommerceController.ProductView createProduct(@RequestBody ProductBody b) {
        requireBusiness();
        CreatorProfile p = profile();
        if (b.title() == null || b.title().isBlank()) throw ApiException.invalid("상품 이름을 적어 주세요");
        if (b.category() == null || !PRODUCT_CATS.contains(b.category())) throw ApiException.invalid("카테고리를 골라 주세요");
        if (b.priceKrw() == null || b.priceKrw() < 100) throw ApiException.invalid("가격을 확인해 주세요");
        boolean liquor = "TRADITIONAL_LIQUOR".equals(b.category());
        if (liquor && (p.getLiquorLicense() == null || p.getLiquorLicense().isBlank()))
            throw ApiException.forbidden("전통주는 통신판매 자격(주류 제조면허 등)을 설정에 등록한 뒤 올릴 수 있어요");
        if (p.getBusinessRegNo() == null || p.getBusinessRegNo().isBlank()) throw ApiException.forbidden("사업자등록번호를 설정에 먼저 등록해 주세요");
        Product pr = new Product();
        pr.setSellerId(p.getUserId()); pr.setTitle(b.title().trim()); pr.setImageUrl(b.imageUrl()); pr.setPriceKrw(b.priceKrw());
        pr.setCategory(b.category()); pr.setAdultOnly(liquor || Boolean.TRUE.equals(b.adultOnly())); pr.setStock(b.stock() == null ? 0 : b.stock());
        if (b.recipeIds() != null && !b.recipeIds().isEmpty())
            pr.setRecipeIds("|" + String.join("|", b.recipeIds().stream().map(String::valueOf).toList()) + "|");
        pr.setReviewStatus("PENDING_REVIEW"); // v4(S1) 입점 심사: 마스터 승인 전에는 마켓에 안 보인다
        pr.setActive(false);
        return commerceController.view(products.save(pr));
    }

    public record OrderView(long id, String createdAt, long amountKrw, long commissionKrw, long sellerNetKrw, String status, String items) {}

    @GetMapping("/orders")
    @Transactional(readOnly = true)
    public List<OrderView> orders() {
        requireBusiness();
        return orders.findBySellerIdOrderByIdDesc(CurrentUser.id()).stream()
                .map(o -> new OrderView(o.getId(), o.getCreatedAt().toString(), o.getAmount(), o.getCommission(), o.getSellerNet(), o.getStatus(), o.getItemsDesc())).toList();
    }

    // ───────── 사업자: 체험·예약 ─────────
    @GetMapping("/experiences")
    @Transactional(readOnly = true)
    public List<ExperienceService.ExperienceView> experiences() {
        requireBusiness();
        return experiences.findByHostIdOrderByIdDesc(CurrentUser.id()).stream().map(experienceService::view).toList();
    }

    public record SlotBody(String startsAt, int capacity) {}
    public record ExperienceBody(String title, String coverUrl, String region, Long priceKrw, Integer minutes, Boolean adultOnly, String summary, List<SlotBody> slots) {}

    @PostMapping("/experiences")
    @Transactional
    public ExperienceService.ExperienceView createExperience(@RequestBody ExperienceBody b) {
        requireBusiness();
        if (b.title() == null || b.title().isBlank() || b.region() == null) throw ApiException.invalid("이름과 지역을 적어 주세요");
        if (b.priceKrw() == null || b.priceKrw() < 0) throw ApiException.invalid("가격을 확인해 주세요");
        Experience e = new Experience();
        e.setHostId(CurrentUser.id()); e.setTitle(b.title().trim()); e.setCoverUrl(b.coverUrl()); e.setRegion(b.region());
        e.setPriceKrw(b.priceKrw()); e.setTotalMinutes(b.minutes() == null ? 90 : b.minutes()); e.setAdultOnly(Boolean.TRUE.equals(b.adultOnly()));
        e.setSummary(b.summary());
        experiences.save(e);
        if (b.slots() != null) for (SlotBody s : b.slots()) {
            if (s.capacity() < 1) throw ApiException.invalid("정원은 1명 이상이에요");
            Experience.Slot slot = new Experience.Slot();
            slot.setExperienceId(e.getId()); slot.setStartsAt(Instant.parse(s.startsAt())); slot.setCapacity(s.capacity());
            slots.save(slot);
        }
        return experienceService.view(e);
    }

    public record BookingView(long id, String experience, String startsAt, int people, long amountKrw, long commissionKrw, long hostNetKrw, String status) {}

    @GetMapping("/bookings")
    @Transactional(readOnly = true)
    public List<BookingView> bookings() {
        requireBusiness();
        var mine = experiences.findByHostIdOrderByIdDesc(CurrentUser.id());
        var titles = mine.stream().collect(java.util.stream.Collectors.toMap(Experience::getId, Experience::getTitle));
        return bookings.findByExperienceIdInOrderByIdDesc(mine.stream().map(Experience::getId).toList()).stream()
                .map(b -> new BookingView(b.getId(), titles.get(b.getExperienceId()),
                        slots.findById(b.getSlotId()).map(s -> s.getStartsAt().toString()).orElse(null),
                        b.getPeople(), b.getAmount(), b.getCommission(), b.getHostNet(), b.getStatus())).toList();
    }

    // ───────── 사업자: 광고 캠페인 ─────────
    public record CampaignView(long id, String name, String placement, String billing, long dailyBudgetKrw, long totalBudgetKrw, String startDate,
                               String endDate, String title, String imageUrl, Long landingRecipeId, Long landingProductId, String targetCategory,
                               String status, long spentKrw, long impressions, long clicks, long cooks, String advertiser,
                               Campaign.Targeting targeting) { // v4(S1) 문맥 타기팅
        public static CampaignView of(Campaign c, String advertiser) {
            return new CampaignView(c.getId(), c.getName(), c.getPlacement(), c.getBillingModel(), c.getDailyBudget(), c.getTotalBudget(),
                    c.getStartDate().toString(), c.getEndDate().toString(), c.getTitle(), c.getImageUrl(), c.getLandingRecipeId(), c.getLandingProductId(),
                    c.getTargetCategory(), c.getStatus(), c.getSpent(), c.getImpressions(), c.getClicks(), c.getCooks(), advertiser, c.targeting());
        }
    }

    @GetMapping("/campaigns")
    @Transactional(readOnly = true)
    public List<CampaignView> campaigns() {
        requireBusiness();
        return campaigns.findByAdvertiserIdOrderByIdDesc(CurrentUser.id()).stream().map(c -> CampaignView.of(c, null)).toList();
    }

    public record CampaignBody(String name, String placement, String billing, Long dailyBudgetKrw, Long totalBudgetKrw, String startDate, String endDate,
                               String title, String imageUrl, Long landingRecipeId, Long landingProductId, String targetCategory, Long tieupCreatorId,
                               Campaign.Targeting targeting) {}

    @PostMapping("/campaigns")
    @Transactional
    public CampaignView createCampaign(@RequestBody CampaignBody b) {
        requireBusiness();
        if (b.name() == null || b.title() == null) throw ApiException.invalid("캠페인 이름과 광고 제목을 적어 주세요");
        if (!PLACEMENTS.contains(b.placement()) || !BILLING.contains(b.billing())) throw ApiException.invalid("노출 위치와 과금 방식을 골라 주세요");
        if (b.totalBudgetKrw() == null || b.totalBudgetKrw() < 10_000) throw ApiException.invalid("총 예산은 10,000원 이상이에요");
        long daily = b.dailyBudgetKrw() == null ? b.totalBudgetKrw() : b.dailyBudgetKrw();
        if (daily <= 0 || daily > b.totalBudgetKrw()) throw ApiException.invalid("일 예산은 0보다 크고 총 예산 이하여야 해요");
        LocalDate start = LocalDate.parse(b.startDate()), end = LocalDate.parse(b.endDate());
        if (end.isBefore(start)) throw ApiException.invalid("끝나는 날이 시작일보다 빨라요");
        if ("CPCOOK".equals(b.billing()) && b.landingRecipeId() == null) throw ApiException.invalid("요리 완료 과금은 연결할 레시피가 필요해요");
        Campaign c = new Campaign();
        c.setAdvertiserId(CurrentUser.id()); c.setName(b.name()); c.setPlacement(b.placement()); c.setBillingModel(b.billing());
        c.setDailyBudget(daily); c.setTotalBudget(b.totalBudgetKrw()); c.setStartDate(start); c.setEndDate(end);
        c.setTitle(b.title()); c.setImageUrl(b.imageUrl()); c.setLandingRecipeId(b.landingRecipeId()); c.setLandingProductId(b.landingProductId());
        c.setTargetCategory(b.targetCategory()); c.setTieupCreatorId(b.tieupCreatorId()); c.setStatus("PENDING");
        c.targeting(Campaign.Targeting.clean(b.targeting()));
        return CampaignView.of(campaigns.save(c), null);
    }
}
