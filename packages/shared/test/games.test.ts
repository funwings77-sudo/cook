import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { BNode, GameDish, Kid } from "../src/games/core.ts";

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/.*(?<!\.ts)$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const { GAMES, GAME_ART, GAME_GROUPS, GameRun, gamesFor, gameOf, questGame, todayGame } = await import("../src/games/index.ts");
const M = await import("../src/games/merge.ts"), P = await import("../src/games/puzzle.ts"), Q = await import("../src/games/quiz.ts"), E = await import("../src/games/eyes.ts"), { Ctx } = await import("../src/games/core.ts");

const dishes: GameDish[] = JSON.parse(readFileSync(new URL("../../../apps/api/src/main/resources/play/dishes.json", import.meta.url), "utf8")).map((d: GameDish, i: number) => ({ ...d, recipeId: i + 1, slug: `r${i}`, photo: "x" }));
/** 씨앗 있는 무작위(mulberry32) */
const rng = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const walk = (k: Kid[], f: (n: Exclude<Kid, null | false | undefined | "">) => void) => { for (const n of k) if (n) { f(n); if (n.t === "v" || n.t === "b") walk(n.c, f); } };
const buttonsOf = (v: { body: Kid[]; foot?: Kid[] }) => { const o: BNode[] = []; walk([...v.body, ...(v.foot ?? [])], (n) => { if (n.t === "b" && !n.off) o.push(n); }); return o; };
/** 무작위로는 못 푸는 것만 눈이 하는 일을 대신한다: 본 순서 외우기 · 사진 자리 · 빵이 튀었나 */
type S = Record<string, never> & { go?: string | number; q: number[]; i: number; show: boolean; o: number[]; a: number; up: boolean };
const SMART: Record<string, (s: S) => [string, string | number] | "wait" | null> = {
  serve: (s) => (s.show ? "wait" : ["t", s.q[s.i]]),
  toast: (s) => (s.up ? null : "wait"),
  swap: (s) => { const to = s.o.findIndex((x, i) => x !== i); return ["t", s.a < 0 ? to : s.o.indexOf(s.a)]; },
};
/** 되돌리는 단추는 다른 것이 없을 때와 아주 가끔만 */
const BACK = ["undo", "empty", "clear", "re", "size", "report", "peek", "again", "more"];

function playOut(g: (typeof GAMES)[number], seed: number, see?: (run: InstanceType<typeof GameRun>) => void) {
    const rnd = rng(seed * 97), mem = {}, run = new GameRun(g, { dishes, rnd, mem, slow: seed === 2, calm: seed === 3, today: "2027-01-02", weekend: seed === 4 }, "x");
    let n = 0;
    for (; n < 400000 && !run.over; n++) {
      if (run.busy) run.frame(rnd() * 60);
      if (run.over || rnd() < (g.tick ? 0.8 : 0)) continue;
      const s = run.s as S, smart = rnd() < 0.9 && SMART[g.code]?.(s);
      if (smart === "wait" && run.busy) continue;
      if (smart && smart !== "wait") { run.press(smart[0], String(smart[1])); continue; }
      see?.(run);
      const v = run.view(); assert.ok(v.body.length, "빈 화면");
      const all = buttonsOf(v), fwd = all.filter((b) => !BACK.includes(b.a)), hint = all.find((b) => b.a === "hint");
      const b = hint && g.code === "slide" ? hint : fwd.length && rnd() > 0.06 ? fwd[Math.floor(rnd() * fwd.length)] : all[Math.floor(rnd() * all.length)];
      if (b) run.press(b.a, b.i); else assert.ok(run.busy, `${g.code}: 누를 것도 기다릴 것도 없다 — ${JSON.stringify(run.s).slice(0, 300)}`);
      if (n % 50 === 0) assert.deepEqual(JSON.parse(JSON.stringify(run.s)), run.s, "상태는 그대로 저장된다");
    }
    assert.ok(run.over, `${g.code}: 씨앗 ${seed}, ${n}번 눌러도 안 끝남 — ${JSON.stringify(run.s).slice(0, 400)}`);
    assert.ok(run.over!.text && run.over!.share && dishes.some((d) => d.code === run.over!.dish));
    assert.ok(!/\{\w+\}/.test(run.over!.text + run.over!.share + (run.over!.line ?? "")), run.over!.text);
    return run;
}
// 원정은 화면이 다른 놀이를 열어 준다 → 아래에서 따로
for (const g of GAMES) if (g.code !== "quest") test(`${g.title}: 아무 데나 눌러도 끝까지 간다`, () => { for (let seed = 1; seed <= 6; seed++) playOut(g, seed); });

