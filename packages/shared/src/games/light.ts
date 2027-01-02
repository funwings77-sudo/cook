import { C, art, bold, box, btn, choices, game, main, photo, potArt, potBox, range, row, txt, type Kid } from "./core";
import { bracket, pickMenu } from "./menu";
import { gt } from "./words";

export const minutesText = (m: number) => gt("{n}분", { n: m });
const bigPick = (i: number, k: string, name: string, sub: string, off = false, win = false) =>
  btn("t", i, { width: "100%", alignItems: "stretch", justifyContent: "flex-start", borderRadius: 22, overflow: "hidden", backgroundColor: C.card, borderWidth: 4, borderColor: win ? C.sun : "transparent" },
    [photo(k, { width: "100%", aspectRatio: 16 / 9 }), row({ justifyContent: "space-between", alignItems: "center", gap: 8, padding: 10 }, txt(name, { fontWeight: "700", fontSize: 19 }), txt(sub, { fontSize: 15 }))], { off, label: `${name}, ${sub}` });

// ───────── 오늘 뭐 먹지? ─────────
export const cup = game({
  code: "cup", group: "LIGHT", art: "밥", title: "오늘 뭐 먹지?",
  desc: "둘 중 더 먹고 싶은 쪽을 누르세요. 일곱 번 고르면 오늘 메뉴가 정해집니다.",
  fun: "내 마음도 몰랐던 결승의 결과", help: "‘둘 다 별로예요’로 한 번 바꿀 수 있어요", link: "요리 시작, 장보기",
  need: (p) => p.length >= 8,
  start: (c) => { const a = pickMenu(c, 10).map((d) => d.code), spare = a.slice(8); return { q: bracket(a.slice(0, 8).map((k) => c.dish(k))).map((d) => d.code), n: [] as string[], spare, swapped: false }; },
  view: (s, c) => {
    const left = s.q.length + s.n.length * 2, d = (k: string) => c.dish(k);
    const sub = (k: string) => minutesText(d(k).minutes) + (d(k).minutes >= 240 ? ` · ${gt("반나절 이상")}` : "");
    return {
      count: left > 4 ? gt("8강 {n}/4", { n: s.n.length + 1 }) : left > 2 ? gt("4강 {n}/2", { n: s.n.length + 1 }) : gt("결승"), msg: gt("더 먹고 싶은 쪽을 누르세요"),
      body: s.q.slice(0, 2).map((k, i) => bigPick(i, k, c.name(k), sub(k))),
      foot: left > 4 && !s.swapped && s.spare.length > 1 ? [btn("swap", "", { width: "100%", minHeight: 52, borderRadius: 26, backgroundColor: C.chip }, [bold(gt("둘 다 별로예요"), { fontWeight: "600" })])] : [],
    };
  },
  act: (s, c, a, i) => {
    if (a === "swap") { if (!s.swapped && s.spare.length > 1) { s.q.splice(0, 2, ...s.spare); s.swapped = true; c.help(); } return; }
    s.n.push(s.q[+i]); s.q.splice(0, 2);
    if (s.q.length) return;
    if (s.n.length === 1) { const d = c.dish(s.n[0]); s.q = [s.n[0], s.n[0]]; return c.end({ dish: d.code, text: gt("오늘 메뉴는 {dish}!", { dish: gt(d.name) }), share: gt("결승 승자는 {dish}", { dish: gt(d.name) }) }, 0); }
    s.q = s.n; s.n = [];
  },
});

