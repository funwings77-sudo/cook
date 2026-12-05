package com.sotdam.api.seed;

import com.sotdam.api.brew.Drink;
import com.sotdam.api.common.Json;
import com.sotdam.api.discovery.DiscoveryDtos;
import com.sotdam.api.discovery.GuideEntity;
import com.sotdam.api.discovery.GuideService;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;

/**
 * v4 S2 시드: 페어링용 음료 목록(직접 쓴 일반 이름·설명), 민속주 아카이브 확장 가이드(seed/guides-v4.json).
 * 없는 것만 넣는다(멱등). 레시피 맛 태그는 DiscoverySeeder의 파생 필드 재계산이 함께 채운다.
 */
@Component
@Order(70)
@ConditionalOnProperty(name = "sotdam.seed.enabled", havingValue = "true")
public class BrewSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(BrewSeeder.class);

    record DrinkSeed(String slug, String name, boolean alcoholic, String abv, String flavors, String guide, String description) {}

    /** flavors = 이 음료와 잘 맞는 음식 맛(FlavorTag) */
    static final List<DrinkSeed> DRINKS = List.of(
            // 전통주
            new DrinkSeed("makgeolli", "막걸리", true, "6~8%", "SPICY,OILY,SALTY", "makgeolli",
                    "쌀과 누룩으로 빚어 걸러 낸 탁한 술이에요. 새콤하고 톡 쏘는 맛이 기름진 전과 매운 음식을 개운하게 해 줘요."),
            new DrinkSeed("dongdongju", "동동주", true, "8~13%", "OILY,SALTY,UMAMI", "dongdongju",
                    "다 익은 술 위에 뜬 밥알과 함께 떠낸 술이에요. 막걸리보다 깔끔해서 부침개·두부 요리와 잘 맞아요."),
            new DrinkSeed("yakju", "약주(맑은 술)", true, "13~16%", "LIGHT,UMAMI,SALTY", "jongga-gayangju",
                    "술덧을 가라앉혀 맑게 떠낸 술이에요. 은은한 단맛이 생선구이·전골처럼 담백하고 감칠맛 나는 음식과 어울려요."),
            new DrinkSeed("ihwaju", "이화주", true, "3~8%", "SPICY,SOUR,SWEET", "ihwaju",
                    "떠먹는 요거트 같은 술이에요. 새콤달콤해서 매운 음식이나 과일 디저트 옆에 두기 좋아요."),
            new DrinkSeed("fruit-steeped-liquor", "과실 담금주", true, "13~20%", "RICH,OILY,SWEET", "umeshu-style-plum-liquor",
                    "매실·모과 같은 과일을 담금용 술에 우려낸 술이에요. 향이 진해서 기름진 고기 요리 뒤에 조금씩 마셔요."),
            // 맥주·사이더·와인(일반 분류)
            new DrinkSeed("lager", "라거 맥주", true, "4~5%", "SPICY,OILY,SALTY", null,
                    "차갑고 깨끗한 맛의 맥주예요. 튀김·치킨·매운 볶음처럼 기름지고 짭짤한 음식에 두루 맞아요."),
            new DrinkSeed("pale-ale", "페일 에일", true, "4.5~6%", "SPICY,SMOKY,RICH", null,
                    "홉의 쌉쌀한 맛과 과일 향이 있는 맥주예요. 구운 고기·향신료가 강한 음식과 잘 버텨요."),
            new DrinkSeed("wheat-beer", "밀맥주", true, "4~5.5%", "LIGHT,SOUR,SALTY", null,
                    "부드럽고 살짝 새콤한 맥주예요. 샐러드·해산물·가벼운 안주와 어울려요."),
            new DrinkSeed("stout", "스타우트", true, "4~7%", "RICH,SMOKY,SWEET", null,
                    "볶은 보리의 커피 같은 향이 나는 검은 맥주예요. 진한 고기 스튜나 초콜릿 디저트와 맞아요."),
            new DrinkSeed("cider", "사이더(사과술)", true, "5~7%", "OILY,RICH,SALTY", null,
                    "사과즙을 발효한 산뜻한 술이에요. 돼지고기·치즈처럼 기름진 음식의 느끼함을 덜어 줘요."),
            new DrinkSeed("red-wine", "레드 와인", true, "12~15%", "RICH,UMAMI,SMOKY", null,
                    "떫은맛이 있는 붉은 포도주예요. 붉은 고기·버섯·숯불 요리처럼 진한 음식과 어울려요."),
            new DrinkSeed("white-wine", "화이트 와인", true, "11~13%", "LIGHT,SOUR,UMAMI", null,
                    "산뜻한 신맛의 청포도주예요. 생선·조개·채소 요리처럼 담백한 음식과 맞아요."),
            new DrinkSeed("mead", "미드(벌꿀술)", true, "8~14%", "SPICY,SWEET", null,
                    "꿀물을 발효한 술이에요. 꽃향과 단맛이 매운 음식이나 과일 디저트와 어울려요."),
            // 무알코올
            new DrinkSeed("sikhye", "식혜", false, null, "SPICY,SALTY,OILY", null,
                    "엿기름으로 밥을 삭혀 만든 단 음료예요. 맵고 짠 음식 뒤에 입을 달래 줘요."),
            new DrinkSeed("sujeonggwa", "수정과", false, null, "RICH,OILY,SWEET", null,
                    "생강·계피를 달여 곶감을 띄운 음료예요. 기름진 명절 음식 뒤에 개운해요."),
            new DrinkSeed("barley-tea", "보리차", false, null, "LIGHT,OILY,RICH", null,
                    "볶은 보리를 끓인 구수한 차예요. 어떤 음식과도 무난하고 느끼함을 씻어 줘요."),
            new DrinkSeed("omija-tea", "오미자차", false, null, "OILY,RICH,SWEET", null,
                    "오미자를 찬물에 우린 새콤한 차예요. 기름진 고기나 단 디저트와 균형을 맞춰요."),
            new DrinkSeed("maesil-tea", "매실차", false, null, "OILY,RICH,SPICY", null,
                    "매실청을 물에 탄 새콤달콤한 차예요. 든든한 식사 뒤 입가심으로 좋아요."),
            new DrinkSeed("sparkling-water", "탄산수", false, null, "OILY,SALTY,SPICY,LIGHT", null,
                    "톡 쏘는 기포가 기름과 짠맛을 씻어 줘요. 레몬 조각을 넣어도 좋아요."),
            new DrinkSeed("green-tea", "녹차", false, null, "LIGHT,SWEET,UMAMI", null,
                    "은은하게 쌉쌀한 차예요. 생선·채소 요리나 떡·과자와 어울려요."),
            new DrinkSeed("yuja-tea", "유자차", false, null, "OILY,SALTY,SOUR", null,
                    "유자청을 따뜻한 물에 탄 차예요. 향긋한 신맛이 튀김·전의 기름기를 잡아 줘요."),
            new DrinkSeed("corn-silk-tea", "옥수수수염차", false, null, "LIGHT,UMAMI,SALTY", null,
                    "구수하고 살짝 단 차예요. 국물 요리나 담백한 반찬과 함께 마시기 좋아요."));

    record GuideSeed(String slug, String type, String title, String summary, String region, Integer minutes, List<String> tags,
                     List<DiscoveryDtos.GuideSection> sections, List<String> sources, List<String> relatedRecipeSlugs) {}

    private final Drink.Repo drinks;
    private final GuideEntity.Repo guideRepo;
    private final GuideService guides;

    public BrewSeeder(Drink.Repo drinks, GuideEntity.Repo guideRepo, GuideService guides) {
        this.drinks = drinks;
        this.guideRepo = guideRepo;
        this.guides = guides;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        int order = 0, added = 0;
        for (DrinkSeed s : DRINKS) {
            order++;
            if (drinks.existsById(s.slug())) continue;
            Drink d = new Drink();
            d.setSlug(s.slug()); d.setName(s.name()); d.setAlcoholic(s.alcoholic()); d.setAbvRange(s.abv()); d.setDescription(s.description());
            d.setFlavors("|" + s.flavors().replace(",", "|") + "|"); d.setGuideSlug(s.guide()); d.setSortOrder(order);
            drinks.save(d);
            added++;
        }
        if (added > 0) log.info("페어링 음료 시드: {}개", added);

        List<GuideSeed> list;
        try (InputStream in = new PathMatchingResourcePatternResolver().getResource("classpath:seed/guides-v4.json").getInputStream()) {
            list = Json.read(new String(in.readAllBytes(), StandardCharsets.UTF_8), new TypeReference<List<GuideSeed>>() {});
        }
        int g = 0;
        for (GuideSeed s : list) {
            if (guideRepo.existsById(s.slug())) continue;
            guides.save(s.slug(), new DiscoveryDtos.GuideInput(s.slug(), s.type(), s.title(), s.summary(), null, s.region(), s.minutes(), s.tags(),
                    s.sections(), s.sources(), "PUBLISHED", guides.idsForSlugs(s.relatedRecipeSlugs())));
            g++;
        }
        if (g > 0) log.info("민속주 아카이브 확장 가이드 시드: {}개", g);
    }
}
