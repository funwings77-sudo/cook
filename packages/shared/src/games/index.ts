import type { AnyGame, GameDish, GameGroupCode } from "./core";
import { boss, cross, quest, story, world } from "./adventure";
import { cup, fortune, ladder, longer, rps, type, updown } from "./light";
import { catchGame, cut, heat, jeon, pour, runGame, skewer, stack, toast, whack } from "./touch";
import { flood, fridge, g2048, match3, merge, pop, sort } from "./merge";
import { bingo, hanoi, lights, mine, shop, slide, sudoku, swap, ttt } from "./puzzle";
import { count, cups, numbers, odd, pair, serve, spot } from "./eyes";
import { chosungQuiz, orderGame, ox, put, search, shadow, spell, three, zoom } from "./quiz";

export { GameRun, MAX_DT, RESUME_MS, SLOW } from "./core";
export type { AnyGame, ANode, BNode, BoxStyle, GameDish, GameEnd, GameEnv, GameGroupCode, GameMem, GameNode, GameView, Kid, PNode, SavedRun, TextStyle, VNode, XNode } from "./core";
export { GAME_LOCALES, gt, loadGameWords, gameWord } from "./words";
export { GAME_ART } from "./art";
export * from "./host";
export { putOk } from "./quiz";
export { skin } from "./skin";
export { QUEST, questGame } from "./adventure";

/** 묶음 안의 차례: 첫 출시(설계안 1장)가 맨 앞 */
export const GAMES: AnyGame[] = [
  world, quest, cross, story, boss,
  cup, type, fortune, ladder, updown, rps, longer,
  stack, heat, cut, jeon, catchGame, whack, toast, runGame, pour, skewer,
  pop, match3, sort, merge, fridge, g2048, flood,
  swap, slide, sudoku, mine, lights, hanoi, shop, ttt, bingo,
  odd, spot, count, cups, numbers, serve, pair,
  chosungQuiz, zoom, shadow, three, ox, spell, search, put, orderGame,
];
export const GAME_GROUPS: { code: GameGroupCode; title: string; sub: string; tint: string }[] = [
  { code: "ADVENTURE", title: "모험", sub: "길게 즐기는 놀이", tint: "#FFE3C2" }, { code: "LIGHT", title: "가볍게", sub: "고르기만 하면 끝", tint: "#FFD9DC" }, { code: "TOUCH", title: "손맛", sub: "톡 누르는 재미", tint: "#FFF0C0" },
  { code: "MERGE", title: "모으고 합치기", sub: "터지고 합쳐지고", tint: "#DCEFD3" }, { code: "PUZZLE", title: "차분한 퍼즐", sub: "천천히 생각하기", tint: "#D9EBF3" }, { code: "EYES", title: "눈썰미와 기억", sub: "눈 크게 뜨고", tint: "#EADFF6" }, { code: "QUIZ", title: "요리 퀴즈", sub: "놀면서 알아 가기", tint: "#F1E4D0" },
];
export const gameOf = (code: string | null | undefined): AnyGame | undefined => GAMES.find((g) => g.code === code);
/** 이 언어 · 이 요리들로 열 수 있는 놀이 */
export const gamesFor = (locale: string, pool?: GameDish[]): AnyGame[] => GAMES.filter((g) => (locale === "ko" || !g.ko) && (!pool || (pool.length > 0 && (!g.need || g.need(pool)))));
/** 요일 편성(설계안 3.1): 일 월 화 수 목 금 토. 한국어 놀이 날에 다른 언어면 가까운 놀이로 */
const WEEK = ["cut", "pop", "fridge", "chosung", "stack", "cup", "merge"];
export const todayGame = (date: string, locale: string, set?: string | null): string => { const c = set && gameOf(set) ? set : WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()]; return locale !== "ko" && gameOf(c)?.ko ? "zoom" : c; };
/** 금요일 편은 주말에 만들 요리까지, 주말에는 시간 제한 없이 */
export const isWeekend = (date: string) => [0, 5, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
