"use client";

import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import {
  CONTINENT_VIEW, COUNTRY_PIN, FOOD_PIN, ICON_PATHS, baseScale, clampView, clusterSpots, emojiIcon, fitView, foodTypeLabel, homeView, mapLabels, mapSpots, shortCount, spotName, spotsBox, t, zoomView,
  type Continent, type FoodType, type MapCluster, type MapPin, type MapView,
} from "@sotdam/shared";
import { country } from "@/lib/format";
import { Ic } from "@/components/Icons";

/** 시안(DESIGN §28)의 옅은 회색 지도: 레시피가 많을수록 조금 짙다 */
export const MAP_LAND = "#f4f3f0";
export const MAP_HEAT: readonly (readonly [number, string])[] = [[1000, "#cfccc4"], [200, "#dad7d0"], [30, "#e3e0da"], [1, "#eae8e3"]];
const tone = (n: number) => MAP_HEAT.find(([m]) => n >= m)?.[1] ?? MAP_LAND;
const foodIcon = (type: FoodType) => emojiIcon(FOOD_PIN[type].emoji, "bowl");

/** 음식 종류 아이콘 칸(회색 면 + 선 아이콘) */
export function FoodIcon({ type, size = 34 }: { type: FoodType; size?: number }) {
  return <span aria-hidden className="flex shrink-0 items-center justify-center bg-stone" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}><Ic name={foodIcon(type)} size={Math.round(size * (size > 40 ? 0.38 : 0.55))} exact /></span>;
}

/** 나라 모양(한 번만 그린다 — 지도를 끌 때는 바깥 g 만 움직인다) */
const Land = memo(function Land({ shapes, counts, sel }: { shapes: Record<string, string>; counts: Record<string, number>; sel: string | null }) {
  return (
    <>
      {Object.entries(shapes).map(([c, d]) => (
        <path key={c} d={d} fillRule="evenodd" data-c={counts[c] ? c : undefined} fill={c === sel ? "#fff5d9" : counts[c] ? tone(counts[c]) : MAP_LAND}
          stroke={c === sel ? "#f7be2b" : "#ffffff"} strokeWidth={c === sel ? 2 : 0.8} vectorEffect="non-scaling-stroke" className={counts[c] ? "cursor-pointer" : undefined} />
      ))}
    </>
  );
});

export interface WorldMapHandle { flyCountry: (code: string) => void; flySpot: (s: { x: number; y: number }) => void; flyContinent: (c: Continent | null) => void }

/**
 * 세계 지도: 끌기 · 두 손가락 · 휠 · 단추로 움직이고 키운다. 가까운 핀은 묶음, 누르면 그 자리로 다가간다.
 * 나라 모양을 바로 눌러도 된다. 키보드: 핀마다 Tab · Enter.
 */
