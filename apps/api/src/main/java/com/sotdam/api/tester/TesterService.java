package com.sotdam.api.tester;

import com.sotdam.api.b2b.B2b;
import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.commerce.ShopOrder;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.community.PublicUsers;
import com.sotdam.api.market.V4;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A4 체험단 · 상품 리뷰.
 *  체험단: 사업자 모집(질문 최대 3개) → 사용자 지원(답) → 사업자 선정(TESTER_SELECTED) → 선정자 배송지 입력(그 브랜드만 열람) → 리뷰('체험단' 표시)
 *  배송지는 리뷰 기한(reviewBy) 30일 뒤 지운다(스케줄러). 전통주 등 성인 상품 체험단은 성인 인증 사용자만 보고 지원한다.
 *  상품 리뷰: 그 상품을 결제한 사람만 1인 1개. 체험단 리뷰도 같은 표(tester=true)에 쌓여 상품 평점에 들어간다.
 */
@Service
public class TesterService {
    private static final Pattern PHONE = Pattern.compile("[0-9+\\- ]{9,20}");

    public record MyApp(long id, String status) {}
    public record CampaignView(long id, RecipeDtos.CreatorSummary brand, CommerceController.ProductView product, String title, String description, int slots,
                               long applicants, String applyBy, String reviewBy, List<String> questions, String status, MyApp myApplication) {}
    public record Shipping(String name, String phone, String address) {}
    public record ApplicationView(long id, CampaignView campaign, PublicUsers.PublicUser user, List<String> answers, String status, Shipping shipping,
                                  String createdAt) {}
    public record ProductRef(long id, String title) {}
    public record ReviewView(long id, ProductRef product, PublicUsers.PublicUser user, int rating, String text, String photoUrl, boolean tester, String createdAt) {}

    public record CampaignInput(Long productId, String title, String description, Integer slots, String applyBy, String reviewBy, List<String> questions) {}
    public record ReviewInput(Integer rating, String text, String photoUploadId) {}

    private final TesterCampaign.Repo campaigns;
    private final TesterCampaign.AppRepo apps;
    private final TesterCampaign.ReviewRepo reviews;
    private final CommerceRepos.Products products;
    private final CommerceRepos.Orders orders;
    private final RecipeMapper mapper;
    private final PublicUsers publicUsers;
    private final UserRepository users;
    private final B2b.Guard guard;
    private final StorageService storage;
    private final NotificationService notifications;

    public TesterService(TesterCampaign.Repo campaigns, TesterCampaign.AppRepo apps, TesterCampaign.ReviewRepo reviews, CommerceRepos.Products products,
                         CommerceRepos.Orders orders, RecipeMapper mapper, PublicUsers publicUsers, UserRepository users, B2b.Guard guard,
                         StorageService storage, NotificationService notifications) {
        this.campaigns = campaigns;
        this.apps = apps;
        this.reviews = reviews;
        this.products = products;
        this.orders = orders;
        this.mapper = mapper;
        this.publicUsers = publicUsers;
        this.users = users;
        this.guard = guard;
        this.storage = storage;
        this.notifications = notifications;
    }

    static boolean adultProduct(Product p) { return p.isAdultOnly() || "TRADITIONAL_LIQUOR".equals(p.getCategory()); }

    private boolean adult(Long uid) { return uid != null && users.findById(uid).map(User::isAdultVerified).orElse(false); }

    CampaignView view(TesterCampaign c, Long viewer) {
        Product pr = products.findById(c.getProductId()).orElse(null);
        MyApp mine = viewer == null ? null : apps.findByCampaignIdAndUserId(c.getId(), viewer).map(a -> new MyApp(a.getId(), a.getStatus())).orElse(null);
        return new CampaignView(c.getId(), mapper.creator(c.getBrandId()), pr == null ? null : CommerceController.ProductView.of(pr, mapper.creator(pr.getSellerId())),
                c.getTitle(), c.getDescription(), c.getSlots(), apps.countByCampaignId(c.getId()), c.getApplyBy().toString(), c.getReviewBy().toString(),
                c.getQuestions(), c.statusOn(Months.today()), mine);
    }

    /** brandView=true일 때만 배송지를 담는다(그 캠페인의 브랜드 화면) — 본인 화면에는 자기가 넣은 배송지만 */
    ApplicationView view(TesterCampaign.Application a, Long viewer, boolean brandView) {
        TesterCampaign c = campaigns.findById(a.getCampaignId()).orElseThrow();
        boolean show = (brandView && Objects.equals(viewer, c.getBrandId())) || Objects.equals(viewer, a.getUserId());
        Shipping s = show && a.getShipName() != null ? new Shipping(a.getShipName(), a.getShipPhone(), a.getShipAddress()) : null;
        return new ApplicationView(a.getId(), view(c, viewer), publicUsers.of(a.getUserId(), null), a.getAnswers(), a.getStatus(), s, a.getCreatedAt().toString());
    }

