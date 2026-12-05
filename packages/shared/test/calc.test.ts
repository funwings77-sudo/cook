import { test } from "node:test";
import assert from "node:assert/strict";
import { abvFromGravity, bakersPercent, makgeolliRatio, matchesQuery, safetyCheck, scaleGrams, waterTempForDDT } from "../src/calc.ts";

test("비중 → 도수", () => assert.equal(abvFromGravity(1.05, 1.01), 5.3));
test("베이커스 퍼센트", () => assert.deepEqual(bakersPercent(500, { water: 350, salt: 10 }), { water: 70, salt: 2 }));
test("인분 조절 반올림", () => { assert.equal(scaleGrams(5, 2, 3), 7.5); assert.equal(scaleGrams(200, 2, 3), 300); });
test("희망 반죽 온도", () => assert.equal(waterTempForDDT(26, 24, 22, 2), 30));
test("막걸리 배합과 경고", () => {
  const r = makgeolliRatio(1000);
  assert.equal(r.nurukG, 100); assert.equal(r.waterG, 1200); assert.equal(r.warnings.length, 0);
  assert.equal(makgeolliRatio(1000, 30).warnings.length, 1);
});
test("초성 검색", () => { assert.ok(matchesQuery("김치볶음밥", "ㄱㅊㅂㅇㅂ")); assert.ok(!matchesQuery("된장찌개", "ㄱㅊ")); });
test("안전 검사: 독성 원료·증류 차단", () => {
  assert.equal(safetyCheck(["매실 1kg", "소주"]).ok, true);
  assert.equal(safetyCheck(["초오 10g"]).ok, false);
  assert.equal(safetyCheck(["막걸리를 증류해요"]).ok, false);
});
