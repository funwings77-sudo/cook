package com.sotdam.api.discovery;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.DiscoveryDtos.SeasonalFeed;
import com.sotdam.api.discovery.DiscoveryDtos.SolarTerm;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 제철 피드: 24절기(올해 날짜는 태양 황경으로 근사 계산 — 하루 정도 차이 날 수 있음), 제철 재료, 그 재료를 쓰는 레시피, 관련 가이드.
 * 절기 설명은 이 프로젝트를 위해 새로 쓴 짧은 문장.
 */
@Service
public class SeasonalService {
    /** code: 화면이 다른 언어로 이름·설명을 고를 때 쓰는 고정 열쇠(로마자) */
    record Term(String code, String name, String hanja, int longitude, String description, List<String> foods) {}

    static final List<Term> TERMS = List.of(
            new Term("SOHAN", "소한", "小寒", 285, "이름은 '작은 추위'지만 한겨울 추위가 가장 매서운 해가 많아요. 따뜻한 국물과 저장 채소로 몸을 데워요.", List.of("시래깃국", "동치미", "굴")),
            new Term("DAEHAN", "대한", "大寒", 300, "겨울을 마무리하는 큰 추위예요. 이 고비를 넘기면 봄 맞을 준비를 시작해요.", List.of("떡국", "청국장", "명태")),
            new Term("IPCHUN", "입춘", "立春", 315, "봄이 시작된다는 날이에요. 겨울을 견딘 매운 나물로 입맛을 깨우는 풍습이 있어요.", List.of("오신채", "냉이", "달래")),
            new Term("USU", "우수", "雨水", 330, "눈이 비로 바뀌고 얼음이 녹기 시작해요. 장 담글 날을 고르는 집이 많아요.", List.of("장 담그기", "오곡밥", "묵은 나물")),
            new Term("GYEONGCHIP", "경칩", "驚蟄", 345, "겨울잠 자던 개구리가 깨어난다는 때예요. 땅이 풀리며 봄나물이 본격적으로 나와요.", List.of("냉이된장국", "달래무침", "고로쇠 수액")),
            new Term("CHUNBUN", "춘분", "春分", 0, "낮과 밤의 길이가 거의 같아지는 날이에요. 이 무렵부터 밭일이 바빠져요.", List.of("쑥", "봄동", "미나리")),
            new Term("CHEONGMYEONG", "청명", "淸明", 15, "하늘이 맑고 밝아진다는 뜻이에요. 나무를 심고, 한식 무렵 찬 음식을 먹기도 해요.", List.of("쑥떡", "화전", "주꾸미")),
            new Term("GOGU", "곡우", "穀雨", 30, "곡식을 깨우는 봄비가 내리는 때예요. 볍씨를 담그고 첫 찻잎을 따요.", List.of("우전차", "두릅", "조기")),
            new Term("IPHA", "입하", "立夏", 45, "여름의 문턱이에요. 초록이 짙어지고 보리 이삭이 패기 시작해요.", List.of("쑥버무리", "죽순", "완두콩")),
            new Term("SOMAN", "소만", "小滿", 60, "햇볕이 넉넉해 모든 것이 조금씩 차오르는 때예요. 모내기를 시작해요.", List.of("보리", "죽순", "씀바귀")),
            new Term("MANGJONG", "망종", "芒種", 75, "보리는 거두고 벼는 심는 바쁜 때예요. 매실이 익어 청과 담금 준비를 해요.", List.of("매실", "보리밥", "감자")),
            new Term("HAJI", "하지", "夏至", 90, "낮이 가장 긴 날이에요. 갓 캔 감자를 쪄 먹는 집이 많아요.", List.of("햇감자", "오이", "애호박")),
            new Term("SOSEO", "소서", "小暑", 105, "작은 더위와 함께 장마가 이어지는 때예요. 밀로 만든 음식이 맛있는 철이라고들 해요.", List.of("밀국수", "수제비", "오이지")),
            new Term("DAESEO", "대서", "大暑", 120, "한 해 중 가장 더운 때예요. 기운을 북돋는 국물과 시원한 과일을 챙겨요.", List.of("삼계탕", "수박", "참외")),
            new Term("IPCHU", "입추", "立秋", 135, "가을이 들어선다는 날이지만 늦더위가 남아 있어요. 김장용 무·배추 씨를 뿌려요.", List.of("복숭아", "옥수수", "가지")),
            new Term("CHEOSEO", "처서", "處暑", 150, "더위가 한풀 꺾이는 때예요. 아침저녁 바람이 선선해져요.", List.of("포도", "고추", "애호박")),
            new Term("BAENGNO", "백로", "白露", 165, "풀잎에 흰 이슬이 맺히는 때예요. 곡식과 과일이 여물어 가요.", List.of("포도", "배", "전어")),
            new Term("CHUBUN", "추분", "秋分", 180, "다시 낮과 밤이 같아지는 날이에요. 추수가 시작되고 햇곡식과 버섯이 나와요.", List.of("햅쌀", "버섯", "고구마")),
            new Term("HALLO", "한로", "寒露", 195, "찬 이슬이 맺히는 때예요. 국화가 피고 단풍이 들기 시작해요.", List.of("국화전", "추어탕", "대추")),
            new Term("SANGGANG", "상강", "霜降", 210, "서리가 내리기 시작해요. 감이 붉게 익고 겨울 채비를 서둘러요.", List.of("감", "사과", "고등어")),
            new Term("IPDONG", "입동", "立冬", 225, "겨울이 들어선다는 날이에요. 이 무렵 김장을 시작하는 집이 많아요.", List.of("김장", "배추", "무")),
            new Term("SOSEOL", "소설", "小雪", 240, "첫눈이 올 만큼 추워지는 때예요. 시래기를 말리고 저장 음식을 갈무리해요.", List.of("시래기", "굴", "유자")),
            new Term("DAESEOL", "대설", "大雪", 255, "큰 눈이 온다는 때예요. 따뜻한 국물과 갈무리해 둔 곡식으로 겨울을 나요.", List.of("굴국밥", "귤", "시금치")),
            new Term("DONGJI", "동지", "冬至", 270, "밤이 가장 긴 날이에요. 팥죽을 쑤어 나눠 먹으며 새해를 미리 맞아요.", List.of("팥죽", "동치미", "새알심")));

