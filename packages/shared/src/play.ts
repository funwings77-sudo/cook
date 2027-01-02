/** 오늘의 한 솥 · 세계 한 솥 여권 · 우리 동네 재료로 바꾸기 — 타입 · 엔드포인트 · 기기(비회원) 연속 기록 */
import type { Http } from "./v3api";
import type { RecipeCard } from "./types";
import type { Answer, PublicCook } from "./v3";

export interface PuzzleStreak { current: number; best: number; played: number; shieldUsed: boolean }
export interface PuzzleState {
  date: string; state: "READY" | "PLAYING" | "WON" | "LOST";
  clues: string[]; total: number; options: string[]; wrong: string[]; hints: number;
  /** 지금 맞히면 받는 점수(끝났으면 받은 점수) */
  score: number; triesLeft: number;
  /** 끝난 뒤에만 */
  answer?: { name: string; country: string; story: string; recipe?: RecipeCard | null } | null;
  /** 회원만. 비회원은 guestStreak 로 기기에서 센다 */
  streak?: PuzzleStreak | null;
  /** 한국어가 아닐 때: 보이는 재료 · 보기의 그 언어 이름(열쇠는 한국어) */
  words?: Record<string, string> | null;
}
/** 재료 · 보기를 화면 언어로. 번역이 없으면 그대로 */
export const puzzleWord = (s: PuzzleState, ko: string) => s.words?.[ko] ?? ko;
export interface PastPuzzles { items: { date: string; state: PuzzleState["state"]; score: number; answer?: string | null; open: boolean }[]; unlimited: boolean; leftToday: number }
export interface PuzzleTalk { threadId?: number | null; count: number; items: Answer[] }
export interface CookPhoto { cook: PublicCook; recipeId: number; recipeSlug: string; recipeTitle: string; country: string }
export interface PotWeek { from: string; to: string; name: string; country: string; story: string; recipe: RecipeCard; photos: CookPhoto[] }
/** 콘솔에서 켠 것만 온다 */
export interface PlayExtras { past: boolean; week?: PotWeek | null; scramble: boolean }
export interface Scramble { id: number; title: string; country: string; steps: string[] }
export interface ScrambleCheck { right: boolean[]; done: boolean; recipe?: RecipeCard | null }
export type PlaySwitch = "PAST" | "WEEK" | "SCRAMBLE";
export interface ScrambleAdminView { id: number; title: string; slug?: string | null; steps: string[]; recipeSteps: string[]; status: "DRAFT" | "APPROVED" | "HIDDEN"; reviewer?: string | null }
export interface PassportStamp { country: string; dishes: number; firstAt: string; lastAt: string; recipeId: number; recipeTitle: string; recipeSlug: string; photoUrl?: string | null }
export interface Passport { stamps: PassportStamp[]; waiting: string[]; totalCountries: number }
export interface LocalSwap { ingredient: string; options: { name: string; ratio: string; taste: string; allergen?: string | null }[] }

export interface PuzzleAdminView {
  id: number; answer: string; country: string; clues: string[]; options: string[]; story: string; difficulty: number; status: "DRAFT" | "APPROVED" | "HIDDEN";
  reviewer?: string | null; recipeTitle?: string | null; recipeSlug?: string | null; recipeCover?: string | null; sourceName?: string | null; license?: string | null;
  recipeIngredients: string[]; days: string[];
}
export interface PuzzleStats {
  days: number; started: number; finished: number; won: number; openedRecipe: number; cohort: number; returned: number;
  byDay: { date: string; answer: string; started: number; finished: number; won: number; openedRecipe: number; avgScore: number }[];
}