    // ───────── 사용자 ─────────

    @Transactional(readOnly = true)
    public RecipeService.PageResult<CampaignView> list(int page, Long uid) {
        LocalDate today = Months.today();
        boolean adult = adult(uid);
        List<TesterCampaign> open = campaigns.findAllByOrderByIdDesc().stream()
                .filter(c -> "RECRUITING".equals(c.statusOn(today)) && !today.isAfter(c.getApplyBy()))
                .filter(c -> products.findById(c.getProductId()).filter(Product::isActive).filter(p -> adult || !adultProduct(p)).isPresent())
                .toList();
        int size = 20, p = Math.max(page, 0);
        return new RecipeService.PageResult<>(open.stream().skip((long) p * size).limit(size).map(c -> view(c, uid)).toList(), p, size, open.size());
    }

    @Transactional(readOnly = true)
    public CampaignView get(long id, Long uid) {
        TesterCampaign c = campaigns.findById(id).orElseThrow(() -> ApiException.notFound("체험단"));
        Product pr = products.findById(c.getProductId()).orElseThrow(() -> ApiException.notFound("체험단"));
        if (adultProduct(pr) && !adult(uid) && !Objects.equals(uid, c.getBrandId())) throw ApiException.adultRequired();
        return view(c, uid);
    }

    @Transactional
    public ApplicationView apply(long id, long uid, List<String> answers) {
        TesterCampaign c = campaigns.findById(id).orElseThrow(() -> ApiException.notFound("체험단"));
        Product pr = products.findById(c.getProductId()).orElseThrow(() -> ApiException.notFound("체험단"));
        if (adultProduct(pr) && !adult(uid)) throw ApiException.adultRequired();
        if (c.getBrandId() == uid) throw ApiException.invalid("내 체험단에는 지원할 수 없어요");
        LocalDate today = Months.today();
        if (!"RECRUITING".equals(c.statusOn(today)) || today.isAfter(c.getApplyBy())) throw ApiException.conflict("모집이 끝난 체험단이에요");
        if (apps.findByCampaignIdAndUserId(id, uid).isPresent()) throw ApiException.conflict("이미 지원했어요");
        List<String> ans = answers == null ? List.of() : answers.stream().map(s -> s == null ? "" : s.trim()).toList();
        if (ans.size() != c.getQuestions().size() || ans.stream().anyMatch(String::isEmpty)) throw ApiException.invalid("질문에 모두 답해 주세요");
        if (ans.stream().anyMatch(s -> s.length() > 500)) throw ApiException.invalid("답은 500자까지예요");
        TesterCampaign.Application a = new TesterCampaign.Application();
        a.setCampaignId(id); a.setUserId(uid); a.setAnswers(new ArrayList<>(ans));
        apps.save(a);
        notifications.notify(c.getBrandId(), "TESTER_APPLICATION", "체험단 지원이 들어왔어요", null, "'{title}'", NotificationService.p("title", c.getTitle()), "/studio/testers/" + id);
        return view(a, uid, false);
    }

    @Transactional(readOnly = true)
    public List<ApplicationView> mine(long uid) { return apps.findByUserIdOrderByIdDesc(uid).stream().map(a -> view(a, uid, false)).toList(); }

    @Transactional
    public ApplicationView shipping(long appId, long uid, Shipping b) {
        TesterCampaign.Application a = apps.findById(appId).filter(x -> x.getUserId() == uid).orElseThrow(() -> ApiException.notFound("내 체험단 지원"));
        TesterCampaign c = campaigns.findById(a.getCampaignId()).orElseThrow();
        if (!"SELECTED".equals(a.getStatus())) throw ApiException.conflict("선정된 뒤에 배송지를 넣을 수 있어요");
        if (c.isShippingPurged() || "ENDED".equals(c.statusOn(Months.today()))) throw ApiException.conflict("끝난 체험단이에요");
        if (b == null) throw ApiException.invalid("배송지를 넣어 주세요");
        String phone = V4.text(b.phone(), "연락처", 20);
        if (!PHONE.matcher(phone).matches()) throw ApiException.invalid("연락처는 숫자와 - 만 써 주세요");
        a.setShipName(V4.text(b.name(), "받는 분", 40));
        a.setShipPhone(phone);
        a.setShipAddress(V4.text(b.address(), "주소", 200));
        return view(a, uid, false);
    }

