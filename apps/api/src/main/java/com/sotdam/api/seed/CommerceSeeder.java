package com.sotdam.api.seed;

import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.live.Live;
import com.sotdam.api.magazine.MagazineService;
import com.sotdam.api.promo.Promotion;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.sponsor.SponsorBrief;
import com.sotdam.api.tester.TesterCampaign;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * v4 S1 개발용 시드: 라이브 2개 · 판촉 쿠폰 1개 · 협찬 공고 1개 · 체험단 1개 · 매거진 1호 · 레시피 지역·도구 · 주방용품·바코드.
 * 결제·원장·알림은 만들지 않는다(다른 테스트의 정산·알림 수에 영향 없게). 문장은 모두 이 프로젝트를 위해 새로 쓴 것.
 */
@Component
@Order(60)
@ConditionalOnProperty(name = "sotdam.seed.enabled", havingValue = "true")
public class CommerceSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(CommerceSeeder.class);
    static final String ISSUE_SLUG = "winter-table";

    private final UserRepository users;
    private final RecipeRepository recipes;
    private final CommerceRepos.Products products;
    private final Live.Repo lives;
    private final Promotion.Repo promotions;
    private final SponsorBrief.Repo briefs;
    private final TesterCampaign.Repo testers;
    private final MagazineService.Repo magazine;

    public CommerceSeeder(UserRepository users, RecipeRepository recipes, CommerceRepos.Products products, Live.Repo lives, Promotion.Repo promotions,
                          SponsorBrief.Repo briefs, TesterCampaign.Repo testers, MagazineService.Repo magazine) {
        this.users = users;
        this.recipes = recipes;
        this.products = products;
        this.lives = lives;
        this.promotions = promotions;
        this.briefs = briefs;
        this.testers = testers;
        this.magazine = magazine;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (magazine.existsById(ISSUE_SLUG) || lives.count() > 0) return; // 이미 넣음
        User creator = user("creator@sotdam.dev"), baker = user("baker@sotdam.dev"), biz = user("business@sotdam.dev"), mill = user("nuruk@sotdam.dev");
        if (creator == null || baker == null || biz == null) { log.info("기본 시드가 없어 v4 커머스 시드를 건너뜀"); return; }

        regionsAndTools();
        Product clothSet = product(biz, "면보·발효통 세트");
        Product nuruk = product(biz, "전통 누룩 500g");
        Product millNuruk = mill == null ? null : product(mill, "우리밀 막누룩 1kg");
        kitchenware(biz, clothSet, nuruk, millNuruk);
        lives(creator, baker);
        if (millNuruk != null) promotion(mill, millNuruk);
        brief(biz, nuruk);
        if (clothSet != null) tester(biz, clothSet);
        issue();
        log.info("v4 커머스 시드 완료(라이브·쿠폰·협찬·체험단·매거진·지역·도구)");
    }

    private User user(String email) { return users.findByEmailIgnoreCase(email).orElse(null); }

    private Product product(User seller, String title) {
        if (seller == null) return null;
        return products.findBySellerIdOrderByIdDesc(seller.getId()).stream().filter(p -> title.equals(p.getTitle())).findFirst().orElse(null);
    }

    private Optional<Recipe> recipe(String slug) { return recipes.findBySlug(slug); }

    private void regionsAndTools() {
        Map<String, String> regions = Map.of("doenjang-stew", "경상도", "white-kimchi", "평안도", "home-makgeolli", "경기도",
                "egg-yolk-carbonara", "Lazio", "soft-butter-omelette", "Normandie", "pan-seared-duck-breast", "Gascogne");
        regions.forEach((slug, region) -> recipe(slug).ifPresent(r -> r.setRegion(region)));
        Map<String, List<String>> tools = Map.of(
                "kimchi-fried-rice", List.of("프라이팬", "뒤집개"),
                "doenjang-stew", List.of("뚝배기", "도마", "칼"),
                "salt-butter-roll", List.of("오븐", "스크래퍼", "밀대"),
                "country-sourdough", List.of("무쇠 냄비", "스크래퍼", "발효 바구니"),
                "home-makgeolli", List.of("찜기", "발효통", "면보"),
                "white-kimchi", List.of("김치통", "큰 볼"),
                "soft-butter-omelette", List.of("코팅 팬", "실리콘 주걱"));
        tools.forEach((slug, list) -> recipe(slug).ifPresent(r -> r.toolList(list)));
    }

    private void kitchenware(User biz, Product clothSet, Product nuruk, Product millNuruk) {
        if (clothSet != null) { clothSet.setTools("|면보|발효통|"); clothSet.setBarcode("8809990000021"); }
        if (nuruk != null) nuruk.setBarcode("8809990000014");
        if (millNuruk != null) millNuruk.setBarcode("8809990000038");
        newKitchenware(biz, "무쇠 냄비 24cm", 89_000, List.of("무쇠 냄비", "냄비"), "8809990000045");
        newKitchenware(biz, "스테인리스 반죽 스크래퍼", 7_500, List.of("스크래퍼"), "8809990000052");
    }

    private void newKitchenware(User seller, String title, long price, List<String> tools, String barcode) {
        if (product(seller, title) != null) return;
        Product p = new Product();
        p.setSellerId(seller.getId()); p.setTitle(title); p.setPriceKrw(price); p.setCategory("KITCHENWARE"); p.setAdultOnly(false); p.setStock(40);
        p.setTools("|" + String.join("|", tools) + "|"); p.setBarcode(barcode); p.setReviewStatus("APPROVED"); p.setActive(true);
        products.save(p);
    }

    private static Instant at(int daysFromToday, int hour) {
        return Months.today().plusDays(daysFromToday).atTime(LocalTime.of(hour, 0)).atZone(Months.KST).toInstant();
    }

    private void lives(User creator, User baker) {
        Live a = new Live();
        a.setCreatorId(creator.getId());
        a.setTitle("김장 전에 배우는 배추 절이기와 소 버무리기");
        a.setSummary("배추를 고르는 법부터 소금물 농도, 절임 시간을 화면으로 함께 확인해요. 마스터 패스 회원은 무료로 들어올 수 있고, "
                + "끝나면 질문을 모아 답해 드려요.");
        a.setStartsAt(at(3, 20)); a.setMinutes(60); a.setPriceKrw(9_900); a.setIncludedInMaster(true); a.setLevel("EASY");
        a.setStreamUrl("https://live.sotdam.example/hansot/kimjang");
        lives.save(a);

        Live b = new Live();
        b.setCreatorId(baker.getId());
        b.setTitle("사워도우 첫 반죽부터 굽기까지, 90분 실시간 수업");
        b.setSummary("발효종 상태 보는 법, 접기 타이밍, 냄비에 굽는 순서를 실시간으로 보여 드려요. 수업이 끝나면 다시 보기를 올려 드려요.");
        b.setStartsAt(at(7, 19)); b.setMinutes(90); b.setPriceKrw(19_900); b.setIncludedInMaster(false); b.setCapacity(100); b.setLevel("MEDIUM");
        b.setStreamUrl("https://live.sotdam.example/flourlab/sourdough");
        lives.save(b);
    }

    private void promotion(User mill, Product millNuruk) {
        Promotion p = new Promotion();
        p.setBrandId(mill.getId()); p.setProductId(millNuruk.getId());
        p.setTitle("막누룩 2,000원 할인");
        p.setDiscountKrw(2_000); p.setMinQty(1); p.setQuantity(200);
        p.setStartsAt(Instant.now().minus(Duration.ofDays(1))); p.setEndsAt(at(30, 23));
        p.setStatus("ACTIVE");
        promotions.save(p);
    }

    private void brief(User biz, Product nuruk) {
        SponsorBrief b = new SponsorBrief();
        b.setBrandId(biz.getId());
        b.setTitle("우리 누룩으로 빚는 겨울 막걸리 레시피를 찾아요");
        b.setDescription("솔뫼 양조장의 전통 누룩으로 집에서 따라 할 수 있는 막걸리·식혜·누룩빵 레시피를 만들어 주실 크리에이터를 모십니다. "
                + "누룩은 보내 드리고, 레시피에는 '광고' 표시가 함께 붙어요.");
        b.setProductId(nuruk == null ? null : nuruk.getId());
        b.setCategory("FERMENTATION");
        b.setFeeKrw(300_000); b.setSlots(3);
        LocalDate today = Months.today();
        b.setApplyBy(today.plusDays(14)); b.setDeliverBy(today.plusDays(35));
        b.setRequirements(new ArrayList<>(List.of("누룩 사용량과 온도를 숫자로 적어 주세요", "과정 사진 6장 이상", "증류 과정은 넣지 않아요")));
        briefs.save(b);
    }

    private void tester(User biz, Product clothSet) {
        TesterCampaign c = new TesterCampaign();
        c.setBrandId(biz.getId()); c.setProductId(clothSet.getId());
        c.setTitle("면보·발효통 세트 체험단 10명 모집");
        c.setDescription("막걸리나 식혜를 빚어 보고 싶은 분께 면보와 발효통 세트를 보내 드려요. 써 보시고 솔직한 리뷰를 남겨 주세요. "
                + "리뷰에는 '체험단' 표시가 붙어요.");
        c.setSlots(10);
        LocalDate today = Months.today();
        c.setApplyBy(today.plusDays(10)); c.setReviewBy(today.plusDays(30));
        c.setQuestions(new ArrayList<>(List.of("집에서 발효 음식을 만들어 본 적이 있나요?", "세트로 처음 만들어 보고 싶은 것은 무엇인가요?")));
        testers.save(c);
    }

    private void issue() {
        List<MagazineService.SectionInput> sections = List.of(
                new MagazineService.SectionInput("뜨끈한 국물 한 그릇",
                        "찬 바람이 불면 냄비에 된장 한 숟가락을 풀어 보세요. 감자와 애호박만 있어도 국물이 금방 깊어져요. "
                                + "이번 달에는 멸치 육수 없이 물로 끓이는 방법을 골랐어요. 감자를 먼저 넣고 끓기 시작한 뒤 5분을 기다리는 것이 핵심이에요.",
                        ids("doenjang-stew", "kimchi-fried-rice"), List.of("heat-control", "knife-basics")),
                new MagazineService.SectionInput("김장철, 맵지 않은 김치도 함께",
                        "고춧가루를 넣지 않는 백김치는 아이와 함께 먹기 좋아요. 배추를 절일 때 소금물 농도를 재 두면 해마다 같은 맛을 낼 수 있어요. "
                                + "절임 시간과 소금 양을 기록해 두는 습관을 이번 겨울에 시작해 보세요.",
                        ids("white-kimchi"), List.of("kimchi-salinity", "sanitizing-jars")),
                new MagazineService.SectionInput("주말에 굽는 빵",
                        "시간이 넉넉한 주말에는 천연 발효종으로 빵을 구워 보세요. 반죽을 30분마다 접어 주고, 냉장고에서 하룻밤 재우면 "
                                + "평일 아침에 바로 구울 수 있어요. 처음이라면 소금빵부터 시작해도 좋아요.",
                        ids("country-sourdough", "salt-butter-roll"), List.of("stretch-and-fold", "sourdough-starter")));
        MagazineService.Issue i = new MagazineService.Issue();
        i.setSlug(ISSUE_SLUG);
        i.setTitle("겨울 식탁 — 국물, 김장, 주말 빵");
        i.setMonth(Months.currentYm());
        i.setIntro("이번 호는 추운 계절에 자주 찾게 되는 국물 요리와 김장, 그리고 주말에 천천히 굽는 빵을 모았어요.");
        i.setSectionsJson(Json.write(sections));
        i.setPublished(true);
        i.setPublishedAt(Instant.now());
        magazine.save(i);
    }

    private List<Long> ids(String... slugs) {
        List<Long> out = new ArrayList<>();
        for (String s : slugs) recipe(s).ifPresent(r -> out.add(r.getId()));
        return out;
    }
}
