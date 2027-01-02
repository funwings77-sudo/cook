import { C, art, board, bold, box, btn, buttons, choices, game, grid, main, photo, plain, range, ring, row, secs, tileBtn, type Ctx, type Kid } from "./core";
import { gt } from "./words";

// ───────── 다른 하나 찾기 ─────────
/** [한 줄 칸 수, 기울기] — 색이 아니라 기울기로 찾는다 */
const TILT: [number, number][] = [[2, 90], [2, 70], [3, 90], [3, 60], [3, 45], [4, 60], [4, 45], [4, 35], [5, 45], [5, 32]], LEAN = ["당근", "고추", "애호박", "대파", "표고버섯"];
export const odd = game({
  code: "odd", group: "EYES", art: "애호박", title: "다른 하나 찾기",
  desc: "혼자 기울어진 재료를 찾아 누르세요. 열 번 찾으면 끝납니다.",
  fun: "눈에 확 들어오는 순간", help: "6초가 지나면 살짝 흔들려요", link: "된장찌개", record: { unit: "{v}초", low: true },
  start: (c) => { c.after(6000, "nudge"); return { r: 0, at: c.int(4), hint: false, m: gt("혼자 다른 하나는?") }; },
  view: (s) => {
    const [n, d] = TILT[s.r], k = LEAN[s.r % 5];
    return {
      count: `${s.r + 1}/10`, msg: s.m,
      body: [grid(n, range(n * n).map((i) => btn("t", i, { width: "100%", aspectRatio: 1, borderRadius: 16, backgroundColor: C.card, ...ring(s.hint && i === s.at) }, [box({ width: "84%", transform: `rotate(${i === s.at ? d : 0}deg)` }, art(k, { width: "100%", aspectRatio: 1 }))], { fx: s.hint && i === s.at ? "shake" : undefined, label: `${gt("{x} {n}번", { x: gt(k), n: i + 1 })}${i === s.at ? `, ${gt("기울어짐")}` : ""}` })), n > 4 ? 4 : 8)],
    };
  },
  act: (s, c, a, i) => {
    if (a === "nudge") { s.hint = true; s.m = gt("흔들리는 쪽을 보세요"); return; }
    if (+i !== s.at) { c.miss(); s.m = gt("그건 똑같아요"); return; }
    if (s.r >= 9) { const v = secs(c.ms); return c.end({ dish: "doenjang", text: gt("눈썰미가 대단해요!"), share: gt("열 번 모두 찾았어요"), score: v }, 200); }
    s.r++; s.at = c.int(TILT[s.r][0] ** 2); s.hint = false; s.m = gt("혼자 다른 하나는?");
    c.cancel(); c.after(6000, "nudge");
  },
});

