import { C, art, bold, box, btn, buttons, chips, game, grid, main, plain, potArt, potBox, range, row, secs, txt, type Ctx, type Kid } from "./core";
import { gt } from "./words";

// ───────── 폭신 팬케이크 쌓기 ─────────
interface Cake { x: number; w: number }
export const stack = game({
  code: "stack", group: "TOUCH", art: "반죽", title: "폭신 팬케이크 쌓기",
  desc: "움직이는 팬케이크가 아래와 겹칠 때 누르세요. 열 장을 쌓으면 끝납니다.",
  fun: "딱 맞았을 때의 쾌감", help: "완전히 빗나가도 다시 놓을 수 있어요", link: "팬케이크", record: { unit: "{v}% 크기로 마침" }, timing: true,
  start: () => ({ a: [{ x: 20, w: 60 }] as Cake[], x: 0, w: 60, dir: 1, run: 0, hit: false, m: gt("겹칠 때 아무 데나 누르세요") }),
  view: (s) => {
    const cake = (p: Partial<Cake> & { y: number }, more = {}) => ({ ...box({ position: "absolute", left: p.x === undefined ? undefined : `${p.x}%`, width: `${p.w ?? 60}%`, bottom: p.y, height: 24, borderRadius: 12, overflow: "hidden", backgroundColor: "#E9A94C" }, box({ height: 6, backgroundColor: "#F7CF86" }), box({ position: "absolute", left: 0, right: 0, bottom: 0, height: 7, backgroundColor: "#C77F2A" })), ...more });
    return {
      count: gt("{n}/10장", { n: s.a.length - 1 }), msg: s.m,
      body: [btn("t", "", { width: "100%", height: 370, borderRadius: 22, overflow: "hidden", backgroundColor: C.sky }, [
        box({ position: "absolute", left: 0, right: 0, bottom: 0, height: 60, backgroundColor: "#F6EAD2" }), box({ position: "absolute", left: "8%", right: "8%", bottom: 16, height: 18, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, backgroundColor: C.white }),
        ...s.a.map((k, i) => cake({ ...k, y: 34 + i * 25 }, i === s.a.length - 1 && s.hit ? { fx: "pop", k: `c${i}` } : { k: `c${i}` })),
        cake({ y: 34 + s.a.length * 25, w: s.w }, { live: "cake" }),
      ], { label: gt("팬케이크 놓기") })],
    };
  },
  tick: (s, _c, dt) => {
    s.x += s.dir * (0.045 + 0.0028 * s.a.length) * dt;
    if (s.x > 100 - s.w) { s.x = 100 - s.w; s.dir = -1; } else if (s.x < 0) { s.x = 0; s.dir = 1; }
    return false;
  },
  live: (s) => ({ left: `${s.x}%` }),
  act: (s, c) => {
    const b = s.a[s.a.length - 1], l = Math.max(s.x, b.x), r = Math.min(s.x + s.w, b.x + b.w);
    s.hit = false;
    if (r - l < 4) { c.miss(); s.m = gt("빗나갔어요. 다시 놓아 볼까요?"); }
    else if (Math.abs(s.x - b.x) < 3.5) {
      s.run++; s.hit = true;
      const w = Math.min(60, b.w + (s.run > 1 ? 4 : 0));
      s.a.push({ x: Math.min(100 - w, Math.max(0, b.x - (w - b.w) / 2)), w }); s.m = s.run > 1 ? gt("{n}번 연속 딱! 조금 커졌어요", { n: s.run }) : gt("딱 맞았어요!");
    } else {
      s.run = 0;
      const w = Math.max(18, r - l); // 18% 밑으로는 줄지 않아 열 번이면 반드시 끝난다
      s.a.push({ x: Math.min(100 - w, Math.max(0, (l + r - w) / 2)), w }); s.m = gt("좋아요, 한 장 더");
    }
    const top = s.a[s.a.length - 1];
    s.w = top.w; s.dir = s.a.length % 2 ? 1 : -1; s.x = s.dir > 0 ? 0 : 100 - s.w;
    if (s.a.length > 10) { const v = Math.round(top.w / 60 * 100); c.end({ dish: "pancake", text: v > 70 ? gt("흔들림 없는 팬케이크 탑!") : gt("열 장을 다 쌓았어요!"), share: gt("마지막 장이 {n}% 남았어요", { n: v }), score: v }, 300); }
  },
});

