/**
 * 솥담 놀이방 엔진. 놀이 하나 = 상태(JSON) + 그림 명세(view) + 누르기(act) + 흐르는 시간(tick).
 * 웹과 앱은 이 명세를 그리기만 한다 → 규칙과 문구가 한곳에 있고, 화면 없이 시험할 수 있다.
 * 원칙(설계안 2.3 · 7.5): 누르기 하나로만 한다 · 실패 화면이 없다 · 도움은 늘 무료 · 움직임은 지난 시간으로 계산하고 한 번에 50ms 까지만.
 */
import { countryName } from "../tokens";
import { gt } from "./words";

// ───────── 그림 명세(React Native 스타일의 웹 공통 부분만) ─────────
export type Len = number | `${number}%`;
export interface BoxStyle {
  width?: Len; height?: Len; minHeight?: number; maxWidth?: Len; minWidth?: number; flex?: number; flexGrow?: number; aspectRatio?: number;
  flexDirection?: "row" | "column" | "row-reverse" | "column-reverse"; flexWrap?: "wrap"; gap?: number;
  alignItems?: "center" | "flex-start" | "flex-end" | "stretch"; justifyContent?: "center" | "space-between" | "flex-start" | "flex-end"; alignSelf?: "center" | "flex-start" | "stretch";
  padding?: number; paddingTop?: number; paddingBottom?: number; paddingLeft?: number; paddingRight?: number; marginTop?: number; marginBottom?: number;
  position?: "absolute"; left?: Len; right?: Len; top?: Len; bottom?: Len; zIndex?: number; overflow?: "hidden";
  backgroundColor?: string; opacity?: number; borderRadius?: number; borderTopLeftRadius?: number; borderTopRightRadius?: number; borderBottomLeftRadius?: number; borderBottomRightRadius?: number;
  borderWidth?: number; borderTopWidth?: number; borderBottomWidth?: number; borderRightWidth?: number; borderColor?: string; borderStyle?: "dashed" | "solid"; transform?: string; filter?: string;
}
export interface TextStyle { fontSize?: number; fontWeight?: "400" | "600" | "700" | "800"; color?: string; textAlign?: "center" | "left"; textDecorationLine?: "line-through"; lineHeight?: number }
export type Fx = "pop" | "wink" | "shake";
/** live = 매 프레임 값이 바뀌는 칸의 이름(run.live 가 스타일을 준다) · tr = 값이 바뀌면 부드럽게 옮길 시간(ms) */
export interface VNode { t: "v"; s: BoxStyle; c: Kid[]; fx?: Fx; tr?: number; live?: string; label?: string; hide?: boolean; k?: string }
export interface XNode { t: "x"; x: string; s: TextStyle }
export interface ANode { t: "a"; n: string; s: BoxStyle }
/** 요리 사진. zoom · at = 가까이 보기, tile = [몇째 조각, 한 줄 조각 수] */
export interface PNode { t: "p"; d: string; s: BoxStyle; zoom?: number; at?: readonly [number, number]; tile?: readonly [number, number]; label?: string }
export interface BNode { t: "b"; a: string; i: string; s: BoxStyle; c: Kid[]; label?: string; off?: boolean; on?: boolean; fx?: Fx; tr?: number }
export type GameNode = VNode | XNode | ANode | PNode | BNode;
export type Kid = GameNode | null | false | undefined | "";

export const C = { pot: "#1D1715", pan: "#3A302C", sun: "#F5B71E", onSun: "#402D00", card: "#FAF6EF", chip: "#F4EDE2", ink: "#1F1810", soft: "#6B5D4E", white: "#FFFFFF", warm: "#FFF3D1", wood: "#8A5A2B", woodDark: "#6D4319", sky: "#CFE6EA", dash: "#B3A187", off: "#786B5D" };

export const box = (s: BoxStyle, ...c: Kid[]): VNode => ({ t: "v", s, c });
export const row = (s: BoxStyle, ...c: Kid[]): VNode => ({ t: "v", s: { flexDirection: "row", ...s }, c });
export const txt = (x: string | number, s: TextStyle = {}): XNode => ({ t: "x", x: String(x), s: { fontSize: 16, color: C.ink, ...s } });
export const bold = (x: string | number, s: TextStyle = {}): XNode => txt(x, { fontWeight: "700", textAlign: "center", ...s });
export const art = (n: string, s: BoxStyle | number = { width: "84%", aspectRatio: 1 }): ANode => ({ t: "a", n, s: typeof s === "number" ? { width: s, height: s } : s });
export const photo = (d: string, s: BoxStyle, more: Partial<PNode> = {}): PNode => ({ t: "p", d, s, ...more });
export const btn = (a: string, i: string | number, s: BoxStyle, c: Kid[], more: Partial<BNode> = {}): BNode => ({ t: "b", a, i: String(i), s: { alignItems: "center", justifyContent: "center", ...s }, c, ...more });