// ───────── 나는 어떤 솥? ─────────
const TOOL: Record<string, [string, string, string]> = {
  국물: ["miyeok", "포근한 뚝배기", "천천히 끓이고 오래 나누는 사람"], 불맛: ["bulgogi", "화끈한 무쇠 팬", "마음먹으면 바로 해내는 사람"],
  한판: ["gimbap", "알록달록 나무 도마", "여럿이 모이면 더 신나는 사람"], 여행: ["padthai", "호기심 많은 웍", "새로운 맛을 먼저 찾아 나서는 사람"],
};
const TYPES = ["국물", "불맛", "한판", "여행"];
/** 답 네 개의 차례 = TYPES 의 차례 */
const ASK: [string, string[]][] = [
  ["쉬는 날 아침, 나는?", ["느긋하게 국을 데운다", "달군 팬에 달걀을 깬다", "냉장고 재료를 다 꺼낸다", "못 가 본 동네 식당을 찾는다"]],
  ["친구가 갑자기 온대요.", ["찌개를 넉넉히 끓인다", "고기부터 굽는다", "같이 말아 먹을 것을 준비한다", "새로 산 향신료를 꺼낸다"]],
  ["요리할 때 가장 좋은 소리는?", ["보글보글", "치이익", "톡톡톡 썰기", "처음 듣는 소리"]],
  ["장바구니에 하나만 더 담는다면?", ["두부", "좋은 고기", "색색의 채소", "처음 보는 소스"]],
  ["요리가 조금 망했어요.", ["물을 더 붓고 다시 끓인다", "센 불에 볶아 살린다", "밥에 비벼 모두 나눈다", "새 요리라고 우긴다"]],
];
export const type = game({
  code: "type", group: "LIGHT", art: "반죽", title: "나는 어떤 솥?",
  desc: "다섯 가지 질문에 답하면 나와 닮은 조리 도구를 알려 드립니다. 재미로 보는 테스트이고 답은 저장하지 않아요.",
  fun: "결과를 친구와 견주어 보는 재미", help: "정답이 없어요", link: "나와 어울리는 요리",
  start: () => ({ i: 0, n: [0, 0, 0, 0], last: 0 }),
  view: (s) => ({
    count: `${s.i + 1}/5`, msg: gt(ASK[s.i][0]), body: [potBox(potArt(230))],
    foot: ASK[s.i][1].map((x, i) => btn("t", i, { width: "100%", minHeight: 52, borderRadius: 26, padding: 8, backgroundColor: C.chip }, [bold(gt(x), { fontWeight: "600" })])),
  }),
  act: (s, c, _a, i) => {
    s.n[+i]++; s.last = +i;
    if (s.i < 4) { s.i++; return; }
    const top = Math.max(...s.n), w = s.n[s.last] === top ? s.last : s.n.indexOf(top), [k, name, about] = TOOL[TYPES[w]];
    c.end({ dish: k, text: gt("나는 {x}", { x: gt(name) }), share: `${gt(name)}. ${gt(about)}`, line: gt(about) }, 0);
  },
});

// ───────── 오늘의 한 숟갈: 최근 7일에 본 한마디는 다시 나오지 않는다 ─────────
export const SAYINGS: [string, string][] = [
  ["서두르지 않아도 맛이 드는 날", "galbi"], ["작은 재료 하나가 큰 차이를 만드는 날", "egg"], ["함께 먹을 사람이 떠오르는 날", "sundubu"], ["늘 하던 것 말고 새로운 맛을 볼 날", "padthai"], ["냉장고 속에 답이 있는 날", "bokkeum"],
  ["따뜻한 국물이 하루를 풀어 주는 날", "miyeok"], ["색색으로 골고루 담고 싶은 날", "bibimbap"], ["한 겹 한 겹 쌓아 가는 날", "pancake"], ["돌돌 말아 나누기 좋은 날", "gimbap"], ["바삭한 소리가 반가운 날", "bindae"],
  ["익숙한 냄새가 마음을 놓아 주는 날", "doenjang"], ["매콤한 한입이 생각나는 날", "tteokbokki"], ["맑게 시작하고 싶은 날", "tteokguk"], ["푹 고아 낸 시간이 고마운 날", "samgye"], ["손으로 빚는 재미가 있는 날", "mandu"],
  ["간단해서 더 맛있는 날", "carbonara"], ["불 앞이 즐거운 날", "bulgogi"], ["도톰하게 부쳐 나눠 먹는 날", "okonomi"], ["둥글게 둘러앉기 좋은 날", "ratatouille"], ["붉은 국물이 어울리는 날", "goulash"],
  ["향이 먼저 반기는 날", "samosa"], ["바닷바람이 떠오르는 날", "fish"], ["느긋한 아침이 어울리는 날", "waffle"], ["남은 밥이 근사해지는 날", "bokkeum"], ["한 숟갈 더 뜨고 싶은 날", "sundubu"],
  ["천천히 저을수록 좋은 날", "goulash"], ["접시를 비우는 기쁨이 있는 날", "okonomi"], ["나눠 먹으면 더 커지는 날", "gimbap"], ["뚜껑을 여는 순간이 기다려지는 날", "egg"], ["오늘의 나에게 한 그릇 대접하는 날", "bibimbap"],
];
const dayNo = (d?: string) => Math.floor(Date.parse(`${d ?? "2027-01-01"}T00:00:00Z`) / 86_400_000);
export const fortune = game({
  code: "fortune", group: "LIGHT", art: "만두", title: "오늘의 한 숟갈",
  desc: "뚜껑 셋 중 하나를 열면 오늘의 한마디와 요리가 나옵니다.",
  fun: "뚜껑을 여는 짧은 설렘", help: "재미로 보는 한마디예요", link: "한마디에 어울리는 요리",
  start: (c) => {
    const seen = (c.mem.seen ?? {}) as Record<string, number>, now = dayNo(c.env.today), all = c.sh(range(SAYINGS.length));
    const fresh = all.filter((i) => seen[i] === undefined || now - seen[i] >= 7);
    return { pick: [...fresh, ...all.filter((i) => !fresh.includes(i)).sort((a, b) => seen[a] - seen[b])].slice(0, 3), open: -1 };
  },
  view: (s) => ({
    msg: s.open < 0 ? gt("마음이 가는 뚜껑을 여세요") : gt(SAYINGS[s.pick[s.open]][0]),
    body: [row({ gap: 10, backgroundColor: "#A8703A", borderRadius: 22, paddingTop: 70, paddingBottom: 44, paddingLeft: 12, paddingRight: 12 }, ...range(3).map((i) => btn("t", i, { flex: 1, minWidth: 0, minHeight: 96 }, [
      art("냄비", { width: "100%", aspectRatio: 120 / 90 }),
      { ...box({ position: "absolute", left: 0, right: 0, top: 12, transform: s.open === i ? "translateY(-46px) rotate(14deg)" : "translateY(0px) rotate(0deg)" }, art("냄비뚜껑", { width: "100%", aspectRatio: 120 / 90 })), tr: 500 },
    ], { label: gt("{n}번 뚜껑", { n: i + 1 }), off: s.open >= 0 })))],
  }),
  act: (s, c, _a, i) => {
    s.open = +i;
    const n = s.pick[s.open], [line, k] = SAYINGS[n];
    c.mem.seen = { ...(c.mem.seen as object), [n]: dayNo(c.env.today) };
    c.end({ dish: k, text: gt(line), share: gt(line) }, 1300);
  },
});

