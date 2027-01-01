package com.sotdam.api.seed;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.billing.BillingService;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.CommerceService;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.Months;
import com.sotdam.api.course.ClassCourse;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.experience.Experience;
import com.sotdam.api.experience.ExperienceService;
import com.sotdam.api.recipe.Engagement;
import com.sotdam.api.recipe.EngagementRepository;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos.Ingredient;
import com.sotdam.api.recipe.RecipeDtos.Nutrition;
import com.sotdam.api.recipe.RecipeDtos.Step;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 개발용 시드. 레시피 문장은 이 프로젝트를 위해 새로 쓴 것이며(외부 사이트 복제 없음), 영양값은 추정치 예시다.
 * 지난달 구독·참여 데이터를 함께 넣어 슈퍼 마스터가 바로 '지난달 마감'을 시연할 수 있다.
 */
@Component
@org.springframework.core.annotation.Order(10) // v3 시드(20·30·40)는 이 뒤에 돈다
@ConditionalOnProperty(name = "sotdam.seed.enabled", havingValue = "true")
public class DataSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);
    public static final String PASSWORD = "sotdam1234!";

    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final RecipeRepository recipes;
    private final PasswordEncoder encoder;
    private final BillingService billing;
    private final EngagementRepository engagements;
    private final ClassCourseRepository classes;
    private final ExperienceService.Experiences experiences;
    private final ExperienceService.Slots slots;
    private final ExperienceService experienceService;
    private final CommerceRepos.Products products;
    private final CommerceService commerce;
    private final AdRepos.Campaigns campaigns;

    public DataSeeder(UserRepository users, CreatorProfileRepository profiles, RecipeRepository recipes, PasswordEncoder encoder,
                      BillingService billing, EngagementRepository engagements, ClassCourseRepository classes,
                      ExperienceService.Experiences experiences, ExperienceService.Slots slots, ExperienceService experienceService,
                      CommerceRepos.Products products, CommerceService commerce, AdRepos.Campaigns campaigns) {
        this.users = users;
        this.profiles = profiles;
        this.recipes = recipes;
        this.encoder = encoder;
        this.billing = billing;
        this.engagements = engagements;
        this.classes = classes;
        this.experiences = experiences;
        this.slots = slots;
        this.experienceService = experienceService;
        this.products = products;
        this.commerce = commerce;
        this.campaigns = campaigns;
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.course.ClassLesson.Repo lessons;

    @org.springframework.beans.factory.annotation.Autowired
    private SeedAccounts seed;

    private void lessons(ClassCourse c, List<String> titles, int minutesEach) {
        int i = 1;
        for (String t : titles) {
            var l = new com.sotdam.api.course.ClassLesson();
            l.setCourseId(c.getId()); l.setOrd(i); l.setTitle(t); l.setMinutes(minutesEach); l.setPreview(i == 1);
            lessons.save(l);
            i++;
        }
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        // 운영 DB는 파일이라 재시작해도 남는다 → 콘텐츠 작성자 계정이 있으면 이미 넣은 것 (첫 마스터 계정이 먼저 생겨도 콘텐츠는 넣는다)
        if (users.findByEmailIgnoreCase("creator@sotdam.dev").isPresent()) return;
        boolean demo = seed.demo();
        // 시연용 계정(알려진 비밀번호)은 개발에서만. 운영(sotdam.seed.demo-accounts=false)은 아래 콘텐츠 작성자만, 그것도 무작위 비밀번호로 잠근다
        User master = demo ? user("master@sotdam.dev", "운영 마스터", "USER,ADMIN,SUPER_MASTER", true) : null;
        User member = demo ? user("user@sotdam.dev", "김요리", "USER", true) : null;
        User free = demo ? user("free@sotdam.dev", "이초보", "USER", false) : null;
        User creator = user("creator@sotdam.dev", "한솥 셰프", "USER,CREATOR", true);
        User baker = user("baker@sotdam.dev", "밀가루 연구소", "USER,CREATOR", true);
        User biz = user("business@sotdam.dev", "솔뫼 양조장", "USER,BUSINESS", true);
        profile(creator, "hansot", "INDIVIDUAL", true, true, null, null);
        profile(baker, "flourlab", "INDIVIDUAL", false, true, null, null);
        profile(biz, "solmoe", "BUSINESS", true, false, "1234567890", "전통주 제조면허(예시) 제2026-001호");

        Recipe kimchi = recipe(creator, "kimchi-fried-rice", "김치볶음밥", "KR", "COOKING", "EASY", 15, 2, "FREE", null, true,
                "잘 익은 김치와 찬밥만 있으면 15분이면 돼요.",
                List.of(ing("밥", "2공기", 420.0), ing("김치", "1컵", 150.0), ing("달걀", "2개", 100.0), ing("대파", "1/2대", 30.0), ing("식용유", "1숟가락", 12.0), ing("참기름", "1작은술", 4.0)),
                List.of(step("대파를 송송 썰어요.", List.of("대파"), null, null, "KNIFE"),
                        step("팬에 기름을 두르고 대파를 1분 볶아요.", List.of("식용유", "대파"), 60, "파 기름", "FIRE"),
                        step("김치를 넣고 3분 동안 볶아요.", List.of("김치"), 180, "김치 볶기", "FIRE"),
                        step("밥을 넣고 김치와 골고루 섞어요.", List.of("밥"), null, null),
                        step("다른 팬에 달걀 프라이를 해요.", List.of("달걀"), 120, "달걀 프라이", "HOT"),
                        step("그릇에 담고 참기름을 두른 뒤 달걀을 올려요.", List.of("참기름"), null, null)),
                null, new Nutrition(620, 92, 18, 19, 1450, "추정치 · 식약처 식품영양성분DB 기준 계산 예시"));
        Recipe doenjang = recipe(creator, "doenjang-stew", "된장찌개", "KR", "COOKING", "EASY", 25, 2, "FREE", null, true,
                "멸치 육수 없이 물로도 깊은 맛을 내는 집 된장찌개예요.",
                List.of(ing("된장", "2숟가락", 36.0), ing("두부", "1/2모", 150.0), ing("애호박", "1/3개", 100.0), ing("감자", "1개", 150.0), ing("양파", "1/2개", 100.0), ing("물", "3컵", 600.0)),
                List.of(step("감자·애호박·양파·두부를 한입 크기로 썰어요.", List.of("감자", "애호박", "양파", "두부"), null, null, "KNIFE"),
                        step("냄비에 물을 붓고 된장을 풀어요.", List.of("물", "된장"), null, null),
                        step("감자를 넣고 끓기 시작하면 5분 더 끓여요.", List.of("감자"), 300, "감자 익히기", "FIRE", "HOT"),
                        step("애호박·양파·두부를 넣고 5분 끓여요.", List.of("애호박", "양파", "두부"), 300, "찌개 끓이기", "HOT")),
                null, null);
        Recipe saltbread = recipe(baker, "salt-butter-roll", "소금빵", "KR", "BAKING", "MEDIUM", 180, 8, "FREE", null, true,
                "버터를 말아 구워 바닥이 바삭한 빵이에요.",
                List.of(ing("강력분", "3컵", 300.0), ing("물", "1컵", 195.0), ing("인스턴트 이스트", "1작은술", 4.0), ing("설탕", "1숟가락", 15.0), ing("소금", "1작은술", 6.0), ing("버터", "8조각", 80.0)),
                List.of(step("버터를 뺀 재료를 모두 섞어 10분 치대요.", List.of("강력분", "물", "이스트", "설탕", "소금"), 600, "반죽 치대기"),
                        step("따뜻한 곳에서 1시간 두어요.", List.of(), 3600, "1차 발효"),
                        step("8개로 나눠 길쭉한 물방울 모양으로 밀어요.", List.of(), null, null),
                        step("버터 한 조각을 넣고 돌돌 말아요.", List.of("버터"), null, null),
                        step("30분 더 두었다가 위에 소금을 조금 뿌려요.", List.of("소금"), 1800, "2차 발효"),
                        step("200℃ 오븐에서 15분 구워요.", List.of(), 900, "굽기", "HOT")),
                Map.of("베이커스 퍼센트", "물 65% · 이스트 1.3% · 설탕 5% · 소금 2%", "희망 반죽 온도", "26℃"), null);
        Recipe sourdough = recipe(baker, "country-sourdough", "시골 사워도우", "FR", "BAKING", "CHALLENGE", 1440, 1, "PREMIUM", null, true,
                "천연 발효종으로 하루에 걸쳐 굽는 빵이에요.",
                List.of(ing("강력분", "4컵", 450.0), ing("통밀가루", "1/2컵", 50.0), ing("물", "1과 1/2컵", 375.0), ing("발효종", "1/2컵", 100.0), ing("소금", "2작은술", 10.0)),
                List.of(step("밀가루와 물만 섞어 1시간 쉬게 해요.", List.of("강력분", "통밀가루", "물"), 3600, "오토리즈"),
                        step("발효종과 소금을 넣고 잘 섞어요.", List.of("발효종", "소금"), null, null),
                        step("30분마다 반죽을 접어 주기를 4번 해요.", List.of(), 1800, "접기"),
                        step("둥글게 모양을 잡아 냉장고에서 하룻밤 두어요.", List.of(), null, null),
                        step("뚜껑 있는 냄비에 넣어 250℃에서 20분 구워요.", List.of(), 1200, "뚜껑 덮고 굽기", "HOT"),
                        step("뚜껑을 열고 230℃에서 20분 더 구워요.", List.of(), 1200, "뚜껑 열고 굽기", "HOT")),
                Map.of("수화율", "75%", "발효종 비율", "20%", "온도별 1차 발효", "24℃ 5시간 / 27℃ 4시간"), null);
        Recipe omelette = recipe(creator, "soft-butter-omelette", "부드러운 버터 오믈렛", "FR", "COOKING", "MEDIUM", 10, 1, "FREE", null, false,
                "약한 불에서 계속 저어 속이 촉촉한 오믈렛이에요.",
                List.of(ing("달걀", "3개", 150.0), ing("버터", "1숟가락", 12.0), ing("소금", "한 꼬집", 1.0)),
                List.of(step("달걀에 소금을 넣고 잘 풀어요.", List.of("달걀", "소금"), null, null),
                        step("약한 불에 버터를 녹여요.", List.of("버터"), null, null, "FIRE"),
                        step("달걀을 붓고 젓가락으로 계속 저어요.", List.of(), 60, "저으며 익히기", "HOT"),
                        step("반쯤 익으면 한쪽으로 접어 그릇에 옮겨요.", List.of(), null, null)),
                null, null);
        Recipe carbonara = recipe(creator, "egg-yolk-carbonara", "달걀노른자 카르보나라", "IT", "COOKING", "MEDIUM", 20, 2, "PREMIUM", null, true,
                "생크림 없이 노른자와 치즈로 만드는 방식이에요.",
                List.of(ing("스파게티", "2인분", 200.0), ing("달걀노른자", "3개", 54.0), ing("경성 치즈", "1/2컵", 40.0), ing("베이컨", "4줄", 80.0), ing("후추", "조금", 1.0)),
                List.of(step("물을 끓여 소금을 넣고 면을 8분 삶아요.", List.of("스파게티"), 480, "면 삶기", "HOT"),
                        step("노른자와 치즈를 섞어 두어요.", List.of("달걀노른자", "경성 치즈"), null, null),
                        step("베이컨을 바삭하게 구워요.", List.of("베이컨"), 240, "베이컨 굽기", "FIRE"),
                        step("불을 끄고 면과 면수 3숟가락을 넣어요.", List.of(), null, null),
                        step("노른자 소스를 넣고 빠르게 섞어요.", List.of(), null, null),
                        step("후추를 뿌려 바로 먹어요.", List.of("후추"), null, null)),
                null, null);
        Recipe oyako = recipe(creator, "chicken-egg-rice-bowl", "닭고기 달걀 덮밥", "JP", "COOKING", "EASY", 20, 1, "FREE", null, false,
                "간장 국물에 닭과 달걀을 졸여 밥에 올려요.",
                List.of(ing("닭다리살", "1쪽", 150.0), ing("달걀", "2개", 100.0), ing("양파", "1/4개", 50.0), ing("간장", "2숟가락", 30.0), ing("설탕", "1숟가락", 12.0), ing("물", "1/2컵", 100.0), ing("밥", "1공기", 210.0)),
                List.of(step("닭고기와 양파를 한입 크기로 썰어요.", List.of("닭다리살", "양파"), null, null, "KNIFE", "RAW_MEAT"),
                        step("작은 팬에 물·간장·설탕을 넣고 끓여요.", List.of("물", "간장", "설탕"), null, null, "FIRE"),
                        step("닭고기와 양파를 넣고 5분 졸여요.", List.of(), 300, "닭 졸이기", "HOT"),
                        step("풀어 둔 달걀을 둘러 붓고 뚜껑을 덮어 1분 익혀요.", List.of("달걀"), 60, "달걀 익히기"),
                        step("밥 위에 미끄러지듯 올려요.", List.of("밥"), null, null)),
                null, null);
        Recipe duck = recipe(creator, "pan-seared-duck-breast", "팬에 굽는 오리 가슴살과 체리 소스", "FR", "COOKING", "CHALLENGE", 45, 2, "PAID", 4_900L, true,
                "레스토랑처럼 껍질은 바삭하고 속은 분홍빛으로 굽는 방법이에요.",
                List.of(ing("오리 가슴살", "2쪽", 400.0), ing("체리", "1컵", 150.0), ing("레드와인 식초", "2숟가락", 30.0), ing("꿀", "1숟가락", 20.0), ing("소금", "조금", 3.0)),
                List.of(step("껍질에 칼집을 바둑판 모양으로 내요.", List.of("오리 가슴살"), null, null, "KNIFE", "RAW_MEAT"),
                        step("차가운 팬에 껍질이 아래로 가게 올리고 약한 불에서 12분 구워요.", List.of(), 720, "껍질 굽기", "FIRE"),
                        step("뒤집어서 3분 더 구워요.", List.of(), 180, "살 굽기", "HOT"),
                        step("꺼내서 8분 쉬게 해요.", List.of(), 480, "레스팅"),
                        step("팬에 체리·식초·꿀을 넣고 반으로 줄 때까지 졸여요.", List.of("체리", "레드와인 식초", "꿀"), 300, "소스 졸이기", "HOT"),
                        step("고기를 비스듬히 썰어 소스와 함께 담아요.", List.of(), null, null, "KNIFE")),
                Map.of("심부 온도", "57℃(미디엄 레어)", "플레이팅", "소스를 먼저 깔고 고기를 부채꼴로"), null);
        Recipe makgeolli = recipe(biz, "home-makgeolli", "집에서 빚는 막걸리(단양주)", "KR", "FERMENTATION", "MEDIUM", 60, 1, "FREE", null, true,
                "쌀·누룩·물로 일주일 동안 빚는 가장 기본적인 막걸리예요. 증류는 하지 않아요.",
                List.of(ing("멥쌀", "6컵", 1000.0), ing("누룩", "1컵", 100.0), ing("물", "6컵", 1200.0)),
                List.of(step("쌀을 깨끗이 씻어 3시간 불려요.", List.of("멥쌀"), null, null),
                        step("쌀을 쪄서 손으로 만질 수 있을 만큼 식혀요.", List.of(), 2400, "고두밥 찌기", "HOT"),
                        step("소독한 통에 밥·누룩·물을 넣고 고루 섞어요.", List.of("누룩", "물"), null, null, "ALCOHOL"),
                        step("뚜껑을 살짝 덮고 서늘한 곳에 두어요.", List.of(), null, null, "ALCOHOL"),
                        step("처음 이틀은 하루 두 번 저어 줘요.", List.of(), null, null, "ALCOHOL"),
                        step("7일째 면보로 걸러 냉장 보관해요.", List.of(), null, null, "ALCOHOL")),
                Map.of("timeline", "0:재료 섞기|1:아침저녁으로 저어 주기|2:아침저녁으로 저어 주기|7:면보로 걸러요",
                        "배합", "쌀 100 : 누룩 10 : 물 120", "적정 온도", "22~25℃", "안전", "판매하려면 주류 제조면허가 필요해요"), null);
        Recipe baekkimchi = recipe(creator, "white-kimchi", "백김치", "KR", "FERMENTATION", "MEDIUM", 120, 6, "FREE", null, false,
                "고춧가루 없이 시원하게 익히는 김치예요. 아이도 먹을 수 있어요.",
                List.of(ing("배추", "1포기", 2000.0), ing("굵은 소금", "1컵", 200.0), ing("배", "1/2개", 200.0), ing("무", "1/4개", 300.0), ing("마늘", "5쪽", 25.0), ing("생강", "1톨", 10.0)),
                List.of(step("배추를 반으로 갈라 소금을 뿌려 4시간 절여요.", List.of("배추", "굵은 소금"), 14400, "배추 절이기", "KNIFE"),
                        step("절인 배추를 세 번 헹궈 물기를 빼요.", List.of(), null, null),
                        step("무와 배를 얇게 채 썰어요.", List.of("무", "배"), null, null, "KNIFE"),
                        step("배춧잎 사이에 채소를 넣고 통에 담아요.", List.of(), null, null),
                        step("소금물을 자작하게 붓고 실온에서 하루 익혀요.", List.of(), null, null)),
                Map.of("timeline", "0:통에 담기|1:냉장고로 옮기기|4:맛보고 먹기 시작"), null);

        // 클래스
        ClassCourse knife = classCourse(creator, "기초 칼질 4주", 8, 96, 39_000, "EASY", true, "채썰기부터 다지기까지, 손을 지키며 빠르게.");
        ClassCourse sour = classCourse(baker, "사워도우 마스터 과정", 12, 240, 89_000, "CHALLENGE", true, "발효종 만들기부터 굽기 스케줄까지.");
        lessons(knife, List.of("칼 잡는 법과 손 지키기", "채썰기", "깍둑썰기", "다지기", "어슷썰기", "돌려 깎기", "생선 손질 기초", "빠르게, 고르게"), 12);
        lessons(sour, List.of("발효종 시작하기", "발효종 먹이 주기", "밀가루 고르기", "수화율 이해하기", "오토리즈", "접기", "1차 발효 읽기",
                "모양 잡기", "냉장 발효", "칼집 내기", "냄비로 굽기", "하루 일정 짜기"), 20);

        // 체험(성인)
        Experience tour = new Experience();
        tour.setHostId(biz.getId()); tour.setTitle("막걸리 빚기 체험과 양조장 견학"); tour.setRegion("경기 양평"); tour.setPriceKrw(35_000);
        tour.setTotalMinutes(120); tour.setAdultOnly(true); tour.setSummary("고두밥 찌기부터 내 막걸리 한 병 담아 가기까지.");
        experiences.save(tour);
        for (int d = 7; d <= 21; d += 7) {
            Experience.Slot s = new Experience.Slot();
            s.setExperienceId(tour.getId()); s.setStartsAt(Instant.now().plus(Duration.ofDays(d)).truncatedTo(java.time.temporal.ChronoUnit.HOURS)); s.setCapacity(12);
            slots.save(s);
        }

        // 상품(중개)
        Product nuruk = product(biz, "전통 누룩 500g", 9_000, "FOOD", false, 100, makgeolli.getId());
        product(biz, "솔뫼 생막걸리 750ml ×2", 16_000, "TRADITIONAL_LIQUOR", true, 50, null);
        product(biz, "면보·발효통 세트", 24_000, "KITCHENWARE", false, 30, makgeolli.getId());

        if (!demo) {
            log.info("콘텐츠 시드 완료(운영): 작성자 계정 3개(로그인 불가), 레시피 {}개 — 시연 계정 · 광고 · 거래는 넣지 않음", recipes.count());
            return;
        }

        // 광고 캠페인(시연용)
        campaign(biz, "누룩 체험 패키지", "FEED", "CPM", 30_000, 300_000, "집에서 막걸리 빚기, 누룩부터 시작해요", null, nuruk.getId(), "ACTIVE");
        campaign(biz, "막걸리 레시피 요리 완료", "FEED", "CPCOOK", 20_000, 200_000, "첫 막걸리 빚기 도전", makgeolli.getId(), null, "PENDING");

        // ─── 지난달 매출·참여(마감 시연용) ───
        String prev = YearMonth.now(Months.KST).minusMonths(1).toString();
        Instant prevPaid = YearMonth.parse(prev).atDay(3).atStartOfDay(Months.KST).toInstant();
        billing.recordSubscriptionPayment(member.getId(), "PLUS", "MONTHLY", "WEB_PG", 5_900, "seed-prev-plus", prevPaid);
        billing.recordSubscriptionPayment(master.getId(), "MASTER", "YEARLY", "APPLE", 129_000, "seed-prev-master", prevPaid);
        backdated(member, kimchi, "COOK_COMPLETE", 10, prev);
        backdated(member, kimchi, "SAVE", 3, prev);
        backdated(member, saltbread, "COOK_COMPLETE", 10, prev);
        backdated(member, sourdough, "QUALIFIED_VIEW", 1, prev);
        backdated(member, makgeolli, "SAVE", 3, prev);
        backdated(master, carbonara, "COOK_COMPLETE", 10, prev);

        // ─── 이번 달 거래 ───
        billing.recordSubscriptionPayment(member.getId(), "PLUS", "MONTHLY", "WEB_PG", 5_900, "seed-cur-plus", Months.agoThisMonth(Instant.now(), Duration.ofHours(1)));
        billing.purchase(member.getId(), "RECIPE", duck.getId(), null, "WEB_PG", "seed-duck");
        billing.purchase(member.getId(), "TIP", kimchi.getId(), 3_000L, "WEB_PG", "seed-tip");
        billing.purchase(free.getId(), "CLASS", knife.getId(), null, "WEB_PG", "seed-class");
        backdated(member, kimchi, "QUALIFIED_VIEW", 1, Months.currentYm());
        backdated(member, makgeolli, "QUALIFIED_VIEW", 1, Months.currentYm());
        commerce.order(member.getId(), List.of(new CommerceService.Item(nuruk.getId(), 2)), makgeolli.getId());
        experienceService.book(member.getId(), tour.getId(), slots.findByExperienceIdAndStartsAtAfterOrderByStartsAt(tour.getId(), Instant.now()).getFirst().getId(), 2);
        log.info("시드 완료: 계정 6개(비밀번호 {}), 레시피 {}개", PASSWORD, recipes.count());
    }

    private User user(String email, String name, String roles, boolean adult) {
        User u = new User();
        u.setEmail(email); u.setPasswordHash(seed.passwordHash()); u.setDisplayName(name); u.setRoles(roles); u.setAdultVerified(adult);
        if (adult) u.setBirthDate(LocalDate.of(1990, 1, 1));
        return users.save(u);
    }

    private void profile(User u, String handle, String kind, boolean verified, boolean dataOptIn, String bizNo, String liquor) {
        CreatorProfile p = new CreatorProfile();
        p.setUserId(u.getId()); p.setHandle(handle); p.setKind(kind); p.setVerified(verified); p.setDataLicenseOptIn(dataOptIn);
        p.setBusinessRegNo(bizNo); p.setLiquorLicense(liquor); p.setFollowers(verified ? 1280 : 340);
        p.setPayoutBank("예시은행"); p.setPayoutAccountMasked("********1234");
        profiles.save(p);
    }

    private static Ingredient ing(String name, String household, Double grams) { return new Ingredient(name, household, grams, null, null); }

    private static Step step(String text, List<String> needs, Integer timer, String label, String... safety) {
        return new Step(0, text, needs, timer, label, List.of(safety), null, null);
    }

    private Recipe recipe(User creator, String slug, String title, String country, String category, String level, int minutes, int servings,
                          String access, Long price, boolean verified, String summary, List<Ingredient> ings, List<Step> steps,
                          Map<String, String> advanced, Nutrition nutrition) {
        Recipe r = new Recipe();
        r.setCreatorId(creator.getId()); r.setSlug(slug); r.setTitle(title); r.setCountry(country); r.setCategory(category);
        r.setDifficulty(level); r.setTotalMinutes(minutes); r.setServings(servings); r.setAccessType(access); r.setPriceKrw(price);
        r.setVerified(verified); r.setSummary(summary); r.setIngredients(new ArrayList<>(ings));
        List<Step> numbered = new ArrayList<>();
        for (int i = 0; i < steps.size(); i++) { Step s = steps.get(i); numbered.add(new Step(i + 1, s.text(), s.needs(), s.timerSeconds(), s.timerLabel(), s.safety(), null, null)); }
        r.setSteps(numbered);
        r.setAdvanced(advanced); r.setNutrition(nutrition);
        r.setAdultOnly(numbered.stream().anyMatch(s -> s.safety().contains("ALCOHOL")));
        r.setSources(List.of("SOTDAM 오리지널 레시피(크리에이터 직접 작성)"));
        r.setStatus("PUBLISHED"); r.setPublishedAt(Instant.now()); r.setPledgedAt(Instant.now());
        r.setRatingSum(verified ? 46 : 17); r.setRatingCount(verified ? 10 : 4);
        return recipes.save(r);
    }

    private ClassCourse classCourse(User creator, String title, int lessons, int minutes, long price, String level, boolean master, String summary) {
        ClassCourse c = new ClassCourse();
        c.setCreatorId(creator.getId()); c.setTitle(title); c.setLessons(lessons); c.setTotalMinutes(minutes); c.setPriceKrw(price);
        c.setDifficulty(level); c.setIncludedInMaster(master); c.setSummary(summary);
        return classes.save(c);
    }

    private Product product(User seller, String title, long price, String category, boolean adult, int stock, Long recipeId) {
        Product p = new Product();
        p.setSellerId(seller.getId()); p.setTitle(title); p.setPriceKrw(price); p.setCategory(category); p.setAdultOnly(adult); p.setStock(stock);
        if (recipeId != null) p.setRecipeIds("|" + recipeId + "|");
        return products.save(p);
    }

    private void campaign(User adv, String name, String placement, String billingModel, long daily, long total, String title, Long recipeId, Long productId, String status) {
        Campaign c = new Campaign();
        c.setAdvertiserId(adv.getId()); c.setName(name); c.setPlacement(placement); c.setBillingModel(billingModel); c.setDailyBudget(daily);
        c.setTotalBudget(total); c.setStartDate(Months.today().minusDays(1)); c.setEndDate(Months.today().plusDays(30)); c.setTitle(title);
        c.setLandingRecipeId(recipeId); c.setLandingProductId(productId); c.setStatus(status);
        campaigns.save(c);
    }

    private void backdated(User u, Recipe r, String type, int points, String ym) {
        Engagement e = new Engagement();
        e.setUserId(u.getId()); e.setRecipeId(r.getId()); e.setCreatorId(r.getCreatorId()); e.setEventType(type); e.setPoints(points);
        e.setYm(ym); e.setOccurredAt(YearMonth.parse(ym).atDay(5).atStartOfDay(Months.KST).toInstant());
        engagements.save(e);
    }
}
