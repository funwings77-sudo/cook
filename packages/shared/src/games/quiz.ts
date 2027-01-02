import { C, art, board, bold, box, btn, buttons, choices, chosung, game, grid, main, photo, plain, potArt, potBox, range, ring, row, thumb, tileBtn, txt, type AnyGame, type Ctx, type GameDef, type GameDish, type Kid } from "./core";
import { minutesText } from "./light";
import { gt } from "./words";

// ───────── 이름 고르기(초성 · 가까이 찍은 사진) ─────────
interface Q { q: string[]; r: number; ok: number; o: string[]; no: string[]; z: number; hit: boolean; m: string }
/** 보기 넷: 초성이 모두 다르고, 글자 수가 비슷한 것부터 */
export function nameOptions(c: Ctx, d: GameDish): string[] {
  const out = [d], near = (x: GameDish) => Math.abs(x.name.length - d.name.length);
  for (const x of c.sh(c.pool).sort((a, b) => Math.min(2, near(a)) - Math.min(2, near(b)))) if (out.length < 4 && !out.some((y) => chosung(y.name) === chosung(x.name))) out.push(x);
  return c.sh(out.map((x) => x.code));
}
const ask = (c: Ctx, k: string) => ({ o: nameOptions(c, c.dish(k)), no: [] as string[], z: 0, hit: false, m: "" });
function nameQuiz(base: Omit<GameDef<Q>, "start" | "view" | "act" | "group" | "record" | "need">, n: number, pool: (p: GameDish[]) => GameDish[], body: (s: Q, c: Ctx, k: string) => Kid[]): AnyGame {
  return game<Q>({
    ...base, group: "QUIZ", record: { unit: "{v}개 한 번에" }, need: (p) => pool(p).length >= n && p.length >= 4,
    start: (c) => { const q = c.sh(pool(c.pool)).slice(0, n).map((d) => d.code); return { q, r: 0, ok: 0, ...ask(c, q[0]) }; },
    view: (s, c) => ({
      count: `${s.r + 1}/${n}`, msg: s.m, body: body(s, c, s.q[s.r]),
      foot: s.hit ? [main("nx", s.r < n - 1 ? gt("다음 문제") : gt("결과 보기"))] : [choices(2, s.o.map((k) => ({ i: k, label: c.name(k), off: s.no.includes(k) })))],
    }),
    act: (s, c, a, i) => {
      if (a === "zoom") { s.z = Math.min(3, s.z + 1); c.help(); return; }
      if (a === "nx") {
        if (s.r < n - 1) { s.r++; Object.assign(s, ask(c, s.q[s.r])); return; }
        return c.end({ dish: s.q[s.r], text: s.ok === n ? gt("한 번에 다 맞혔어요!") : gt("{n}문제를 모두 풀었어요", { n }), share: gt("{a}문제 중 {b}개를 한 번에 맞혔어요", { a: n, b: s.ok }), score: s.ok }, 0);
      }
      if (i === s.q[s.r]) { s.hit = true; if (!s.no.length) s.ok++; s.m = gt("맞아요, {x}!", { x: c.name(i) }); } else { s.no.push(i); s.z = Math.min(3, s.z + 1); c.miss(); s.m = gt("{x}, 아니에요", { x: c.name(i) }); }
    },
  });
}
const hangul = (d: GameDish) => /^[가-힣]{2,8}$/.test(d.name);
export const chosungQuiz = nameQuiz({
  code: "chosung", art: "밥", title: "초성 요리 퀴즈", ko: true, desc: "초성만 보고 요리 이름을 맞혀 보세요. 여섯 문제입니다.",
  fun: "알 듯 말 듯하다가 떠오르는 순간", help: "틀리면 사진이 나타나 도와줘요", link: "마지막 정답 요리",
}, 6, (p) => p.filter((d) => hangul(d) && d.country === "KR"), (s, _c, k) => [box({ backgroundColor: C.pot, borderRadius: 22, overflow: "hidden", minHeight: 200, justifyContent: "center" },
  s.hit || s.z ? photo(k, { width: "100%", aspectRatio: 16 / 9 }) : null, box({ padding: 16 }, bold(s.hit ? _c.name(k) : chosung(_c.dish(k).name), { fontSize: 36, lineHeight: 48, color: C.white })))]);