// ───────── 사다리 타기 ─────────
/** rungs[i] = i번째 높이의 가로줄이 잇는 왼쪽 세로줄. 지나는 점들과 도착지 */
export function ladderWay(rungs: number[], from: number): { path: [number, number][]; to: number } {
  let c = from;
  const path: [number, number][] = [[c, 0]];
  rungs.forEach((x, i) => { if (x === c || x === c - 1) { path.push([c, i + 1]); c = x === c ? c + 1 : c - 1; path.push([c, i + 1]); } });
  path.push([c, rungs.length + 1]);
  return { path, to: c };
}
const LAD_MS = 1700, lx = (c: number) => 12.5 + c * 25, ly = (i: number) => i * 10;
export const ladder = game({
  code: "ladder", group: "LIGHT", art: "대파", title: "사다리 타기",
  desc: "마음에 드는 번호를 고르면 사다리가 오늘 메뉴를 정해 줍니다.",
  fun: "어디로 갈지 따라가는 두근거림", help: "마음에 안 들면 한 판 더", link: "사다리가 고른 요리",
  need: (p) => p.length >= 4,
  start: (c) => {
    const r: number[] = [];
    while (r.length < 9) { const x = c.int(3); if (x !== r[r.length - 1]) r.push(x); }
    return { r, k: pickMenu(c, 4).map((d) => d.code), c: -1, t: 0, shown: false, m: gt("번호를 하나 고르세요") };
  },
  view: (s, c) => {
    const way = s.c >= 0 ? ladderWay(s.r, s.c) : null, bar = (x: number, y: number, w: number, h: number, color: string, z = 0): Kid => box({ position: "absolute", left: `${x}%`, top: `${y}%`, width: w ? `${w}%` : 8, height: h ? `${h}%` : 8, backgroundColor: color, borderRadius: 4, zIndex: z, transform: w ? "translateY(-4px)" : "translateX(-4px)" });
    return {
      msg: s.m,
      body: [
        row({ gap: 8 }, ...range(4).map((i) => btn("t", i, { flex: 1, minHeight: 56, borderRadius: 16, backgroundColor: i === s.c ? C.sun : C.chip, opacity: s.c >= 0 && i !== s.c ? 0.5 : 1 }, [bold(i + 1, { fontSize: 19 })], { off: s.c >= 0, label: gt("{n}번", { n: i + 1 }) }))),
        box({ height: 250 }, ...range(4).map((i) => bar(lx(i), 0, 0, 100, C.wood)), ...s.r.map((x, i) => bar(lx(x), ly(i + 1), 25, 0, C.wood)),
          ...(s.shown && way ? way.path.slice(1).map(([x, y], i) => { const [u, v] = way.path[i]; return x === u ? bar(lx(x), ly(v), 0, ly(y - v), C.sun, 1) : bar(lx(Math.min(x, u)), ly(y), 25, 0, C.sun, 1); }) : []),
          s.c >= 0 ? { ...box({ position: "absolute", width: 26, height: 26, borderRadius: 13, backgroundColor: C.sun, borderWidth: 4, borderColor: C.onSun, zIndex: 2, transform: "translate(-13px,-13px)" }), live: "ball" } : null),
        row({ gap: 8 }, ...s.k.map((k) => box({ flex: 1, minWidth: 0, minHeight: 84, borderRadius: 12, overflow: "hidden", backgroundColor: C.chip, alignItems: "center", justifyContent: "center" },
          s.shown ? photo(k, { width: "100%", aspectRatio: 4 / 3 }) : bold("?", { fontSize: 22 }), s.shown ? bold(c.name(k), { fontSize: 14 }) : null))),
      ],
    };
  },
  act: (s, c, a, i) => {
    if (a === "land") {
      const k = s.k[ladderWay(s.r, s.c).to], name = c.name(k);
      s.shown = true; s.m = gt("{dish}에 도착!", { dish: name });
      return c.end({ dish: k, text: gt("사다리의 선택은 {dish}!", { dish: name }), share: gt("오늘은 {dish}", { dish: name }) }, 1100);
    }
    s.c = +i; s.t = 0; s.m = gt("내려가는 중"); c.lock(LAD_MS + 100, "land");
  },
  tick: (s, c, dt) => { if (s.c >= 0 && s.t < LAD_MS) s.t = Math.min(LAD_MS, s.t + (c.slow ? dt / 0.6 : dt)); return false; },
  live: (s) => {
    if (s.c < 0) return {};
    const { path } = ladderWay(s.r, s.c), len = path.slice(1).map(([x, y], i) => Math.abs(x - path[i][0]) * 2.4 + Math.abs(y - path[i][1]));
    let left = len.reduce((a, b) => a + b, 0) * s.t / LAD_MS, i = 0;
    while (i < len.length - 1 && left > len[i]) left -= len[i++];
    const f = Math.min(1, left / len[i]), [a, b] = path[i], [x, y] = path[i + 1];
    return { left: `${lx(a + (x - a) * f)}%`, top: `${ly(b + (y - b) * f)}%` };
  },
});

