import { C, bold, box, btn, buttons, choices, game, main, photo, plain, potArt, potBox, range, row, thumb, txt, art, land, type Ctx, type GameDish, type Kid } from "./core";
import { gt } from "./words";

const factOk = (d: GameDish) => d.ing.length >= 1 && d.not.length >= 2;

// ───────── 세계 한 솥 일주 ─────────
/** 판에 놓을 요리 9개: 나라가 서로 다른 것부터 */
function worldDishes(c: Ctx): GameDish[] {
  const ok = c.sh(c.pool.filter((d) => factOk(d) && d.country !== "ZZ")), one: GameDish[] = [], rest: GameDish[] = [];
  for (const d of ok) (one.some((x) => x.country === d.country) ? rest : one).push(d);
  return [...one, ...rest].slice(0, 9);
}
const SPECIAL: Record<number, string> = { 0: "출발", 4: "다시", 8: "쉼터" };
const RING: [number, number][] = [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [3, 3], [3, 2], [3, 1], [3, 0], [2, 0], [1, 0]];
export const world = game({
  code: "world", group: "ADVENTURE", art: "양배추", title: "세계 한 솥 일주",
  desc: "주사위를 굴려 도착한 나라의 요리 문제를 풀고 확인 도장을 모으세요. 다섯 나라면 끝납니다.",
  fun: "주사위가 어디로 데려갈지 모르는 설렘", help: "틀려도 다시 고르면 도장을 받아요", link: "도장을 받은 나라 요리",
  need: (p) => p.filter((d) => factOk(d) && d.country !== "ZZ").length >= 9,
  start: (c) => {
    const ds = worldDishes(c), cells: string[] = [];
    for (const i of range(12)) cells.push(SPECIAL[i] ? "" : ds.shift()!.code);
    return { cells, p: 0, got: [] as string[], dice: 0, q: null as { k: string; a: string; o: string[] } | null, no: [] as string[], m: gt("주사위를 굴려 보세요") };
  },
  view: (s, c) => {
    const cell = (i: number): Kid => {
      const k = s.cells[i], here = i === s.p;
      return box({ flex: 1, aspectRatio: 1, borderRadius: 14, overflow: "hidden", backgroundColor: C.chip, alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: here ? C.sun : "transparent" },
        k ? photo(k, { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }) : bold(gt(SPECIAL[i]), { fontSize: 15 }),
        k ? box({ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: C.white }, bold(land(c.dish(k).country), { fontSize: 14 })) : null,
        s.got.includes(k) && k ? box({ position: "absolute", top: 2, right: 2, backgroundColor: C.sun, borderRadius: 10, paddingLeft: 6, paddingRight: 6 }, bold(gt("확인"), { fontSize: 14, color: C.onSun })) : null);
    };
    const at = (r: number, col: number) => RING.findIndex(([a, b]) => a === r && b === col);
    const side = (r: number, col: number) => cell(at(r, col));
    return {
      count: gt("도장 {n}/5", { n: s.got.length }), msg: s.m,
      body: [box({ gap: 6 },
        row({ gap: 6 }, ...range(4).map((i) => side(0, i))),
        row({ gap: 6 },
          box({ flex: 1, gap: 6 }, row({}, side(1, 0)), row({}, side(2, 0))),
          box({ flex: 2, minWidth: 0, borderRadius: 14, backgroundColor: C.pot, padding: 8, alignItems: "center", justifyContent: "center" },
            s.q ? bold(gt("{dish}에 들어가는 재료는?", { dish: c.name(s.q.k) }), { color: C.white }) : bold(s.dice || "?", { color: C.white, fontSize: 60, lineHeight: 70 })),
          box({ flex: 1, gap: 6 }, row({}, side(1, 3)), row({}, side(2, 3)))),
        row({ gap: 6 }, ...range(4).map((i) => side(3, i))))],
      foot: [s.q ? choices(3, s.q.o.map((x) => ({ i: x, label: gt(x), off: s.no.includes(x) }))) : main("roll", gt("주사위 굴리기"))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "roll") {
      if (s.q) return;
      s.dice = 1 + c.int(6); s.p = (s.p + s.dice) % 12; s.no = [];
      const k = s.cells[s.p];
      if (!k) s.m = gt(s.p === 4 ? "한 번 더 굴리세요!" : s.p === 8 ? "잠깐 쉬고 또 출발해요" : "출발점에 돌아왔어요");
      else if (s.got.includes(k)) s.m = gt("{x} 도장은 이미 있어요. 또 굴리세요", { x: land(c.dish(k).country) });
      else {
        const d = c.dish(k), good = c.pick(d.ing);
        s.q = { k, a: good, o: c.sh([good, ...c.sh(d.not).slice(0, 2)]) };
        s.m = gt("{n}칸 이동, {x}에 도착!", { n: s.dice, x: land(d.country) });
      }
      return;
    }
    if (!s.q) return;
    if (i !== s.q.a) { s.no.push(i); c.miss(); s.m = gt("{x}은(는) 이 레시피에 없어요", { x: gt(i) }); return; }
    const k = s.q.k;
    s.got.push(k); s.q = null; s.m = gt("맞아요! {x} 도장을 받았어요", { x: land(c.dish(k).country) });
    if (s.got.length >= 5) c.end({ dish: k, text: gt("다섯 나라를 모두 돌았어요!"), share: gt("다섯 나라를 모두 돌았어요!") }, 900);
  },
});

// ───────── 큰 솥 채우기 ─────────
const bossNext = (c: Ctx, last: string) => {
  const d = c.pick(c.pool.filter((x) => factOk(x) && x.code !== last)), a = c.pick(d.ing);
  return { k: d.code, a, o: c.sh([a, ...c.sh(d.not).slice(0, 2)]), no: [] as string[], m: gt("{dish}에 필요한 재료는?", { dish: gt(d.name) }) };
};
export const boss = game({
  code: "boss", group: "ADVENTURE", art: "고기", title: "큰 솥 채우기",
  desc: "큰 솥이 원하는 재료를 골라 넣으세요. 가득 차면 끝납니다.",
  fun: "차오르는 솥을 보는 뿌듯함", help: "틀려도 줄지 않아요", link: "솥에서 나온 요리",
  need: (p) => p.filter(factOk).length >= 2,
  start: (c) => ({ n: 0, ...bossNext(c, "") }),
  view: (s, c) => ({
    count: `${s.n}/6`, msg: s.m,
    body: [potBox(potArt(210), box({ width: "100%", height: 22, borderRadius: 11, overflow: "hidden", backgroundColor: "#4C3F3A" }, { ...box({ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.round(s.n / 6 * 100)}%`, backgroundColor: C.sun }), tr: 300 })), thumb(s.k, c.name(s.k))],
    foot: [choices(3, s.o.map((x) => ({ i: x, label: gt(x), off: s.no.includes(x) })))],
  }),
  act: (s, c, _a, i) => {
    if (i !== s.a) { s.no.push(i); c.miss(); s.m = gt("{x}은(는) 이 레시피에 없어요", { x: gt(i) }); return; }
    s.n++;
    if (s.n >= 6) { s.m = gt("큰 솥을 가득 채웠어요!"); c.end({ dish: s.k, text: gt("큰 솥을 가득 채웠어요!"), share: gt("재료 여섯 개 성공") }); }
    else Object.assign(s, bossNext(c, s.k));
  },
});

// ───────── 솥담 원정(지도 위치는 기기에 남는다) ─────────
export const QUEST: [string, string][] = [["pop", "장터 입구"], ["shadow", "그림자 골목"], ["toast", "빵집 앞"], ["spell", "글자 다리"], ["whack", "끓는 온천"], ["boss", "큰 솥 마을"]];
const SPOT: [number, number][] = [[16, 88], [62, 74], [16, 58], [60, 42], [16, 26], [56, 10]];
/** 글자 놀이가 없는 언어에서는 그 자리에 다른 놀이를 둔다 */
export const questGame = (i: number, ko: boolean) => (!ko && QUEST[i][0] === "spell" ? "pair" : QUEST[i][0]);
export const quest = game({
  code: "quest", group: "ADVENTURE", art: "만둣국", title: "솥담 원정",
  desc: "길을 따라 여섯 곳을 지나세요. 곳곳에 짧은 놀이가 기다립니다.",
  fun: "지도를 따라 나아가는 재미", help: "지나온 곳은 그대로 남아요", link: "마지막 큰 솥에서 나온 요리",
  start: () => ({ go: -1 }),
  view: (_s, c) => {
    const at = Math.min(6, Number(c.mem.at ?? 0));
    const dots: Kid[] = SPOT.slice(0, 5).flatMap(([x, y], i) => range(4).map((k) => { const [u, v] = SPOT[i + 1], f = (k + 1) / 5; return box({ position: "absolute", left: `${x + 12 + (u - x) * f}%`, top: `${y + (v - y) * f}%`, width: 10, height: 10, borderRadius: 5, backgroundColor: i < at ? C.sun : "#FFFFFFCC" }); }));
    return {
      count: `${at}/6`, msg: at > 5 ? gt("모든 곳을 지났어요!") : gt("다음은 {x}", { x: gt(QUEST[at][1]) }),
      body: [box({ height: 400, borderRadius: 22, overflow: "hidden", backgroundColor: "#9CC36F" },
        box({ position: "absolute", left: 0, right: 0, top: 0, height: 90, backgroundColor: "#A9D4E4" }), box({ position: "absolute", right: 22, top: 18, width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFE08A" }), ...dots,
        ...QUEST.map(([, n], i) => btn("go", i, { position: "absolute", left: `${SPOT[i][0] - 10}%`, top: `${SPOT[i][1] - 6}%`, flexDirection: "row", gap: 7, minHeight: 48, borderRadius: 24, paddingLeft: 6, paddingRight: 14, backgroundColor: i === at ? C.sun : C.white, opacity: i > at ? 0.75 : 1 },
          [box({ minWidth: 34, height: 34, borderRadius: 17, paddingLeft: 7, paddingRight: 7, alignItems: "center", justifyContent: "center", backgroundColor: i < at ? C.sun : C.chip }, bold(i < at ? gt("완료") : i + 1, { fontSize: 14 })), bold(gt(n), { color: i === at ? C.onSun : C.ink })], { off: i > at })))],
      foot: [at > 5 ? main("reset", gt("처음부터 다시")) : main("go", gt("출발하기"))],
    };
  },
  // 어느 놀이를 열지는 화면이 s.go 를 보고 한다
  act: (s, c, a, i) => { if (a === "reset") { c.mem.at = 0; s.go = -1; } else s.go = i === "" ? Math.min(5, Number(c.mem.at ?? 0)) : +i; },
});

// ───────── 집들이 대작전 ─────────
type Side = "살림꾼" | "계획가" | "모험가";
const STORY: [string, [string, Side, string?][]][] = [
  ["첫 집들이 날 아침. 손님은 셋, 시간은 반나절. 무엇부터 할까요?", [["냉장고부터 열어 본다", "살림꾼"], ["장을 보러 나선다", "모험가"], ["메뉴부터 적어 본다", "계획가"]]],
  ["친구 하나가 매운 것을 못 먹는대요. 어떻게 할까요?", [["순한 국물 요리를 더한다", "살림꾼"], ["양념을 따로 낸다", "계획가"], ["안 먹어 본 나라 요리로 바꾼다", "모험가"]]],
  ["불 위에서 냄비가 끓어 넘쳤어요!", [["불을 줄이고 뚜껑을 연다", "살림꾼"], ["타이머를 맞추고 다시 한다", "계획가"], ["국물을 덜어 새 요리로 만든다", "모험가"]]],
  ["손님이 30분 일찍 왔어요.", [["같이 만들자고 한다", "모험가"], ["미리 해 둔 반찬을 낸다", "계획가"], ["달걀 하나로 뚝딱 만든다", "살림꾼"]]],
  ["마지막 접시가 비었어요. 오늘을 어떻게 남길까요?", [["레시피를 적어 둔다", "계획가"], ["남은 재료를 나눠 준다", "살림꾼"], ["다음 나라를 정한다", "모험가"]]],
];
const ENDING: Record<Side, [string, string]> = { 살림꾼: ["miyeok", "따뜻한 살림꾼의 집들이"], 계획가: ["galbi", "빈틈없는 계획가의 집들이"], 모험가: ["padthai", "두근두근 모험가의 집들이"] };
export const story = game({
  code: "story", group: "ADVENTURE", art: "밥", title: "집들이 대작전",
  desc: "이야기를 읽고 다음 행동을 고르세요. 다섯 번 고르면 나만의 집들이가 끝납니다.",
  fun: "고를 때마다 달라지는 이야기", help: "틀린 선택이 없어요", link: "내 이야기에 어울리는 요리",
  start: () => ({ i: 0, n: { 살림꾼: 0, 계획가: 0, 모험가: 0 } as Record<Side, number>, last: "" }),
  view: (s) => {
    const [q, o] = STORY[Math.min(4, s.i)];
    return {
      count: `${Math.min(5, s.i + 1)}/5`, msg: gt(q),
      body: [art("집들이", { width: "100%", aspectRatio: 320 / 130, borderRadius: 20 }), s.last ? txt(gt("“{x}”를 골랐어요.", { x: gt(s.last) }), { fontSize: 14, color: C.soft, textAlign: "center" }) : null],
      foot: o.map((x, i) => btn("t", i, { width: "100%", minHeight: 52, borderRadius: 26, padding: 8, backgroundColor: C.chip }, [bold(gt(x[0]), { fontWeight: "600" })])),
    };
  },
  act: (s, c, _a, i) => {
    const o = STORY[s.i][1][+i];
    s.n[o[1]]++; s.last = o[0];
    if (++s.i < 5) return;
    s.i = 4;
    const w = (Object.keys(s.n) as Side[]).sort((a, b) => s.n[b] - s.n[a])[0];
    c.end({ dish: ENDING[w][0], text: gt(ENDING[w][1]), share: gt(ENDING[w][1]) }, 0);
  },
});

// ───────── 요리 낱말 맞추기(한국어) ─────────
export const WORDS: [string, string][] = [["김치볶음밥", "익은 김치와 밥을 함께 볶은 한 그릇"], ["비빔밥", "여러 나물을 올려 비벼 먹는 밥"], ["김밥", "김에 밥과 속을 넣고 돌돌 만 것"], ["떡볶이", "고추장 양념에 떡을 조린 간식"], ["떡국", "새해 아침에 먹는 떡이 든 국"], ["미역국", "생일에 먹는 바다 향 나는 국"], ["된장찌개", "된장을 풀어 끓인 구수한 찌개"], ["김치찌개", "익은 김치로 끓인 얼큰한 찌개"], ["순두부찌개", "몽글몽글한 두부가 든 찌개"], ["두부", "콩물을 굳혀 만든 하얗고 네모난 것"], ["만두", "얇은 피에 소를 넣어 빚은 것"], ["만둣국", "빚은 것을 넣고 끓인 국"], ["고추장", "매콤달콤한 빨간 장"], ["고추", "길고 매운 채소"], ["국수", "가늘고 긴 면"], ["된장", "콩으로 담근 구수한 장"], ["간장", "콩으로 담근 검고 짠 장"], ["파전", "파를 듬뿍 넣어 부친 것"], ["대파", "국에 송송 썰어 넣는 길쭉한 채소"], ["계란찜", "달걀을 풀어 부드럽게 찐 것"], ["계란말이", "달걀을 얇게 부쳐 돌돌 만 것"], ["갈비찜", "갈비를 양념에 푹 조린 잔치 음식"], ["당면", "잡채에 쓰는 투명한 면"], ["당근", "주황색 뿌리채소"]];
export interface Placed { w: string; q: string; r: number; c: number; v: boolean }
const spot = (p: Placed, i: number) => `${p.r + (p.v ? i : 0)}_${p.c + (p.v ? 0 : i)}`;
/** N×N 안에 want 낱말을 엇갈리게. 낱말끼리 옆으로 붙어 없는 낱말이 생기지 않게 한다 */
export function crossword(words: readonly [string, string][], sh: <T>(a: readonly T[]) => T[], N = 8, want = 5): Placed[] {
  for (;;) {
    const g: Record<string, string> = {}, ps: Placed[] = [], at = (r: number, c: number) => g[`${r}_${c}`];
    const put = (w: [string, string], r: number, c: number, v: boolean) => { const p = { w: w[0], q: w[1], r, c, v }; [...w[0]].forEach((x, i) => (g[spot(p, i)] = x)); ps.push(p); };
    const fits = (w: string, r: number, c: number, v: boolean) => {
      const n = w.length, er = r + (v ? n - 1 : 0), ec = c + (v ? 0 : n - 1);
      if (r < 0 || c < 0 || er >= N || ec >= N || at(r - (v ? 1 : 0), c - (v ? 0 : 1)) || at(er + (v ? 1 : 0), ec + (v ? 0 : 1))) return false;
      let hit = 0;
      for (let i = 0; i < n; i++) {
        const a = r + (v ? i : 0), b = c + (v ? 0 : i), q = at(a, b);
        if (q) { if (q !== w[i]) return false; hit++; } else if (v ? at(a, b - 1) || at(a, b + 1) : at(a - 1, b) || at(a + 1, b)) return false;
      }
      return hit > 0;
    };
    const list = sh(words) as [string, string][];
    put(list[0], 3, 1, false);
    for (const w of list.slice(1)) {
      if (ps.length >= want) break;
      const spots: [number, number, boolean][] = ps.flatMap((p) => [...p.w].flatMap((x, i) => [...w[0]].flatMap((y, j) => (x === y ? [[p.r + (p.v ? i : 0) - (p.v ? 0 : j), p.c + (p.v ? 0 : i) - (p.v ? j : 0), !p.v] as [number, number, boolean]] : []))));
      const ok = spots.find(([r, c, v]) => fits(w[0], r, c, v));
      if (ok) put(w, ...ok);
    }
    if (ps.length < want) continue;
    const r0 = Math.min(...ps.map((p) => p.r)), c0 = Math.min(...ps.map((p) => p.c));
    return ps.map((p) => ({ ...p, r: p.r - r0, c: p.c - c0 }));
  }
}
interface Cross { ps: Placed[]; i: number; f: Record<string, string>; done: number[]; keys: string[]; m: string }
const choose = (s: Cross, c: Ctx, i: number) => {
  s.i = i;
  const p = s.ps[i], extra = [...new Set(c.sh([...WORDS.map((w) => w[0]).join("")]).filter((x) => !p.w.includes(x)))].slice(0, 3);
  s.keys = c.sh([...p.w, ...extra]); s.m = p.q;
};
const nextAt = (s: Cross) => [...s.ps[s.i].w].findIndex((_, j) => !s.f[spot(s.ps[s.i], j)]);
export const cross = game<Cross>({
  code: "cross", group: "ADVENTURE", art: "김치", title: "요리 낱말 맞추기", ko: true,
  desc: "칸을 고르고 아래 글자를 눌러 낱말을 채우세요. 다섯 낱말이면 완성입니다.",
  fun: "엇갈린 글자가 다음 낱말의 힌트가 되는 맛", help: "한 글자 보기가 늘 무료", link: "마지막에 맞힌 요리",
  start: (c) => { const s: Cross = { ps: crossword(WORDS, c.sh), i: 0, f: {}, done: [], keys: [], m: "" }; choose(s, c, 0); return s; },
  view: (s) => {
    const W = 1 + Math.max(...s.ps.map((p) => p.c + (p.v ? 0 : p.w.length - 1))), H = 1 + Math.max(...s.ps.map((p) => p.r + (p.v ? p.w.length - 1 : 0)));
    const has = new Map<string, number[]>();
    s.ps.forEach((p, i) => [...p.w].forEach((_, j) => has.set(spot(p, j), [...(has.get(spot(p, j)) ?? []), i])));
    const p = s.ps[s.i], j = nextAt(s), now = j < 0 ? "" : spot(p, j);
    return {
      count: `${s.done.length}/5`, msg: `${p.v ? gt("세로") : gt("가로")} ${gt("{n}글자", { n: p.w.length })}. ${s.m}`,
      body: [box({ backgroundColor: C.card, borderRadius: 20, padding: 12, gap: 4, alignItems: "center" }, ...range(H).map((r) => row({ gap: 4 }, ...range(W).map((c) => {
        const k = `${r}_${c}`, a = has.get(k);
        return a ? btn("c", k, { width: 38, height: 48, borderRadius: 9, backgroundColor: a.includes(s.i) ? C.warm : C.white, borderWidth: k === now ? 3 : 2, borderColor: k === now ? C.sun : "#E6DCCB" }, [bold(s.f[k] ?? " ", { fontSize: 18 })], { label: s.f[k] || gt("빈칸") }) : box({ width: 38, height: 48 });
      }))))],
      foot: [row({ gap: 8, flexWrap: "wrap", justifyContent: "center" }, ...s.keys.map((x, i) => btn("t", i, { width: 54, height: 54, borderRadius: 14, backgroundColor: C.chip }, [bold(x, { fontSize: 20 })]))), buttons(plain("hint", gt("한 글자 보기")), plain("next", gt("다른 낱말")))],
    };
  },
  act: (s, c, a, i) => {
    const left = range(5).filter((x) => !s.done.includes(x));
    if (a === "c") { const at = left.filter((x) => [...s.ps[x].w].some((_, j) => spot(s.ps[x], j) === i)); if (at.length) choose(s, c, at.find((x) => x !== s.i) ?? at[0]); return; }
    if (a === "next") return choose(s, c, left[(left.indexOf(s.i) + 1) % left.length]);
    const p = s.ps[s.i], j = nextAt(s);
    if (j < 0) return;
    const x = a === "hint" ? p.w[j] : s.keys[+i];
    if (a === "hint") c.help();
    if (x !== p.w[j]) { c.miss(); s.m = `${gt("{x}은(는) 아니에요.", { x })} ${p.q}`; return; }
    s.f[spot(p, j)] = x;
    s.ps.forEach((q, n) => { if (!s.done.includes(n) && [...q.w].every((_, k) => s.f[spot(q, k)])) s.done.push(n); });
    if (s.done.length === 5) {
      const d = s.done.map((n) => c.pool.find((y) => y.name === s.ps[n].w)).filter(Boolean).pop();
      return c.end({ dish: d?.code ?? "bokkeum", text: gt("낱말을 모두 맞혔어요!"), share: gt("다섯 낱말 완성") });
    }
    if (s.done.includes(s.i)) choose(s, c, range(5).find((n) => !s.done.includes(n))!);
  },
});