const ZOOM = [5, 3.2, 2, 1];
export const zoom = nameQuiz({
  code: "zoom", art: "표고버섯", title: "이 음식 뭐게?", desc: "아주 가까이 찍은 사진을 보고 음식을 맞혀 보세요. 다섯 문제입니다.",
  fun: "사진이 물러나며 정체가 드러나는 순간", help: "조금 더 보기를 누르면 사진이 넓어져요", link: "마지막 정답 요리",
}, 5, (p) => p.filter((d) => d.focus), (s, c, k) => [photo(k, { width: "100%", aspectRatio: 4 / 3, borderRadius: 22 }, { zoom: s.hit ? 1 : ZOOM[s.z], at: c.dish(k).focus ?? [50, 50], label: gt("가까이 찍은 음식 사진") }), s.hit ? null : buttons(plain("zoom", gt("조금 더 보기"), s.z > 2))]);

// ───────── 그림자 재료 ─────────
const SHADE = ["두부", "애호박", "표고버섯", "대파", "고추", "밥", "당근", "양파", "달걀", "마늘", "미역", "양배추", "가래떡"];
/** 그림자가 비슷해 함께 내지 않는 것 */
const ALIKE = [["달걀", "양파", "마늘", "양배추"], ["애호박", "가래떡", "고추", "당근"], ["대파", "미역"]];
const shadeAsk = (c: Ctx, k: string) => { const like = ALIKE.find((g) => g.includes(k)) ?? []; return { o: c.sh([k, ...c.sh(SHADE.filter((x) => x !== k && !like.includes(x))).slice(0, 3)]), no: [] as string[], hit: false, m: gt("무슨 재료일까요?") }; };
export const shadow = game({
  code: "shadow", group: "QUIZ", art: "양배추", title: "그림자 재료",
  desc: "까만 그림자를 보고 재료 이름을 맞혀 보세요. 여덟 문제입니다.",
  fun: "모양만 보고 알아채는 재미", help: "틀리면 색이 살짝 보여요", link: "된장찌개", record: { unit: "{v}개 한 번에" },
  start: (c) => { const q = c.sh(SHADE).slice(0, 8); return { q, r: 0, ok: 0, ...shadeAsk(c, q[0]) }; },
  view: (s) => ({
    count: `${s.r + 1}/8`, msg: s.m,
    body: [box({ backgroundColor: "#FFE9B0", borderRadius: 22, padding: 22, alignItems: "center" }, box({ filter: s.hit ? "brightness(1)" : s.no.length ? "brightness(0.45)" : "brightness(0)" }, art(s.q[s.r], 186)))],
    foot: [choices(2, s.o.map((k) => ({ i: k, label: gt(k), off: s.no.includes(k), yes: s.hit && k === s.q[s.r] })))],
  }),
  act: (s, c, a, i) => {
    if (a === "next") { s.r++; Object.assign(s, shadeAsk(c, s.q[s.r])); return; }
    if (i !== s.q[s.r]) { s.no.push(i); c.miss(); s.m = gt("{x}이(가) 아니에요", { x: gt(i) }); return; }
    if (!s.no.length) s.ok++;
    s.hit = true; s.m = gt("맞아요, {x}!", { x: gt(i) });
    if (s.r >= 7) c.end({ dish: "doenjang", text: gt("여덟 재료를 모두 알아봤어요!"), share: gt("{a}문제 중 {b}개를 한 번에 맞혔어요", { a: 8, b: s.ok }), score: s.ok }, 650); else c.lock(650, "next");
  },
});