    private final IngredientService ingredients;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final GuideService guides;

    private final com.sotdam.api.publicdata.IngredientGuides monthGuides;
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.recipe.RecipeIndex index;

    public SeasonalService(IngredientService ingredients, RecipeRepository recipes, RecipeMapper mapper, UserRepository users, GuideService guides,
                           com.sotdam.api.publicdata.IngredientGuides monthGuides) {
        this.monthGuides = monthGuides;
        this.ingredients = ingredients;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
        this.guides = guides;
    }

    // ───────── 절기 날짜(저정밀 태양 황경: 하루 안팎 오차) ─────────

    static double sunLongitude(Instant at) {
        double jd = at.toEpochMilli() / 86_400_000.0 + 2_440_587.5;
        double t = (jd - 2_451_545.0) / 36_525.0;
        double l0 = 280.46646 + 36_000.76983 * t + 0.0003032 * t * t;
        double m = Math.toRadians(357.52911 + 35_999.05029 * t - 0.0001537 * t * t);
        double c = (1.914602 - 0.004817 * t) * Math.sin(m) + (0.019993 - 0.000101 * t) * Math.sin(2 * m) + 0.000289 * Math.sin(3 * m);
        double omega = Math.toRadians(125.04 - 1934.136 * t);
        double lon = l0 + c - 0.00569 - 0.00478 * Math.sin(omega);
        return ((lon % 360) + 360) % 360;
    }

    private static double diff(double a, double b) { return ((a - b + 540) % 360) - 180; } // a - b, -180~180

    /** 그해 절기 날짜(한국 시간 기준 그날 안에 황경이 목표를 지나는 날) */
    static LocalDate termDate(int year, Term term) {
        int idx = TERMS.indexOf(term);
        LocalDate guess = LocalDate.of(year, 1, 6).plusDays(Math.round(idx * 15.22));
        for (LocalDate d = guess.minusDays(6); d.isBefore(guess.plusDays(7)); d = d.plusDays(1)) {
            double a = diff(sunLongitude(Months.startOfDay(d)), term.longitude());
            double b = diff(sunLongitude(Months.startOfDay(d.plusDays(1))), term.longitude());
            if (a < 0 && b >= 0) return d;
        }
        return guess;
    }

    public static List<SolarTerm> termsOfYear(int year) {
        List<SolarTerm> out = new ArrayList<>();
        for (Term t : TERMS) out.add(new SolarTerm(t.name(), termDate(year, t).toString(), t.hanja(), t.description(), t.foods(), t.code()));
        return out;
    }

    public static List<SolarTerm> termsOfMonth(int year, int month) {
        return termsOfYear(year).stream().filter(t -> LocalDate.parse(t.date()).getMonthValue() == month).toList();
    }

    /** 오늘 기준 지금 절기(가장 최근에 지난 절기) */
    public static SolarTerm currentTerm(LocalDate today) {
        List<SolarTerm> all = new ArrayList<>(termsOfYear(today.getYear() - 1));
        all.addAll(termsOfYear(today.getYear()));
        SolarTerm cur = null;
        for (SolarTerm t : all) if (!LocalDate.parse(t.date()).isAfter(today)) cur = t;
        return cur;
    }

