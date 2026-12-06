import { tk } from "@sotdam/shared";

/** 그림 칩용 재료 24개(외부 사진 대신 이모지 그림). 이름은 API 재료명과 같은 한국어 표기. */
export const PANTRY_ITEMS: { name: string; emoji: string }[] = [
  { name: tk("달걀"), emoji: "🥚" },
  { name: tk("밥"), emoji: "🍚" },
  { name: tk("김치"), emoji: "🥬" },
  { name: tk("양파"), emoji: "🧅" },
  { name: tk("대파"), emoji: "🌿" },
  { name: tk("마늘"), emoji: "🧄" },
  { name: tk("감자"), emoji: "🥔" },
  { name: tk("당근"), emoji: "🥕" },
  { name: tk("토마토"), emoji: "🍅" },
  { name: tk("버섯"), emoji: "🍄" },
  { name: tk("두부"), emoji: "⬜" },
  { name: tk("돼지고기"), emoji: "🥓" },
  { name: tk("소고기"), emoji: "🥩" },
  { name: tk("닭고기"), emoji: "🍗" },
  { name: tk("새우"), emoji: "🦐" },
  { name: tk("우유"), emoji: "🥛" },
  { name: tk("버터"), emoji: "🧈" },
  { name: tk("치즈"), emoji: "🧀" },
  { name: tk("밀가루"), emoji: "🌾" },
  { name: tk("설탕"), emoji: "🍬" },
  { name: tk("간장"), emoji: "🫙" },
  { name: tk("고추장"), emoji: "🌶️" },
  { name: tk("쌀"), emoji: "🌾" },
  { name: tk("레몬"), emoji: "🍋" },
];

/** 못 먹는 재료(처음 질문) — 흔한 알레르기·기피 재료. */
export const AVOID_ITEMS: { name: string; emoji: string }[] = [
  { name: tk("달걀"), emoji: "🥚" },
  { name: tk("우유"), emoji: "🥛" },
  { name: tk("땅콩"), emoji: "🥜" },
  { name: tk("밀가루"), emoji: "🌾" },
  { name: tk("새우"), emoji: "🦐" },
  { name: tk("게"), emoji: "🦀" },
  { name: tk("돼지고기"), emoji: "🥓" },
  { name: tk("소고기"), emoji: "🥩" },
  { name: tk("생선"), emoji: "🐟" },
  { name: tk("콩"), emoji: "🫘" },
  { name: tk("견과류"), emoji: "🌰" },
  { name: tk("복숭아"), emoji: "🍑" },
];