// ───────── 재료 셋, 요리 하나 ─────────
/** 보기에는 보여 준 재료를 둘 이상 가진 요리가 없다(답이 둘로 읽히지 않는다) */
export function threeAsk(c: Ctx, k: string) {
  const ing = c.sh(c.dish(k).ing), other = c.sh(c.pool.filter((d) => d.code !== k && d.ing.length && ing.slice(0, 3).filter((x) => d.ing.includes(x)).length < 2)).slice(0, 3);
  return { ing, o: c.sh([k, ...other.map((d) => d.code)]), no: [] as string[], hit: false, m: gt("이 재료로 만드는 요리는?") };
}
export const three = game({
  code: "three", group: "QUIZ", art: "마늘", title: "재료 셋, 요리 하나",
  desc: "재료 세 가지를 보고 어떤 요리인지 고르세요. 여섯 문제입니다.",
  fun: "재료가 머릿속에서 요리로 합쳐지는 순간", help: "틀리면 네 번째 재료가 나와요", link: "마지막 정답 요리", record: { unit: "{v}개 한 번에" },
  need: (p) => p.filter((d) => d.ing.length >= 4).length >= 6,
  start: (c) => { const q = c.sh(c.pool.filter((d) => d.ing.length >= 4)).slice(0, 6).map((d) => d.code); return { q, r: 0, ok: 0, ...threeAsk(c, q[0]) }; },
  view: (s, c) => ({
    count: `${s.r + 1}/6`, msg: s.m,
    body: [potBox(row({ gap: 6, flexWrap: "wrap", justifyContent: "center", minHeight: 38 }, ...s.ing.slice(0, s.no.length || s.hit ? 4 : 3).map((x) => ({ ...box({ backgroundColor: C.white, borderRadius: 18, paddingLeft: 13, paddingRight: 13, paddingTop: 5, paddingBottom: 5 }, bold(gt(x), { fontWeight: "600" })), fx: "pop" as const, k: x }))), potArt(250)), s.hit ? thumb(s.q[s.r], c.name(s.q[s.r])) : null],
    foot: s.hit ? [main("nx", s.r < 5 ? gt("다음 문제") : gt("결과 보기"))] : [choices(2, s.o.map((k) => ({ i: k, label: c.name(k), off: s.no.includes(k) })))],
  }),
  act: (s, c, a, i) => {
    if (a === "nx") {
      if (s.r < 5) { s.r++; Object.assign(s, threeAsk(c, s.q[s.r])); return; }
      return c.end({ dish: s.q[s.r], text: gt("여섯 요리를 모두 맞혔어요!"), share: gt("{a}문제 중 {b}개를 한 번에 맞혔어요", { a: 6, b: s.ok }), score: s.ok }, 0);
    }
    if (i === s.q[s.r]) { s.hit = true; if (!s.no.length) s.ok++; s.m = gt("맞아요!"); } else { s.no.push(i); c.miss(); s.m = gt("{dish}에는 다른 재료가 들어가요", { dish: c.name(i) }); }
  },
});