// ───────── 위? 아래? ─────────
export const updown = game({
  code: "updown", group: "LIGHT", art: "당근", title: "위? 아래?",
  desc: "다음 번호표가 지금보다 클지 작을지 고르세요. 여덟 번입니다.",
  fun: "연속으로 맞힐 때의 기세", help: "틀려도 이어 가요", link: "번호표로 기다린 요리", record: { unit: "{v}번 연속" },
  start: (c) => ({ d: c.sh(range(20).map((i) => i + 1)).slice(0, 9), i: 0, ok: 0, run: 0, best: 0, m: gt("다음 번호는?") }),
  view: (s) => ({
    count: `${s.i}/8`, msg: s.m,
    body: [box({ backgroundColor: C.sun, borderRadius: 22, padding: 26, alignItems: "center" }, txt(gt("지금 번호 (1~20)"), { color: C.onSun, fontSize: 15 }), bold(s.d[s.i], { fontSize: 92, lineHeight: 108, color: C.onSun }))],
    foot: [choices(2, [{ i: 1, label: gt("더 커요") }, { i: 0, label: gt("더 작아요") }])],
  }),
  act: (s, c, _a, i) => {
    const a = s.d[s.i], b = s.d[++s.i], yes = b > a === (i === "1");
    if (yes) { s.ok++; s.best = Math.max(s.best, ++s.run); } else { s.run = 0; c.miss(); }
    s.m = yes ? (s.run > 1 ? gt("{n}번 연속!", { n: s.run }) : gt("맞아요!")) : gt("{n}번이 나왔어요", { n: b });
    if (s.i >= 8) c.end({ dish: "sundubu", text: gt("여덟 번 중 {n}번 맞혔어요!", { n: s.ok }), share: gt("최대 {n}번 연속", { n: s.best }), score: s.best });
  },
});

