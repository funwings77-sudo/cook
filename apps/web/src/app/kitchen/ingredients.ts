import { tk } from "@sotdam/shared";

/** 가진 재료 그림 격자용 기본 재료 24개. */
export const PANTRY_ITEMS: { name: string; emoji: string }[] = [
  { name: tk("달걀"), emoji: "🥚" }, { name: tk("쌀"), emoji: "🍚" }, { name: tk("양파"), emoji: "🧅" }, { name: tk("마늘"), emoji: "🧄" },
  { name: tk("대파"), emoji: "🌱" }, { name: tk("감자"), emoji: "🥔" }, { name: tk("당근"), emoji: "🥕" }, { name: tk("토마토"), emoji: "🍅" },
  { name: tk("버섯"), emoji: "🍄" }, { name: tk("배추"), emoji: "🥬" }, { name: tk("오이"), emoji: "🥒" }, { name: tk("고추"), emoji: "🌶️" },
  { name: tk("돼지고기"), emoji: "🥓" }, { name: tk("소고기"), emoji: "🥩" }, { name: tk("닭고기"), emoji: "🍗" }, { name: tk("새우"), emoji: "🦐" },
  { name: tk("우유"), emoji: "🥛" }, { name: tk("버터"), emoji: "🧈" }, { name: tk("치즈"), emoji: "🧀" }, { name: tk("밀가루"), emoji: "🌾" },
  { name: tk("설탕"), emoji: "🍬" }, { name: tk("간장"), emoji: "🫙" }, { name: tk("레몬"), emoji: "🍋" }, { name: tk("국수"), emoji: "🍜" },
];

const GROUPS: { name: string; words: string[] }[] = [
  { name: "채소·과일", words: ["양파", "마늘", "파", "감자", "당근", "토마토", "버섯", "배추", "오이", "고추", "호박", "무", "시금치", "양배추", "상추", "깻잎", "생강", "레몬", "사과", "배", "부추", "콩나물", "가지", "브로콜리", "파프리카", "바질"] },
  { name: "고기·해산물", words: ["고기", "돼지", "닭", "새우", "오징어", "생선", "연어", "참치", "멸치", "조개", "베이컨", "햄", "어묵", "삼겹"] },
  { name: "달걀·유제품", words: ["달걀", "계란", "우유", "버터", "치즈", "크림", "요거트", "두부"] },
  { name: "곡물·면·빵", words: ["쌀", "밀가루", "국수", "면", "빵", "파스타", "떡", "누룩", "보리", "찹쌀", "이스트", "효모"] },
  { name: "양념", words: ["간장", "소금", "설탕", "고추장", "된장", "식초", "기름", "참기름", "후추", "고춧가루", "맛술", "올리고당", "꿀", "소스", "젓갈", "물엿"] },
];
// 겹치는 글자(소금·고춧가루·파스타)가 있어서 양념·곡물부터 확인한다.
const MATCH_ORDER = ["양념", "곡물·면·빵", "달걀·유제품", "고기·해산물", "채소·과일"].map((n) => GROUPS.find((g) => g.name === n)!);
export function groupOf(name: string): string {
  for (const g of MATCH_ORDER) if (g.words.some((w) => name.includes(w))) return g.name;
  return "기타";
}
export const GROUP_ORDER = [...GROUPS.map((g) => g.name), "기타"];