/** n칸씩 줄 세우기. 마지막 줄의 빈자리도 같은 너비로 */
export const grid = (n: number, cells: Kid[], gap = 8): VNode => box({ gap }, ...Array.from({ length: Math.ceil(cells.length / n) }, (_, r) =>
  row({ gap }, ...Array.from({ length: n }, (_, c) => box({ flex: 1, minWidth: 0 }, cells[r * n + c])))));
/** 어두운 판 위의 칸들. 여섯 칸부터는 사이를 좁혀 360 화면에서도 한 칸이 48 이상 */
export const board = (n: number, cells: Kid[], s: BoxStyle = {}, gap = 6): VNode => box({ backgroundColor: C.pot, borderRadius: 20, padding: n > 5 ? 5 : 9, ...s }, grid(n, cells, n > 5 ? Math.min(gap, 4) : gap));
export const ring = (on: boolean, color = C.sun): BoxStyle => ({ borderWidth: 4, borderColor: on ? color : "transparent" });
export const tileBtn = (i: number, c: Kid[], more: Partial<BNode> = {}, s: BoxStyle = {}): BNode => btn("t", i, { width: "100%", aspectRatio: 1, borderRadius: 12, backgroundColor: C.white, ...ring(false), ...s }, c, more);
export interface Choice { i: string | number; label: string; off?: boolean; yes?: boolean; a?: string }
/** 글자 보기 단추. 틀린 것은 줄을 긋고(빨강 없음) 못 누르게 */
export const choices = (n: number, list: Choice[]): VNode => grid(n, list.map((o) => btn(o.a ?? "t", o.i,
  { width: "100%", minHeight: 56, borderRadius: 16, padding: 6, backgroundColor: o.yes ? C.sun : o.off ? C.white : C.chip, borderWidth: 2, borderColor: o.off && !o.yes ? "#E6DCCB" : "transparent" },
  [bold(o.label, { fontSize: 17, color: o.yes ? C.onSun : o.off ? C.off : C.ink, ...(o.off && !o.yes ? { textDecorationLine: "line-through" as const } : {}) })], { off: !!(o.off || o.yes), label: o.off && !o.yes ? `${o.label}, ${gt("아니에요")}` : o.label })));
export const plain = (a: string, label: string, off = false): BNode => btn(a, "", { flex: 1, minHeight: 52, minWidth: 130, borderRadius: 26, padding: 8, backgroundColor: C.chip, opacity: off ? 0.45 : 1 }, [bold(label, { fontWeight: "600" })], { off });
export const main = (a: string, label: string, off = false): BNode => btn(a, "", { width: "100%", minHeight: 58, borderRadius: 29, padding: 8, backgroundColor: C.sun, opacity: off ? 0.45 : 1 }, [bold(label, { fontSize: 17, color: C.onSun })], { off });
export const buttons = (...c: Kid[]): VNode => row({ gap: 8, flexWrap: "wrap" }, ...c);
/** 재료 그림 칩 줄 */
export const chips = (c: Kid[]): VNode => row({ gap: 8, justifyContent: "center", backgroundColor: C.card, borderRadius: 18, padding: 8 }, ...c);
export const thumb = (d: string, title: string, sub?: string): VNode => row({ gap: 14, alignItems: "center", backgroundColor: C.card, borderRadius: 18, padding: 10 },
  photo(d, { width: 96, height: 72, borderRadius: 12 }), box({ flex: 1, minWidth: 0, gap: 2 }, txt(title, { fontWeight: "700", fontSize: 19 }), sub ? txt(sub, { fontSize: 14, color: C.soft }) : null));
export const potBox = (...c: Kid[]): VNode => box({ backgroundColor: C.pot, borderRadius: 22, padding: 14, gap: 10, alignItems: "center" }, ...c);
export const potArt = (w: number): ANode => art("솥", { width: w, height: Math.round(w * 130 / 300) });

