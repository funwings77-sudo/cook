"use client";

import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { skin, GAME_ART, type BoxStyle, type GameDish, type GameNode, type GameRun, type Kid, type TextStyle } from "@sotdam/shared/games";

/** 놀이 명세(packages/shared/src/games)를 HTML 로 그린다. 숫자는 px, 누르기는 화면 전체에서 한 번에 받는다 */
const SIDES = ["Top", "Right", "Bottom", "Left"] as const, CORNERS = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"] as const;
export function css(raw: BoxStyle | TextStyle, button = false): CSSProperties {
  const s = skin(raw, button);
  const { padding, borderWidth, borderRadius, lineHeight, ...rest } = s as BoxStyle & TextStyle, o: Record<string, unknown> = { ...rest };
  if (padding !== undefined) for (const k of SIDES) o[`padding${k}`] ??= padding;
  if (borderWidth !== undefined) for (const k of SIDES) o[`border${k}Width`] ??= borderWidth;
  if (borderRadius !== undefined) for (const k of CORNERS) o[`border${k}Radius`] ??= borderRadius;
  if (lineHeight !== undefined) o.lineHeight = `${lineHeight}px`;
  return o as CSSProperties;
}
const Art = memo(function Art({ n }: { n: string }) {
  const a = GAME_ART[n];
  return a ? <svg viewBox={a.box} aria-hidden focusable="false" className="pg-svg" dangerouslySetInnerHTML={{ __html: a.svg }} /> : null;
});
export const GameArt = ({ n, className = "" }: { n: string; className?: string }) => <span className={`block ${className}`}><Art n={n} /></span>;

const fxClass = (fx?: string) => (fx ? ` pg-${fx}` : "");
type Dishes = ReadonlyMap<string, GameDish>;
function one(n: GameNode, key: number, d: Dishes, run: GameRun): ReactNode {
  if (n.t === "x") return <span key={key} className="pg-x" style={css(n.s)}>{n.x}</span>;
  if (n.t === "a") return <span key={key} className="pg-v" style={css(n.s)}><Art n={n.n} /></span>;
  if (n.t === "p") {
    const [i, c] = n.tile ?? [0, 1], src = d.get(n.d)?.photo ?? undefined;
    const img: CSSProperties = n.tile ? { position: "absolute", width: `${c * 100}%`, height: `${c * 100}%`, left: `${-(i % c) * 100}%`, top: `${-Math.floor(i / c) * 100}%` } : { width: "100%", height: "100%", transform: n.zoom && n.zoom > 1 ? `scale(${n.zoom})` : undefined, transformOrigin: n.at ? `${n.at[0]}% ${n.at[1]}%` : undefined, transition: n.zoom ? "transform .5s" : undefined };
    // eslint-disable-next-line @next/next/no-img-element
    return <span key={key} className="pg-v" style={{ overflow: "hidden", backgroundColor: "#F7F6F4", ...css(n.s) }}><img src={src} alt={n.label ?? ""} draggable={false} className="pg-img" style={img} /></span>;
  }
  const kids = many(n.c, d, run), tr = n.tr ? { transition: `all ${n.tr}ms ease-out` } : undefined;
  if (n.t === "b") return (
    <button key={`${n.a}:${n.i}:${key}`} type="button" data-a={n.a} data-i={n.i} aria-disabled={n.off || undefined} aria-pressed={n.on === undefined ? undefined : n.on} aria-label={n.label}
      className={`pg-v pg-b${fxClass(n.fx)}`} style={{ ...css(n.s, true), ...tr }}>{kids}</button>
  );
  return <div key={n.k ?? key} data-live={n.live} role={n.label ? "img" : undefined} aria-label={n.label} aria-hidden={n.hide || undefined} className={`pg-v${fxClass(n.fx)}`} style={{ ...css(n.s), ...(n.live ? css(run.live(n.live)) : undefined), ...tr }}>{kids}</div>;
}
const many = (k: Kid[], d: Dishes, run: GameRun): ReactNode => k.map((n, i) => (n ? one(n, i, d, run) : null));

