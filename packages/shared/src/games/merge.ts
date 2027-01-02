import { C, art, beside, board, bold, box, btn, buttons, chips, game, grid, patch, plain, range, ring, row, tileBtn, type Ctx, type Kid } from "./core";
import { gt } from "./words";

// ───────── 보글보글 팡 ─────────
const POT = ["김치", "당근", "양파", "달걀"], PN = 6;
export const popReady = (b: string[]) => b.some((_, i) => patch(b, i, PN).length > 1);
const popBoard = (c: Ctx) => { let b: string[]; do b = range(PN * PN).map(() => c.pick(POT)); while (!popReady(b)); return b; };
/** 터진 칸을 비우고 위에서 새 재료를 내린다 */
export function popDrop(b: string[], gone: number[], fresh: () => string): string[] {
  const o = [...b];
  for (const x of range(PN)) {
    const col = range(PN).map((y) => y * PN + x).filter((i) => !gone.includes(i)).map((i) => b[i]);
    while (col.length < PN) col.unshift(fresh());
    col.forEach((k, y) => (o[y * PN + x] = k));
  }
  return o;
}
export const pop = game({
  code: "pop", group: "MERGE", art: "당근", title: "보글보글 팡",
  desc: "붙어 있는 같은 재료를 누르면 한꺼번에 터져요. 주문받은 만큼 모으면 끝납니다.",
  fun: "크게 모아 한 번에 터뜨리는 맛", help: "터뜨릴 곳이 없으면 저절로 섞여요", link: "김치볶음밥", record: { unit: "{v}개 한 번에" },
  start: (c) => ({ b: popBoard(c), left: POT.map(() => 12), best: 0, n: 0, cols: [] as number[], m: gt("둘 이상 붙은 재료를 누르세요") }),
  view: (s) => ({
    count: gt("{n}번 터뜨림", { n: s.n }), msg: s.m,
    body: [chips(POT.map((k, i) => row({ flex: 1, gap: 5, alignItems: "center", justifyContent: "center" }, art(k, 34), bold(s.left[i] || gt("완료"), { fontSize: s.left[i] ? 17 : 14 })))),
      board(PN, s.b.map((k, i) => tileBtn(i, [art(k, { width: "92%", aspectRatio: 1 })], { label: gt("{x} {c}열 {r}줄", { x: gt(k), c: i % PN + 1, r: Math.floor(i / PN) + 1 }), fx: s.cols.includes(i % PN) ? "pop" : undefined }, { borderWidth: 0 })), {}, 5)],
  }),
  act: (s, c, _a, i) => {
    const a = patch(s.b, +i, PN), k = s.b[+i];
    s.cols = [];
    if (a.length < 2) { s.m = gt("혼자 있는 재료예요. 붙어 있는 것을 눌러요"); return; }
    s.n++; s.best = Math.max(s.best, a.length);
    const at = POT.indexOf(k); s.left[at] = Math.max(0, s.left[at] - a.length);
    s.m = a.length > 6 ? gt("{n}개 한꺼번에, 대단해요!", { n: a.length }) : a.length > 3 ? gt("{n}개 팡!", { n: a.length }) : gt("{x} {n}개", { x: gt(k), n: a.length });
    s.b = popDrop(s.b, a, () => c.pick(POT)); s.cols = [...new Set(a.map((x) => x % PN))];
    if (!popReady(s.b)) s.b = popBoard(c);
    if (!s.left.some(Boolean)) c.end({ dish: "bokkeum", text: gt("주문 완료, 김치볶음밥 나왔습니다!"), share: gt("한 번에 {n}개를 터뜨렸어요", { n: s.best }), score: s.best }, 500);
  },
});

