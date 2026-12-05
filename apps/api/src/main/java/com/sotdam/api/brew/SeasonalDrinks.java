package com.sotdam.api.brew;

import java.util.List;
import java.util.Map;

/**
 * v4 B7: 달마다 절기·명절에 어울리는 술과 음료(직접 쓴 설명). 음력 명절은 양력으로 보통 걸치는 달에 둔다.
 * 술(alcoholic)은 성인 인증 사용자에게만 내려준다 — SeasonalService가 거른다.
 */
public final class SeasonalDrinks {
    private SeasonalDrinks() {}

    public record SeasonalDrink(String name, String occasion, boolean alcoholic, String description, String guideSlug) {}

    private static SeasonalDrink d(String name, String occasion, boolean alcoholic, String description, String guide) {
        return new SeasonalDrink(name, occasion, alcoholic, description, guide);
    }

    static final Map<Integer, List<SeasonalDrink>> BY_MONTH = Map.ofEntries(
            Map.entry(1, List.of(
                    d("도소주", "설", true, "새해 아침 나쁜 기운을 막는다는 뜻으로 마시던 약초 우린 술이에요. 어린 사람부터 한 모금씩 돌렸다고 해요.", "dosoju"),
                    d("수정과", "설", false, "생강과 계피를 달여 곶감을 띄운 겨울 음료예요. 차게 마시면 명절 음식 뒤에 입이 개운해요.", null),
                    d("식혜", "설", false, "엿기름으로 밥을 삭혀 단맛을 낸 음료예요. 밥알이 동동 뜨면 다 된 거예요.", null))),
            Map.entry(2, List.of(
                    d("귀밝이술", "정월 대보름", true, "대보름 아침에 데우지 않은 맑은 술을 한 잔 마시며 한 해 좋은 소식을 듣기를 빌었어요.", null),
                    d("오곡 미숫가루", "정월 대보름", false, "볶은 곡식 가루를 찬물에 타 꿀을 조금 넣어요. 오곡밥과 잘 어울려요.", null))),
            Map.entry(3, List.of(
                    d("진달래 술(두견주)", "삼짇날", true, "봄꽃 진달래를 넣어 빚는 술이에요. 꽃은 꽃술을 떼고 깨끗이 씻어 써요.", null),
                    d("진달래 화채", "삼짇날", false, "오미자 우린 물에 진달래 꽃잎과 녹말 국수를 띄운 봄 화채예요.", null))),
            Map.entry(4, List.of(
                    d("청명주", "청명·한식", true, "찹쌀로 빚어 청명 무렵에 마시던 맑은 술이에요. 향이 부드럽고 달아요.", null),
                    d("첫물 녹차", "곡우", false, "곡우 무렵 처음 딴 여린 찻잎으로 우린 차예요. 70~80도 물로 짧게 우려요.", null))),
            Map.entry(5, List.of(
                    d("햇녹차 냉침", "입하", false, "찻잎을 찬물에 넣어 냉장고에서 반나절 우리면 쓴맛 없이 시원해요.", null),
                    d("생막걸리", "모내기철", true, "들일 사이에 새참으로 곁들이던 술이에요. 차게 두었다가 살살 흔들어 따라요.", "makgeolli"))),
            Map.entry(6, List.of(
                    d("제호탕", "단오", false, "매실을 말려 꿀에 재운 것을 찬물에 타 마시는 여름맞이 음료예요. 새콤달콤해요.", null),
                    d("앵두 화채", "단오", false, "제철 앵두를 꿀물에 띄워 차게 먹는 화채예요.", null),
                    d("매실 담금주", "매실 철", true, "6월 단단한 청매실로 담가요. 100일 안팎에 매실을 건지고 술만 숙성해요.", "umeshu-style-plum-liquor"))),
            Map.entry(7, List.of(
                    d("오미자차", "초복·중복", false, "말린 오미자를 찬물에 하룻밤 우려요. 다섯 가지 맛이 나고 붉은빛이 고와요.", null),
                    d("식혜", "삼복", false, "차갑게 식힌 식혜는 더위에 지친 입맛을 달래 줘요.", null),
                    d("시원한 막걸리", "삼복", true, "삼계탕 같은 진한 복날 음식에 차게 곁들여요.", "makgeolli"))),
            Map.entry(8, List.of(
                    d("수박 화채", "말복", false, "수박을 동그랗게 떠서 오미자 물이나 탄산수에 띄워요.", null),
                    d("보리차", "늦여름", false, "볶은 보리를 끓여 식혀 두면 물 대신 하루 내내 마시기 좋아요.", null))),
            Map.entry(9, List.of(
                    d("햅쌀 술(신도주)", "추석", true, "그해 처음 거둔 쌀로 빚어 조상께 올리고 나누던 술이에요.", "jongga-gayangju"),
                    d("식혜", "추석", false, "명절 상 뒤에 내는 대표 음료예요. 잣 몇 알을 띄워요.", null))),
            Map.entry(10, List.of(
                    d("국화주", "중양절", true, "음력 9월 9일에 국화꽃을 띄우거나 넣어 빚은 술을 마시며 오래 살기를 빌었어요.", null),
                    d("국화차", "중양절", false, "말린 감국 몇 송이를 뜨거운 물에 우려요. 향이 맑아요.", null))),
            Map.entry(11, List.of(
                    d("생강 대추차", "입동", false, "생강과 대추를 오래 달여 꿀을 조금 넣어요. 김장 날 몸을 데워 줘요.", null),
                    d("김장 막걸리", "김장", true, "김장을 마치고 수육·겉절이와 함께 나누던 술이에요.", "makgeolli"))),
            Map.entry(12, List.of(
                    d("수정과", "동지", false, "팥죽과 함께 내는 겨울 음료예요. 곶감은 먹기 전날 띄워 부드럽게 해요.", null),
                    d("찹쌀 감주", "동지", true, "찹쌀밥을 누룩으로 짧게 삭혀 달게 먹는 음식이에요. 짧게 삭혀도 알코올이 조금 생길 수 있어요.", "glutinous-rice-gamju"))));

    public static List<SeasonalDrink> forMonth(int month, boolean adult) {
        return BY_MONTH.getOrDefault(month, List.of()).stream().filter(x -> adult || !x.alcoholic()).toList();
    }
}
