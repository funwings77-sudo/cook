import test from "node:test";
import assert from "node:assert/strict";
import "../../../tools/scenes/resolve-ts.mjs";
const { SCENE_ARTS, STEP_ACTION_LABEL, sceneSpots, sceneSvg, stepScene } = await import("../src/stepScene.ts");

const ing = (...names: string[]) => names.map((n) => ({ name: n, household: "1개" }));
const acts = (text: string, names: string[] = [], prev: string[] = []) => stepScene(text, ing(...names), prev).panels.map((p) => p.action);

test("동작을 하는 순서대로 칸으로 나눈다", () => {
  const s = stepScene("새송이버섯은 굵게 채썬 후 달군 프라이팬에 기름을 두르고 노릇하게 볶는다.", ing("새송이버섯", "올리브유"));
  assert.deepEqual(s.panels.map((p) => p.action), ["CUT", "STIRFRY"]);
  assert.deepEqual(s.panels[0].foods.map((f) => f.name), ["새송이버섯"]);
  assert.deepEqual(s.panels[1].foods.map((f) => f.name), ["올리브유"]);
});
test("이미 끝난 꾸밈말 · 하지 않는 일은 동작이 아니다", () => {
  assert.deepEqual(acts("볶은 고기를 접시에 담는다."), ["PLATE"]);
  assert.deepEqual(acts("꼬치에 재료를 번갈아 끼워 구워요."), ["PAN"]);
  assert.deepEqual(acts("물이 탁해지지 않을 때까지 씻어요."), ["WASH"]);
  assert.deepEqual(acts("냉동 시금치를 넣어요.", ["냉동 시금치"]), ["ADD"]);
});
test("불 · 온도 · 시간 · 다 된 모습", () => {
  const s = stepScene("약한 불에서 양파가 투명해질 때까지 5~7분 볶아요.", ing("양파"));
  assert.equal(s.heat, 1);
  assert.deepEqual(s.time, { from: 5, to: 7, unit: "m" });
  assert.equal(s.until, "양파가 투명해질 때까지");
  assert.equal(stepScene("가끔 저으며 2~3분 부드러워질 때까지 볶아요.").until, "부드러워질 때까지");
  assert.deepEqual(acts("오븐을 230°C로 데워요."), ["PREHEAT"]);
  assert.equal(stepScene("오븐을 200°C로 예열해요.").temperature, "200°C");
});
test("재료 이름이 다른 낱말 속에 있으면 붙이지 않는다", () => {
  assert.deepEqual(stepScene("고추장을 넣어요.", ing("고추")).foods, []);
  assert.deepEqual(stepScene("대두유를 두르고 달걀노른자를 부쳐요.", ing("두유", "계란")).foods.map((f) => f.name), ["계란"]);
});
test("재료가 안 적힌 단계는 앞에서 쓰던 재료를 그림에만 얹는다", () => {
  const s = stepScene("노릇하게 구워요.", ing("닭고기"), ["닭고기를 밑간해요."]);
  assert.deepEqual(s.foods, []);
  assert.deepEqual(s.panels[0].carry.map((f) => f.name), ["닭고기"]);
});
test("모든 재료 · 최대 세 칸 · 모든 그림이 그려진다", () => {
  assert.equal(stepScene("모든 재료를 볼에 넣고 섞어요.", ing("밀가루", "물", "소금")).foods.length, 3);
  assert.ok(acts("무를 씻어 껍질을 벗기고 썬 뒤 소금에 절여 물기를 빼고 양념에 버무려 그릇에 담아요.", ["무"]).length <= 3);
  for (const a of SCENE_ARTS) assert.match(sceneSvg(a, 2), /^<svg.*<\/svg>$/);
  for (const v of Object.values(STEP_ACTION_LABEL)) assert.ok(v);
  assert.ok(sceneSpots(stepScene("당근과 감자를 썰어요.", ing("당근", "감자")).panels[0]).length === 2);
});
