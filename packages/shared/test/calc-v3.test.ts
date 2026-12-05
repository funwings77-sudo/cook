import { test } from "node:test";
import assert from "node:assert/strict";
import { toGrams, parseAmount, bakersFormula, scaleFormula, changeHydration, bulkFermentHours, hydrometerCorrection, potentialAbv, sugarForAbv, sugarBreak, nutrientSchedule, brinePercent, saltForBrine, multiStageBrew, starterFeed } from "../src/calc.ts";

test("계량 변환", () => {
  assert.equal(toGrams(1, "컵"), 200);
  assert.equal(toGrams(2, "큰술", { "큰술": 8 }), 16);
  assert.equal(toGrams(1, "줌"), null);
  assert.deepEqual(parseAmount("1과 1/2컵"), { amount: 1.5, unit: "컵" });
  assert.deepEqual(parseAmount("200g"), { amount: 200, unit: "g" });
});
test("베이커스 포뮬러·수화율", () => {
  const items = [{ name: "강력분", grams: 450 }, { name: "통밀가루", grams: 50 }, { name: "물", grams: 350 }, { name: "스타터", grams: 100 }, { name: "소금", grams: 10 }];
  const f = bakersFormula(items)!;
  assert.equal(f.flourG, 550);
  assert.equal(f.hydrationPct, 72.7); // (350+50)/550
  assert.equal(scaleFormula(items, { doughG: 480 })[0].grams, 225);
  const h = changeHydration(items, 80);
  assert.equal(bakersFormula(h)!.hydrationPct, 80);
});
test("발효·양조", () => {
  assert.equal(bulkFermentHours(24).hours, 5);
  assert.ok(bulkFermentHours(19).hours > 6.5);
  assert.ok(Math.abs(hydrometerCorrection(1.050, 20) - 1.05) < 0.0002);
  assert.ok(hydrometerCorrection(1.050, 30) > 1.050);
  assert.equal(potentialAbv(170, 1), 11);
  assert.ok(Math.abs(sugarForAbv(11, 1) - 170) <= 1);
  assert.deepEqual(sugarBreak(1.090, 1.060), { breakAt: 1.06, reached: true });
  assert.equal(nutrientSchedule(1.100, 4).additions.length, 4);
  assert.equal(brinePercent(100, 900), 10);
  assert.equal(saltForBrine(900, 10), 100);
  const s = multiStageBrew(3000, 3);
  assert.deepEqual(s.steps.map((x) => x.riceG), [500, 1000, 1500]);
  assert.equal(s.steps[0].nurukG, 300);
  assert.deepEqual(starterFeed(50, [1, 2, 2]), { starterG: 50, flourG: 100, waterG: 100 });
});