// ───────── 요리 OX 퀴즈 ─────────
export const ox = game({
  code: "ox", group: "QUIZ", art: "당근", title: "요리 OX 퀴즈",
  desc: "재료가 그 레시피에 들어가면 O, 아니면 X를 누르세요. 열 문제입니다.",
  fun: "망설일 틈 없이 톡톡 고르는 속도감", help: "틀려도 답을 알려 주고 이어 가요", link: "가장 헷갈린 요리", record: { unit: "{v}개 정답" },
  need: (p) => p.reduce((n, d) => n + d.not.length, 0) >= 5 && p.reduce((n, d) => n + d.ing.length, 0) >= 5,
  start: (c) => {
    const yes = c.sh(c.pool.flatMap((d) => (d.not.length ? d.ing.map((x) => ({ k: d.code, x, y: true })) : []))), no = c.sh(c.pool.flatMap((d) => d.not.map((x) => ({ k: d.code, x, y: false }))));
    return { q: c.sh([...yes.slice(0, 5), ...no.slice(0, 5)]), r: 0, ok: 0, hard: "", m: gt("솥담 레시피 기준이에요") };
  },
  view: (s, c) => {
    const q = s.q[s.r], big = (i: number, l: string, label: string, on: boolean): Kid => btn("t", i, { width: "100%", minHeight: 76, borderRadius: 18, backgroundColor: on ? C.sun : C.pot }, [bold(l, { fontSize: 30, color: on ? C.onSun : C.white })], { label });
    return { count: `${s.r + 1}/10`, msg: s.m, body: [photo(q.k, { width: "100%", aspectRatio: 16 / 10, borderRadius: 22 }), bold(gt("{dish}에 {x}이(가) 들어간다", { dish: c.name(q.k), x: gt(q.x) }), { fontSize: 19 })], foot: [grid(2, [big(1, "O", gt("들어간다"), true), big(0, "X", gt("안 들어간다"), false)])] };
  },
  act: (s, c, _a, i) => {
    const q = s.q[s.r], yes = (i === "1") === q.y;
    if (yes) s.ok++; else { s.hard = q.k; c.miss(); }
    s.m = yes ? gt("맞아요!") : q.y ? gt("{x}은(는) 들어가요", { x: gt(q.x) }) : gt("{x}은(는) 안 들어가요", { x: gt(q.x) });
    if (s.r < 9) { s.r++; return; }
    c.end({ dish: s.hard || q.k, text: gt("열 문제 중 {n}개 정답!", { n: s.ok }), share: gt("열 문제 중 {n}개 정답!", { n: s.ok }), score: s.ok }, 500);
  },
});