// ───────── 불 조절 딱! ─────────
const HEAT: [string, number][] = [["계란찜", 30], ["미역국", 26], ["불고기", 22], ["갈비찜", 19], ["된장찌개", 16]];
export const heat = game({
  code: "heat", group: "TOUCH", art: "고추", title: "불 조절 딱!",
  desc: "바늘이 노란 칸에 들어왔을 때 누르세요. 다섯 번이면 끝납니다. 노란 칸은 놀이용 자리예요.",
  fun: "누르기 직전의 긴장", help: "약하다, 세다만 알려 주고 다음으로 가요", link: "계란찜", record: { unit: "{v}번 딱" }, timing: true,
  start: (c) => ({ r: 0, log: [] as string[], x: 0, dir: 1, z: 20 + c.rnd() * 50, wait: false, m: gt("노란 칸에서 누르세요") }),
  view: (s) => ({
    count: `${Math.min(5, s.r + 1)}/5`, msg: s.m,
    body: [potBox(potArt(250), bold(gt(HEAT[Math.min(4, s.r)][0]), { color: C.white, fontSize: 19 })),
      box({ height: 54, borderRadius: 27, overflow: "hidden", backgroundColor: "#F7E0B0" }, box({ position: "absolute", left: 0, top: 0, bottom: 0, width: "33%", backgroundColor: "#D8EBEF" }), box({ position: "absolute", right: 0, top: 0, bottom: 0, width: "33%", backgroundColor: "#F09A63" }),
        box({ position: "absolute", left: `${s.z}%`, width: `${HEAT[Math.min(4, s.r)][1]}%`, top: 0, bottom: 0, backgroundColor: C.sun, borderWidth: 3, borderColor: C.onSun }), { ...box({ position: "absolute", top: 0, bottom: 0, width: 6, borderRadius: 3, backgroundColor: C.ink, transform: "translateX(-3px)" }), live: "needle" }),
      row({ gap: 8, justifyContent: "center" }, ...range(5).map((i) => box({ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", borderWidth: 2, borderStyle: "dashed", borderColor: s.log[i] ? "transparent" : C.dash, backgroundColor: s.log[i] === "ok" ? C.sun : s.log[i] ? C.chip : undefined },
        s.log[i] ? bold(gt(s.log[i] === "ok" ? "딱" : s.log[i] === "lo" ? "약" : "셈"), { fontSize: 14 }) : null)))],
    foot: [main("t", gt("지금!"), s.wait)],
  }),
  tick: (s, _c, dt) => {
    if (s.wait) return false;
    s.x += s.dir * (0.062 + 0.006 * s.r) * dt;
    if (s.x > 100) { s.x = 100; s.dir = -1; } else if (s.x < 0) { s.x = 0; s.dir = 1; }
    return false;
  },
  live: (s) => ({ left: `${s.x}%` }),
  act: (s, c, a) => {
    if (a === "next") {
      s.wait = false; s.r++;
      if (s.r > 4) { const ok = s.log.filter((x) => x === "ok").length; s.r = 4; s.wait = true; return c.end({ dish: "egg", text: ok > 3 ? gt("불 조절 달인이네요!") : gt("다섯 번 모두 마쳤어요"), share: gt("다섯 번 중 {n}번 성공", { n: ok }), score: ok }, 0); }
      s.x = 0; s.dir = 1; s.z = 15 + c.rnd() * (70 - HEAT[s.r][1]); s.m = gt("노란 칸에서 누르세요");
      return;
    }
    if (s.wait) return;
    const r = s.x < s.z ? "lo" : s.x > s.z + HEAT[s.r][1] ? "hi" : "ok";
    s.log[s.r] = r; if (r !== "ok") c.miss();
    s.m = gt(r === "ok" ? "딱 맞췄어요!" : r === "lo" ? "불이 조금 약했어요" : "불이 조금 셌어요"); s.wait = true;
    c.lock(900, "next");
  },
});

// ───────── 김밥 똑같이 썰기 ─────────
const slices = (cuts: number[]) => { const a = [0, ...[...cuts].sort((x, y) => x - y), 100]; return a.slice(1).map((v, i) => v - a[i]); };
export const evenness = (cuts: number[]) => Math.max(0, Math.round(100 - slices(cuts).reduce((t, v) => t + Math.abs(v - 100 / 6), 0)));
export const cut = game({
  code: "cut", group: "TOUCH", art: "미역", title: "김밥 똑같이 썰기",
  desc: "칼이 지나갈 때 눌러 김밥을 썰어요. 다섯 번 썰어 여섯 조각을 고르게 만들어 보세요.",
  fun: "결과를 눈으로 비교하는 웃음", help: "삐뚤어도 맛은 같아요", link: "김밥", record: { unit: "{v}%" }, timing: true,
  start: () => ({ c: [] as number[], x: 0, dir: 1, m: gt("칼이 지나갈 때 누르세요") }),
  view: (s) => {
    const done = s.c.length > 4, a = slices(s.c);
    return {
      count: gt("{n}/5번", { n: s.c.length }), msg: s.m,
      body: [btn("t", "", { width: "100%", height: 250, borderRadius: 22, overflow: "hidden", backgroundColor: "#E7CF9F" }, [
        box({ position: "absolute", left: 0, right: 0, bottom: 0, height: 26, backgroundColor: "#C9A768" }),
        row({ position: "absolute", left: "6%", right: "6%", top: 88, height: 84, gap: done ? 6 : 0 }, ...a.map((v, i) => box({ flex: Math.max(0.5, v), minWidth: 0, backgroundColor: "#1D3325", alignItems: "center", justifyContent: "center", borderRightWidth: done || i === a.length - 1 ? 0 : 2, borderColor: "#9DB8A4", borderRadius: done ? 12 : 0, overflow: "hidden" }, box({ position: "absolute", top: 0, left: 0, right: 0, height: 18, backgroundColor: "#46664E" }), done ? bold(Math.round(v), { color: C.white, fontSize: 15 }) : null))),
        done ? null : { ...box({ position: "absolute", top: 8, width: 26, height: 190, transform: "translateX(-3px)" }, box({ width: 16, height: 46, marginTop: 0, borderRadius: 6, backgroundColor: C.woodDark }), box({ flex: 1, backgroundColor: "#EEF3F4", borderTopRightRadius: 12, borderBottomRightRadius: 12, borderWidth: 0 })), live: "knife" },
      ], { label: gt("김밥 썰기"), off: done })],
      foot: done ? [main("nx", gt("맛보기"))] : [],
    };
  },
  tick: (s, _c, dt) => {
    if (s.c.length > 4) return false;
    s.x += s.dir * 0.04 * dt;
    if (s.x > 100) { s.x = 100; s.dir = -1; } else if (s.x < 0) { s.x = 0; s.dir = 1; }
    return false;
  },
  live: (s) => ({ left: `${6 + s.x * 0.88}%` }),
  act: (s, c, a) => {
    if (a === "nx") { const v = evenness(s.c); return c.end({ dish: "gimbap", text: gt("고른 정도 {n}%!", { n: v }), share: gt("고른 정도 {n}%", { n: v }), score: v }, 0); }
    if (s.c.length > 4 || s.c.some((x) => Math.abs(x - s.x) < 2) || s.x < 2 || s.x > 98) return;
    s.c.push(s.x);
    if (s.c.length < 5) { s.m = gt("{n}번 남았어요", { n: 5 - s.c.length }); return; }
    const v = evenness(s.c);
    s.m = `${gt("고른 정도 {n}%", { n: v })}. ${gt(v > 84 ? "김밥집 사장님 솜씨예요" : v > 64 ? "꽤 고르게 썰었어요" : "큰 조각은 내가 먹어요")}`;
  },
});

// ───────── 노릇노릇 전 부치기 ─────────
interface Pan { t: number; d: number; k: string }
const panState = (p: Pan) => { const q = p.t / p.d; return q < 0 ? "" : q < 0.5 ? "raw" : q < 1.15 ? "done" : "burn"; };
export const jeon = game({
  code: "jeon", group: "TOUCH", art: "애호박", title: "노릇노릇 전 부치기",
  desc: "노릇해진 전을 눌러 접시로 옮기세요. 스무 장을 담으면 끝납니다.",
  fun: "여러 팬을 살피는 바쁜 손맛", help: "타면 새 반죽이 올라와요", link: "빈대떡", record: { unit: "{v}장 태움", low: true }, timing: true,
  start: (c) => ({ p: range(6).map((i): Pan => ({ t: -i * 500 - c.rnd() * 300, d: 3200 + c.rnd() * 1800, k: "" })), n: 0, burnt: 0, m: gt("노란 테두리가 생기면 누르세요") }),
  view: (s) => ({
    count: gt("{n}/20장", { n: s.n }), msg: s.m,
    body: [grid(2, s.p.map((p, i) => btn("t", i, { width: "100%", aspectRatio: 1.35, borderRadius: 24, backgroundColor: C.pan, borderWidth: 6, borderColor: "#574943" },
      [p.k ? { ...box({ height: "84%", aspectRatio: 1, borderRadius: 100, borderWidth: p.k === "done" ? 6 : 5, borderColor: p.k === "done" ? C.sun : p.k === "burn" ? "#38200F" : "#EFDCAE", backgroundColor: p.k === "done" ? "#EAA63C" : p.k === "burn" ? "#5A3520" : "#FBF0D0", alignItems: "center", justifyContent: "center" }, p.k === "burn" ? txt(gt("탔어요"), { color: C.white, fontSize: 14 }) : null), fx: p.k === "burn" ? undefined : "pop", k: p.k } : null],
      { label: gt("{n}번 팬, {x}", { n: i + 1, x: gt(p.k === "done" ? "노릇해요" : p.k === "burn" ? "타고 있어요" : p.k ? "익는 중" : "비어 있음") }) })), 12)],
  }),
  tick: (s, _c, dt) => {
    let draw = false;
    for (const p of s.p) {
      const was = p.t;
      p.t += dt;
      // 한꺼번에 노릇해지는 전은 네 장까지: 다섯 장째는 조금 더 익는다
      if (panState({ ...p, t: was }) === "raw" && panState(p) === "done" && s.p.filter((x) => x !== p && panState(x) === "done").length >= 4) p.t = was;
      if (p.t > p.d * 1.6) { p.t = -300; s.burnt++; s.m = gt("한 장 탔어요. 새로 올릴게요"); draw = true; }
      const k = panState(p);
      if (k !== p.k) { p.k = k; draw = true; }
    }
    return draw;
  },
  act: (s, c, _a, i) => {
    const p = s.p[+i], k = panState(p);
    if (k !== "done" && k !== "burn") { s.m = gt("조금만 더 익혀요"); return; }
    if (k === "done") s.n++; else { s.burnt++; c.miss(); }
    s.m = k === "done" ? gt("노릇노릇, 딱 좋아요") : gt("조금 늦었어요");
    p.t = -400; p.d = 3000 + c.rnd() * 1800; p.k = "";
    if (s.n >= 20) c.end({ dish: "bindae", text: s.burnt ? gt("스무 장 완성!") : gt("한 장도 안 태웠어요!"), share: gt("스무 장 완성, 태운 전 {n}장", { n: s.burnt }), score: s.burnt }, 300);
  },
});

// ───────── 쏙쏙 받기 ─────────
const GOOD = ["두부", "애호박", "대파", "표고버섯"], BAD = ["밥", "가래떡", "당근"];
interface Fall { id: number; k: string; l: number; y: number; good: boolean }
export const catchGame = game({
  code: "catch", group: "TOUCH", art: "두부", title: "쏙쏙 받기",
  desc: "줄을 눌러 솥을 옮기고 된장찌개 재료만 받으세요. 열두 개를 받으면 끝납니다.",
  fun: "딱 맞춰 쏙 들어가는 손맛", help: "다른 재료는 튕겨 나갈 뿐이에요", link: "된장찌개", timing: true,
  start: () => ({ l: 1, n: 0, f: [] as Fall[], wait: 600, id: 0, last: -1, m: gt("두부, 애호박, 대파, 버섯만 받아요") }),
  view: (s) => ({
    count: gt("{n}/12개", { n: s.n }), msg: s.m,
    body: [chips(GOOD.map((k) => art(k, 34))), box({ height: 400, borderRadius: 22, overflow: "hidden", backgroundColor: "#FBE9C4" },
      row({ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }, ...range(3).map((i) => btn("t", i, { flex: 1, height: "100%", borderRightWidth: i < 2 ? 2 : 0, borderColor: "#DCBF83", borderStyle: "dashed" }, [], { label: gt("{n}번 줄로", { n: i + 1 }) }))),
      ...s.f.map((o) => ({ ...box({ position: "absolute", width: "33.33%", left: `${o.l * 33.33}%`, height: 54, alignItems: "center" }, art(o.k, 52)), live: `f${o.id}`, k: `f${o.id}` })),
      { ...box({ position: "absolute", width: "33.33%", left: `${s.l * 33.33}%`, bottom: 8, alignItems: "center" }, art("솥", { width: "96%", aspectRatio: 300 / 130 })), tr: 120 })],
  }),
  tick: (s, c, dt) => {
    let draw = false;
    s.wait -= dt;
    if (s.wait < 0) {
      s.wait = 1150 - s.n * 25;
      const good = c.rnd() < 0.68;
      let l = c.int(3); if (l === s.last && c.rnd() < 0.5) l = (l + 1 + c.int(2)) % 3;
      s.last = l; s.f.push({ id: s.id++, k: c.pick(good ? GOOD : BAD), l, y: -14, good }); draw = true;
    }
    s.f = s.f.filter((o) => {
      o.y += dt * (0.034 + s.n * 0.0008);
      if (o.y > 68 && o.y < 80 && o.l === s.l) { if (o.good) s.n++; s.m = o.good ? gt("{x}, 쏙!", { x: gt(o.k) }) : gt("{x}, 이 레시피에는 안 들어가요", { x: gt(o.k) }); draw = true; return false; }
      if (o.y > 100) { draw = true; return false; }
      return true;
    });
    if (s.n >= 12) c.end({ dish: "doenjang", text: gt("재료가 솥에 다 모였어요!"), share: gt("된장찌개 재료 열두 개를 받았어요") }, 400);
    return draw;
  },
  live: (s, id) => { const o = s.f.find((x) => `f${x.id}` === id); return o ? { top: `${o.y}%` } : {}; },
  act: (s, _c, _a, i) => { s.l = +i; },
});

// ───────── 보글보글 뚜껑 잡기 ─────────
const POP = ["밥", "당근", "달걀", "김치", "양파"];
export const whack = game({
  code: "whack", group: "TOUCH", art: "표고버섯", title: "보글보글 뚜껑 잡기",
  desc: "냄비에서 튀어나온 재료를 누르세요. 열다섯 개를 잡으면 끝납니다.",
  fun: "튀어나오자마자 잡는 손맛", help: "고추를 눌러도 “매워!”만 하고 계속돼요", link: "김치볶음밥", timing: true,
  start: () => ({ n: 0, hot: 0, u: Array(9).fill(null) as ({ k: string; t: number } | null)[], wait: 0, m: gt("고추는 빼고 누르세요") }),
  view: (s) => ({
    count: `${s.n}/15`, msg: s.m,
    body: [grid(3, s.u.map((u, i) => btn("t", i, { width: "100%", aspectRatio: 1, borderRadius: 20, overflow: "hidden", backgroundColor: "#FDF1D3" }, [
      u ? { ...box({ position: "absolute", left: "18%", width: "64%", top: "8%" }, art(u.k, { width: "100%", aspectRatio: 1 })), fx: "pop" as const, k: `${u.k}${i}` } : null,
      box({ position: "absolute", left: "8%", right: "8%", bottom: "8%", height: "34%", backgroundColor: "#403532", borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: "hidden" }, box({ height: 8, backgroundColor: "#6D605B" })),
    ], { label: u ? gt(u.k) : gt("{n}번 냄비", { n: i + 1 }) })), 10)],
  }),
  tick: (s, c, dt) => {
    let draw = false;
    s.wait -= dt;
    if (s.wait < 0) {
      s.wait = 620;
      const free = range(9).filter((i) => !s.u[i]);
      if (free.length) { s.u[c.pick(free)] = { k: c.rnd() < 0.2 ? "고추" : c.pick(POP), t: 1500 }; draw = true; }
    }
    s.u.forEach((u, i) => { if (u && (u.t -= dt) < 0) { s.u[i] = null; draw = true; } });
    return draw;
  },
  act: (s, c, _a, i) => {
    const u = s.u[+i];
    if (!u) return;
    s.u[+i] = null;
    if (u.k === "고추") { s.hot++; c.miss(); s.m = gt("매워! 고추는 빼고요"); return; }
    s.n++; s.m = gt("{x} 잡았다!", { x: gt(u.k) });
    if (s.n >= 15) c.end({ dish: "bokkeum", text: s.hot ? gt("열다섯 개를 다 잡았어요!") : gt("고추는 한 번도 안 눌렀어요!"), share: gt("열다섯 개 성공, 고추 {n}번", { n: s.hot }) }, 300);
  },
});

// ───────── 토스트 톡! ─────────
export const toast = game({
  code: "toast", group: "TOUCH", art: "밀가루", title: "토스트 톡!",
  desc: "빵이 튀어 오르는 순간 누르세요. 다섯 번 재서 가장 빠른 기록을 남깁니다.",
  fun: "언제 튈지 모르는 두근거림", help: "너무 일찍 눌러도 다시 구워요", link: "아침에 먹기 좋은 요리", record: { unit: "{v}초", low: true },
  start: (c) => { c.after(1000 + c.rnd() * 2200, "up"); return { t: [] as number[], up: false, at: 0, m: gt("빵이 튀어 오르면 누르세요") }; },
  view: (s) => {
    const slice = (left: number) => ({ ...box({ position: "absolute", left: `${left}%`, width: "15%", height: 84, bottom: s.up ? 156 : 86, backgroundColor: "#E0A252", borderWidth: 5, borderColor: "#A8692A", borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 }), tr: 80 });
    return {
      count: `${s.t.length}/5`, msg: s.m,
      body: [btn("t", "", { width: "100%", height: 290, borderRadius: 22, overflow: "hidden", backgroundColor: s.up ? C.sun : C.sky }, [slice(33), slice(52), box({ position: "absolute", left: "22%", right: "22%", bottom: 26, height: 120, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: "#D3DBDC", alignItems: "center", justifyContent: "center" }, bold(s.up ? gt("지금!") : gt("기다려요"), { fontSize: 24 }))], { label: s.up ? gt("지금 누르세요") : gt("기다리세요") }),
        row({ gap: 8, justifyContent: "center" }, ...range(5).map((i) => box({ width: 50, height: 46, borderRadius: 23, borderWidth: 2, borderStyle: "dashed", borderColor: s.t[i] ? "transparent" : C.dash, backgroundColor: s.t[i] ? C.sun : undefined, alignItems: "center", justifyContent: "center" }, s.t[i] ? bold((s.t[i] / 1000).toFixed(2), { fontSize: 14 }) : null)))],
    };
  },
  act: (s, c, a) => {
    const bake = () => { c.cancel(); c.after(1000 + c.rnd() * 2200, "up"); };
    if (a === "up") { s.up = true; s.at = c.ms; return; }
    if (!s.up) { c.miss(); s.m = gt("아직이에요. 다시 구울게요"); return bake(); }
    const v = Math.max(1, Math.round(c.ms - s.at));
    s.t.push(v); s.up = false; s.m = gt("{n}초", { n: (v / 1000).toFixed(2) });
    if (s.t.length < 5) return bake();
    const best = (Math.min(...s.t) / 1000).toFixed(2);
    c.end({ dish: "waffle", text: gt("가장 빠른 기록 {n}초!", { n: best }), share: gt("최고 {n}초", { n: best }), score: +best });
  },
});

// ───────── 데굴데굴 달걀 ─────────
/** 국자 사이는 늘 다시 뛸 수 있을 만큼 벌어진다 */
interface Ladle { id: number; x: number; hit?: boolean; past?: boolean }
export const runGame = game({
  code: "run", group: "TOUCH", art: "달걀", title: "데굴데굴 달걀",
  desc: "달걀이 굴러갑니다. 아무 데나 눌러 국자를 뛰어넘으세요. 열 개를 넘으면 끝납니다.",
  fun: "아슬아슬하게 넘었을 때의 짜릿함", help: "부딪혀도 잠깐 흔들리고 계속 굴러요", link: "달걀 요리", record: { unit: "{v}번 부딪힘", low: true }, timing: true,
  start: () => ({ y: 0, v: 0, r: 0, o: [{ id: 0, x: 120 }] as Ladle[], id: 1, n: 0, hits: 0, safe: 0, m: gt("눌러서 뛰어넘으세요") }),
  view: (s) => ({
    count: `${s.n}/10`, msg: s.m,
    body: [btn("t", "", { width: "100%", height: 270, borderRadius: 22, overflow: "hidden", backgroundColor: C.sky }, [
      box({ position: "absolute", left: 0, right: 0, bottom: 0, height: 66, backgroundColor: "#B97A3F" }),
      ...s.o.map((o) => ({ ...box({ position: "absolute", bottom: 66, width: 14, height: 40, borderRadius: 4, backgroundColor: C.woodDark }, box({ position: "absolute", left: -8, top: -16, width: 30, height: 26, borderRadius: 15, backgroundColor: C.wood })), live: `o${o.id}`, k: `o${o.id}` })),
      { ...box({ position: "absolute", left: "8%", bottom: 66, width: 56, height: 56 }, art("달걀", 56)), live: "egg" },
    ], { label: gt("뛰어넘기") })],
  }),
  tick: (s, c, dt) => {
    let draw = false;
    s.v -= dt * 0.0011; s.y = Math.max(0, s.y + s.v * dt); if (!s.y) s.v = 0;
    s.r += dt * 0.35; s.safe = Math.max(0, s.safe - dt);
    for (const o of s.o) {
      o.x -= dt * (0.036 + s.n * 0.0011);
      if (!o.hit && o.x < 20 && o.x > 8 && s.y < 34 && s.safe <= 0) { o.hit = true; s.hits++; s.safe = 700; s.m = gt("콩! 괜찮아요, 계속 굴러요"); draw = true; }
      if (o.x < 6 && !o.past) { o.past = true; if (!o.hit) { s.n++; s.m = gt("폴짝!"); } draw = true; }
    }
    if (s.o[s.o.length - 1].x < 52) { s.o.push({ id: s.id++, x: 104 + c.rnd() * 26 }); draw = true; }
    if (s.o[0].x < -10) { s.o.shift(); draw = true; }
    if (s.n >= 10) c.end({ dish: "egg", text: s.hits ? gt("열 개를 모두 넘었어요!") : gt("한 번도 안 부딪혔어요!"), share: gt("열 개 넘고 {n}번 콩", { n: s.hits }), score: s.hits }, 300);
    return draw;
  },
  live: (s, id) => (id === "egg" ? { transform: `translateY(${-s.y}px) rotate(${Math.round(s.r % 360)}deg)`, opacity: s.safe > 0 ? 0.5 : 1 } : { left: `${s.o.find((o) => `o${o.id}` === id)?.x ?? -20}%` }),
  act: (s) => { if (s.y < 2) s.v = 0.44; },
});

// ───────── 육수 눈금 맞추기 ─────────
const pourStop = (s: { l: number; g: number; e: number[]; on: boolean; wait: boolean; m: string }, c: Ctx) => {
  const d = Math.round(Math.abs(s.l - s.g));
  s.on = false; s.wait = true; s.e.push(d);
  s.m = d < 3 ? gt("완벽해요!") : `${d < 8 ? gt("아주 가까워요") : s.l > s.g ? gt("조금 많아요") : gt("조금 모자라요")}. ${gt("{n}칸 차이", { n: d })}`;
  c.lock(1000, "next");
};
export const pour = game({
  code: "pour", group: "TOUCH", art: "만둣국", title: "육수 눈금 맞추기",
  desc: "누르면 육수가 차오르고, 다시 누르면 멈춥니다. 노란 눈금에 맞춰 보세요. 세 번입니다.",
  fun: "눈금 바로 앞에서 멈추는 긴장", help: "넘쳐도 다음 냄비로 넘어가요", link: "국물 요리", record: { unit: "{v}칸 차이", low: true }, timing: true,
  start: (c) => ({ r: 0, l: 0, on: false, wait: false, e: [] as number[], g: 45 + c.rnd() * 40, m: gt("눌러서 붓기 시작") }),
  view: (s) => ({
    count: `${Math.min(3, s.r + 1)}/3`, msg: s.m,
    body: [btn("t", "", { width: "100%", height: 300, borderRadius: 22, backgroundColor: "#FDF1D3" }, [box({ width: "52%", height: 260, borderWidth: 6, borderTopWidth: 0, borderColor: "#B9C9C8", borderBottomLeftRadius: 34, borderBottomRightRadius: 34, backgroundColor: C.white, overflow: "hidden" },
      { ...box({ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#E5B464" }), live: "soup" }, box({ position: "absolute", left: 0, right: 0, bottom: `${s.g}%`, height: 10, backgroundColor: C.onSun, borderTopWidth: 2, borderBottomWidth: 2, borderColor: C.sun }))], { label: s.on ? gt("멈추기") : gt("붓기") })],
    foot: [main("t", s.on ? gt("멈추기") : gt("붓기"), s.wait)],
  }),
  tick: (s, c, dt) => { if (!s.on) return false; s.l = Math.min(100, s.l + dt * (0.026 + s.r * 0.006)); if (s.l >= 100) { pourStop(s, c); return true; } return false; },
  live: (s) => ({ height: `${s.l}%` }),
  act: (s, c, a) => {
    if (a === "next") {
      s.wait = false; s.r++;
      if (s.r > 2) { const v = Math.round(s.e.reduce((x, y) => x + y, 0) / 3 * 10) / 10; s.r = 2; s.wait = true; return c.end({ dish: "tteokguk", text: v < 4 ? gt("눈대중이 정확하네요!") : gt("육수 세 냄비 완성!"), share: gt("평균 {n}칸 차이", { n: v }), score: v }, 0); }
      s.l = 0; s.g = 35 + c.rnd() * 50; s.m = gt("눌러서 붓기 시작");
      return;
    }
    if (s.wait) return;
    if (s.on) pourStop(s, c); else { s.on = true; s.m = gt("노란 눈금에서 멈추세요"); }
  },
});

// ───────── 꼬치 주문 ─────────
const SKEWER = ["양파", "고기", "애호박", "표고버섯"];
const order = (c: Ctx, r: number) => range(3 + (r > 0 ? 1 : 0) + (r > 2 ? 1 : 0)).map(() => c.pick(SKEWER));
export const skewer = game({
  code: "skewer", group: "TOUCH", art: "양파", title: "꼬치 주문",
  desc: "주문표와 똑같은 순서로 재료를 꽂으세요. 꼬치 네 개입니다.",
  fun: "주문을 척척 쳐내는 손맛", help: "하나 빼기가 무료", link: "불고기", record: { unit: "{v}초", low: true },
  start: (c) => ({ r: 0, q: order(c, 0), u: [] as string[], m: gt("왼쪽부터 꽂아요") }),
  view: (s) => {
    const stick = (a: string[]): Kid => row({ justifyContent: "center", gap: 6, paddingTop: 4, paddingBottom: 4 }, box({ position: "absolute", left: "4%", right: "4%", top: "50%", height: 6, borderRadius: 3, backgroundColor: "#C9A066" }),
      ...s.q.map((_, i) => box({ width: 54, height: 54, borderRadius: 14, borderWidth: 2, borderStyle: "dashed", borderColor: "#CDB892", backgroundColor: C.white, alignItems: "center", justifyContent: "center" }, a[i] ? art(a[i], 42) : null)));
    return {
      count: `${s.r + 1}/4`, msg: s.m,
      body: [txt(gt("주문표"), { fontWeight: "600" }), { ...(stick(s.q) as object), label: s.q.map((k) => gt(k)).join(", ") } as Kid, txt(gt("내 꼬치"), { fontWeight: "600" }), stick(s.u)],
      foot: [grid(4, SKEWER.map((k) => btn("t", k, { width: "100%", minHeight: 60, borderRadius: 16, backgroundColor: C.chip }, [art(k, 42)], { label: gt(k) }))), buttons(plain("undo", gt("하나 빼기"), !s.u.length))],
    };
  },
  act: (s, c, a, i) => {
    if (a === "undo") { s.u.pop(); c.help(); s.m = gt("하나 뺐어요"); return; }
    if (a === "next") {
      if (++s.r > 3) { s.r = 3; const v = secs(c.ms); return c.end({ dish: "bulgogi", text: gt("꼬치 네 개를 모두 냈어요!"), share: gt("{n}초", { n: v }), score: v }, 0); }
      s.q = order(c, s.r); s.u = []; s.m = gt("왼쪽부터 꽂아요");
      return;
    }
    s.u.push(i);
    if (s.u.length < s.q.length) { s.m = i === s.q[s.u.length - 1] ? gt("좋아요") : gt("주문표와 달라요. 하나 빼 볼까요?"); return; }
    const bad = s.u.findIndex((x, j) => x !== s.q[j]);
    if (bad >= 0) { c.miss(); s.u = s.u.slice(0, bad); s.m = gt("다른 곳부터 다시 꽂아요"); return; }
    s.m = gt("주문 완료!"); c.lock(600, "next");
  },
});