export function playEndpoints({ get, post, put }: Http) {
  return {
    puzzles: {
      /** 오늘 문제(없으면 undefined). guest = 기기가 만든 임의 열쇠 — 개인정보 없음 */
      today: (guest?: string, past?: string) => get<PuzzleState | undefined>("/puzzles/today", { guest, past }),
      hint: (b: { guest?: string; date: string; shown: number; past?: boolean }) => post<PuzzleState>("/puzzles/today/hint", b),
      guess: (b: { guest?: string; date: string; choice: string; past?: boolean }) => post<PuzzleState>("/puzzles/today/guess", b),
      open: (b: { guest?: string; date: string }) => post<void>("/puzzles/today/open", b),
      passport: () => get<Passport>("/me/passport"),
      past: (guest?: string) => get<PastPuzzles>("/puzzles/past", { guest }),
      extras: () => get<PlayExtras>("/puzzles/extras"),
      talk: (date: string, guest?: string) => get<PuzzleTalk>("/puzzles/talk", { date, guest }),
      say: (date: string, body: string) => post<PuzzleTalk>("/puzzles/talk", { date, body }),
      scramble: () => get<Scramble | undefined>("/puzzles/scramble"),
      checkScramble: (id: number, order: number[]) => post<ScrambleCheck>(`/puzzles/scramble/${id}`, { order }),
      photos: (size = 12) => get<CookPhoto[]>("/community/photos", { size }),
    },
    recipes: { swaps: (id: number) => get<LocalSwap[]>(`/recipes/${id}/swaps`) },
    master: {
      puzzles: () => get<PuzzleAdminView[]>("/master/puzzles"),
      savePuzzle: (id: number, b: Partial<Pick<PuzzleAdminView, "answer" | "clues" | "options" | "story" | "difficulty">>) => put<PuzzleAdminView>(`/master/puzzles/${id}`, b),
      approvePuzzle: (id: number) => post<PuzzleAdminView>(`/master/puzzles/${id}/approve`),
      hidePuzzle: (id: number) => post<void>(`/master/puzzles/${id}/hide`),
      puzzleCandidates: (size = 10) => post<PuzzleAdminView[]>(`/master/puzzles/candidates?size=${size}`),
      playSwitches: () => get<{ name: PlaySwitch; enabled: boolean }[]>("/master/puzzles/switches"),
      setPlaySwitch: (name: PlaySwitch, enabled: boolean) => put<{ name: PlaySwitch; enabled: boolean }[]>(`/master/puzzles/switches/${name}`, { name, enabled }),
      scrambles: () => get<ScrambleAdminView[]>("/master/puzzles/scrambles"),
      scrambleCandidates: () => post<ScrambleAdminView[]>("/master/puzzles/scrambles/candidates"),
      saveScramble: (id: number, b: { steps?: string[]; status: ScrambleAdminView["status"] }) => put<ScrambleAdminView[]>(`/master/puzzles/scrambles/${id}`, b),
      puzzleStats: (days = 14) => get<PuzzleStats>("/master/puzzles/stats", { days }),
    },
  };
}

const DAY = 86_400_000;
const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
const monthOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 7);

/** 비회원 연속 기록(서버 PuzzleRules.streak 과 같은 규칙): 빠진 하루는 그 달에 한 번 지켜 준다 */
export function guestStreak(finished: string[], today: string): PuzzleStreak {
  const days = [...new Set(finished)].map(dayNo).sort((a, b) => a - b), now = dayNo(today);
  const used = new Set<string>();
  const shield = (n: number) => { const m = monthOf(n); if (used.has(m)) return false; used.add(m); return true; };
  let run = 0, best = 0, prev: number | null = null;
  for (const d of days) {
    if (prev === null || d === prev + 1) run++;
    else if (d === prev + 2 && shield(prev + 1)) run++;
    else run = 1;
    best = Math.max(best, run);
    prev = d;
  }
  if (prev === null) return { current: 0, best: 0, played: 0, shieldUsed: false };
  if (prev < now - 1 && !(prev === now - 2 && shield(prev + 1))) run = 0;
  return { current: run, best, played: days.length, shieldUsed: used.has(monthOf(now)) };
}

/** 결과 공유문 — 정답 이름은 넣지 않는다 */
export function puzzleShareText(s: PuzzleState, lines: { title: string; result: string }, url: string): string {
  const shown = Math.min(s.total, 1 + s.hints + s.wrong.length);
  return `${lines.title}\n${lines.result}\n${"●".repeat(shown)}${"○".repeat(s.total - shown)}\n${url}`;
}
/** 끝났을 때 본 재료 수(정답 화면은 6개를 모두 보여 주므로 따로 센다) */
export const cluesSeen = (s: PuzzleState) => Math.min(s.total, 1 + s.hints + s.wrong.length);
