/** 놀이 화면이 함께 쓰는 일(웹 · 앱 같음): 기기 기억 · 이어 하기 · 내 기록 · 끝낸 판 보내기 */
import type { PlayDone } from "../play";
import { GameRun, RESUME_MS, type AnyGame, type GameDish, type GameEnv, type GameMem, type SavedRun } from "./core";
import { gt } from "./words";

/** 기기 저장소(바로 읽히는 것). 웹 = localStorage, 앱 = 미리 읽어 둔 AsyncStorage */
export interface PlayStore { get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void }
const MEM = "play.mem", RUN = "play.run", BEST = "play.best", SLOW_KEY = "play.slow", QUEUE = "play.queue";
export const PLAY_KEYS = [MEM, RUN, BEST, SLOW_KEY, QUEUE];

/** 천천히 하기. 고른 적이 없으면 '움직임 줄이기' 설정을 따른다 */
export const slowOn = (s: PlayStore, calm: boolean): boolean => s.get<boolean | null>(SLOW_KEY, null) ?? calm;
export const setSlow = (s: PlayStore, on: boolean) => s.set(SLOW_KEY, on);

export function openRun(s: PlayStore, def: AnyGame, o: { dishes: GameDish[]; id: string; now: number; slow: boolean; calm: boolean; weekend?: boolean; today: string; fresh?: boolean; want?: string }): GameRun {
  const mem = s.get<Record<string, GameMem>>(MEM, {})[def.code] ?? {};
  const env: GameEnv = { dishes: o.dishes, slow: !!def.timing && o.slow, calm: o.calm, weekend: o.weekend, today: o.today, mem, want: o.want };
  const old = s.get<SavedRun | null>(RUN, null), codes = new Set(o.dishes.map((d) => d.code));
  // 10분 안에 돌아오면 이어서. 그 판에 쓰인 요리가 이제 없으면 새 판
  const ok = !o.fresh && !o.want && old && old.code === def.code && o.now - old.at < RESUME_MS && usedDishes(old.s, codes).every((c) => codes.has(c));
  const run = new GameRun(def, env, o.id, ok ? old : null);
  saveMem(s, run);
  return run;
}
/** 상태에 들어 있는 요리(사진을 미리 받고, 이어 할 수 있는지 볼 때) */
export function usedDishes(state: unknown, codes: ReadonlySet<string>): string[] {
  const out = new Set<string>(), go = (x: unknown) => { if (typeof x === "string") { if (codes.has(x)) out.add(x); } else if (Array.isArray(x)) x.forEach(go); else if (x && typeof x === "object") Object.values(x).forEach(go); };
  go(state);
  return [...out];
}
export function saveMem(s: PlayStore, run: GameRun) { const all = s.get<Record<string, GameMem>>(MEM, {}); s.set(MEM, { ...all, [run.def.code]: run.c.mem }); }
export const memOf = (s: PlayStore, code: string): GameMem => s.get<Record<string, GameMem>>(MEM, {})[code] ?? {};
export const setMem = (s: PlayStore, code: string, m: GameMem) => s.set(MEM, { ...s.get<Record<string, GameMem>>(MEM, {}), [code]: m });
/** 나갈 때: 하던 판을 남긴다. 끝났으면 지운다 */
export function leaveRun(s: PlayStore, run: GameRun, now: number) { saveMem(s, run); s.set(RUN, run.over ? null : run.save(now)); }

/** 내 기록. 천천히 한 것은 따로 둔다. 돌려주는 글은 결과 문장 아래 한 줄 */
export function myBest(s: PlayStore, run: GameRun): string | null {
  const r = run.def.record, v = run.over?.score;
  if (!r || v === undefined) return null;
  const key = run.def.code + (run.c.slow ? ":slow" : ""), all = s.get<Record<string, number>>(BEST, {}), old = all[key];
  const better = old === undefined || (r.low ? v < old : v > old), best = better ? v : old;
  if (better) s.set(BEST, { ...all, [key]: v });
  const text = gt(r.unit, { v: best });
  return better && old !== undefined ? gt("내 기록을 바꿨어요: {x}", { x: text }) : gt("내 최고 기록 {x}", { x: text });
}

export const doneOf = (run: GameRun, now: Date, guest?: string): PlayDone => ({ guest, id: run.id, ms: Math.round(run.c.ms), mistakes: run.c.mistakes, helps: run.c.helps, score: run.over?.score, slow: run.c.slow, dish: run.over!.dish, finishedAt: now.toISOString() });

/** 끝낸 판 보내기: 실패하면 기기에 남겨 두고 세 번까지 다시 보낸다. 같은 판 번호라 두 번 저장되지 않는다 */
interface Waiting { game: string; b: PlayDone; tries: number }
export async function sendDone<T>(s: PlayStore, send: (game: string, b: PlayDone) => Promise<T>, add?: { game: string; b: PlayDone }): Promise<T | undefined> {
  const list: Waiting[] = [...s.get<Waiting[]>(QUEUE, []), ...(add ? [{ ...add, tries: 0 }] : [])].slice(-20);
  s.set(QUEUE, list);
  let last: T | undefined;
  for (const x of list) {
    let sent = false;
    try { last = await send(x.game, x.b); sent = true; } catch { /* 다음에 다시 */ }
    s.set(QUEUE, s.get<Waiting[]>(QUEUE, []).flatMap((y) => (y.b.id !== x.b.id ? [y] : sent || y.tries >= 3 ? [] : [{ ...y, tries: y.tries + 1 }])));
  }
  return last;
}
export const waitingCount = (s: PlayStore) => s.get<Waiting[]>(QUEUE, []).length;