// ───────── 다른 곳 찾기 ─────────
const FR = ["두부", "당근", "달걀", "대파", "양파", "표고버섯", "고추", "애호박"];
export const spot = game({
  code: "spot", group: "EYES", art: "양파", title: "다른 곳 찾기",
  desc: "두 냉장고에서 서로 다른 칸 세 곳을 찾아 아래쪽에서 누르세요.",
  fun: "비교하다가 딱 걸리는 순간", help: "힌트를 누르면 한 곳이 반짝여요", link: "된장찌개",
  start: (c) => { const a = range(12).map(() => c.pick(FR)), b = [...a], d = c.sh(range(12)).slice(0, 3); d.forEach((i) => (b[i] = c.pick(FR.filter((k) => k !== a[i])))); return { a, b, d, f: [] as number[], h: -1, m: gt("아래 냉장고에서 다른 칸을 누르세요") }; },
  view: (s) => {
    const cell = { width: "100%" as const, aspectRatio: 1.35, borderRadius: 12, backgroundColor: C.white, alignItems: "center" as const, justifyContent: "center" as const }, pic = (k: string): Kid => art(k, { height: "84%", aspectRatio: 1 });
    return {
      count: `${s.f.length}/3`, msg: s.m,
      body: [board(4, s.a.map((k, i) => ({ ...box({ ...cell, ...ring(false) }, pic(k)), label: `${gt("위")} ${i + 1}: ${gt(k)}` })), { backgroundColor: "#B9C9C8" }, 5),
        board(4, s.b.map((k, i) => btn("t", i, { ...cell, ...ring(s.f.includes(i) || i === s.h) }, [pic(k)], { on: s.f.includes(i), fx: i === s.h ? "wink" : undefined, label: gt("{x} {n}번 칸", { x: gt(k), n: i + 1 }) })), { backgroundColor: "#B9C9C8" }, 5)],
      foot: [buttons(plain("hint", gt("힌트")))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "hint") { s.h = s.d.find((x) => !s.f.includes(x)) ?? -1; c.help(); s.m = gt("반짝이는 칸을 보세요"); return; }
    if (s.f.includes(+i)) return;
    if (s.d.includes(+i)) { s.f.push(+i); s.h = -1; s.m = gt("찾았어요!"); } else { c.miss(); s.m = gt("거기는 똑같아요"); }
    if (s.f.length === 3) c.end({ dish: "doenjang", text: gt("다른 곳을 모두 찾았어요!"), share: gt("세 곳 모두 찾음") });
  },
});

// ───────── 몇 개였을까? ─────────
const showMs = (c: Ctx) => (c.slow ? 3200 : 2000);
const plate = (c: Ctx, r: number) => {
  const [k, other] = c.sh(["달걀", "당근", "두부", "양파", "표고버섯"]), n = 3 + r + c.int(2);
  c.after(showMs(c), "hide");
  return { k, n, all: c.sh([...Array(n).fill(k), ...Array(2 + r).fill(other)]) as string[], o: [n - 1, n, n + 1, n + 2], no: [] as number[], up: true, m: gt("{x}만 세어 보세요", { x: gt(k) }) };
};
export const count = game({
  code: "count", group: "EYES", art: "달걀", title: "몇 개였을까?",
  desc: "잠깐 보이는 재료 수를 세어 맞혀 보세요. 다섯 번입니다.",
  fun: "눈 깜짝할 사이에 세는 도전", help: "다시 보기가 무료", link: "계란찜", record: { unit: "{v}번 한 번에" }, timing: true,
  start: (c) => ({ r: 0, ok: 0, ...plate(c, 0) }),
  view: (s) => ({
    count: `${s.r + 1}/5`, msg: s.m,
    body: [row({ minHeight: 230, borderRadius: 22, padding: 14, gap: 8, backgroundColor: C.warm, flexWrap: "wrap", alignItems: "center", justifyContent: "center" }, ...(s.up ? s.all.map((k) => art(k, 52)) : [bold("?", { fontSize: 70, lineHeight: 90, color: "#B89A62" })]))],
    foot: [choices(4, s.o.map((n) => ({ i: n, label: String(n), off: s.up || s.no.includes(n) }))), buttons(plain("again", gt("다시 보기"), s.up))],
  }),
  act: (s, c, a, i) => {
    if (a === "hide") { s.up = false; s.m = gt("{x}은(는) 몇 개였나요?", { x: gt(s.k) }); return; }
    if (a === "again") { s.up = true; s.m = gt("{x}만 세어 보세요", { x: gt(s.k) }); c.help(); c.cancel(); c.after(showMs(c), "hide"); return; }
    if (s.up) return;
    if (+i !== s.n) { s.no.push(+i); c.miss(); s.m = +i < s.n ? gt("더 많았어요") : gt("더 적었어요"); return; }
    if (!s.no.length) s.ok++;
    if (s.r >= 4) return c.end({ dish: "egg", text: gt("다섯 번 중 {n}번을 한 번에!", { n: s.ok }), share: gt("{n}번을 한 번에 맞힘", { n: s.ok }), score: s.ok }, 300);
    s.r++; Object.assign(s, plate(c, s.r));
  },
});

// ───────── 어느 그릇에 있을까? ─────────
const moveMs = (c: Ctx, r: number) => (c.slow ? 700 : 430) - r * 25;
export const cups = game({
  code: "cups", group: "EYES", art: "만두", title: "어느 그릇에 있을까?",
  desc: "만두가 든 그릇을 눈으로 따라가세요. 네 번 섞습니다.",
  fun: "눈을 뗄 수 없는 짧은 집중", help: "틀리면 어디 있었는지 보여 줘요", link: "만둣국", record: { unit: "{v}번 찾음" }, timing: true,
  start: (c) => { c.after(1100, "cover"); return { r: 0, ok: 0, p: [0, 1, 2], b: c.int(3), up: true, wait: true, left: 3, m: gt("만두 위치를 기억하세요") }; },
  view: (s) => ({
    count: `${s.r + 1}/4`, msg: s.m,
    body: [box({ height: 230, borderRadius: 22, overflow: "hidden", backgroundColor: "#A8703A" }, ...range(3).map((i) => btn("t", i, { position: "absolute", bottom: 24, height: 180, width: "33.33%", left: `${s.p[i] * 33.33}%` }, [
      s.up && i === s.b ? box({ position: "absolute", left: "24%", right: "24%", bottom: 0 }, art("만두", { width: "100%", aspectRatio: 1 })) : null,
      { ...box({ position: "absolute", left: "14%", right: "14%", bottom: 0, height: 78, borderTopLeftRadius: 40, borderTopRightRadius: 40, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: C.white, overflow: "hidden", transform: s.up && i === s.b ? "translateY(-84px)" : "translateY(0px)" }, box({ position: "absolute", left: 0, right: 0, bottom: 0, height: 14, backgroundColor: "#DBE8F2" })), tr: 250 },
    ], { off: s.wait, tr: 300, label: s.wait ? gt("그릇") : gt("{n}번째 그릇", { n: s.p[i] + 1 }) })))],
  }),
  act: (s, c, a, i) => {
    if (a === "cover") { s.up = false; s.left = 3 + s.r * 2; c.after(400, "mix"); return; }
    if (a === "mix") {
      if (!s.left--) { s.wait = false; s.m = gt("어느 그릇일까요?"); return; }
      const [x, y] = c.sh(range(3)); [s.p[x], s.p[y]] = [s.p[y], s.p[x]];
      c.after(moveMs(c, s.r), "mix");
      return;
    }
    if (a === "next") {
      if (s.r >= 3) return c.end({ dish: "mandu", text: gt("네 번 중 {n}번 찾았어요!", { n: s.ok }), share: gt("네 번 중 {n}번 찾았어요!", { n: s.ok }), score: s.ok }, 0);
      s.r++; s.p = [0, 1, 2]; s.b = c.int(3); s.m = gt("만두 위치를 기억하세요"); c.after(1100, "cover");
      return;
    }
    if (s.wait) return;
    const yes = +i === s.b;
    if (yes) s.ok++; else c.miss();
    s.up = true; s.wait = true; s.m = yes ? gt("맞아요, 여기 있었어요!") : gt("아쉬워요, 저기 있었네요");
    c.lock(1200, "next");
  },
});

// ───────── 번호표 부르기 ─────────
export const numbers = game({
  code: "numbers", group: "EYES", art: "가래떡", title: "번호표 부르기",
  desc: "1번부터 16번까지 차례로 누르세요.",
  fun: "점점 빨라지는 손과 눈", help: "다음 번호를 늘 위에 보여 줘요", link: "줄 서서 먹는 요리", record: { unit: "{v}초", low: true },
  start: (c) => ({ o: c.sh(range(16)), n: 0, m: gt("{n}번 손님!", { n: 1 }) }),
  view: (s) => ({ count: s.n < 16 ? gt("다음 {n}", { n: s.n + 1 }) : gt("끝"), msg: s.m, body: [board(4, s.o.map((x) => tileBtn(x, [bold(x + 1, { fontSize: 24, color: x < s.n ? C.onSun : C.ink })], { off: x < s.n, label: `${x + 1}` }, { backgroundColor: x < s.n ? C.sun : C.white, borderWidth: 0 })), {}, 8)] }),
  act: (s, c, _a, i) => {
    if (+i !== s.n) { c.miss(); s.m = gt("{n}번을 찾아요", { n: s.n + 1 }); return; }
    s.n++; s.m = s.n < 16 ? gt("{n}번 손님!", { n: s.n + 1 }) : gt("모두 입장!");
    if (s.n === 16) { const v = secs(c.ms); c.end({ dish: "tteokbokki", text: gt("열여섯 손님을 모두 모셨어요!"), share: gt("{n}초", { n: v }), score: v }, 400); }
  },
});

// ───────── 주문이요! ─────────
const MENU = ["밥", "김치", "고기", "당근", "양파", "달걀"];
const ticket = (c: Ctx, n: number) => { const q: number[] = []; while (q.length < n) { const x = c.int(6); if (x !== q[q.length - 1]) q.push(x); } return q; }; // 같은 재료가 연달아 나오지 않는다
export const serve = game({
  code: "serve", group: "EYES", art: "김치", title: "주문이요!",
  desc: "반짝이는 재료 순서를 기억했다가 그대로 누르세요. 다섯 가지까지 늘어납니다.",
  fun: "조금씩 길어지는 순서에 도전", help: "같은 주문을 다시 보여 줘요", link: "김치볶음밥", timing: true,
  start: (c) => { c.after(500, "on", 0); return { n: 2, q: ticket(c, 2), i: 0, on: -1, show: true, m: gt("잘 보세요") }; },
  view: (s) => ({
    count: gt("재료 {n}가지", { n: s.n }), msg: s.on >= 0 ? gt(MENU[s.on]) : s.m,
    body: [row({ gap: 8, justifyContent: "center" }, ...s.q.map((k, i) => box({ width: 52, height: 52, borderRadius: 14, backgroundColor: C.warm, alignItems: "center", justifyContent: "center" }, !s.show && i < s.i ? art(MENU[k], 40) : bold("?", { color: "#7A5A10" })))),
      grid(3, MENU.map((k, i) => btn("t", i, { width: "100%", minHeight: 108, borderRadius: 18, padding: 10, gap: 4, backgroundColor: s.on === i ? C.sun : C.card, transform: s.on === i ? "scale(1.05)" : "scale(1)" }, [art(k, 58), bold(gt(k), { color: s.on === i ? C.onSun : C.ink })], { label: gt(k) })), 10)],
    foot: [buttons(plain("again", gt("다시 보기"), s.show))],
  }),
  act: (s, c, a, i) => {
    const replay = (wait: number) => { s.i = 0; s.show = true; s.on = -1; s.m = gt("잘 보세요"); c.cancel(); c.after(wait, "on", 0); };
    if (a === "on") { s.on = s.q[+i]; s.m = gt("잘 보세요"); c.after(c.slow ? 1100 : 700, "off", i); return; }
    if (a === "off") { s.on = -1; if (+i + 1 < s.q.length) c.after(250, "on", +i + 1); else { s.show = false; s.m = gt("이제 차례대로 누르세요"); } return; }
    if (a === "next") { s.n++; s.q = ticket(c, s.n); return replay(500); }
    if (a === "again") { c.help(); return replay(500); }
    if (s.show) return; // 보여 주는 동안 누른 것은 모두 무시
    if (+i !== s.q[s.i]) { c.miss(); replay(1000); s.m = gt("순서가 달라요. 다시 보여 줄게요"); return; }
    s.i++; s.m = gt("맞아요");
    if (s.i < s.q.length) return;
    s.m = gt("주문 완료!");
    if (s.n >= 5) c.end({ dish: "bokkeum", text: gt("다섯 가지 주문을 다 외웠어요!"), share: gt("재료 다섯 가지 순서를 기억했어요") }, 800); else c.lock(800, "next");
  },
});

// ───────── 한 그릇 짝꿍 ─────────
/** 주인공 재료가 겹치지 않는 네 쌍(아는 요리 셋 + 낯선 요리 하나) */
export function pairDishes(c: Ctx): string[] {
  const out: { code: string; hero?: string | null; country: string }[] = [], list = c.sh(c.pool.filter((d) => d.hero));
  const add = (ok: (d: (typeof list)[number]) => boolean, max: number) => { for (const d of list) if (out.length < max && ok(d) && !out.some((x) => x.code === d.code || x.hero === d.hero || d.ing.includes(x.hero!) || c.dish(x.code).ing.includes(d.hero!))) out.push(d); };
  add((d) => d.country !== "KR", 1); add((d) => d.country === "KR", 4); add(() => true, 4);
  return out.map((d) => d.code);
}
export const pair = game({
  code: "pair", group: "EYES", art: "가래떡", title: "한 그릇 짝꿍",
  desc: "요리와 그 요리의 주인공 재료를 짝지으세요. 처음 3초 동안 모두 보여 줍니다.",
  fun: "어디 있었는지 떠오르는 순간", help: "다시 보기 버튼이 늘 무료", link: "마음에 든 요리 저장",
  need: (p) => p.filter((d) => d.hero).length >= 4,
  start: (c) => {
    const k = pairDishes(c);
    if (!c.calm) c.after(3000, "hide");
    return { cards: c.sh(k.flatMap((x) => [{ k: x, ing: false }, { k: x, ing: true }])), up: [] as number[], done: [] as string[], all: true, hold: c.calm, pairs: k.length, m: gt("위치를 기억해 두세요") };
  },
  view: (s, c) => ({
    count: gt("{a}/{b}쌍", { a: s.done.length, b: s.pairs }), msg: s.m,
    body: [grid(2, s.cards.map((x, i) => {
      const d = c.dish(x.k), done = s.done.includes(x.k), up = s.all || done || s.up.includes(i), name = gt(x.ing ? d.hero! : d.name);
      return btn("t", i, { width: "100%", aspectRatio: 4 / 3, borderRadius: 18, overflow: "hidden", backgroundColor: up ? C.card : C.sun, borderWidth: 4, borderColor: done ? C.sun : "transparent" }, up
        ? [x.ing ? box({ width: "56%", marginBottom: 20 }, art(d.hero!, { width: "100%", aspectRatio: 1.3 })) : photo(x.k, { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }), box({ position: "absolute", left: 0, right: 0, bottom: 0, padding: 2, backgroundColor: C.white }, bold(name, { fontSize: 15 })), done ? box({ position: "absolute", top: 6, right: 6, borderRadius: 14, paddingLeft: 9, paddingRight: 9, backgroundColor: C.sun }, bold(gt("짝!"), { fontSize: 15, color: C.onSun })) : null]
        : [art("그릇", 64)], { off: done, fx: up && !s.all && !done ? "pop" : undefined, label: up ? name : gt("뒤집힌 카드 {n}", { n: i + 1 }) });
    }), 10)],
    foot: [s.hold ? main("hide", gt("시작")) : buttons(plain("peek", gt("다시 보기"), s.all))],
  }),
  act: (s, c, a, i) => {
    if (a === "hide") { s.all = false; s.hold = false; s.m = gt("짝을 찾아보세요"); return; }
    if (a === "back") { s.up = []; s.m = gt("짝을 찾아보세요"); return; }
    if (a === "peek") { s.up = []; s.all = true; c.help(); c.cancel(); if (c.calm) s.hold = true; else c.after(3000, "hide"); s.m = gt("위치를 기억해 두세요"); return; }
    const k = +i;
    if (s.all || s.up.length > 1 || s.up.includes(k) || s.done.includes(s.cards[k].k)) return;
    s.up.push(k);
    if (s.up.length < 2) return;
    const [x, y] = s.up.map((n) => s.cards[n]);
    if (x.k !== y.k) { c.miss(); s.m = gt("다른 짝이에요. 다시 뒤집을게요"); c.after(1000, "back"); return; }
    const d = c.dish(x.k);
    s.done.push(x.k); s.up = []; s.m = gt("{dish}의 주인공은 {x}!", { dish: gt(d.name), x: gt(d.hero!) });
    if (s.done.length >= s.pairs) c.end({ dish: x.k, text: gt("모든 짝을 찾았어요"), share: gt("모든 짝 찾기 성공") }, 1000);
  },
});
