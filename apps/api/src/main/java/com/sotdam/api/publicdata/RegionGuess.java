package com.sotdam.api.publicdata;

import java.util.List;
import java.util.Map;

/**
 * 공개 레시피의 '나라 안 지역'(찾기 → 나라로 → 지역 고르기). 원본에는 지역이 없어서, 요리 이름에
 * 지역이 분명히 드러나는 것만 붙인다: 지명이 든 이름(담양식·제주도·쓰촨식·발렌시아…) 또는 그 지역 요리로
 * 널리 알려진 이름(닭갈비 → 강원도, 부대찌개 → 경기도, 카르보나라 → 라치오…). 애매하면 붙이지 않는다
 * (예: '대구'는 생선이기도 해서 쓰지 않음). 지역 이름은 한국어로 적는다.
 */
public final class RegionGuess {
    private RegionGuess() {}

    private record Rule(List<String> words, String region) {}

    private static Rule r(String region, String... words) { return new Rule(List.of(words), region); }

    /** 나라별 규칙(앞에서부터: 지명 먼저, 요리 이름 다음) */
    private static final Map<String, List<Rule>> RULES = Map.ofEntries(
            Map.entry("KR", List.of(
                    r("제주도", "제주", "빙떡", "몸국", "고기국수", "오메기"),
                    r("전라도", "담양", "전주", "남원", "나주", "벌교", "여수", "목포", "광주", "매생이", "꼬막", "홍어"),
                    r("경상도", "안동", "부산", "통영", "포항", "마산", "진주", "경주", "아귀찜", "찜닭", "밀면", "돼지국밥", "과메기", "충무김밥"),
                    r("강원도", "춘천", "강릉", "속초", "평창", "초당", "닭갈비", "막국수", "옹심이", "곤드레", "황태", "감자떡", "메밀전병"),
                    r("충청도", "천안", "청주", "공주", "서산", "올갱이", "어리굴젓"),
                    r("경기도", "의정부", "수원", "이천", "부대찌개", "부대된장"),
                    r("평안도", "평양", "어복쟁반"),
                    r("함경도", "함흥", "가자미식해"),
                    r("황해도", "개성", "해주"))),
            Map.entry("IT", List.of(
                    r("토스카나", "토스카나", "피렌체"),
                    r("캄파니아", "나폴리", "나폴레타노", "푸타네스카", "리몬첼로"),
                    r("시칠리아", "시칠리아", "노르마", "그라니타"),
                    r("라치오", "카르보나라", "카초 에 페페", "카초에페페", "아마트리치아나", "스트라차텔라"),
                    r("에밀리아로마냐", "볼로냐", "볼로네제"),
                    r("리구리아", "제노바", "페스토"),
                    r("베네토", "베네치아", "티라미수"))),
            Map.entry("FR", List.of(
                    r("브르타뉴", "브르타뉴", "갈레트", "크레프"),
                    r("알자스", "알자스", "플람쿠헨"),
                    r("로렌", "로렌"),
                    r("프로방스", "프로방스", "라타투이", "아이올리"))),
            Map.entry("ES", List.of(
                    r("발렌시아", "발렌시아", "파에야"),
                    r("갈리시아", "갈리시아", "가예가", "산티아고"))),
            Map.entry("MX", List.of(
                    r("유카탄", "유카탄", "코치니타"),
                    r("미초아칸", "카르니타스"))),
            Map.entry("US", List.of(
                    r("루이지애나", "케이준", "잠발라야", "검보", "크리올", "막슈"),
                    r("테네시", "내슈빌"),
                    r("펜실베이니아", "펜실베이니아"),
                    r("뉴잉글랜드", "클램 차우더", "클램차우더"),
                    r("뉴욕", "버팔로", "맨해튼"),
                    r("미국 남서부", "사우스웨스턴"),
                    r("미국 남부", "남부식", "그리츠"))),
            Map.entry("GB", List.of(
                    r("리버풀", "리버풀", "스카우스"),
                    r("요크셔", "요크셔"))),
            Map.entry("IN", List.of(
                    r("아삼", "아삼"),
                    r("고아", "빈달루"),
                    r("펀자브", "버터 치킨", "버터치킨"),
                    r("남인도", "남인도"))),
            Map.entry("CN", List.of(
                    r("쓰촨", "쓰촨", "사천", "마파두부", "궁보", "이빈"),
                    r("둥베이", "궈바로우"))),
            Map.entry("JP", List.of(
                    r("간사이", "오사카", "오코노미야키"))));

    /** 이름으로 지역을 고른다. 모르면 null */
    public static String guess(String country, String title) {
        if (country == null || title == null) return null;
        List<Rule> rules = RULES.get(country);
        if (rules == null) return null;
        for (Rule rule : rules) for (String w : rule.words()) if (title.contains(w)) return rule.region();
        return null;
    }
}