// ───────── 글자 조각 맞추기(한국어) ─────────
const spellAsk = (c: Ctx, k: string) => { const w = [...c.dish(k).name]; let o: number[]; do o = c.sh(range(w.length)); while (o.map((i) => w[i]).join("") === w.join("")); return { o, used: [] as number[], bad: false, m: gt("첫 글자부터 누르세요") }; };
export const spell = game({
  code: "spell", group: "QUIZ", art: "찐만두", title: "글자 조각 맞추기", ko: true,
  desc: "흩어진 글자를 차례로 눌러 요리 이름을 만드세요. 다섯 개입니다.",
  fun: "조각이 이름이 되는 순간", help: "틀리면 다음 글자가 반짝여요", link: "마지막 요리",
  need: (p) => p.filter((d) => hangul(d) && d.name.length > 2).length >= 5,
  start: (c) => { const q = c.sh(c.pool.filter((d) => hangul(d) && d.name.length > 2)).slice(0, 5).map((d) => d.code); return { q, r: 0, ...spellAsk(c, q[0]) }; },
  view: (s, c) => {
    const w = [...c.dish(s.q[s.r]).name], n = s.used.length;
    return {
      count: `${s.r + 1}/5`, msg: s.m,
      body: [photo(s.q[s.r], { width: "100%", aspectRatio: 16 / 10, borderRadius: 22 }, { label: gt("요리 사진") }), row({ gap: 8, justifyContent: "center" }, ...w.map((x, i) => box({ width: 46, height: 52, borderRadius: 14, backgroundColor: C.warm, alignItems: "center", justifyContent: "center" }, bold(i < n ? x : " ", { fontSize: 20 }))))],
      foot: [row({ gap: 8, flexWrap: "wrap", justifyContent: "center" }, ...s.o.map((i) => { const hint = s.bad && !s.used.includes(i) && w[i] === w[n]; return btn("t", i, { width: 56, height: 56, borderRadius: 14, backgroundColor: C.chip, opacity: s.used.includes(i) ? 0.3 : 1, ...ring(hint) }, [bold(w[i], { fontSize: 20 })], { off: s.used.includes(i), fx: hint ? "wink" : undefined }); }))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "next") { s.r++; Object.assign(s, spellAsk(c, s.q[s.r])); return; }
    const k = s.q[s.r], w = [...c.dish(k).name];
    if (s.used.includes(+i)) return;
    if (w[+i] !== w[s.used.length]) { s.bad = true; c.miss(); s.m = gt("그 글자는 조금 뒤예요"); return; }
    s.used.push(+i); s.bad = false; s.m = gt("좋아요");
    if (s.used.length < w.length) return;
    s.m = gt("{x} 완성!", { x: c.name(k) });
    if (s.r >= 4) c.end({ dish: k, text: gt("이름 다섯 개를 완성했어요!"), share: gt("다섯 개 완성") }, 800); else c.lock(800, "next");
  },
});

// ───────── 숨은 요리 찾기(한국어) ─────────
const FILL = [..."가나다라마바사아자차카타파하고노도로모보소오조"];
/** 채운 글자가 나쁜 말을 만들면 그 판은 버린다 */
const BAD = ["바보", "자지", "보지", "자살", "마약", "도박", "고자", "자위", "시발", "개새", "병신", "지랄", "존나", "느금", "강간", "섹스", "조까", "니미"];
const linesOf = (g: string[]) => [...range(6).map((r) => g.slice(r * 6, r * 6 + 6).join("")), ...range(6).map((x) => range(6).map((r) => g[r * 6 + x]).join(""))].flatMap((l) => [l, [...l].reverse().join("")]);
export interface Hidden { k: string; w: string; at: number[] }
export function hideWords(c: Ctx, names: { k: string; w: string }[]): { g: string[]; p: Hidden[] } {
  for (;;) {
    const g: string[] = Array(36).fill(""), p: Hidden[] = [];
    for (const { k, w } of c.sh(names)) {
      if (p.length > 3) break;
      for (const _ of range(30)) {
        void _;
        const v = c.rnd() < 0.5, r = c.int(v ? 7 - w.length : 6), x = c.int(v ? 6 : 7 - w.length), at = range(w.length).map((i) => (r + (v ? i : 0)) * 6 + x + (v ? 0 : i));
        if (at.every((i, j) => !g[i] || g[i] === w[j])) { at.forEach((i, j) => (g[i] = w[j])); p.push({ k, w, at }); break; }
      }
    }
    if (p.length < 4) continue;
    const full = g.map((x) => x || c.pick(FILL));
    if (!linesOf(full).some((l) => BAD.some((b) => l.includes(b)))) return { g: full, p };
  }
}
const hideable = (d: GameDish) => hangul(d) && d.name.length <= 5;
export const search = game({
  code: "search", group: "QUIZ", art: "대파", title: "숨은 요리 찾기", ko: true,
  desc: "글자판에서 요리 이름의 첫 글자와 끝 글자를 차례로 누르세요. 네 개가 숨어 있습니다.",
  fun: "빽빽한 글자 사이에서 이름이 떠오르는 맛", help: "첫 글자 보기가 무료", link: "숨어 있던 요리",
  need: (p) => p.filter(hideable).length >= 6,
  start: (c) => ({ ...hideWords(c, c.pool.filter(hideable).map((d) => ({ k: d.code, w: d.name }))), d: [] as number[], a: -1, h: -1, m: gt("첫 글자를 누르세요") }),
  view: (s) => {
    const got = s.d.flatMap((i) => s.p[i].at);
    return {
      count: `${s.d.length}/4`, msg: s.m,
      body: [row({ gap: 6, flexWrap: "wrap", justifyContent: "center", backgroundColor: C.card, borderRadius: 18, padding: 8 }, ...s.p.map((p, i) => box({ borderRadius: 14, paddingLeft: 10, paddingRight: 10, paddingTop: 3, paddingBottom: 3, backgroundColor: s.d.includes(i) ? C.sun : undefined }, bold(p.w, { color: s.d.includes(i) ? C.onSun : C.ink, ...(s.d.includes(i) ? { textDecorationLine: "line-through" as const } : {}) })))),
        board(6, s.g.map((x, i) => tileBtn(i, [bold(x, { fontSize: 20 })], { on: i === s.a, fx: i === s.h ? "wink" : undefined }, { ...ring(i === s.a || i === s.h), backgroundColor: got.includes(i) ? C.sun : C.white })), {}, 5)],
      foot: [buttons(plain("hint", gt("첫 글자 보기")))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "hint") { const p = s.p.find((_, j) => !s.d.includes(j)); if (p) { s.h = p.at[0]; s.m = gt("{x}의 첫 글자예요", { x: p.w }); c.help(); } return; }
    const k = +i;
    if (s.a < 0) { s.a = k; s.m = gt("이제 끝 글자를 누르세요"); return; }
    const j = s.p.findIndex((p, n) => { const e = p.at[p.at.length - 1]; return !s.d.includes(n) && ((p.at[0] === s.a && e === k) || (p.at[0] === k && e === s.a)); });
    s.a = -1; s.h = -1;
    if (j < 0) { c.miss(); s.m = gt("그 줄에는 없어요. 첫 글자부터 다시"); return; }
    s.d.push(j); s.m = gt("{x} 찾았어요!", { x: s.p[j].w });
    if (s.d.length === 4) c.end({ dish: s.p[j].k, text: gt("숨은 요리를 다 찾았어요!"), share: gt("네 개 모두 찾음") });
  },
});

// ───────── 솥에 넣어! ─────────
export const putOk = (d: GameDish) => d.ing.length >= 4 && d.not.length >= 4;
const putAsk = (c: Ctx, k: string) => { const d = c.dish(k); return { o: c.sh([...d.ing.slice(0, 4), ...c.sh(d.not).slice(0, 4)]), got: [] as string[], no: [] as string[], m: gt("들어가는 재료 네 개를 골라 주세요") }; };
export const put = game({
  code: "put", group: "QUIZ", art: "고기", title: "솥에 넣어!",
  desc: "이 요리에 들어가는 재료 네 개를 솥에 담으세요. 요리 세 가지를 만듭니다.",
  fun: "솥에 재료가 차곡차곡 모이는 맛", help: "틀린 재료는 돌아올 뿐 점수는 깎이지 않아요", link: "장보기 목록",
  need: (p) => p.filter(putOk).length >= 3,
  // 익숙한 한식 둘과 다른 나라 요리 하나
  start: (c) => {
    const all = c.sh(c.pool.filter(putOk)), want = all.find((d) => d.code === c.env.want), ok = all.filter((d) => d !== want), kr = ok.filter((d) => d.country === "KR"), etc = ok.filter((d) => d.country !== "KR"), q = [...(want ? [want] : []), ...kr.slice(0, want?.country === "KR" ? 1 : 2), ...etc.slice(0, 1), ...kr.slice(2), ...etc.slice(1)].slice(0, 3).map((d) => d.code);
    return { q, r: 0, bad: 0, ...putAsk(c, q[0]) };
  },
  view: (s, c) => {
    const d = c.dish(s.q[s.r]), done = s.got.length === 4;
    return {
      count: `${s.r + 1}/3`, msg: s.m,
      body: [thumb(d.code, gt(d.name)), potBox(row({ gap: 6, flexWrap: "wrap", justifyContent: "center", minHeight: 38 }, ...range(4).map((i) => s.got[i] ? { ...box({ backgroundColor: C.white, borderRadius: 18, paddingLeft: 12, paddingRight: 12, paddingTop: 5, paddingBottom: 5 }, bold(gt(s.got[i]), { fontWeight: "600" })), fx: "pop" as const, k: s.got[i] } : box({ width: 54, height: 36, borderRadius: 18, borderWidth: 2, borderStyle: "dashed", borderColor: "#8B7A72" }))), potArt(230))],
      foot: done ? [main("nx", s.r < 2 ? gt("다음 요리") : gt("결과 보기"))] : [choices(2, s.o.filter((x) => !s.got.includes(x)).map((x) => ({ i: x, label: gt(x), off: s.no.includes(x) }))), s.no.length ? btn("report", s.no[s.no.length - 1], { minHeight: 48, alignSelf: "center", paddingLeft: 16, paddingRight: 16 }, [txt(gt("우리 집은 {x}을(를) 넣어요", { x: gt(s.no[s.no.length - 1]) }), { fontSize: 15, color: C.soft })]) : null],
    };
  },
  act: (s, c, a, i) => {
    const d = c.dish(s.q[s.r]);
    if (a === "report") { s.m = gt("알려 주셔서 고마워요. 검수할 때 볼게요"); return; } // 서버로 보내는 일은 화면이 한다
    if (a === "nx") {
      if (s.r < 2) { s.r++; Object.assign(s, putAsk(c, s.q[s.r])); return; }
      return c.end({ dish: d.code, text: s.bad ? gt("세 가지 요리의 재료를 다 맞혔어요") : gt("한 번도 안 틀렸어요!"), share: gt("요리 세 가지 완성") }, 0);
    }
    if (s.got.includes(i) || s.got.length === 4) return;
    if (d.ing.slice(0, 4).includes(i)) { s.got.push(i); s.m = s.got.length === 4 ? gt("{dish} 재료가 다 모였어요!", { dish: gt(d.name) }) : gt("{x}, 맞아요", { x: gt(i) }); }
    else { s.no.push(i); s.bad++; c.miss(); s.m = gt("이 레시피에는 안 들어가요: {x}", { x: gt(i) }); }
  },
});

// ───────── 뒤죽박죽 조리법 ─────────
export const orderGame = game({
  code: "order", group: "QUIZ", art: "미역", title: "뒤죽박죽 조리법",
  desc: "먼저 할 일부터 차례로 누르세요. 네 단계면 요리 하나가 끝납니다.",
  fun: "순서가 맞아떨어지는 개운함", help: "두 번 틀리면 다음 카드를 알려 줘요", link: "요리 모드",
  need: (p) => p.some((d) => d.order?.length === 4),
  start: (c) => {
    const all = c.pool.filter((d) => d.order?.length === 4), last = c.mem.last, d = all.find((x) => x.code === c.env.want) ?? c.pick(all.length > 1 ? all.filter((x) => x.code !== last) : all);
    let o: number[]; do o = c.sh(range(4)); while (o.every((x, i) => x === i));
    c.mem.last = d.code;
    return { k: d.code, o, n: 0, bad: 0, shake: -1, m: gt("무엇부터 할까요?") };
  },
  view: (s, c) => {
    const d = c.dish(s.k);
    return {
      count: `${s.n}/4`, msg: s.m,
      body: [thumb(s.k, gt(d.name), minutesText(d.minutes)), box({ gap: 10 }, ...s.o.map((i) => { const done = i < s.n, hint = s.bad > 1 && i === s.n; return btn("t", i, { width: "100%", flexDirection: "row", justifyContent: "flex-start", gap: 12, minHeight: 72, borderRadius: 18, paddingLeft: 14, paddingRight: 14, paddingTop: 10, paddingBottom: 10, backgroundColor: C.card, borderWidth: 3, borderColor: hint ? C.sun : "transparent" }, [
        box({ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: done ? 0 : 2, borderStyle: "dashed", borderColor: C.dash, backgroundColor: done ? C.sun : undefined }, done ? bold(i + 1, { fontSize: 18, color: C.onSun }) : null),
        box({ flex: 1, minWidth: 0 }, txt(gt(d.order![i]), { fontSize: 17, fontWeight: "600" }))], { off: done, fx: s.shake === i ? "shake" : hint ? "wink" : undefined, label: done ? `${i + 1}. ${gt(d.order![i])}` : gt(d.order![i]) }); }))],
    };
  },
  act: (s, c, _a, i) => {
    s.shake = -1;
    if (+i < s.n) return;
    if (+i !== s.n) { s.bad++; s.shake = +i; c.miss(); s.m = s.bad > 1 ? gt("노란 테두리 카드를 눌러 보세요") : gt("조금 뒤에 할 일이에요"); return; }
    s.n++; s.bad = 0; s.m = gt("맞아요. 다음은요?");
    if (s.n < 4) return;
    const name = c.name(s.k);
    s.m = gt("순서를 다 맞혔어요!");
    c.end({ dish: s.k, text: gt("{dish}, 이제 만들 수 있어요", { dish: name }), share: gt("순서를 다 맞혔어요!"), line: gt("줄여 쓴 순서예요. 만들 때는 전체 조리법을 보세요.") }, 900);
  },
});
