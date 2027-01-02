import { C, art, board, bold, box, btn, buttons, chips, game, grid, main, photo, plain, range, ring, row, tileBtn, txt, type Kid } from "./core";
import { gt } from "./words";

const frame = (rows: Kid[][]): Kid => box({ aspectRatio: 4 / 3, gap: 4 }, ...rows.map((r) => row({ flex: 1, gap: 4 }, ...r)));
const photoDone = (name: string) => gt("{dish} 사진 완성!", { dish: name });

// ───────── 사진 조각 바꾸기 ─────────
export const swap = game({
  code: "swap", group: "PUZZLE", art: "양배추", title: "사진 조각 바꾸기",
  desc: "조각 두 개를 눌러 자리를 바꾸세요. 사진이 완성되면 끝납니다.",
  fun: "흩어진 사진이 점점 맞아 가는 맛", help: "맞은 자리는 노란 테두리로 알려 줘요", link: "완성한 요리", record: { unit: "{v}번 만에", low: true },
  start: (c) => { let o: number[]; do o = c.sh(range(9)); while (o.filter((x, i) => x === i).length > 2); return { k: c.pick(c.pool).code, o, a: -1, n: 0, m: gt("바꿀 조각을 누르세요") }; },
  view: (s) => ({
    count: gt("{n}번 바꿈", { n: s.n }), msg: s.m,
    body: [frame(range(3).map((r) => range(3).map((x) => { const i = r * 3 + x, ok = s.o[i] === i; return btn("t", i, { flex: 1, height: "100%", borderRadius: 8, overflow: "hidden" }, [photo(s.k, { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }, { tile: [s.o[i], 3] }), box({ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 8, borderWidth: i === s.a ? 6 : 3, borderColor: i === s.a ? C.pot : ok ? C.sun : "transparent" })], { on: i === s.a, label: ok ? gt("{n}번 자리, 맞음", { n: i + 1 }) : gt("{n}번 자리, {k}번 조각", { n: i + 1, k: s.o[i] + 1 }) }); })))],
  }),
  act: (s, c, _a, i) => {
    const k = +i, good = () => s.o.filter((x, j) => x === j).length;
    if (s.a < 0) { s.a = k; s.m = gt("바꿀 다른 조각을 누르세요"); return; }
    if (k !== s.a) { [s.o[k], s.o[s.a]] = [s.o[s.a], s.o[k]]; s.n++; }
    s.a = -1; s.m = gt("{n}조각 맞았어요", { n: good() });
    if (good() === 9) c.end({ dish: s.k, text: photoDone(c.name(s.k)), share: gt("{n}번 만에 완성", { n: s.n }), score: s.n });
  },
});

// ───────── 밀어서 맞추기 ─────────
const near3 = (e: number) => [e - 3, e + 3, e % 3 ? e - 1 : -1, e % 3 < 2 ? e + 1 : -1].filter((x) => x >= 0 && x < 9);
export const slide = game({
  code: "slide", group: "PUZZLE", art: "가래떡", title: "밀어서 맞추기",
  desc: "빈칸 옆 조각을 누르면 밀립니다. 사진을 완성하세요.",
  fun: "한 칸씩 밀어 길을 내는 오래된 재미", help: "한 수 도와주기를 계속 누르면 반드시 완성돼요", link: "완성한 요리", record: { unit: "{v}번 만에", low: true },
  start: (c) => {
    for (;;) {
      const o = range(9), back: number[] = [];
      let e = 8, p = -1;
      for (const _ of range(14)) { const x = c.pick(near3(e).filter((y) => y !== p)); void _; o[e] = o[x]; o[x] = 8; back.push(e); p = e; e = x; }
      if (o.some((x, i) => x !== i)) return { k: c.pick(c.pool).code, o, back, n: 0, m: gt("빈칸 옆 조각을 누르세요") };
    }
  },
  view: (s) => ({
    count: gt("{n}번 밀음", { n: s.n }), msg: s.m,
    body: [frame(range(3).map((r) => range(3).map((x) => { const i = r * 3 + x, v = s.o[i]; return v === 8 ? box({ flex: 1, height: "100%", borderRadius: 8, backgroundColor: C.chip }) : btn("t", i, { flex: 1, height: "100%", borderRadius: 8, overflow: "hidden" }, [photo(s.k, { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }, { tile: [v, 3] }), box({ position: "absolute", left: 5, top: 5, minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.white, alignItems: "center", justifyContent: "center" }, bold(v + 1, { fontSize: 14 }))], { label: gt("{k}번 조각, 지금 {n}번 자리", { k: v + 1, n: i + 1 }) }); })))],
    foot: [buttons(plain("hint", gt("한 수 도와주기")))],
  }),
  act: (s, c, a, i) => {
    const e = s.o.indexOf(8), k = a === "hint" ? s.back[s.back.length - 1] : +i;
    if (k === undefined) return;
    if (a === "hint") c.help();
    if (!near3(e).includes(k)) { s.m = gt("빈칸 옆 조각만 움직여요"); return; }
    s.o[e] = s.o[k]; s.o[k] = 8; s.n++;
    if (s.back[s.back.length - 1] === k) s.back.pop(); else s.back.push(e); // 되짚으면 늘 처음 사진
    s.m = gt("좋아요");
    if (s.o.every((x, j) => x === j)) c.end({ dish: s.k, text: photoDone(c.name(s.k)), share: gt("{n}번 만에 완성", { n: s.n }), score: s.n });
  },
});