// ───────── 요리 사실 한 벌(서버가 검수한 것만 준다) ─────────
export interface GameDish {
  code: string; name: string; country: string; minutes: number; intro: string;
  /** 대표 재료 4개 · 이 레시피 이름을 가진 어느 레시피에도 없는 재료 */
  ing: string[]; not: string[];
  /** 네 문장 순서 · 짝꿍 재료(그림 있는 것) · 종류 · 확대할 중심(%) */
  order?: string[] | null; hero?: string | null; kind?: string | null; focus?: [number, number] | null;
  /** 시간을 사람이 확인했나 · 고를 때 더하는 점수(제철 +2, 인기 +2, 30분 이하 +1, 최근 -3) */
  timeChecked?: boolean; weight?: number;
  photo?: string | null; recipeId: number; slug: string;
  source?: { name?: string | null; license?: string | null; url?: string | null } | null; photoCredit?: { author?: string | null; license?: string | null; url?: string | null } | null;
}

export interface GameEnd { dish: string; text: string; share: string; /** 내 기록(놀이마다 뜻이 다르다) */ score?: number; /** 결과 아래 한 줄 */ line?: string }
export interface GameView { /** 제목 옆 짧은 진행 표시 */ count?: string; body: Kid[]; /** 화면 읽기가 읽는 안내 한 줄 */ msg?: string; foot?: Kid[] }

interface Timer { left: number; a: string; i: string; lock?: boolean; end?: GameEnd }
export interface GameMem { [k: string]: unknown }
export interface GameEnv {
  dishes: GameDish[]; slow?: boolean; /** 움직임 줄이기 */ calm?: boolean; weekend?: boolean; rnd?: () => number;
  /** 기기에 남는 놀이별 기억(단계 · 지도 위치 · 최근 한마디) */ mem?: GameMem; today?: string; /** 이 요리로 시작(레시피 화면의 '만들기 전에 연습하기') */ want?: string;
}