    @Transactional
    public ReviewView testerReview(long appId, long uid, ReviewInput in) {
        TesterCampaign.Application a = apps.findById(appId).filter(x -> x.getUserId() == uid).orElseThrow(() -> ApiException.notFound("내 체험단 지원"));
        if ("REVIEWED".equals(a.getStatus())) throw ApiException.conflict("이미 리뷰를 남겼어요");
        if (!"SELECTED".equals(a.getStatus())) throw ApiException.conflict("선정된 체험단만 리뷰를 남길 수 있어요");
        TesterCampaign c = campaigns.findById(a.getCampaignId()).orElseThrow();
        if (Months.today().isAfter(c.getReviewBy())) throw ApiException.conflict("리뷰 기한이 지났어요");
        TesterCampaign.Review r = saveReview(c.getProductId(), uid, in, true);
        a.setStatus("REVIEWED");
        if ("SELECTED".equals(c.getStatus())) c.setStatus("REVIEWING");
        return review(r);
    }

    /** 구매자 리뷰: 그 상품을 결제한(취소 안 된) 사람만, 1인 1개 */
    @Transactional
    public ReviewView buyerReview(long productId, long uid, ReviewInput in) {
        products.findById(productId).orElseThrow(() -> ApiException.notFound("상품"));
        String needle = "|" + productId + ":";
        boolean bought = orders.findTop50ByBuyerIdOrderByIdDesc(uid).stream()
                .anyMatch((ShopOrder o) -> "PAID".equals(o.getStatus()) && o.getProductLines() != null && o.getProductLines().contains(needle));
        if (!bought) throw ApiException.forbidden("이 상품을 산 분만 리뷰를 남길 수 있어요");
        return review(saveReview(productId, uid, in, false));
    }

    private TesterCampaign.Review saveReview(long productId, long uid, ReviewInput in, boolean tester) {
        if (reviews.findByProductIdAndUserId(productId, uid).isPresent()) throw ApiException.conflict("이 상품에는 이미 리뷰를 남겼어요(1인 1개)");
        if (in == null || in.rating() == null || in.rating() < 1 || in.rating() > 5) throw ApiException.invalid("별점은 1~5점이에요");
        String text = V4.text(in.text(), "리뷰", 1000);
        if (text.length() < 10) throw ApiException.invalid("리뷰는 10자 이상 써 주세요");
        TesterCampaign.Review r = new TesterCampaign.Review();
        r.setProductId(productId); r.setUserId(uid); r.setRating(in.rating()); r.setText(text); r.setTester(tester);
        if (in.photoUploadId() != null && !in.photoUploadId().isBlank())
            r.setPhotoUrl(storage.urlFor(storage.requireOwned(in.photoUploadId(), uid, tester ? new String[]{"TESTER_REVIEW"} : new String[]{"PRODUCT_REVIEW", "TESTER_REVIEW"})));
        reviews.save(r);
        Product p = products.findById(productId).orElseThrow();
        p.setRatingSum(p.getRatingSum() + in.rating());
        p.setReviewCount(p.getReviewCount() + 1);
        notifications.notify(p.getSellerId(), "PRODUCT_REVIEWED", tester ? "체험단 리뷰가 올라왔어요" : "상품 리뷰가 올라왔어요", null,
                "'{title}' · 별점 {rating}", NotificationService.p("title", p.getTitle(), "rating", in.rating()), "/studio/products");
        return r;
    }

    @Transactional(readOnly = true)
    public RecipeService.PageResult<ReviewView> reviews(long productId, int page) {
        var pg = reviews.findByProductIdOrderByCreatedAtDesc(productId, PageRequest.of(Math.max(page, 0), 20));
        return new RecipeService.PageResult<>(pg.getContent().stream().map(this::review).toList(), pg.getNumber(), pg.getSize(), pg.getTotalElements());
    }

    ReviewView review(TesterCampaign.Review r) {
        String title = products.findById(r.getProductId()).map(Product::getTitle).orElse("상품");
        return new ReviewView(r.getId(), new ProductRef(r.getProductId(), title), publicUsers.of(r.getUserId(), null), r.getRating(), r.getText(),
                r.getPhotoUrl(), r.isTester(), r.getCreatedAt().toString());
    }

    // ───────── 스튜디오(사업자) ─────────

    @Transactional(readOnly = true)
    public List<CampaignView> studioList(long uid) {
        guard.requireBusiness(uid);
        return campaigns.findByBrandIdOrderByIdDesc(uid).stream().map(c -> view(c, uid)).toList();
    }

