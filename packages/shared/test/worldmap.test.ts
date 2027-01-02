import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import type { MapPin } from "../src/worldmap.ts";

// 공용 코드는 확장자 없이 서로 부른다(묶는 도구가 풀어 준다) → 시험에서만 .ts 를 붙여 준다
registerHooks({ resolve: (spec, ctx, next) => next(/^\.\.?\/.*(?<!\.ts)$/.test(spec) ? `${spec}.ts` : spec, ctx) });
const { CONTINENT_VIEW, FOOD_PIN, FOOD_TYPES, MAP_H, MAP_W, baseScale, clampView, clusterSpots, fitView, homeView, inContinent, mapLabels, mapSpots, shortCount, zoomView } = await import("../src/worldmap.ts");
const { COUNTRY_PIN, REGION_PIN } = await import("../src/worldPins.ts");
const { countryName } = await import("../src/tokens.ts");

const pin = (code: string, count: number, regions: MapPin["regions"] = []): MapPin => ({ code, count, main: "SOUP", types: { SOUP: count }, top: { id: 1, title: "x" }, regions });

test("모든 핀은 지도 안에 있고 대륙 단추의 자리도 지도 안이다", () => {
  const all = [...Object.entries(COUNTRY_PIN).filter(([c]) => c !== "AQ").map(([, p]) => p), ...Object.values(REGION_PIN).flatMap((r) => Object.values(r))];
  for (const [x, y] of all) assert.ok(x >= 0 && x <= MAP_W + 3 && y >= 0 && y <= MAP_H, `${x},${y}`);
  for (const [a, b, d, e] of Object.values(CONTINENT_VIEW)) { assert.ok(a < d && b < e); }
  assert.equal(FOOD_TYPES.every((x) => FOOD_PIN[x].path && FOOD_PIN[x].color), true);
});

test("핀 수의 합은 묶어도 · 지역으로 나눠도 그대로다", () => {
  const regions = Object.keys(REGION_PIN.IT).slice(0, 2).map((name) => ({ name, count: 3, main: "BAKE" as const }));
  const pins = [pin("IT", 10, regions), pin("FR", 7), pin("JP", 5)], sum = (a: { count: number }[]) => a.reduce((n, x) => n + x.count, 0);
  assert.equal(sum(mapSpots(pins, null, false)), 22);
  const near = mapSpots(pins, null, true);
  assert.equal(sum(near), 22);
  assert.ok(near.some((s) => s.region));
  const v = homeView(390, 420), cs = clusterSpots(near, v, 390, 420);
  assert.equal(sum(cs.flatMap((c) => c.items)), 22);
  assert.ok(cs.length < near.length, "세계 전체에서는 이탈리아와 프랑스가 묶인다");
  assert.equal(mapLabels(cs, null, null, true).length, cs.length);
});

test("대륙을 고르면 그 대륙 나라만", () => {
  const s = mapSpots([pin("IT", 1), pin("JP", 1)], "ASIA", false);
  assert.deepEqual(s.map((x) => x.code), ["JP"]);
  assert.ok(inContinent("IT", null) && inContinent("IT", "EUROPE") && !inContinent("IT", "ASIA"));
});

test("키워도 손가락 아래 자리는 그대로이고, 끝없이 커지거나 달아나지 않는다", () => {
  const w = 400, h = 300, v = fitView(CONTINENT_VIEW.EUROPE, w, h), at = (a: typeof v, x: number) => (x - a.x) / a.k;
  const z = zoomView(v, 1.5, 200, 150, w, h);
  assert.ok(Math.abs(at(v, 200) - at(z, 200)) < 1e-6);
  const far = clampView({ k: 1e9, x: 1e9, y: -1e9 }, w, h);
  assert.ok(far.k <= baseScale(w, h) * 60 + 1e-6 && far.x <= w / 2);
});

test("수 줄여 쓰기와 홍콩 이름", () => {
  assert.deepEqual([shortCount(999), shortCount(1000), shortCount(1316), shortCount(23431)], ["999", "1k", "1.3k", "23k"]);
  assert.equal(countryName.HK, "홍콩");
});