test("솥담 원정: 여섯 곳을 지나면 끝나고, 다른 놀이를 하고 와도 자리가 그대로다", () => {
  const mem: Record<string, unknown> = {}, g = gameOf("quest")!;
  for (let i = 0; i < 6; i++) {
    const r = new GameRun(g, { dishes, mem, rnd: rng(i) }, "x"), b = buttonsOf(r.view());
    assert.ok(b.length); r.press("go", ""); assert.equal((r.s as { go: number }).go, i); assert.ok(gameOf(questGame(i, true))); assert.ok(!gameOf(questGame(i, false))!.ko);
    mem.at = i + 1;
  }
  assert.equal(new GameRun(g, { dishes, mem, rnd: rng(1) }, "x").view().count, "6/6");
});
test("놀이 54개, 일곱 묶음, 그림은 모두 있다", () => {
  assert.equal(GAMES.length, 54); assert.equal(new Set(GAMES.map((g) => g.code)).size, 54);
  for (const x of GAME_GROUPS) assert.ok(GAMES.some((g) => g.group === x.code));
  for (const g of GAMES) { assert.ok(GAME_ART[g.art], g.art); const v = new GameRun(g, { dishes, rnd: rng(5) }, "x").view(); walk([...v.body, ...(v.foot ?? [])], (n) => { if (n.t === "a") assert.ok(GAME_ART[n.n], `${g.code}: ${n.n}`); }); }
  assert.equal(gamesFor("ko").length, 54); assert.ok(gamesFor("en").every((g) => !g.ko)); assert.equal(gamesFor("ko", []).length, 0);
});
test("누르는 칸은 모두 48 이상이고 글씨는 14 이상이다", () => {
  for (const g of GAMES) { const v = new GameRun(g, { dishes, rnd: rng(7) }, "x").view(); walk([...v.body, ...(v.foot ?? [])], (n) => {
    // 낱말판은 한 줄에 여덟 칸까지라 너비는 예외(칸 사이가 넓고 글자 단추는 따로 크다)
    if (n.t === "b") for (const k of (g.code === "cross" ? ["height", "minHeight"] : ["height", "minHeight", "width"]) as ("height" | "minHeight" | "width")[]) { const x = n.s[k]; if (typeof x === "number") assert.ok(x >= 48, `${g.code} ${k} ${x}`); }
    if (n.t === "x") assert.ok((n.s.fontSize ?? 16) >= 14, `${g.code} ${n.x}`);
  }); }
});
test("요일 편성: 월 팡 · 화 냉장고 · 수 초성 · 목 팬케이크 · 금 고르기 · 토 만두 · 일 썰기", () => {
  const w = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"];
  assert.deepEqual(w.map((d) => todayGame(d, "ko")), ["pop", "fridge", "chosung", "stack", "cup", "merge", "cut"]);
  assert.equal(todayGame(w[2], "en"), "zoom"); assert.equal(todayGame(w[0], "ko", "rps"), "rps"); assert.equal(todayGame(w[0], "ko", "없음"), "pop");
});
test("판은 늘 풀 수 있게 나온다: 네모칸 답 하나 · 양념병 · 냉장고 · 세 알", () => {
  const c = new Ctx({ dishes, rnd: rng(11) });
  for (let i = 0; i < 30; i++) {
    const s = P.sudokuMake(c.sh); assert.equal(P.sudokuCount([...s.b]), 1); assert.ok(s.b.filter((x) => x < 0).length >= 6);
    const t = P.tttMove([1, 1, 0, 2, 2, 0, 0, 0, 0], c.rnd); assert.equal(t, 5, "이길 수를 놓치지 않는다");
    const f = M.fridgeFill(M.FRIDGE[i % 3].kinds, M.FRIDGE[i % 3].n, c.sh).flat(), cnt = (k: string) => f.filter((x) => x === k).length;
    assert.equal(f.length, M.FRIDGE[i % 3].n * 3); assert.ok(f.every((k) => cnt(k) % 3 === 0));
    assert.ok(M.swap3(M.fresh3(6, c.int), 6));
  }
  for (let i = 0; i < 5; i++) assert.ok(M.tubesSolvable((gameOf("sort")!.start(c) as { t: number[][] }).t));
  assert.deepEqual(M.slide2048([2, 2, 2, 2, ...Array(12).fill(0)], 0).b.slice(0, 4), [4, 4, 0, 0], "한 그릇은 한 번만 합쳐진다");
});
test("문제는 답이 하나로 읽힌다: 초성 · 재료 셋 · 짝꿍", () => {
  const c = new Ctx({ dishes, rnd: rng(13) });
  for (let i = 0; i < 40; i++) for (const d of dishes) {
    const o = Q.nameOptions(c, d); assert.equal(new Set(o).size, 4); assert.ok(o.includes(d.code));
    if (d.ing.length < 4) continue;
    const q = Q.threeAsk(c, d.code), show = q.ing.slice(0, 3);
    for (const k of q.o) if (k !== d.code) assert.ok(c.dish(k).ing.filter((x) => show.includes(x)).length < 2);
  }
  for (let i = 0; i < 40; i++) { const p = E.pairDishes(c); assert.equal(p.length, 4); assert.equal(new Set(p.map((k) => c.dish(k).hero)).size, 4); }
});
test("요리 사실: 재료 넷 · 아닌 재료와 겹치지 않음 · 소개는 짧게", () => {
  for (const d of dishes) { assert.equal(d.ing.length, 4, d.code); assert.ok(d.ing.every((x) => !d.not.includes(x))); assert.ok(d.intro.length <= 30, d.intro); if (d.order) assert.equal(d.order.length, 4); }
});
test("천천히 하기는 0.6 배로 흐르고, 오래 멈췄다 와도 한 번에 50ms 만 간다", () => {
  const mk = (slow: boolean) => { let sum = 0; const r = new GameRun({ ...gameOf("stack")!, tick: (_s, _c, dt) => { sum += dt; return false; } }, { dishes, slow, rnd: rng(1) }, "x"); r.frame(5000); return sum; };
  assert.equal(mk(false), 50); assert.equal(mk(true), 30);
});
test("멈췄다 이어 하기: 저장한 판에서 그대로 이어진다", () => {
  const g = gameOf("fridge")!, a = new GameRun(g, { dishes, rnd: rng(3) }, "판1"); a.press("t", "0");
  const b = new GameRun(g, { dishes, rnd: rng(4) }, "판2", JSON.parse(JSON.stringify(a.save(1))));
  assert.deepEqual(b.s, a.s); assert.equal(b.id, "판1");
});
test("내 기록은 천천히 하기와 따로 · 못 보낸 판은 세 번까지 다시 보낸다", async () => {
  const H = await import("../src/games/host.ts"), m = new Map<string, unknown>(), s = { get: <T,>(k: string, f: T) => (m.has(k) ? (m.get(k) as T) : f), set: (k: string, v: unknown) => void m.set(k, v) };
  const play = (slow: boolean, score: number) => { const r = H.openRun(s, gameOf("stack")!, { dishes, id: `판${score}`, now: 1, slow, calm: false, today: "2027-01-02", fresh: true }); r.c.over = { dish: "pancake", text: "x", share: "x", score }; return H.myBest(s, r); };
  assert.match(play(false, 80)!, /80/); assert.match(play(true, 40)!, /최고 기록 40/); assert.match(play(false, 60)!, /최고 기록 80/); assert.match(play(false, 90)!, /바꿨어요.*90/);
  let n = 0;
  const bad = async () => { n++; throw new Error("끊김"); };
  const b = { id: "판", ms: 1, mistakes: 0, helps: 0, slow: false, dish: "egg", finishedAt: "x" };
  await H.sendDone(s, bad, { game: "pop", b });
  for (let i = 0; i < 5; i++) await H.sendDone(s, bad);
  assert.equal(n, 4, "처음 한 번과 다시 세 번"); assert.equal(H.waitingCount(s), 0);
  await H.sendDone(s, bad, { game: "pop", b }); assert.equal(await H.sendDone(s, async () => "됨"), "됨"); assert.equal(H.waitingCount(s), 0);
  const g = gameOf("fridge")!, a = H.openRun(s, g, { dishes, id: "가", now: 0, slow: false, calm: false, today: "x" }); a.press("t", "0"); H.leaveRun(s, a, 1000);
  const back = (now: number) => H.openRun(s, g, { dishes, id: "나", now, slow: false, calm: false, today: "x" }).id;
  assert.equal(back(1000 + 9 * 60_000), "가"); assert.equal(back(1000 + 11 * 60_000), "나");
});
test("영어 · 일본어 놀이 글: 그 언어에서 여는 놀이에 한국어가 남지 않는다", async () => {
  const { gt, loadGameWords } = await import("../src/games/words.ts"), { setLocale } = await import("../src/i18n.ts"), { countryName } = await import("../src/tokens.ts"), lands = Object.values(countryName);
  const H = /[가-힣]/, left = new Set<string>(), see = (x?: string | null) => { if (x && H.test(lands.reduce((a, c) => a.replaceAll(c, ""), x))) left.add(x); };
  for (const l of ["en", "ja"] as const) {
    setLocale(l); await loadGameWords(l); left.clear();
    for (const g of GAME_GROUPS) { see(gt(g.title)); see(gt(g.sub)); }
    for (const g of gamesFor(l, dishes)) {
      for (const x of [g.title, g.desc, g.fun, g.help, g.link, g.record?.unit]) if (x) see(gt(x));
      if (g.code !== "quest") for (let seed = 1; seed <= 4; seed++) { let n = 0; const o = playOut(g, seed, (run) => { if (n++ > 300) return; const v = run.view(); see(v.count); see(v.msg); walk([...v.body, ...(v.foot ?? [])], (x) => { if (x.t === "x") see(x.x); else if ("label" in x) see(x.label); }); }).over!; see(o.text); see(o.share); see(o.line); }
    }
    assert.deepEqual([...left], [], l);
  }
  setLocale("ko"); await loadGameWords("ko");
});
test("만들기 전에 연습하기: 고른 요리로 시작한다", () => {
  for (const d of dishes) { const r = new GameRun(gameOf("put")!, { dishes, rnd: rng(3), want: d.code }, "x").s as { q: string[] }; if (Q.putOk(d)) { assert.equal(r.q[0], d.code); assert.equal(new Set(r.q).size, 3); } }
  for (const d of dishes.filter((x) => x.order)) assert.ok(JSON.stringify(new GameRun(gameOf("order")!, { dishes, rnd: rng(3), want: d.code }, "x").s).includes(`"${d.code}"`));
});