export function GameCanvas({ run, dishes, redraw, tick }: { run: GameRun; dishes: Dishes; redraw: () => void; tick: number }) {
  const root = useRef<HTMLDivElement>(null), last = useRef(0), draw = useRef(redraw);
  draw.current = redraw;
  // 흐르는 시간: 일이 있을 때만 돈다. 화면을 벗어나면 모두 멈춘다
  useEffect(() => {
    if (!run.busy) return;
    let id = 0;
    last.current = performance.now();
    const loop = (now: number) => {
      const again = run.frame(now - last.current);
      last.current = now;
      if (again) { draw.current(); if (run.over || !run.busy) return; }
      root.current?.querySelectorAll<HTMLElement>("[data-live]").forEach((el) => Object.assign(el.style, px(run.live(el.dataset.live!))));
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [run, tick]);

  const press = (el: Element | null, at: number) => {
    const b = el?.closest<HTMLElement>("[data-a]");
    if (!b || b.getAttribute("aria-disabled") === "true") return;
    // 누른 순간까지의 시간을 흘린 뒤 판정한다
    const since = run.busy ? Math.max(0, at - last.current) : 0;
    last.current = Math.max(last.current, at);
    if (run.press(b.dataset.a!, b.dataset.i, since)) draw.current();
  };
  // 움직임에 맞추는 놀이는 손이 닿는 순간, 나머지는 눌렀다 뗄 때(스크롤과 헷갈리지 않게)
  const quick = !!run.def.tick;
  const down = (e: PointerEvent) => { if (quick && e.button === 0) press(e.target as Element, e.timeStamp); };
  const click = (e: MouseEvent) => { if (!quick || e.detail === 0) press(e.target as Element, e.timeStamp); };
  // 화살표로 칸 사이를 옮긴다(키보드만으로 끝낼 수 있게)
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], me = document.activeElement;
    if (!d || !root.current || !me?.matches("[data-a]")) return;
    e.preventDefault();
    const a = me.getBoundingClientRect(), mid = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2], [x, y] = mid(a);
    let best: HTMLElement | null = null, far = Infinity;
    root.current.querySelectorAll<HTMLElement>("[data-a]").forEach((b) => {
      if (b === me) return;
      const [u, v] = mid(b.getBoundingClientRect()), along = (u - x) * d[0] + (v - y) * d[1], off = Math.abs((u - x) * d[1]) + Math.abs((v - y) * d[0]);
      if (along > 4 && off <= along * 1.2 && along + off * 2 < far) { far = along + off * 2; best = b; }
    });
    (best as HTMLElement | null)?.focus();
  };
  // 다시 그린 뒤 누르던 단추가 사라졌으면 가까운 단추로 초점을 옮긴다
  const focus = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !focus.current || document.activeElement !== document.body) return;
    const [a, i] = focus.current.split("\n");
    (el.querySelector<HTMLElement>(`[data-a="${a}"][data-i="${i}"]`) ?? el.querySelector<HTMLElement>('[data-a]:not([aria-disabled="true"])'))?.focus({ preventScroll: true });
  }, [tick]);

  const v = run.view();
  return (
    <div ref={root} onPointerDown={down} onClick={click} onKeyDown={key} onFocus={(e) => { const b = (e.target as Element).closest<HTMLElement>("[data-a]"); focus.current = b ? `${b.dataset.a}\n${b.dataset.i}` : null; }} className="pg flex flex-col gap-3">
      <div className="flex flex-col gap-3">{many(v.body, dishes, run)}</div>
      <p role="status" className="flex min-h-12 items-center justify-center text-center text-[16px] font-semibold">{v.msg}</p>
      {v.foot && <div className="flex flex-col gap-2">{many(v.foot, dishes, run)}</div>}
    </div>
  );
}
const px = (s: BoxStyle) => Object.fromEntries(Object.entries(skin(s)).map(([k, v]) => [k, typeof v === "number" && k !== "opacity" && k !== "zIndex" ? `${v}px` : String(v)]));