    // ───────── 피드 ─────────

    private boolean adult(Long viewerId) {
        return viewerId != null && users.findById(viewerId).map(User::isAdultVerified).orElse(false);
    }

    public List<IngredientInfo> seasonalIngredients(int month) {
        return ingredients.all().stream().filter(i -> i.seasonMonths() != null && i.seasonMonths().contains(month)).toList();
    }

    /** 제철 재료를 많이 쓰는 공개 레시피 순 */
    List<Recipe> seasonalRecipes(List<IngredientInfo> seasonal, Long viewerId, int limit) {
        boolean adult = adult(viewerId);
        Set<String> slugs = new HashSet<>();
        seasonal.forEach(i -> slugs.add(i.slug()));
        record Hit(com.sotdam.api.recipe.RecipeIndex.Row r, int n) {}
        List<Hit> hits = new ArrayList<>();
        // 가벼운 색인에서 고르고, 보여 줄 몇 개만 DB 에서 읽는다(전체 레시피를 통째로 읽지 않게)
        for (var r : index.published()) {
            if (r.adultOnly() && !adult) continue;
            String s = r.ingredientSlugs();
            int n = 0;
            for (String slug : slugs) if (s.contains("|" + slug + "|")) n++;
            if (n > 0) hits.add(new Hit(r, n));
        }
        // 사진 있는 레시피 먼저(목록이 그림 표지로만 채워지지 않게), 그다음 제철 재료를 많이 쓰는 순
        List<Long> ids = hits.stream().sorted(Comparator.comparingInt((Hit h) -> -h.r().hasCover()).thenComparing(Comparator.comparingInt(Hit::n).reversed())
                        .thenComparing(h -> -h.r().rating()).thenComparing(h -> h.r().id()))
                .limit(limit).map(h -> h.r().id()).toList();
        return index.load(recipes, ids);
    }

    @Transactional(readOnly = true)
    public SeasonalFeed feed(Integer month, Long viewerId) {
        int m = month == null ? Months.today().getMonthValue() : month;
        if (m < 1 || m > 12) throw ApiException.invalid("달은 1~12예요");
        int year = Months.today().getYear();
        List<SolarTerm> terms = termsOfMonth(year, m);
        List<IngredientInfo> seasonal = seasonalIngredients(m);
        List<RecipeDtos.RecipeCard> cards = seasonalRecipes(seasonal, viewerId, 12).stream().map(r -> mapper.card(r, null)).toList();
        List<String> words = new ArrayList<>();
        seasonal.forEach(i -> words.add(i.name()));
        terms.forEach(t -> { words.add(t.name()); words.addAll(t.foods()); });
        boolean adult = viewerId != null && users.findById(viewerId).map(User::isAdultVerified).orElse(false);
        var foods = monthGuides.foodsOfMonth(m);
        var ids = monthGuides.recipeIdsOfMonth(m);
        List<Long> monthIds = ids.isEmpty() ? List.of() : index.published().stream()
                .filter(r -> r.sourceOriginalId() != null && ids.contains(r.sourceOriginalId()) && (adult || !r.adultOnly()))
                .sorted(Comparator.comparingInt((com.sotdam.api.recipe.RecipeIndex.Row r) -> -r.hasCover()).thenComparing(com.sotdam.api.recipe.RecipeIndex.Row::sourceOriginalId))
                .limit(24).map(com.sotdam.api.recipe.RecipeIndex.Row::id).toList();
        List<RecipeDtos.RecipeCard> monthCards = index.load(recipes, monthIds).stream().map(r -> mapper.card(r, null)).toList();
        return new SeasonalFeed(m, terms, seasonal, cards, guides.related(words, viewerId, 6),
                com.sotdam.api.brew.SeasonalDrinks.forMonth(m, adult), foods, monthCards,
                foods.isEmpty() && monthCards.isEmpty() ? null : monthGuides.source());
    }

    /** 홈 카드용 요약: { month, solarTerm, ingredients:[{slug,name}], recipes } */
    @Transactional(readOnly = true)
    public Map<String, Object> home(Long viewerId) {
        LocalDate today = Months.today();
        int m = today.getMonthValue();
        List<IngredientInfo> seasonal = seasonalIngredients(m);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("month", m);
        SolarTerm cur = currentTerm(today);
        if (cur != null) out.put("solarTerm", cur);
        out.put("ingredients", seasonal.stream().limit(8).map(i -> Map.of("slug", i.slug(), "name", i.name())).toList());
        out.put("recipes", seasonalRecipes(seasonal, viewerId, 6).stream().map(r -> mapper.card(r, null)).toList());
        return out;
    }
}