export function WorldMap({ pins, cont, sel, region, onPick, top = 0, ref }: {
  pins: MapPin[]; cont: Continent | null; sel: string | null; region: string | null;
  onPick: (code: string, region?: string) => void; top?: number; ref?: Ref<WorldMapHandle>;
}) {
  const box = useRef<SVGSVGElement>(null);
  const [shapes, setShapes] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<MapView>({ k: 1, x: 0, y: 0 });
  const cur = useRef({ view, w: 0, h: 0 }), anim = useRef(0), topRef = useRef(top);
  topRef.current = top;

  const put = useCallback((v: MapView) => { cur.current.view = v; setView(v); }, []);
  useEffect(() => {
    fetch("/map/world.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then(setShapes).catch(() => setFailed(true));
    return () => cancelAnimationFrame(anim.current);
  }, []);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect(), o = cur.current;
      if (!r.width || !r.height) return;
      const first = !o.w, cx = (o.w / 2 - o.view.x) / o.view.k, cy = (o.h / 2 - o.view.y) / o.view.k, z = o.view.k / (baseScale(o.w, o.h) || 1);
      o.w = r.width; o.h = r.height; setSize({ w: r.width, h: r.height });
      if (first) return put(homeView(r.width, r.height, topRef.current));
      const k = z * baseScale(r.width, r.height);
      put(clampView({ k, x: r.width / 2 - cx * k, y: r.height / 2 - cy * k }, r.width, r.height));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [put]);

  const go = useCallback((to: MapView) => {
    cancelAnimationFrame(anim.current);
    const { view: v, w, h } = cur.current;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return put(to);
    const t0 = performance.now(), at = (m: MapView) => [(w / 2 - m.x) / m.k, (h / 2 - m.y) / m.k], [cx, cy] = at(v), [ex, ey] = at(to);
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / 520), e = 1 - (1 - u) ** 3, k = v.k * (to.k / v.k) ** e;
      const f = Math.abs(to.k - v.k) < 1e-6 ? e : (1 / k - 1 / v.k) / (1 / to.k - 1 / v.k);
      put(u < 1 ? { k, x: w / 2 - (cx + (ex - cx) * f) * k, y: h / 2 - (cy + (ey - cy) * f) * k } : to);
      if (u < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [put]);

  const near = useCallback((x: number, y: number, times: number) => {
    const { view: v, w, h } = cur.current, k = Math.max(v.k, baseScale(w, h) * times);
    go(clampView({ k, x: w / 2 - x * k, y: (h + topRef.current) / 2 - y * k }, w, h));
  }, [go]);
  useImperativeHandle(ref, () => ({
    flyCountry: (code) => { const p = COUNTRY_PIN[code]; if (p) near(p[0], p[1], 5); },
    flySpot: (s) => near(s.x, s.y, 14),
    flyContinent: (c) => { const { w, h } = cur.current; if (w) go(c ? fitView(CONTINENT_VIEW[c], w, h, 24, topRef.current) : homeView(w, h, topRef.current)); },
  }), [go, near]);

  const zoom = (f: number, x?: number, y?: number) => {
    cancelAnimationFrame(anim.current);
    const { view: v, w, h } = cur.current;
    put(zoomView(v, f, x ?? w / 2, y ?? h / 2, w, h));
  };

  // 휠은 지도 위에서만 키우기(passive 가 아니어야 화면이 같이 움직이지 않는다)
  useEffect(() => {
    const el = box.current; if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(), { view: v, w, h } = cur.current; cancelAnimationFrame(anim.current); put(zoomView(v, Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top, w, h)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [put]);

  const counts = useMemo(() => Object.fromEntries(pins.map((p) => [p.code, p.count])), [pins]);
  const zoomed = size.w > 0 && view.k > baseScale(size.w, size.h) * 6;
  const spots = useMemo(() => mapSpots(pins, cont, zoomed), [pins, cont, zoomed]);
  const clusters = size.w ? clusterSpots(spots, view, size.w, size.h) : [];
  const labels = size.w ? mapLabels(clusters, sel, region, view.k > baseScale(size.w, size.h) * 2.4) : [];

  function hit(c: MapCluster) {
    if (c.items.length === 1) return onPick(c.items[0].code, c.items[0].region);
    const { w, h } = cur.current, b = spotsBox(c.items, 0.6);
    // 더 키워도 떨어지지 않으면 가장 많은 곳을 연다
    if (cur.current.view.k >= baseScale(w, h) * 55) return onPick(c.items[0].code, c.items[0].region);
    go(fitView(b, w, h, 150, topRef.current));
  }

  const pts = useRef(new Map<number, [number, number]>()), moved = useRef(0), down = useRef<Element | null>(null);
  return (
    <>
      <svg ref={box} role="group" aria-label={t("세계 레시피 지도. 끌어서 움직이고 키워서 보세요.")} className="absolute inset-0 block h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          cancelAnimationFrame(anim.current);
          if (!pts.current.size) { moved.current = 0; down.current = e.target as Element; }
          pts.current.set(e.pointerId, [e.clientX, e.clientY]); e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const o = pts.current.get(e.pointerId); if (!o) return;
          const n: [number, number] = [e.clientX, e.clientY], { view: v, w, h } = cur.current;
          const other = [...pts.current].find(([id]) => id !== e.pointerId)?.[1];
          pts.current.set(e.pointerId, n);
          if (!other) {
            moved.current += Math.hypot(n[0] - o[0], n[1] - o[1]);
            if (moved.current > 4) put(clampView({ k: v.k, x: v.x + n[0] - o[0], y: v.y + n[1] - o[1] }, w, h));
          } else {
            moved.current = 99;
            const r = e.currentTarget.getBoundingClientRect();
            put(zoomView(v, Math.hypot(n[0] - other[0], n[1] - other[1]) / Math.max(1, Math.hypot(o[0] - other[0], o[1] - other[1])), (n[0] + other[0]) / 2 - r.left, (n[1] + other[1]) / 2 - r.top, w, h));
          }
        }}
        onPointerUp={(e) => {
          if (!pts.current.delete(e.pointerId) || pts.current.size || moved.current > 4) return;
          const g = down.current?.closest("[data-k]"), c = down.current?.closest("[data-c]");
          if (g) { const m = clusters.find((x) => x.items[0].key === g.getAttribute("data-k")); if (m) hit(m); }
          else if (c) onPick(c.getAttribute("data-c")!);
        }}
        onPointerCancel={(e) => { pts.current.delete(e.pointerId); }}>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}><Land shapes={shapes} counts={counts} sel={sel} /></g>
        {clusters.map((c, i) => {
          const s = c.items[0], one = c.items.length === 1, on = c.items.some((x) => x.code === sel && (!region || x.region === region)), n = c.items.reduce((a, x) => a + x.count, 0);
          const places = new Set(c.items.map((x) => x.code)).size;
          const aria = one ? `${spotName(s)}, ${t("레시피 {n}개", { n: n.toLocaleString() })}` : `${places > 1 ? t("나라 {n}곳 묶음", { n: places }) : country(s.code)}, ${t("레시피 {n}개", { n: n.toLocaleString() })}`;
          return (
            <g key={s.key} data-k={s.key} tabIndex={0} role="button" aria-label={aria} transform={`translate(${c.x} ${c.y})`} className="map-pin cursor-pointer"
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hit(c); } }}>
              {one ? (
                <g className="map-tag"><circle r="19" fill={on ? "#fff5d9" : "#fff"} stroke={on ? "#f7be2b" : "#fff"} strokeWidth="2.5" /><g transform="translate(-9 -9) scale(.75)" pointerEvents="none"><path d={ICON_PATHS[foodIcon(s.type)]} fill="#151412" /></g></g>
              ) : (
                <g className="map-tag"><rect x={-tagW(n) / 2} y="-13" width={tagW(n)} height="26" rx="9" fill={on ? "#f7be2b" : "#fff"} /><text textAnchor="middle" y="4.5" fill="#1b1a18" fontSize="13" fontWeight="600" letterSpacing="-.3" pointerEvents="none">{shortCount(n)}</text></g>
              )}
              {/* 손가락으로 누르기 쉽게 넓힌 칸 */}
              <circle r="22" fill="transparent" />
              {labels[i] && <text textAnchor="middle" y={one ? 35 : 29} fontSize="13" fontWeight="600" fill="#1b1a18" stroke="#fff" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" pointerEvents="none">{labels[i]}</text>}
            </g>
          );
        })}
      </svg>
      {failed && <p role="alert" className="absolute inset-x-6 top-1/2 rounded-[20px] border border-line bg-white p-4 text-center text-[15px]">{t("지도 그림을 불러오지 못했어요. 아래 목록은 그대로 볼 수 있어요.")}</p>}
      <div className="absolute bottom-1.5 right-5 flex gap-1.5">
        <button type="button" aria-label={t("지도 키우기")} onClick={() => zoom(1.8)} className="map-btn"><Ic name="plus" size={16} exact /></button>
        <button type="button" aria-label={t("지도 줄이기")} onClick={() => zoom(1 / 1.8)} className="map-btn"><Ic name="minus" size={16} exact /></button>
        <button type="button" onClick={() => go(homeView(cur.current.w, cur.current.h, topRef.current))} aria-label={t("전체")} className="map-btn"><Ic name="globe" size={19} exact /></button>
      </div>
    </>
  );
}

const tagW = (n: number) => 18 + shortCount(n).length * 7.6;
export const pinText = (type: FoodType) => foodTypeLabel[type];