    @Transactional
    public CampaignView create(long uid, CampaignInput in) {
        guard.requireBusiness(uid);
        if (in == null || in.productId() == null) throw ApiException.invalid("체험할 상품을 골라 주세요");
        Product pr = products.findById(in.productId()).filter(p -> p.getSellerId() == uid).orElseThrow(() -> ApiException.notFound("내 상품"));
        if (!pr.isActive()) throw ApiException.conflict("판매 중인 상품만 체험단을 열 수 있어요");
        TesterCampaign c = new TesterCampaign();
        c.setBrandId(uid); c.setProductId(pr.getId());
        c.setTitle(V4.text(in.title(), "제목", 120));
        c.setDescription(V4.text(in.description(), "설명", 2000));
        if (in.slots() == null || in.slots() < 1 || in.slots() > 100) throw ApiException.invalid("모집 인원은 1~100명이에요");
        c.setSlots(in.slots());
        LocalDate applyBy = V4.date(in.applyBy(), "지원 마감일"), reviewBy = V4.date(in.reviewBy(), "리뷰 기한");
        if (applyBy.isBefore(Months.today())) throw ApiException.invalid("지원 마감일은 오늘 이후여야 해요");
        if (!reviewBy.isAfter(applyBy)) throw ApiException.invalid("리뷰 기한은 지원 마감일 뒤여야 해요");
        c.setApplyBy(applyBy); c.setReviewBy(reviewBy);
        List<String> qs = in.questions() == null ? List.of() : in.questions().stream().filter(s -> s != null && !s.isBlank()).map(String::trim).toList();
        if (qs.size() > 3 || qs.stream().anyMatch(s -> s.length() > 200)) throw ApiException.invalid("질문은 3개, 한 줄 200자까지예요");
        c.setQuestions(new ArrayList<>(qs));
        return view(campaigns.save(c), uid);
    }

    @Transactional(readOnly = true)
    public List<ApplicationView> applicants(long uid, long id) {
        TesterCampaign c = own(uid, id);
        return apps.findByCampaignIdOrderByIdAsc(c.getId()).stream().map(a -> view(a, uid, true)).toList();
    }

    @Transactional
    public CampaignView select(long uid, long id, List<Long> applicationIds) {
        TesterCampaign c = own(uid, id);
        if (!"RECRUITING".equals(c.statusOn(Months.today()))) throw ApiException.conflict("모집 중인 체험단만 선정할 수 있어요");
        Set<Long> pick = new HashSet<>(applicationIds == null ? List.of() : applicationIds);
        if (pick.isEmpty()) throw ApiException.invalid("선정할 지원자를 골라 주세요");
        if (pick.size() > c.getSlots()) throw ApiException.invalid("모집 인원(" + c.getSlots() + "명)보다 많이 고를 수 없어요");
        List<TesterCampaign.Application> all = apps.findByCampaignIdOrderByIdAsc(id);
        Set<Long> ids = new HashSet<>(all.stream().map(TesterCampaign.Application::getId).toList());
        if (!ids.containsAll(pick)) throw ApiException.invalid("이 체험단의 지원자만 고를 수 있어요");
        for (TesterCampaign.Application a : all) {
            boolean chosen = pick.contains(a.getId());
            a.setStatus(chosen ? "SELECTED" : "NOT_SELECTED");
            if (chosen) notifications.notify(a.getUserId(), "TESTER_SELECTED", "체험단에 선정됐어요", null,
                    "'{title}' · 배송지를 넣어 주세요(브랜드만 보고, 끝나고 30일 뒤 지워요)", NotificationService.p("title", c.getTitle()), "/me/testers");
        }
        c.setStatus("SELECTED");
        return view(c, uid);
    }

    private TesterCampaign own(long uid, long id) {
        guard.requireBusiness(uid);
        return campaigns.findById(id).filter(c -> c.getBrandId() == uid).orElseThrow(() -> ApiException.notFound("내 체험단"));
    }

    @Transactional(readOnly = true)
    public List<CampaignView> masterList() { return campaigns.findAllByOrderByIdDesc().stream().map(c -> view(c, null)).toList(); }

    /** 브랜드 분석용: 그해 체험단 무상 제공 상품 가치(선정 인원 × 상품 가격) */
    @Transactional(readOnly = true)
    public long spend(long brandId, int year) {
        long sum = 0;
        for (TesterCampaign c : campaigns.findByBrandIdOrderByIdDesc(brandId)) {
            if (c.getApplyBy().getYear() != year) continue;
            long price = products.findById(c.getProductId()).map(Product::getPriceKrw).orElse(0L);
            sum += price * apps.countByCampaignIdAndStatusIn(c.getId(), List.of("SELECTED", "REVIEWED"));
        }
        return sum;
    }

    // ───────── 배송지 삭제(스케줄러) ─────────

    /** 리뷰 기한 30일이 지난 캠페인의 배송지를 지운다. 돌려준 값 = 지운 캠페인 수 */
    @Transactional
    public int purgeShipping(LocalDate today) {
        int n = 0;
        for (TesterCampaign c : campaigns.purgeDue(today.minusDays(30))) {
            for (TesterCampaign.Application a : apps.findByCampaignIdOrderByIdAsc(c.getId())) {
                a.setShipName(null); a.setShipPhone(null); a.setShipAddress(null);
            }
            c.setShippingPurged(true);
            c.setStatus("ENDED");
            n++;
        }
        return n;
    }
}
