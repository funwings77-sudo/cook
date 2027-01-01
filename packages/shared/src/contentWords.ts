// 레시피 '내용' 속 정해진 말(분량 단위·지역 이름)을 화면 언어로 — 자유 문장(제목·단계)은 서버 AI 번역(recipeText)으로.
import { getLocale, t, tk } from "./i18n";
import type { IngredientInfo } from "./v3";

/** 분량 표기에 나오는 단위·정도 말. 긴 말부터 바꾼다(한꼬집 → 꼬집보다 먼저) */
const AMOUNT_WORDS: string[] = [
  tk("입맛에 맞게"), tk("입맛에맞게"), tk("중간 크기"), tk("중간크기"), tk("적당량"), tk("적당히"), tk("취향껏"), tk("넉넉히"),
  tk("한꼬집"), tk("한줌"), tk("작은술"), tk("큰술"), tk("숟가락"), tk("큰 것"), tk("큰것"), tk("작은 것"), tk("작은것"),
  tk("약간"), tk("조금"), tk("꼬집"), tk("뿌리"), tk("줄기"), tk("조각"), tk("봉지"), tk("덩이"), tk("포기"), tk("공기"), tk("마리"),
  tk("송이"), tk("방울"), tk("인분"), tk("컵"), tk("개"), tk("장"), tk("쪽"), tk("대"), tk("모"), tk("알"), tk("단"), tk("홉"),
  tk("캔"), tk("줌"), tk("통"), tk("줄"), tk("톨"), tk("팩"), tk("근"), tk("잎"), tk("병"), tk("과"), tk("또는"), tk("정도"),
].sort((a, b) => b.length - a.length);
const AMOUNT_RE = new RegExp(AMOUNT_WORDS.map((w) => w.replace(/\s/g, "\\s?")).join("|"), "g");
const NO_SPACE = new Set(["ko", "ja", "zh", "zh-Hant", "th"]);

/** '1½큰술(15ml)' → 'tbsp' 등 지금 언어로. 한국어 화면이면 그대로 */
export function localizeAmount(s: string | null | undefined): string {
  if (!s) return "";
  const loc = getLocale();
  if (loc === "ko" || !/[가-힣]/.test(s)) return s;
  const sp = NO_SPACE.has(loc) ? "" : " ";
  const out = s.replace(AMOUNT_RE, (m) => {
    const key = AMOUNT_WORDS.find((w) => w.replace(/\s/g, "") === m.replace(/\s/g, "")) ?? m;
    return `${sp}${t(key)}${sp}`;
  });
  return out.replace(/\s{2,}/g, " ").replace(/\s+([()),])/g, "$1").replace(/\(\s+/g, "(").trim();
}

/** 향토 지역 이름(서버가 한국어로 준다) */
const REGIONS: string[] = [
  tk("전라도"), tk("강원도"), tk("경상도"), tk("경기도"), tk("충청도"), tk("제주도"), tk("평안도"), tk("황해도"), tk("함경도"), tk("서울"),
  tk("홋카이도"), tk("아오모리현"), tk("이와테현"), tk("미야기현"), tk("아키타현"), tk("야마가타현"), tk("후쿠시마현"), tk("이바라키현"),
  tk("도치기현"), tk("군마현"), tk("사이타마현"), tk("지바현"), tk("도쿄도"), tk("가나가와현"), tk("니가타현"), tk("도야마현"),
  tk("이시카와현"), tk("후쿠이현"), tk("야마나시현"), tk("나가노현"), tk("기후현"), tk("시즈오카현"), tk("아이치현"), tk("미에현"),
  tk("시가현"), tk("교토부"), tk("오사카부"), tk("효고현"), tk("나라현"), tk("와카야마현"), tk("돗토리현"), tk("시마네현"),
  tk("오카야마현"), tk("히로시마현"), tk("야마구치현"), tk("도쿠시마현"), tk("가가와현"), tk("에히메현"), tk("고치현"), tk("후쿠오카현"),
  tk("사가현"), tk("나가사키현"), tk("구마모토현"), tk("오이타현"), tk("미야자키현"), tk("가고시마현"), tk("오키나와현"), tk("간사이"),
];
const REGION_SET = new Set(REGIONS);

/** 찾기에서 지역이 적혀 있지 않은 레시피를 가리키는 값(API region=NONE) */
export const NO_REGION = "NONE";

/** 지역별 수를 모두 더하면 나라 전체 수가 되도록, 지역이 적혀 있지 않은 레시피 수를 끝에 붙인다 */
export function withNoRegion<T extends { region: string; count: number }>(list: T[], total: number | null | undefined): { region: string; count: number }[] {
  const rest = total == null || !list.length ? 0 : total - list.reduce((n, r) => n + r.count, 0);
  return rest > 0 ? [...list, { region: NO_REGION, count: rest }] : list;
}

/** 지역 이름을 지금 언어로(모르는 이름은 그대로) */
export function regionLabel(region: string | null | undefined): string {
  if (!region) return "";
  if (region === NO_REGION) return t("지역 정보 없음");
  return REGION_SET.has(region) ? t(region) : region;
}

/** 재료 사전 이름을 지금 언어로: aliases[언어]의 첫 이름, 없으면 한국어 표준 이름 */
export function ingredientName(info: Pick<IngredientInfo, "name"> & { aliases?: IngredientInfo["aliases"] | null }): string {
  if (getLocale() === "ko") return info.name;
  return info.aliases?.[getLocale()]?.[0] || info.name;
}
