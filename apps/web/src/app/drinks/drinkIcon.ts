import type { IconKey } from "@sotdam/shared";

const WORDS: [RegExp, IconKey][] = [[/보리|옥수수|메밀|미숫/, "wheat"], [/유자|레몬|귤/, "lemon"], [/녹차|쑥|솔잎|국화/, "leaf"], [/탄산|물$/, "water"], [/수정과|대추|쌍화|생강/, "mug"], [/매실|에이드|주스|화채/, "glass"], [/오미자/, "drops"]];
/** 음료 이름에 맞는 선 아이콘 */
export const drinkIcon = (d: { name: string; alcoholic: boolean }): IconKey => d.alcoholic ? "bottle" : WORDS.find(([r]) => r.test(d.name))?.[1] ?? "tea";