// ───────── 착착 만두 빚기 ─────────
export const DUMPLING = ["밀가루", "반죽", "만두", "찐만두", "만둣국"], ROWS = 6;
const spawn = (c: Ctx) => { const x = c.rnd(); return x < 0.55 ? 0 : x < 0.88 ? 1 : 2; };
/** 한 줄에 놓고 합친다. 돌려주는 값 = 연달아 합쳐진 횟수 */
export function stackMerge(col: number[], x: number): number {
  col.push(x);
  let n = 0;
  while (col.length > 1 && col[col.length - 1] === col[col.length - 2] && col[col.length - 1] < 4) { col.pop(); col[col.length - 1]++; n++; }
  return n;
}
export const merge = game({
  code: "merge", group: "MERGE", art: "만두", title: "착착 만두 빚기",
  desc: "줄을 눌러 재료를 내려놓으세요. 같은 것끼리 만나면 다음 단계로 바뀌고, 만둣국이 되면 끝납니다.",
  fun: "연달아 합쳐지는 순간", help: "한 줄 치우기가 늘 무료", link: "만둣국", record: { unit: "{v}번 만에", low: true },
  start: (c) => ({ c: [[], [], [], []] as number[][], q: [0, spawn(c)], n: 0, last: -1, m: gt("내려놓을 줄을 누르세요") }),
  view: (s) => {
    const full = s.c.every((a) => a.length >= ROWS && a[a.length - 1] !== s.q[0]);
    const next = (label: string, k: number, big: boolean): Kid => row({ flex: big ? 1 : undefined, gap: 8, alignItems: "center", borderRadius: 16, padding: 8, backgroundColor: big ? C.warm : C.card }, bold(label, { fontSize: 14, fontWeight: "400" }), art(DUMPLING[k], 40), bold(gt(DUMPLING[k])));
    return {
      count: gt("{n}번 놓음", { n: s.n }), msg: full ? gt("줄이 모두 찼어요. 한 줄을 치우고 이어 가세요") : s.m,
      body: [row({ gap: 6, justifyContent: "center", alignItems: "center" }, ...DUMPLING.flatMap((k, i) => [i ? bold("›", { color: C.soft }) : null, art(k, 32)])), row({ gap: 10 }, next(gt("지금"), s.q[0], true), next(gt("다음"), s.q[1], false)),
        row({ gap: 8, backgroundColor: C.wood, borderRadius: 20, padding: 10 }, ...s.c.map((a, i) => { const off = a.length >= ROWS && a[a.length - 1] !== s.q[0]; return btn("t", i, { flex: 1, minWidth: 0, height: 318, borderRadius: 14, padding: 5, gap: 4, backgroundColor: C.woodDark, flexDirection: "column-reverse", justifyContent: "flex-start", alignItems: "stretch", opacity: off ? 0.6 : 1 },
          a.map((l, j) => ({ ...box({ height: 47, borderRadius: 10, backgroundColor: C.white, alignItems: "center", justifyContent: "center" }, art(DUMPLING[l], 40)), fx: s.last === i && j === a.length - 1 ? "pop" as const : undefined, k: `${j}-${l}` })), { off, label: gt("{n}번 줄, 맨 위 {x}", { n: i + 1, x: a.length ? gt(DUMPLING[a[a.length - 1]]) : gt("빈 줄") }) }); }))],
      foot: [buttons(plain("clear", gt("가장 높은 줄 치우기"), !s.c.some((a) => a.length)))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "clear") { const h = Math.max(...s.c.map((x) => x.length)); s.c[s.c.findIndex((x) => x.length === h)] = []; c.help(); s.m = gt("한 줄을 치웠어요"); return; }
    const col = s.c[+i];
    if (col.length >= ROWS && col[col.length - 1] !== s.q[0]) return;
    const n = stackMerge(col, s.q.shift()!), top = col[col.length - 1];
    s.q.push(spawn(c)); s.n++; s.last = +i;
    s.m = n > 1 ? gt("{n}번 연달아 합쳐졌어요!", { n }) : n ? gt("{x} 완성", { x: gt(DUMPLING[top]) }) : gt("같은 것 위에 놓으면 합쳐져요");
    if (top === 4) c.end({ dish: "mandu", text: gt("만둣국 한 그릇 완성!"), share: gt("{n}번 만에 만둣국을 끓였어요", { n: s.n }), score: s.n }, 800);
  },
});

// ───────── 냉장고 탈탈 ─────────
export const FRIDGE: { dish: string; kinds: string[]; n: number }[] = [
  { dish: "doenjang", kinds: ["두부", "애호박", "표고버섯", "대파", "고추"], n: 6 }, { dish: "bokkeum", kinds: ["밥", "김치", "고기", "당근", "양파", "달걀"], n: 8 }, { dish: "tteokguk", kinds: ["가래떡", "고기", "달걀", "대파", "마늘"], n: 10 },
];
/** 마지막에 치울 세 개부터 거꾸로 쌓는다 → 되짚으면 반드시 비워진다 */
export function fridgeFill(kinds: string[], triples: number, sh: <T>(a: readonly T[]) => T[]): string[][] {
  const s: string[][] = range(12).map(() => []);
  for (const k of sh(range(triples).map((i) => kinds[i % kinds.length]))) sh(range(12)).sort((a, b) => s[a].length - s[b].length).slice(0, 3).forEach((i) => s[i].push(k));
  return sh(s);
}
export const fridge = game({
  code: "fridge", group: "MERGE", art: "두부", title: "냉장고 탈탈",
  desc: "같은 재료 세 개를 모으면 사라져요. 냉장고를 비우면 그 재료로 만드는 요리가 나옵니다.",
  fun: "꽉 찬 냉장고가 비는 시원함", help: "되돌리기와 바구니 비우기가 늘 무료", link: "냉장고털기 화면과 레시피",
  start: (c) => { const lv = Math.min(2, Math.max(0, Number(c.mem.level ?? 0))); return { lv, st: fridgeFill(FRIDGE[lv].kinds, FRIDGE[lv].n, c.sh), tray: [] as { k: string; i: number; o: number }[], o: 0, full: 0, m: gt("같은 재료 세 개를 찾아 누르세요") }; },
  view: (s) => ({
    count: gt("{n}개 남음", { n: s.st.flat().length + s.tray.length }), msg: s.m,
    body: [box({ backgroundColor: "#DFE9E8", borderRadius: 20, borderWidth: 5, borderColor: "#B9C9C8", padding: 8, gap: 8 }, ...range(3).map((r) => row({ gap: 8, paddingTop: 16, paddingBottom: 8, borderBottomWidth: 6, borderColor: C.white }, ...s.st.slice(r * 4, r * 4 + 4).map((col, x) => {
      const k = col[col.length - 1], b = col[col.length - 2], face = { position: "absolute" as const, left: 0, right: 0, top: 0, bottom: 0, borderRadius: 14, alignItems: "center" as const, justifyContent: "center" as const };
      return box({ flex: 1, minWidth: 0, aspectRatio: 1 }, b ? { ...box({ ...face, backgroundColor: "#DDD0BA", transform: "translateY(-12px)", opacity: 0.85 }, art(b)), hide: true } : null,
        k ? btn("t", r * 4 + x, { ...face, backgroundColor: C.white, borderWidth: 1, borderColor: "#D8CBB4" }, [art(k)], { label: gt("{x}, {n}개 겹침", { x: gt(k), n: col.length }) }) : null,
        b ? { ...box({ position: "absolute", right: -3, top: -14, minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.pot, alignItems: "center", justifyContent: "center" }, bold(col.length, { fontSize: 14, color: C.white })), hide: true } : null);
    })))),
      { ...row({ gap: 4, backgroundColor: C.wood, borderRadius: 16, padding: 8 }, ...range(7).map((i) => box({ flex: 1, minWidth: 0, aspectRatio: 1, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: s.tray[i] ? C.white : C.woodDark }, s.tray[i] ? art(s.tray[i].k) : null))), label: `${gt("바구니")}: ${s.tray.map((x) => gt(x.k)).join(", ")}` }],
    foot: [buttons(plain("undo", gt("되돌리기"), !s.tray.length), plain("empty", gt("바구니 비우기"), !s.tray.length))],
  }),
  act: (s, c, a, i) => {
    if (a === "undo") { const x = s.tray.reduce((p, q) => (q.o > p.o ? q : p)); s.tray = s.tray.filter((y) => y !== x); s.st[x.i].push(x.k); c.help(); s.m = gt("하나 되돌렸어요"); return; }
    if (a === "empty") { [...s.tray].sort((p, q) => q.o - p.o).forEach((x) => s.st[x.i].push(x.k)); s.tray = []; c.help(); s.m = gt("냉장고에 도로 넣었어요"); return; }
    if (s.tray.length > 6 || !s.st[+i].length) return;
    const k = s.st[+i].pop()!, same = s.tray.map((x) => x.k).lastIndexOf(k);
    s.tray.splice(same < 0 ? s.tray.length : same + 1, 0, { k, i: +i, o: s.o++ });
    s.m = gt("좋아요, 계속 모아 보세요");
    if (s.tray.filter((x) => x.k === k).length === 3) { s.tray = s.tray.filter((x) => x.k !== k); s.m = gt("{x} 세 개, 깔끔하게 정리!", { x: gt(k) }); }
    if (!s.tray.length && !s.st.some((x) => x.length)) {
      // 막힘 없이 끝내면 다음 판은 한 단계 위, 두 번 넘게 찼으면 한 단계 아래
      c.mem.level = Math.min(2, Math.max(0, s.full === 0 ? s.lv + 1 : s.full >= 2 ? s.lv - 1 : s.lv));
      const name = c.name(FRIDGE[s.lv].dish);
      return c.end({ dish: FRIDGE[s.lv].dish, text: gt("냉장고가 비었어요. 오늘은 {dish}!", { dish: name }), share: gt("재료를 모두 비웠어요") }, 400);
    }
    if (s.tray.length > 6) { s.full++; s.m = gt("바구니가 가득 찼어요. 아래 버튼으로 비우고 이어 가세요"); }
  },
});

// ───────── 바꿔서 세 알 ─────────
const GEM = ["당근", "달걀", "밥", "양파", "김치"], MN = 6;
export function runs3(b: number[], n: number): number[] {
  const d = new Set<number>();
  for (const i of range(n * n)) {
    if (b[i] < 0) continue;
    if (i % n < n - 2 && b[i] === b[i + 1] && b[i] === b[i + 2]) [0, 1, 2].forEach((k) => d.add(i + k));
    if (i < n * (n - 2) && b[i] === b[i + n] && b[i] === b[i + 2 * n]) [0, 1, 2].forEach((k) => d.add(i + k * n));
  }
  return [...d];
}
export function swap3(b: number[], n: number): [number, number] | null {
  for (const i of range(n * n)) for (const j of beside(i, n)) if (j > i) { const o = [...b]; [o[i], o[j]] = [o[j], o[i]]; if (runs3(o, n).length) return [i, j]; }
  return null;
}
export const fresh3 = (n: number, int: (n: number) => number) => { for (;;) { const b = range(n * n).map(() => int(5)); if (!runs3(b, n).length && swap3(b, n)) return b; } };
export const match3 = game({
  code: "match3", group: "MERGE", art: "달걀", title: "바꿔서 세 알",
  desc: "옆에 있는 두 재료를 차례로 눌러 바꾸세요. 세 개가 나란히 놓이면 사라집니다. 마흔 개를 모으면 끝나요.",
  fun: "연달아 저절로 사라지는 연쇄", help: "힌트가 무료이고 길이 없으면 저절로 섞여요", link: "김치볶음밥", record: { unit: "{v}번 연쇄" },
  start: (c) => ({ b: fresh3(MN, c.int), a: -1, n: 0, best: 0, chain: 0, hint: [] as number[], gone: [] as number[], m: gt("바꿀 재료를 누르세요") }),
  view: (s) => ({
    count: gt("{n}/40개", { n: Math.min(40, s.n) }), msg: s.m,
    body: [board(MN, s.b.map((v, i) => tileBtn(i, [{ ...box({ width: "96%", aspectRatio: 1, alignItems: "center", justifyContent: "center", transform: s.gone.includes(i) ? "scale(0)" : "scale(1)" }, art(GEM[v], { width: "100%", aspectRatio: 1 })), tr: s.gone.includes(i) ? 220 : undefined }], { fx: s.hint.includes(i) ? "wink" : undefined, on: i === s.a, label: gt("{x} {c}열 {r}줄", { x: gt(GEM[v]), c: i % MN + 1, r: Math.floor(i / MN) + 1 }) }, ring(i === s.a || s.hint.includes(i)))), {}, 5)],
    foot: [buttons(plain("hint", gt("힌트")))],
  }),
  act: (s, c, a, i) => {
    if (a === "hint") { s.hint = swap3(s.b, MN) ?? []; c.help(); s.m = gt("이 둘을 바꿔 보세요"); return; }
    if (a === "fall") {
      const gone = new Set(s.gone), o = [...s.b];
      for (const x of range(MN)) { const col = range(MN).map((y) => y * MN + x).filter((k) => !gone.has(k)).map((k) => s.b[k]); while (col.length < MN) col.unshift(c.int(5)); col.forEach((v, y) => (o[y * MN + x] = v)); }
      s.b = o; s.gone = []; c.lock(200, "chain");
      return;
    }
    if (a === "chain") {
      const d = runs3(s.b, MN);
      if (d.length) { s.chain++; s.n += d.length; s.gone = d; s.m = s.chain > 1 ? gt("{n}번 연달아!", { n: s.chain }) : gt("{n}개 모았어요", { n: d.length }); return c.lock(260, "fall"); }
      s.best = Math.max(s.best, s.chain);
      if (s.n >= 40) return c.end({ dish: "bokkeum", text: gt("재료 마흔 개를 모았어요!"), share: gt("최대 {n}번 연쇄", { n: s.best }), score: s.best }, 300);
      if (!swap3(s.b, MN)) { s.b = fresh3(MN, c.int); s.m = gt("길이 없어서 섞었어요"); }
      return;
    }
    const k = +i; s.hint = [];
    if (s.a < 0) { s.a = k; s.m = gt("옆 재료를 누르세요"); return; }
    const from = s.a;
    s.a = -1;
    if (!beside(from, MN).includes(k)) { s.a = k === from ? -1 : k; s.m = k === from ? gt("바꿀 재료를 누르세요") : gt("바로 옆끼리만 바꿀 수 있어요"); return; }
    const o = [...s.b]; [o[from], o[k]] = [o[k], o[from]];
    if (!runs3(o, MN).length) { c.miss(); s.m = gt("세 개가 안 모여요"); return; }
    s.b = o; s.chain = 0; c.lock(120, "chain");
  },
});

// ───────── 그릇 합치기 ─────────
/** 0 왼쪽 · 1 위 · 2 오른쪽 · 3 아래. 한 번 밀 때 한 그릇은 한 번만 합쳐진다 */
export function slide2048(b: number[], dir: number): { b: number[]; merged: number; moved: boolean } {
  const o = [...b];
  let merged = 0;
  for (const a of range(4)) {
    const at = range(4).map((j) => (dir === 0 ? a * 4 + j : dir === 2 ? a * 4 + 3 - j : dir === 1 ? j * 4 + a : (3 - j) * 4 + a));
    const v = at.map((i) => b[i]).filter(Boolean), r: number[] = [];
    for (let i = 0; i < v.length; i++) if (v[i] === v[i + 1]) { r.push(v[i] * 2); merged++; i++; } else r.push(v[i]);
    at.forEach((i, j) => (o[i] = r[j] ?? 0));
  }
  return { b: o, merged, moved: o.some((x, i) => x !== b[i]) };
}
const BOWL: Record<number, string> = { 0: "#3D332F", 2: "#FFF8EA", 4: "#FFE9B0", 8: "#FFD166", 16: "#F5B71E", 32: "#F09A3C", 64: "#E8633A" };
const serve = (s: { b: number[]; last: number }, c: Ctx) => { const free = range(16).filter((i) => !s.b[i]); if (free.length) { s.last = c.pick(free); s.b[s.last] = c.rnd() < 0.75 ? 2 : 4; } };
export const g2048 = game({
  code: "g2048", group: "MERGE", art: "밥", title: "그릇 합치기",
  desc: "화살표를 누르면 모든 그릇이 밀리고, 같은 인분끼리 합쳐집니다. 64인분을 만들어 보세요.",
  fun: "한 번 밀 때 여러 그릇이 합쳐지는 쾌감", help: "막히면 가장 작은 그릇 셋을 치워 줘요", link: "잔치에 어울리는 요리", record: { unit: "{v}번 만에", low: true },
  start: (c) => { const s = { b: Array(16).fill(0) as number[], last: -1, n: 0, m: gt("화살표로 그릇을 밀어요") }; serve(s, c); serve(s, c); return s; },
  view: (s) => {
    const arrow = (i: number, label: string): Kid => btn("t", i, { width: "100%", minHeight: 52, borderRadius: 26, backgroundColor: C.chip }, [bold(label, { fontWeight: "600" })]);
    return {
      count: gt("최대 {n}인분", { n: Math.max(...s.b) }), msg: s.m,
      body: [{ ...board(4, s.b.map((v, i) => ({ ...box({ width: "100%", aspectRatio: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: BOWL[Math.min(64, v)] }, v ? bold(v, { fontSize: 24 }) : null), fx: v && i === s.last ? "pop" as const : undefined, k: i === s.last ? `n${s.n}` : undefined }))), label: range(4).map((r) => s.b.slice(r * 4, r * 4 + 4).join(" ")).join(" / ") }],
      foot: [grid(3, [null, arrow(1, gt("위로")), null, arrow(0, gt("왼쪽")), arrow(3, gt("아래로")), arrow(2, gt("오른쪽"))])],
    };
  },
  act: (s, c, _a, i) => {
    const r = slide2048(s.b, +i);
    if (!r.moved) { s.m = gt("그쪽으로는 안 움직여요"); return; }
    s.b = r.b; s.n++; serve(s, c);
    s.m = r.merged > 1 ? gt("{n}번 합쳐졌어요!", { n: r.merged }) : gt("좋아요");
    if (!range(4).some((d) => slide2048(s.b, d).moved)) { range(16).sort((a, b) => s.b[a] - s.b[b]).slice(0, 3).forEach((k) => (s.b[k] = 0)); s.m = gt("꽉 차서 작은 그릇 셋을 치웠어요"); }
    if (Math.max(...s.b) >= 64) c.end({ dish: "galbi", text: gt("64인분 잔칫상 완성!"), share: gt("{n}번 밀어 64인분", { n: s.n }), score: s.n });
  },
});

// ───────── 양념병 정리 ─────────
export const tubesDone = (t: number[][]) => t.every((x) => !x.length || (x.length === 4 && x.every((v) => v === x[0])));
/** a 병에서 b 병으로. 옮긴 칸 수(0 = 못 옮김) */
export function pourTube(t: number[][], a: number, b: number): number {
  const A = t[a], B = t[b];
  if (a === b || !A.length || B.length > 3) return 0;
  const c = A[A.length - 1];
  if (B.length && B[B.length - 1] !== c) return 0;
  let n = 0;
  while (A.length && A[A.length - 1] === c && B.length < 4) { B.push(A.pop()!); n++; }
  return n;
}
export function tubesSolvable(start: number[][], limit = 20000): boolean {
  const key = (t: number[][]) => t.map((x) => x.join("")).sort().join("|"), seen = new Set([key(start)]), q = [start];
  while (q.length && seen.size < limit) {
    const t = q.pop()!;
    if (tubesDone(t)) return true;
    for (const a of range(t.length)) for (const b of range(t.length)) { const o = t.map((x) => [...x]); if (pourTube(o, a, b) && !seen.has(key(o))) { seen.add(key(o)); q.push(o); } }
  }
  return false;
}
const SAUCE: [string, string][] = [["고추장", "#C83420"], ["겨자", "#F5B71E"], ["파 양념", "#3F8A45"], ["간장", "#5A3A24"]];
/** 색마다 무늬(점 · 줄 · 빗금 · 민무늬)를 달리해 색을 가리기 어려워도 구별된다 */
const MARK = ["", "● ● ●", "/ / / /", "― ― ―"];
export const sort = game({
  code: "sort", group: "MERGE", art: "고추", title: "양념병 정리",
  desc: "병을 누르고 옮길 병을 누르세요. 한 병에 한 가지 색만 남으면 끝납니다.",
  fun: "섞인 색이 말끔하게 정리되는 시원함", help: "되돌리기와 빈 병 하나 더 받기가 무료", link: "양념이 맛있는 요리", record: { unit: "{v}번 만에", low: true },
  start: (c) => {
    for (;;) { const a = c.sh(range(16).map((i) => i % 4)), t = [...range(4).map((i) => a.slice(i * 4, i * 4 + 4)), [], []]; if (!tubesDone(t) && tubesSolvable(t)) return { t, a: -1, back: [] as number[][][], n: 0, m: gt("옮길 병을 누르세요") }; }
  },
  view: (s) => {
    const n = s.t.length > 6 ? 4 : 3;
    return {
      count: gt("{n}번 옮김", { n: s.n }), msg: s.m,
      body: [box({ backgroundColor: C.card, borderRadius: 20, paddingTop: 20, paddingBottom: 20, paddingLeft: 10, paddingRight: 10 }, grid(n, s.t.map((t, i) => box({ alignItems: "center" }, btn("t", i, { width: 64, height: 152, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden", borderWidth: i === s.a ? 5 : 3, borderColor: i === s.a ? C.sun : "#B9C9C8", backgroundColor: "#E6EEF0", flexDirection: "column-reverse", justifyContent: "flex-start", alignItems: "stretch", paddingTop: 4 },
        t.map((c) => box({ height: 34, backgroundColor: SAUCE[c][1], alignItems: "center", justifyContent: "center" }, MARK[c] ? bold(MARK[c], { fontSize: 14, color: c === 1 ? C.onSun : "#FFFFFFCC" }) : null)), { on: i === s.a, label: gt("{n}번 병, {x}", { n: i + 1, x: t.length ? gt(SAUCE[t[t.length - 1]][0]) : gt("비어 있음") }) }))), 14))],
      foot: [buttons(plain("undo", gt("되돌리기"), !s.back.length), plain("more", gt("빈 병 받기"), s.t.length > 6))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "undo") { if (s.back.length) s.t = s.back.pop()!; s.a = -1; c.help(); s.m = gt("한 번 되돌렸어요"); return; }
    if (a === "more") { if (s.t.length < 7) { s.t.push([]); s.back = []; c.help(); s.m = gt("빈 병을 하나 더 놓았어요"); } return; }
    const k = +i;
    if (s.a < 0) { if (s.t[k].length) { s.a = k; s.m = gt("어느 병으로 옮길까요?"); } return; }
    const old = s.t.map((x) => [...x]), from = s.a;
    s.a = -1;
    if (pourTube(s.t, from, k)) { s.back.push(old); s.n++; s.m = gt("좋아요"); } else s.m = k === from ? gt("옮길 병을 누르세요") : gt("맨 위 색이 같거나 빈 병에만 부어요");
    if (tubesDone(s.t)) c.end({ dish: "bulgogi", text: gt("양념병이 반듯해졌어요!"), share: gt("{n}번 만에 정리", { n: s.n }), score: s.n });
  },
});

// ───────── 소스 물들이기 ─────────
const DYE: [string, string, string][] = [["토마토", "#E8633A", "●"], ["치즈", "#F5B71E", "▲"], ["바질", "#7FB23C", "◆"], ["크림", "#FFFFFF", ""]], FN = 7;
export const flood = game({
  code: "flood", group: "MERGE", art: "김치", title: "소스 물들이기",
  desc: "색을 누르면 왼쪽 위부터 그 색으로 번집니다. 판 전체를 한 색으로 만드세요.",
  fun: "한 번에 넓게 번지는 순간", help: "횟수 제한이 없어요", link: "소스가 어울리는 요리", record: { unit: "{v}번 만에", low: true },
  start: (c) => ({ b: range(FN * FN).map(() => c.int(4)), n: 0, m: gt("왼쪽 위에서 시작해요") }),
  view: (s) => {
    const a = patch(s.b, 0, FN);
    return {
      count: gt("{n}번 부음", { n: s.n }), msg: `${s.m} ${gt("{n}% 물들었어요", { n: Math.round(a.length / 49 * 100) })}`,
      body: [{ ...board(FN, s.b.map((x, i) => box({ width: "100%", aspectRatio: 1, backgroundColor: DYE[x][1], alignItems: "center", justifyContent: "center", borderWidth: i === 0 ? 3 : 0, borderColor: C.ink }, DYE[x][2] ? bold(DYE[x][2], { fontSize: 14, color: "#1F181055" }) : null)), {}, 0), label: gt("{n}% 물들었어요", { n: Math.round(a.length / 49 * 100) }) }],
      foot: [grid(4, DYE.map(([k, col, mark], i) => btn("t", i, { width: "100%", minHeight: 58, borderRadius: 16, backgroundColor: col, borderWidth: 2, borderColor: "#1F181033", opacity: s.b[0] === i ? 0.4 : 1 }, [bold(`${mark} ${gt(k)}`.trim(), { fontSize: 15 })], { off: s.b[0] === i })))],
    };
  },
  act: (s, c, _a, i) => {
    const a = patch(s.b, 0, FN);
    a.forEach((k) => (s.b[k] = +i)); s.n++;
    const grew = patch(s.b, 0, FN).length - a.length;
    s.m = grew > 7 ? gt("한 번에 {n}칸!", { n: grew }) : gt("번지고 있어요.");
    if (new Set(s.b).size < 2) c.end({ dish: "carbonara", text: gt("접시가 한 가지 소스로 물들었어요!"), share: gt("{n}번 만에 완성", { n: s.n }), score: s.n });
  },
});