// ───────── 설거지 가위바위보(열다섯 번에서 마침) ─────────
const HANDS = ["가위", "바위", "보"];
export const rps = game({
  code: "rps", group: "LIGHT", art: "마늘", title: "설거지 가위바위보",
  desc: "솥지기와 가위바위보를 해서 먼저 세 번 이기세요.",
  fun: "단순한데 자꾸 이기고 싶은 마음", help: "져도 점수는 줄지 않아요", link: "이긴 사람이 고르는 요리",
  start: () => ({ me: 0, you: 0, x: -1, y: -1, n: 0, m: gt("무엇을 낼까요?") }),
  view: (s) => {
    const side = (who: string, h: number) => box({ flex: 1, minHeight: 170, borderRadius: 22, padding: 14, gap: 6, backgroundColor: C.pot, alignItems: "center" }, txt(who, { color: C.white, fontSize: 15 }), h < 0 ? bold("?", { color: C.white, fontSize: 64, lineHeight: 110 }) : art(HANDS[h], 110));
    return { count: gt("나 {a} : {b} 솥지기", { a: s.me, b: s.you }), msg: s.m, body: [row({ gap: 12 }, side(gt("나"), s.x), side(gt("솥지기"), s.y))], foot: [choices(3, HANDS.map((h, i) => ({ i, label: gt(h) })))] };
  },
  act: (s, c, _a, i) => {
    s.x = +i; s.y = c.int(3); s.n++; // 솥지기는 무작위로만 낸다(이용자가 낸 것을 보지 않는다)
    const r = (s.x - s.y + 3) % 3;
    if (r === 1) s.me++; if (r === 2) s.you++;
    s.m = gt(["비겼어요", "이겼어요!", "이번엔 솥지기가 이겼어요"][r]);
    if (s.me < 3 && s.you < 3 && s.n < 15) return;
    const w = s.me - s.you;
    c.end({ dish: "mandu", text: gt(w > 0 ? "이겼어요! 오늘 설거지는 솥지기가" : w < 0 ? "솥지기가 이겼어요. 다음엔 꼭!" : "사이좋게 비겼어요. 설거지도 반반!"), share: gt("{a} 대 {b}", { a: s.me, b: s.you }) }, 900);
  },
});

// ───────── 뭐가 더 오래 걸릴까? ─────────
/** 확인한 시간만 쓰고, 1.5배 이상 차이 나는 둘만 붙인다 */
export const timePairs = (pool: { code: string; minutes: number; timeChecked?: boolean }[]) => {
  const p = pool.filter((d) => d.timeChecked && d.minutes > 0);
  return p.flatMap((a) => p.filter((b) => a.minutes >= b.minutes * 1.5).map((b) => [a.code, b.code] as [string, string]));
};
export const longer = game({
  code: "longer", group: "LIGHT", art: "표고버섯", title: "뭐가 더 오래 걸릴까?",
  desc: "두 요리 중 만드는 데 더 오래 걸리는 쪽을 누르세요. 여섯 번입니다.",
  fun: "내 감과 실제 시간을 견주는 재미", help: "두 요리 시간을 보여 주고 이어 가요", link: "가장 빨리 되는 요리", record: { unit: "{v}번 정답" },
  need: (p) => timePairs(p).length >= 6,
  start: (c) => {
    const all = c.sh(timePairs(c.pool)), q: [string, string][] = [], used: Record<string, number> = {};
    for (const max of [1, 2, 9]) for (const p of all) if (q.length < 6 && !q.includes(p) && p.every((k) => (used[k] ?? 0) < max)) { q.push(p); p.forEach((k) => (used[k] = (used[k] ?? 0) + 1)); }
    return { q: q.map((p) => c.sh(p)), r: 0, ok: 0, d: -1, m: gt("더 오래 걸리는 쪽은?") };
  },
  view: (s, c) => {
    const q = s.q[s.r], m = (k: string) => c.dish(k).minutes;
    return { count: `${s.r + 1}/6`, msg: s.m, body: q.map((k, i) => bigPick(i, k, c.name(k), s.d >= 0 ? minutesText(m(k)) : "?", s.d >= 0, s.d >= 0 && m(k) > m(q[1 - i]))), foot: s.d >= 0 ? [main("nx", s.r < 5 ? gt("다음") : gt("결과 보기"))] : [] };
  },
  act: (s, c, a, i) => {
    const q = s.q[s.r], m = (k: string) => c.dish(k).minutes;
    if (a === "nx") {
      if (s.r < 5) { s.r++; s.d = -1; s.m = gt("더 오래 걸리는 쪽은?"); return; }
      const k = s.q.flat().sort((x, y) => m(x) - m(y))[0];
      return c.end({ dish: k, text: gt("가장 빨리 되는 건 {dish}!", { dish: c.name(k) }), share: gt("여섯 번 중 {n}번 정답", { n: s.ok }), score: s.ok }, 0);
    }
    if (s.d >= 0) return;
    s.d = +i;
    const yes = m(q[s.d]) > m(q[1 - s.d]);
    if (yes) s.ok++; else c.miss();
    s.m = yes ? gt("맞아요!") : gt("이번엔 반대예요");
  },
});
