/**
 * 솥담 자체 스타일 가이드(직접 쓴 근사 범위값) — 어떤 심사 기관·단체의 기준도 아니에요.
 * 서버 GET /ferment-styles 와 같은 값: 원본은 apps/api/src/main/resources/seed/ferment-styles.json,
 * 이 파일은 그 내용을 그대로 옮긴 것(test/calc-v4.test.ts가 둘이 같은지 확인).
 * 김치·장은 비중을 쓰지 않아서 og·fg·abv가 [0, 0]이고, 염도 범위는 description에 적었어요.
 */
import type { FermentStyle } from "./v4";

// node 테스트가 바로 불러오므로 ./i18n을 가져오지 않는다 — i18n.tk와 같은 표시(화면에서 t(값)으로 번역)
const tk = <S extends string>(ko: S): S => ko;

export const FERMENT_STYLES: FermentStyle[] = [
  { code: "MAKGEOLLI_SAENG", name: tk("생막걸리(마시는 도수)"), kind: "MAKGEOLLI", og: [1.04, 1.065], fg: [0.996, 1.012], abv: [5, 8], description: tk("원주에 물을 타 마시기 좋게 맞춘 막걸리예요. 살짝 달고 새콤하며 탄산이 조금 있어요. 솥담 자체 기준(근사값).") },
  { code: "MAKGEOLLI_WONJU", name: tk("막걸리 원주(물 타기 전)"), kind: "MAKGEOLLI", og: [1.09, 1.13], fg: [0.99, 1.01], abv: [12, 17], description: tk("걸러 낸 그대로의 진한 술이에요. 단맛이 거의 없고 도수가 높아요. 솥담 자체 기준(근사값).") },
  { code: "DONGDONGJU", name: tk("동동주"), kind: "MAKGEOLLI", og: [1.08, 1.12], fg: [0.995, 1.015], abv: [9, 14], description: tk("다 익은 술 위에 밥알이 동동 뜰 때 떠낸 맑은 윗술이에요. 막걸리보다 깔끔해요. 솥담 자체 기준(근사값).") },
  { code: "IHWAJU", name: tk("이화주(떠먹는 술)"), kind: "MAKGEOLLI", og: [1.08, 1.12], fg: [1.03, 1.06], abv: [3, 8], description: tk("쌀누룩으로 빚어 요거트처럼 걸쭉하고 새콤달콤해요. 물을 아주 적게 써요. 솥담 자체 기준(근사값).") },
  { code: "YAKJU_CLEAR", name: tk("약주(맑은 술)"), kind: "YAKJU", og: [1.09, 1.13], fg: [0.99, 1.005], abv: [13, 17], description: tk("술덧을 가라앉혀 맑게 떠낸 술이에요. 여러 번 덧술하면 향이 깊어져요. 솥담 자체 기준(근사값).") },
  { code: "FRUIT_WINE", name: tk("과실주"), kind: "WINE", og: [1.07, 1.095], fg: [0.992, 1.005], abv: [9, 12.5], description: tk("포도 말고도 사과·배·오디 등 과일즙을 발효한 술이에요. 과일 향이 앞에 나와요. 솥담 자체 기준(근사값).") },
  { code: "GRAPE_WINE_DRY", name: tk("포도주(드라이)"), kind: "WINE", og: [1.08, 1.105], fg: [0.99, 1], abv: [11, 14], description: tk("당이 거의 다 발효된 포도주예요. 단맛이 없고 떫은맛·신맛이 살아 있어요. 솥담 자체 기준(근사값).") },
  { code: "CIDER_DRY", name: tk("사이더(드라이)"), kind: "CIDER", og: [1.045, 1.06], fg: [0.995, 1.002], abv: [5.5, 7.5], description: tk("사과즙을 끝까지 발효해 산뜻하고 단맛이 적은 사과술이에요. 솥담 자체 기준(근사값).") },
  { code: "CIDER_SWEET", name: tk("사이더(스위트)"), kind: "CIDER", og: [1.05, 1.065], fg: [1.008, 1.02], abv: [4, 6], description: tk("발효를 일찍 멈추거나 단맛을 남긴 사과술이에요. 도수가 낮고 과즙 맛이 진해요. 솥담 자체 기준(근사값).") },
  { code: "MEAD_DRY", name: tk("미드(드라이)"), kind: "MEAD", og: [1.08, 1.11], fg: [0.99, 1.005], abv: [11, 15], description: tk("꿀물을 끝까지 발효한 벌꿀술이에요. 꽃 향은 남고 단맛은 적어요. 솥담 자체 기준(근사값).") },
  { code: "MEAD_SESSION", name: tk("미드(가벼운)"), kind: "MEAD", og: [1.035, 1.06], fg: [0.996, 1.01], abv: [3.5, 7.5], description: tk("꿀을 적게 써서 가볍게 마시는 벌꿀술이에요. 탄산을 넣기도 해요. 솥담 자체 기준(근사값).") },
  { code: "PALE_ALE", name: tk("페일 에일"), kind: "BEER", og: [1.045, 1.06], fg: [1.008, 1.014], abv: [4.5, 6.2], description: tk("밝은 몰트에 홉 향을 살린 상면발효 맥주예요. 쌉쌀하고 과일 향이 나요. 솥담 자체 기준(근사값).") },
  { code: "LAGER_LIGHT", name: tk("라거(밝은)"), kind: "BEER", og: [1.04, 1.052], fg: [1.006, 1.012], abv: [4.2, 5.6], description: tk("낮은 온도에서 천천히 발효해 깨끗하고 시원한 맛의 맥주예요. 솥담 자체 기준(근사값).") },
  { code: "STOUT", name: tk("스타우트"), kind: "BEER", og: [1.04, 1.075], fg: [1.008, 1.02], abv: [4, 7.5], description: tk("볶은 보리로 검고 커피·초콜릿 같은 향이 나는 맥주예요. 솥담 자체 기준(근사값).") },
  { code: "WHEAT_BEER", name: tk("밀맥주"), kind: "BEER", og: [1.044, 1.054], fg: [1.008, 1.014], abv: [4.3, 5.6], description: tk("밀 몰트를 많이 써서 부드럽고 탁한 맥주예요. 바나나·정향 같은 향이 나기도 해요. 솥담 자체 기준(근사값).") },
  { code: "FARMHOUSE_ALE", name: tk("농가 에일"), kind: "BEER", og: [1.048, 1.065], fg: [1.002, 1.008], abv: [5, 7], description: tk("따뜻한 온도에서 발효해 마른 맛과 후추 같은 향이 나는 시골풍 맥주예요. 솥담 자체 기준(근사값).") },
  { code: "KOMBUCHA", name: tk("콤부차"), kind: "KOMBUCHA", og: [1.015, 1.03], fg: [1, 1.015], abv: [0, 0.5], description: tk("단 홍차·녹차를 초산균·효모 덩어리로 발효한 새콤한 음료예요. 오래 두면 신맛이 강해져요. 솥담 자체 기준(근사값).") },
  { code: "KIMCHI_NAPA", name: tk("배추김치"), kind: "KIMCHI", og: [0, 0], fg: [0, 0], abv: [0, 0], description: tk("비중 대신 염도로 봐요. 다 담근 김치 국물 염도 2~3%가 알맞아요. 실온에서 하루 익힌 뒤 냉장해요. 솥담 자체 기준(근사값).") },
  { code: "KIMCHI_WHITE", name: tk("백김치·물김치"), kind: "KIMCHI", og: [0, 0], fg: [0, 0], abv: [0, 0], description: tk("비중 대신 염도로 봐요. 국물 염도 1.5~2.5%로 맵지 않고 시원하게 익혀요. 솥담 자체 기준(근사값).") },
  { code: "JANG_GANJANG", name: tk("간장(집간장)"), kind: "JANG", og: [0, 0], fg: [0, 0], abv: [0, 0], description: tk("비중 대신 염도로 봐요. 장 담글 때 소금물 염도 16~20%가 흔해요. 솥담 자체 기준(근사값).") },
];

/** 스타일 범위와 비교: 범위가 [0, 0]이면(김치·장) 비교하지 않음 */
export function styleCheck(style: FermentStyle, v: { og?: number; fg?: number; abv?: number }) {
  const cmp = (x: number | undefined, r: [number, number]) =>
    x == null || (r[0] === 0 && r[1] === 0) ? undefined : x < r[0] ? "LOW" as const : x > r[1] ? "HIGH" as const : "IN" as const;
  return { og: cmp(v.og, style.og), fg: cmp(v.fg, style.fg), abv: cmp(v.abv, style.abv) };
}
