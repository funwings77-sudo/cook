/** 오늘의 한 솥 · 세계 한 솥 여권 · 우리 동네 재료로 바꾸기 — 타입 · 엔드포인트 · 기기(비회원) 연속 기록 */
import type { Http } from "./v3api";
import type { RecipeCard } from "./types";
import type { Answer, PublicCook } from "./v3";
import type { GameDish } from "./games/core";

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
  /** 쉬운 버전(재료 2개부터 · 보기 4개 · 점수 숫자 없음) */
  easy?: boolean; /** 처음 보이는 재료 수 */ start?: number;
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

// ───────── 놀이방 ─────────
/** 이번 주 상차림: 놀이한 날 그릇 하나. filled = 놀이에 나온 요리를 그날 실제로 만들고 기록함 */
export interface PlayTray { from: string; to: string; days: { date: string; played: boolean; filled: boolean }[]; count: number }
export interface PlayToday { date: string; game?: string | null; hidden: string[]; tray: PlayTray; puzzleDone: boolean }
export interface PlayMet { code: string; name: string; country: string; photo: string; slug: string; metOn: string; cooked: boolean }
export interface PlayRecord { weeks: PlayTray[]; dishes: PlayMet[]; total: number }
export interface PlayDone { guest?: string; id: string; ms: number; mistakes: number; helps: number; score?: number; slow: boolean; dish: string; finishedAt: string }
export type PlayEvent = "open" | "start" | "help" | "again" | "to_recipe" | "share";
export interface PlayFacts { name: string; country: string; minutes: number; intro: string; ing: string[]; not: string[]; order?: string[] | null; hero?: string | null; kind?: string | null; focus?: [number, number] | null; timeChecked: boolean }
export interface PlayContentView {
  id: number; code: string; ref: string; facts: PlayFacts; status: "DRAFT" | "REVIEW" | "LIVE" | "STALE"; note?: string | null; reviewer?: string | null; secondReviewer?: string | null; reviewedAt?: string | null;
  recipeTitle?: string | null; recipeSlug?: string | null; cover?: string | null; recipeMinutes?: number | null; minutesEstimated: boolean; recipeIngredients: string[]; recipeSteps: string[];
  sourceName?: string | null; license?: string | null; reports: { ingredient: string; count: number }[]; problems: string[];
}
export interface PlayStats {
  days: number; people: number; cohort: number; returned: number; cookedIn24h: number;
  games: { game: string; starts: number; finishes: number; again: number; helps: number; shares: number; toRecipe: number; medianMs: number; mistakes: number; hidden: boolean }[];
  puzzle: { variant: "A" | "B"; started: number; finished: number; won: number; openedRecipe: number }[]; schedule: { date: string; game: string }[];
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
    play: {
      today: (guest?: string) => get<PlayToday>("/play/today", { guest }),
      /** 놀이에 쓰는 요리 사실. 못 먹는 재료가 든 요리는 서버가 뺀다. recipe = 이 레시피만 */
      dishes: (guest?: string, recipe?: number) => get<GameDish[]>("/play/dishes", { guest, recipe }),
      finish: (game: string, b: PlayDone) => post<{ first: boolean; tray: PlayTray }>(`/play/${game}/results`, b),
      event: (game: string, event: PlayEvent, id?: string) => post<void>("/play/events", { game, event, id }),
      report: (dish: string, ingredient: string, guest?: string) => post<void>(`/play/contents/${dish}/reports`, { guest, ingredient }),
      record: (guest?: string) => get<PlayRecord>("/play/record", { guest }),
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
      playContents: () => get<PlayContentView[]>("/master/play/contents"),
      savePlayContent: (id: number, f: PlayFacts) => put<PlayContentView>(`/master/play/contents/${id}`, f),
      setPlayContent: (id: number, status: "APPROVE" | "DRAFT") => post<PlayContentView>(`/master/play/contents/${id}/status`, { status }),
      playCandidates: (size = 10) => post<PlayContentView[]>(`/master/play/contents/candidates?size=${size}`),
      setPlayDay: (date: string, game: string) => put<{ date: string; game: string }[]>("/master/play/schedule", { date, game }),
      hidePlayGame: (game: string, hidden: boolean) => put<void>(`/master/play/games/${game}`, { hidden }),
      playStats: (days = 14) => get<PlayStats>("/master/play/stats", { days }),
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
  const shown = cluesSeen(s);
  return `${lines.title}\n${lines.result}\n${"●".repeat(shown)}${"○".repeat(s.total - shown)}\n${url}`;
}
/** 끝났을 때 본 재료 수(정답 화면은 6개를 모두 보여 주므로 따로 센다) */
export const cluesSeen = (s: PuzzleState) => Math.min(s.total, (s.start ?? 1) + s.hints + s.wrong.length);
