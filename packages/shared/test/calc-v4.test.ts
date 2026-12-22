import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { waterAdjust, mashPh, sulfiteDose, primingSugar, doughPreset } from "../src/calc.ts";
import { FERMENT_STYLES, styleCheck } from "../src/styles.ts";

const zero = { ca: 0, mg: 0, na: 0, so4: 0, cl: 0, hco3: 0 };

test("물 미네랄 조정: 증류수 → 목표", () => {
  const target = { ca: 50, mg: 10, na: 15, so4: 100, cl: 50, hco3: 0 };
  const { saltsG, result } = waterAdjust(zero, target, 20);
  assert.equal(saltsG.bakingSoda, 0);
  assert.equal(saltsG.epsom, 2); // 10 / 98.6 × 20 = 2.03
  assert.ok(saltsG.gypsum > 0 && saltsG.calciumChloride >= 0);
  // 넣은 뒤 예상 농도: Mg·Na는 목표 근처, 칼슘을 채우느라 SO₄는 목표보다 조금 넘을 수 있음
  assert.ok(Math.abs(result.mg - 10) <= 1);
  assert.ok(result.so4 >= 98 && result.so4 <= 130);
  assert.ok(Math.abs(result.na - 15) <= 2);
  assert.ok(Math.abs(result.ca - 50) <= 2 && result.cl >= 48);
});

test("물 미네랄 조정: 이미 넘친 이온은 빼지 않음", () => {
  const source = { ca: 80, mg: 20, na: 30, so4: 200, cl: 80, hco3: 150 };
  const { saltsG, result } = waterAdjust(source, { ca: 50, mg: 10, na: 10, so4: 100, cl: 50, hco3: 50 }, 10);
  assert.deepEqual(saltsG, { gypsum: 0, calciumChloride: 0, epsom: 0, tableSalt: 0, bakingSoda: 0 });
  assert.deepEqual(result, source);
});

test("물 미네랄 조정: 칼슘만 모자라면 SO₄·Cl 비율로 고름", () => {
  const sulfate = waterAdjust(zero, { ...zero, ca: 50, so4: 10, cl: 5 }, 10);
  const chloride = waterAdjust(zero, { ...zero, ca: 50, so4: 5, cl: 10 }, 10);
  assert.ok(sulfate.saltsG.gypsum > sulfate.saltsG.calciumChloride);
  assert.ok(chloride.saltsG.calciumChloride > chloride.saltsG.gypsum);
});

test("당화 pH 추정", () => {
  assert.equal(mashPh(0, 6, 5, 15), 5.71);
  assert.ok(mashPh(0, 80, 5, 15) < 5.3); // 진한 몰트가 많으면 낮아짐
  assert.ok(mashPh(150, 6, 5, 15) > mashPh(0, 6, 5, 15)); // 알칼리도가 높으면 올라감
  assert.ok(mashPh(100, 6, 5, 20) > mashPh(100, 6, 5, 10)); // 물이 많을수록 알칼리도 영향 큼
  assert.equal(mashPh(5000, 0, 1, 3), 6.5); // 범위 자르기
});

test("아황산 투입량", () => {
  assert.deepEqual(sulfiteDose(20, 50), { kmetaG: 1.74 }); // 20 × 50 / 1000 / 0.576 = 1.736
  assert.deepEqual(sulfiteDose(0, 50), { kmetaG: 0 });
});

test("병입 탄산 설탕", () => {
  assert.deepEqual(primingSugar(20, 20, 2.4), { sugarG: 118 });
  assert.ok(primingSugar(20, 4, 2.4).sugarG < primingSugar(20, 20, 2.4).sugarG); // 찬 맥주는 CO₂가 더 녹아 있음
  assert.deepEqual(primingSugar(20, 20, 0.5), { sugarG: 0 });
});

test("반죽 프리셋", () => {
  const pizza = doughPreset("PIZZA", 500);
  assert.equal(pizza[0].grams, 500);
  assert.equal(pizza.find((x) => x.name === "물")!.grams, 315);
  assert.equal(pizza.find((x) => x.name.includes("이스트"))!.grams, 1.5);
  for (const k of ["BAGEL", "BAGUETTE", "SHOKUPAN"] as const) assert.ok(doughPreset(k, 1000).length >= 4);
  assert.equal(doughPreset("BAGUETTE", 1000).find((x) => x.name === "물")!.grams, 700);
});

test("스타일 가이드: 서버 JSON과 같은 값", () => {
  const url = new URL("../../../apps/api/src/main/resources/seed/ferment-styles.json", import.meta.url);
  const server = JSON.parse(readFileSync(url, "utf8"));
  assert.deepEqual(FERMENT_STYLES, server);
  const codes = new Set(FERMENT_STYLES.map((s) => s.code));
  assert.equal(codes.size, FERMENT_STYLES.length);
  for (const s of FERMENT_STYLES) {
    assert.ok(s.og[0] <= s.og[1] && s.fg[0] <= s.fg[1] && s.abv[0] <= s.abv[1], s.code);
    assert.ok(s.description.includes("솥담 자체 기준"), s.code);
  }
});

test("스타일 범위 비교", () => {
  const pale = FERMENT_STYLES.find((s) => s.code === "PALE_ALE")!;
  assert.deepEqual(styleCheck(pale, { og: 1.05, fg: 1.02, abv: 4 }), { og: "IN", fg: "HIGH", abv: "LOW" });
  const kimchi = FERMENT_STYLES.find((s) => s.kind === "KIMCHI")!;
  assert.deepEqual(styleCheck(kimchi, { og: 1.05 }), { og: undefined, fg: undefined, abv: undefined });
});

test("장보기 재료가 냉장고에 있나", async () => {
  const { pantryHas } = await import("../src/calc.ts");
  assert.equal(pantryHas("대파", ["대파"]), true);
  assert.equal(pantryHas("대파 흰 부분", ["대파"]), true);
  assert.equal(pantryHas("양파", ["파"]), false);
  assert.equal(pantryHas("달걀", ["두부", "김치"]), false);
  assert.equal(pantryHas("Olive oil", ["olive  OIL"]), true);
});