/** 놀이가 쓰는 도구. 무작위 · 시간 예약 · 끝내기가 모두 여기를 지나간다 */
export class Ctx {
  env: GameEnv; timers: Timer[] = []; ms = 0; mistakes = 0; helps = 0; over: GameEnd | null = null;
  constructor(env: GameEnv) { this.env = env; }
  get slow() { return !!this.env.slow; }
  get calm() { return !!this.env.calm; }
  get pool() { return this.env.dishes; }
  get mem(): GameMem { return (this.env.mem ??= {}); }
  rnd = () => (this.env.rnd ?? Math.random)();
  int = (n: number) => Math.floor(this.rnd() * n);
  pick = <T>(a: readonly T[]): T => a[this.int(a.length)];
  sh = <T>(a: readonly T[]): T[] => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = this.int(i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  /** 그 요리가 지금 없으면(레시피가 내려감) 다른 요리로 */
  dish = (code: string): GameDish => this.pool.find((d) => d.code === code) ?? this.pool[0];
  name = (code: string) => gt(this.dish(code).name);
  has = (code: string) => this.pool.some((d) => d.code === code);
  /** 화면 시간으로 ms 뒤에 a 를 부른다. lock 이면 그동안 누르는 것을 모두 무시 */
  after = (ms: number, a: string, i: string | number = "", lock = false) => { this.timers.push({ left: ms, a, i: String(i), lock }); };
  lock = (ms: number, a: string, i: string | number = "") => this.after(ms, a, i, true);
  cancel = () => { this.timers = []; };
  help = () => { this.helps++; };
  miss = () => { this.mistakes++; };
  /** 결과로. ms 동안 마지막 모습을 보여 준다(그사이 누름은 무시 → 결과는 한 번만) */
  end = (r: GameEnd, ms = 600) => { if (this.timers.some((x) => x.end)) return; const end = { ...r, dish: this.dish(r.dish).code }; if (ms <= 0) this.over = end; else this.timers = [{ left: ms, a: "", i: "", lock: true, end }]; };
}

export interface GameDef<S> {
  code: string; group: GameGroupCode; art: string;
  title: string; desc: string; fun: string; help: string; link: string;
  /** 내 기록: 단위({v} 자리에 값) · low = 적을수록 좋음 */
  record?: { unit: string; low?: boolean };
  /** 움직임에 맞춰 누르는 놀이 → '천천히 하기'를 늘 보여 준다 */
  timing?: boolean;
  /** 한국어에서만(초성 · 글자 놀이) */
  ko?: boolean;
  /** 이 놀이에 필요한 요리 수 */
  need?: (pool: GameDish[]) => boolean;
  start(c: Ctx): S;
  view(s: S, c: Ctx): GameView;
  act(s: S, c: Ctx, a: string, i: string): void;
  /** dt 는 천천히 하기가 이미 들어간 값. 그림 구조가 바뀌었으면 true */
  tick?(s: S, c: Ctx, dt: number): boolean;
  live?(s: S, id: string, c: Ctx): BoxStyle;
}
export type GameGroupCode = "ADVENTURE" | "LIGHT" | "TOUCH" | "MERGE" | "PUZZLE" | "EYES" | "QUIZ";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameDef<any>;
export const game = <S>(d: GameDef<S>): AnyGame => d as AnyGame;

export const MAX_DT = 50, SLOW = 0.6, RESUME_MS = 10 * 60_000;
export interface SavedRun { code: string; at: number; s: unknown; timers: Timer[]; ms: number; mistakes: number; helps: number; id: string }

/** 한 판. 화면은 frame(지난 시간)과 press(누름)만 부르고, true 가 오면 다시 그린다 */
export class GameRun {
  def: AnyGame; c: Ctx; s: unknown; /** 같은 결과가 두 번 저장되지 않게 하는 판 번호 */ id: string;
  constructor(def: AnyGame, env: GameEnv, id: string, saved?: SavedRun | null) {
    this.def = def; this.id = id; this.c = new Ctx(env);
    if (saved && saved.code === def.code) {
      this.s = saved.s; this.id = saved.id;
      Object.assign(this.c, { timers: saved.timers, ms: saved.ms, mistakes: saved.mistakes, helps: saved.helps });
    } else this.s = def.start(this.c);
  }
  get over() { return this.c.over; }
  /** 매 프레임 일이 있나(없으면 화면이 쉬어도 된다) */
  get busy() { return !this.over && (!!this.def.tick || this.c.timers.length > 0); }
  frame(raw: number): boolean {
    if (this.over) return false;
    const dt = Math.min(MAX_DT, Math.max(0, raw));
    this.c.ms += dt;
    let draw = false;
    const due = this.c.timers.filter((x) => (x.left -= dt) <= 0);
    if (due.length) {
      this.c.timers = this.c.timers.filter((x) => !due.includes(x));
      for (const x of due) { if (x.end) this.c.over = x.end; else this.def.act(this.s, this.c, x.a, x.i); }
      draw = true;
    }
    if (!this.over && this.def.tick && !this.c.timers.some((x) => x.end)) draw = this.def.tick(this.s, this.c, dt * (this.c.slow ? SLOW : 1)) || draw;
    return draw;
  }
  /** 누른 순간까지의 시간을 먼저 흘린 뒤 판정한다 */
  press(a: string, i = "", since = 0): boolean {
    if (this.over) return false;
    if (since > 0) this.frame(since);
    if (this.over || this.c.timers.some((x) => x.lock)) return true;
    this.def.act(this.s, this.c, a, i);
    return true;
  }
  view(): GameView { return this.def.view(this.s, this.c); }
  live(id: string): BoxStyle { return this.def.live?.(this.s, id, this.c) ?? {}; }
  save(at: number): SavedRun { const { timers, ms, mistakes, helps } = this.c; return { code: this.def.code, at, s: this.s, timers, ms, mistakes, helps, id: this.id }; }
}

export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** 나란한 칸(위아래 · 양옆) */
export const beside = (i: number, n: number, rows = n): number[] => [i % n < n - 1 ? i + 1 : -1, i % n > 0 ? i - 1 : -1, i < n * (rows - 1) ? i + n : -1, i - n].filter((x) => x >= 0);
/** 같은 값으로 이어진 덩어리 */
export function patch<T>(b: readonly T[], from: number, n: number): number[] {
  const seen = new Set([from]), q = [from];
  while (q.length) for (const y of beside(q.pop()!, n, b.length / n)) if (!seen.has(y) && b[y] === b[from]) { seen.add(y); q.push(y); }
  return [...seen];
}
export const land = (code: string) => countryName[code] ?? code;
export const secs = (ms: number) => Math.round(ms / 100) / 10;
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
export const chosung = (w: string) => [...w].map((c) => { const n = c.charCodeAt(0) - 44032; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c; }).join(" ");