// ───────── 반찬 네모칸 ─────────
const SIDE = ["달걀", "당근", "두부", "미역"];
const clash = (i: number, j: number) => i !== j && (Math.floor(i / 4) === Math.floor(j / 4) || i % 4 === j % 4 || (Math.floor(i / 8) === Math.floor(j / 8) && Math.floor(i % 4 / 2) === Math.floor(j % 4 / 2)));
/** 답의 수(둘이면 멈춤) */
export function sudokuCount(b: number[]): number {
  const i = b.indexOf(-1);
  if (i < 0) return 1;
  let n = 0;
  for (const v of range(4)) if (b.every((x, j) => x !== v || !clash(i, j))) { b[i] = v; n += sudokuCount(b); b[i] = -1; if (n > 1) return n; }
  return n;
}
export function sudokuMake(sh: <T>(a: readonly T[]) => T[]): { a: number[]; b: number[] } {
  const p = sh(range(4)), a = [0, 1, 2, 3, 2, 3, 0, 1, 1, 0, 3, 2, 3, 2, 1, 0].map((x) => p[x]), b = [...a];
  let k = 0;
  for (const i of sh(range(16))) { if (k > 7) break; const o = b[i]; b[i] = -1; if (sudokuCount([...b]) !== 1) b[i] = o; else k++; }
  return { a, b };
}
export const sudoku = game({
  code: "sudoku", group: "PUZZLE", art: "미역", title: "반찬 네모칸",
  desc: "가로, 세로, 굵은 네모 안에 네 가지 반찬이 한 번씩만 들어가게 채우세요.",
  fun: "마지막 칸이 저절로 정해지는 순간", help: "틀린 반찬은 바로 알려 줘요", link: "비빔밥",
  start: (c) => { const { a, b } = sudokuMake(c.sh); return { a, b, fixed: b.map((x) => x >= 0), at: b.indexOf(-1), m: gt("빈칸을 고르고 반찬을 누르세요") }; },
  view: (s) => {
    const cell = (i: number): Kid => tileBtn(i, [s.b[i] >= 0 ? art(SIDE[s.b[i]]) : null], { a: "c", on: i === s.at, off: s.b[i] >= 0, label: s.b[i] >= 0 ? gt(SIDE[s.b[i]]) : gt("빈칸 {n}", { n: i + 1 }) }, { backgroundColor: s.fixed[i] ? "#EFE4D2" : C.white, ...ring(i === s.at) });
    const quad = (r: number, x: number): Kid => box({ flex: 1, minWidth: 0 }, grid(2, [0, 1, 4, 5].map((d) => cell(r * 8 + x * 2 + d)), 4));
    return {
      count: gt("빈칸 {n}", { n: s.b.filter((x) => x < 0).length }), msg: s.m,
      body: [box({ backgroundColor: C.pot, borderRadius: 20, padding: 10, gap: 12 }, ...[0, 1].map((r) => row({ gap: 12 }, quad(r, 0), quad(r, 1))))],
      foot: [grid(4, SIDE.map((k, i) => btn("t", i, { width: "100%", minHeight: 60, borderRadius: 16, backgroundColor: C.chip }, [art(k, 42)], { label: gt(k) })))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "c") { if (s.b[+i] < 0) s.at = +i; return; }
    if (s.at < 0) return;
    if (s.a[s.at] !== +i) { c.miss(); s.m = s.b.some((x, j) => x === +i && clash(s.at, j)) ? gt("그 반찬은 같은 줄이나 네모에 있어요") : gt("그 반찬은 다른 빈칸 자리예요"); return; }
    s.b[s.at] = +i; s.at = s.b.indexOf(-1); s.m = gt("딱 맞아요");
    if (s.at < 0) c.end({ dish: "bibimbap", text: gt("반찬이 고르게 담겼어요!"), share: gt("모두 채웠어요") });
  },
});

// ───────── 매운 고추 피하기 ─────────
const around = (i: number, n = 6) => range(9).map((k) => [Math.floor(k / 3) - 1, k % 3 - 1]).filter(([a, b]) => (a || b) && Math.floor(i / n) + a >= 0 && Math.floor(i / n) + a < n && i % n + b >= 0 && i % n + b < n).map(([a, b]) => i + a * n + b);
const openFrom = (chili: number[], open: number[], i: number) => {
  if (open.includes(i)) return;
  open.push(i);
  if (!chili.includes(i) && !around(i).some((x) => chili.includes(x))) around(i).forEach((x) => openFrom(chili, open, x));
};
export const mine = game({
  code: "mine", group: "PUZZLE", art: "고추", title: "매운 고추 피하기",
  desc: "칸을 열어 보세요. 숫자는 둘레에 숨은 고추 수입니다. 안전한 칸을 다 열면 끝납니다.",
  fun: "숫자를 단서로 추리하는 짜릿함", help: "고추를 열어도 “매워!” 하고 이어 가요", link: "매콤한 요리", record: { unit: "{v}개 만남", low: true },
  start: () => ({ chili: [] as number[], open: [] as number[], hot: 0, m: gt("아무 칸이나 열어 보세요") }),
  view: (s) => ({
    count: gt("고추 {n}개", { n: 5 }), msg: s.m,
    body: [board(6, range(36).map((i) => {
      const o = s.open.includes(i), bad = s.chili.includes(i), n = o && !bad ? around(i).filter((x) => s.chili.includes(x)).length : 0;
      return tileBtn(i, [o ? (bad ? art("고추") : n ? bold(n, { fontSize: 20, color: ["", "#2C6E9C", "#3A6B21", "#9A4A00", "#9A4A00"][Math.min(4, n)] }) : null) : null], { off: o, label: o ? (bad ? gt("고추") : String(n)) : gt("닫힌 칸 {n}", { n: i + 1 }) }, { backgroundColor: o ? "#EFE4D2" : C.white, borderWidth: 0 });
    }))],
    foot: [buttons(plain("safe", gt("안전한 칸 하나 열기"), !s.chili.length))],
  }),
  act: (s, c, a, i) => {
    if (a === "safe") { const left = range(36).filter((x) => !s.chili.includes(x) && !s.open.includes(x)); if (!left.length) return; openFrom(s.chili, s.open, c.pick(left)); c.help(); s.m = gt("안전한 칸을 열었어요"); }
    else {
      const k = +i;
      if (s.open.includes(k)) return;
      if (!s.chili.length) s.chili = c.sh(range(36).filter((x) => x !== k && !around(k).includes(x))).slice(0, 5); // 첫 칸은 늘 넓게 열린다
      if (s.chili.includes(k)) { s.open.push(k); s.hot++; c.miss(); s.m = gt("매워! 물 한 잔 마시고 이어 가요"); } else { openFrom(s.chili, s.open, k); s.m = gt("안전해요"); }
    }
    if (s.open.filter((x) => !s.chili.includes(x)).length === 31) c.end({ dish: "tteokbokki", text: s.hot ? gt("안전한 칸을 모두 열었어요!") : gt("고추를 하나도 안 건드렸어요!"), share: gt("고추 {n}개 만남", { n: s.hot }), score: s.hot });
  },
});

// ───────── 불 끄기 ─────────
export const toggle = (b: boolean[], i: number) => { for (const k of [i, ...near3(i)]) b[k] = !b[k]; };
export const lights = game({
  code: "lights", group: "PUZZLE", art: "마늘", title: "불 끄기",
  desc: "누른 화구와 위아래 양옆의 불이 함께 바뀝니다. 불을 모두 끄세요.",
  fun: "한 번에 여러 불이 바뀌는 묘한 맛", help: "힌트를 누르면 눌러야 할 곳이 반짝여요", link: "불 없이 쉬어 가는 요리", record: { unit: "{v}번 만에", low: true },
  start: (c) => { const b = Array(9).fill(false) as boolean[], left = c.sh(range(9)).slice(0, 4); left.forEach((i) => toggle(b, i)); return { b, left, n: 0, hint: -1, m: gt("켜진 불을 모두 꺼 보세요") }; },
  view: (s) => ({
    count: gt("남은 불 {n}", { n: s.b.filter(Boolean).length }), msg: s.m,
    body: [box({ backgroundColor: C.pan, borderRadius: 22, padding: 16 }, grid(3, s.b.map((on, i) => btn("t", i, { width: "100%", aspectRatio: 1, borderRadius: 100, borderWidth: 7, borderColor: i === s.hint ? C.sun : "#463A35", backgroundColor: on ? "#FFE08A" : "#574943" }, [on ? art("불꽃", { width: "66%", aspectRatio: 1 }) : null], { fx: i === s.hint ? "wink" : undefined, label: gt("{n}번 화구, {x}", { n: i + 1, x: on ? gt("켜짐") : gt("꺼짐") }) })), 12))],
    foot: [buttons(plain("hint", gt("힌트")))],
  }),
  act: (s, c, a, i) => {
    if (a === "hint") { s.hint = s.left[0] ?? -1; c.help(); s.m = gt("반짝이는 곳을 눌러 보세요"); return; }
    const k = +i;
    toggle(s.b, k); s.left = s.left.includes(k) ? s.left.filter((x) => x !== k) : [...s.left, k]; s.n++; s.hint = -1; s.m = gt("좋아요");
    if (!s.b.some(Boolean)) c.end({ dish: "gimbap", text: gt("불을 모두 껐어요. 오늘은 {dish}!", { dish: c.name("gimbap") }), share: gt("{n}번 만에 소등", { n: s.n }), score: s.n });
  },
});

// ───────── 찬합 옮기기(익숙해지면 네 개) ─────────
const tower = (n: number) => [range(n).map((i) => n - i), [], []] as number[][];
export const hanoi = game({
  code: "hanoi", group: "PUZZLE", art: "찐만두", title: "찬합 옮기기",
  desc: "찬합을 오른쪽 보자기로 모두 옮기세요. 큰 찬합은 작은 찬합 위에 놓을 수 없습니다.",
  fun: "가장 짧은 횟수에 끝냈을 때의 개운함", help: "처음부터 다시 쌓을 수 있어요", link: "찬합에 담기 좋은 요리", record: { unit: "{v}번 만에", low: true },
  start: (c) => { const size = c.mem.size === 4 ? 4 : 3; return { size, t: tower(size), a: -1, n: 0, m: gt("옮길 찬합이 있는 곳을 누르세요") }; },
  view: (s, c) => ({
    count: gt("{n}번 옮김", { n: s.n }), msg: s.m,
    body: [row({ gap: 8 }, ...s.t.map((t, i) => btn("t", i, { flex: 1, minWidth: 0, height: 240, borderRadius: 18, borderWidth: 4, borderColor: i === s.a ? C.sun : "transparent", backgroundColor: i === 2 ? C.warm : "#F6E3C0", flexDirection: "column-reverse", justifyContent: "flex-start", gap: 2, overflow: "hidden" },
      [box({ width: "100%", height: 12, backgroundColor: C.wood }), ...t.map((x) => box({ width: `${26 + x * (66 / s.size)}%`, height: 44, borderRadius: 9, backgroundColor: "#A8322A", overflow: "hidden", justifyContent: "space-between" }, box({ height: 7, backgroundColor: "#C9574B" }), box({ height: 6, backgroundColor: "#7D211B" })))], { on: i === s.a, label: gt("{n}번 자리, 찬합 {k}개", { n: i + 1, k: t.length }) })))],
    foot: [buttons(plain("re", gt("다시 쌓기")), Number(c.mem.wins ?? 0) > 0 || s.size === 4 ? plain("size", s.size === 3 ? gt("찬합 네 개로") : gt("찬합 세 개로")) : null)],
  }),
  act: (s, c, a, i) => {
    if (a === "re" || a === "size") { if (a === "size") { s.size = s.size === 3 ? 4 : 3; c.mem.size = s.size; } Object.assign(s, { t: tower(s.size), a: -1, n: 0, m: gt("옮길 찬합이 있는 곳을 누르세요") }); return; }
    const k = +i;
    if (s.a < 0) { if (s.t[k].length) { s.a = k; s.m = gt("어디로 옮길까요?"); } return; }
    const A = s.t[s.a], B = s.t[k], x = A[A.length - 1];
    if (k === s.a) s.m = gt("옮길 찬합을 누르세요");
    else if (B.length && B[B.length - 1] < x) { c.miss(); s.m = gt("작은 찬합 위에는 못 놓아요"); } else { B.push(A.pop()!); s.n++; s.m = gt("좋아요"); }
    s.a = -1;
    if (s.t[2].length < s.size) return;
    c.mem.wins = Number(c.mem.wins ?? 0) + 1;
    const min = 2 ** s.size - 1;
    // 찬합 네 개는 셋과 견줄 수 없어 기록에 넣지 않는다
    c.end({ dish: "galbi", text: s.n === min ? gt("가장 짧은 {n}번에 끝냈어요!", { n: min }) : gt("찬합을 모두 옮겼어요!"), share: gt("{n}번 만에 완성", { n: s.n }), score: s.size === 3 ? s.n : undefined });
  },
});

// ───────── 만 원 장보기 ─────────
const PRICE: [string, number][] = [["두부", 1800], ["달걀", 3600], ["당근", 900], ["대파", 2300], ["표고버섯", 3200], ["양파", 1500], ["김치", 4200], ["고기", 5400], ["애호박", 1700], ["양배추", 2600]];
const won = (n: number) => gt("{n}원", { n: n.toLocaleString("ko-KR") });
export const shopBest = (p: number[]) => { let best = 0; for (let m = 1; m < 1 << p.length; m++) { const t = p.reduce((a, x, i) => a + (m >> i & 1 ? x : 0), 0); if (t <= 10000 && t > best) best = t; } return best; };
export const shop = game({
  code: "shop", group: "PUZZLE", art: "대파", title: "만 원 장보기",
  desc: "만 원을 넘지 않으면서 가장 가깝게 담아 보세요.",
  fun: "딱 맞는 조합을 찾는 재미", help: "담았다 뺐다 마음대로", link: "된장찌개",
  start: (c) => ({ list: c.sh(PRICE).slice(0, 6), in: [] as number[], m: gt("재료를 눌러 담으세요") }),
  view: (s) => {
    const sum = s.in.reduce((t, i) => t + s.list[i][1], 0);
    return {
      count: won(sum), msg: s.m,
      body: [box({ height: 22, borderRadius: 11, overflow: "hidden", backgroundColor: C.chip }, { ...box({ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, sum / 100)}%`, backgroundColor: sum > 10000 ? "#8A7A66" : C.sun }), tr: 300 }),
        grid(3, s.list.map(([k, p], i) => btn("t", i, { width: "100%", minHeight: 122, borderRadius: 18, padding: 8, gap: 2, backgroundColor: s.in.includes(i) ? C.sun : C.card }, [art(k, 54), bold(gt(k)), bold(won(p), { fontWeight: "400", fontSize: 14 })], { on: s.in.includes(i), label: `${gt(k)} ${won(p)}` })), 10), txt(gt("가격은 놀이용으로 지은 값입니다."), { fontSize: 14, color: C.soft })],
      foot: [main("pay", gt("계산하기"), !sum || sum > 10000)],
    };
  },
  act: (s, c, a, i) => {
    const sum = () => s.in.reduce((t, x) => t + s.list[x][1], 0);
    if (a === "pay") { const t = sum(), best = shopBest(s.list.map((x) => x[1])); if (!t || t > 10000) return; return c.end({ dish: "doenjang", text: t === best ? gt("가장 가까운 조합을 찾았어요!") : gt("{x} 남기고 계산 완료", { x: won(10000 - t) }), share: gt("{x}어치 담음", { x: won(t) }), line: gt("가장 가까운 답은 {x}", { x: won(best) }) }, 0); }
    s.in = s.in.includes(+i) ? s.in.filter((x) => x !== +i) : [...s.in, +i];
    const left = 10000 - sum();
    s.m = left < 0 ? gt("{x} 넘었어요. 하나 빼 볼까요?", { x: won(-left) }) : gt("{x} 남았어요", { x: won(left) });
  },
});

// ───────── 단무지 세 줄 ─────────
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
/** 0 진행 중 · 1 나 · 2 솥지기 · 3 비김 */
export const tttWin = (b: number[]) => { const l = LINES.find((x) => b[x[0]] && b[x[0]] === b[x[1]] && b[x[0]] === b[x[2]]); return l ? b[l[0]] : b.every(Boolean) ? 3 : 0; };
/** 솥지기: 이길 수는 놓치지 않고, 막는 수는 60%만 둔다 */
export function tttMove(b: number[], rnd: () => number): number {
  const free = range(9).filter((i) => !b[i]);
  for (const p of [2, 1]) if (p === 2 || rnd() < 0.6) { const hit = free.find((i) => { const o = [...b]; o[i] = p; return tttWin(o) === p; }); if (hit !== undefined) return hit; }
  return free[Math.floor(rnd() * free.length)];
}
export const ttt = game({
  code: "ttt", group: "PUZZLE", art: "미역", title: "단무지 세 줄",
  desc: "솥지기와 번갈아 놓아 먼저 세 개를 나란히 만드세요.",
  fun: "한 수 앞을 내다보는 재미", help: "비겨도 져도 한 판이 금방이에요", link: "단무지가 든 요리",
  start: () => ({ b: Array(9).fill(0) as number[], m: gt("먼저 놓으세요") }),
  view: (s) => ({ count: gt("나는 단무지"), msg: s.m, body: [board(3, s.b.map((x, i) => tileBtn(i, [x ? art(x === 1 ? "단무지" : "김") : null], { off: !!x, label: x ? gt(x === 1 ? "단무지" : "김") : gt("빈칸 {n}", { n: i + 1 }) }, { borderWidth: 0 })), {}, 8)] }),
  act: (s, c, _a, i) => {
    if (s.b[+i]) return;
    s.b[+i] = 1;
    let w = tttWin(s.b);
    if (!w) { s.b[tttMove(s.b, c.rnd)] = 2; w = tttWin(s.b); }
    s.m = gt(["다음은 어디에 놓을까요?", "세 줄 완성, 이겼어요!", "솥지기가 한 줄 먼저!", "비겼어요"][w]);
    if (w) c.end({ dish: "gimbap", text: gt(["", "이겼어요!", "아깝게 졌어요. 한 판 더?", "사이좋게 비겼어요"][w]), share: gt(["", "이겼어요!", "한 수 부족", "무승부"][w]) }, 900);
  },
});

// ───────── 냉장고 빙고 ─────────
const BINGO = ["두부", "애호박", "표고버섯", "대파", "고추", "밥", "김치", "고기", "당근", "양파", "달걀", "가래떡", "마늘", "미역", "양배추", "만두"];
export const bingo = game({
  code: "bingo", group: "PUZZLE", art: "애호박", title: "냉장고 빙고",
  desc: "불러 주는 재료를 내 판에서 찾아 누르세요. 한 줄을 완성하면 빙고!",
  fun: "내 재료가 불릴 때의 반가움", help: "놓쳐도 부른 재료를 계속 보여 줘요", link: "된장찌개", record: { unit: "{v}개 만에", low: true },
  // 내 판의 재료가 조금 더 일찍 불린다
  start: (c) => { const b = c.sh(BINGO).slice(0, 9), q = BINGO.map((k) => ({ k, w: b.includes(k) ? 0.4 + c.rnd() * 0.6 : c.rnd() })).sort((x, y) => y.w - x.w).map((x) => x.k); return { b, said: [q[0]], q: q.slice(1), mark: [] as number[], m: `${gt(q[0])}!` }; },
  view: (s) => ({
    count: gt("{n}개 부름", { n: s.said.length }), msg: s.m,
    body: [chips(s.said.slice(0, 5).map((k, i) => box({ padding: 4, borderRadius: 12, backgroundColor: i ? undefined : C.sun }, art(k, 40)))),
      board(3, s.b.map((k, i) => tileBtn(i, [art(k, { width: "58%", aspectRatio: 1 }), bold(gt(k), { fontSize: 14 })], { on: s.mark.includes(i), label: gt(k) }, { ...ring(s.mark.includes(i)), backgroundColor: s.mark.includes(i) ? C.warm : C.white })), {}, 8)],
    foot: [main("call", gt("다음 재료 부르기"), !s.q.length)],
  }),
  act: (s, c, a, i) => {
    if (a === "call") { if (s.q.length) { s.said.unshift(s.q.shift()!); s.m = `${gt(s.said[0])}!`; } return; }
    if (s.mark.includes(+i)) return;
    if (!s.said.includes(s.b[+i])) { c.miss(); s.m = gt("아직 안 불렀어요"); return; }
    s.mark.push(+i); s.m = gt("{x}, 표시했어요", { x: gt(s.b[+i]) });
    if (LINES.some((l) => l.every((x) => s.mark.includes(x)))) c.end({ dish: "doenjang", text: gt("빙고! 한 줄 완성!"), share: gt("{n}개 만에 빙고", { n: s.said.length }), score: s.said.length });
  },
});
