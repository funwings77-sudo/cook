import test from "node:test";
import assert from "node:assert/strict";
import "../../../tools/scenes/resolve-ts.mjs";
const { showsAsWritten, cookPlan, cookPlace, cardText, resolveRefs } = await import("../src/cookPlan.ts");
const { isRealRecipe, licenseLink } = await import("../src/v6.ts");
const { cookAmount } = await import("../src/cookAmount.ts");
const { clausesOf, politeEnd, sentencesOf, toYo } = await import("../src/koVerb.ts");

const step = (text: string, more = {}) => ({ order: 1, text, needs: [], safety: [], ...more }) as any;
const recipe = (ings: [string, string, number?][], steps: any[]) => ({ ingredients: ings.map(([name, household, grams]) => ({ name, household, grams })), steps }) as any;

test("어간을 '~해요'로 바르게 맺는다", () => {
  const cases: Record<string, string> = { 끓이: "끓여요", 굽: "구워요", 자르: "잘라요", 누르: "눌러요", 붓: "부어요", 젓: "저어요", 담그: "담가요", 끄: "꺼요", 썰: "썰어요", 볶: "볶아요", 치대: "치대요", 나누: "나눠요", 따르: "따라요", 되: "돼요", 씹: "씹어요" };
  for (const [a, b] of Object.entries(cases)) assert.equal(toYo(a), b);
  assert.equal(politeEnd("얇게 썬다."), "얇게 썰어요.");
  assert.equal(politeEnd("양념을 끼얹는다."), "양념을 끼얹어요.");
  assert.equal(politeEnd("뜸을 들인 뒤 섞어준다."), "뜸을 들인 뒤 섞어요.");
  assert.equal(politeEnd("소금은 적당량."), "소금은 적당량.");
});

test("한 화면에 한 동작: 이은 말을 끊고 '무엇을'을 이어 준다", () => {
  const food = (s: string) => /감자|양파|고구마순|소금|면/.test(s);
  assert.deepEqual(clausesOf("감자는 껍질을 벗기고 4등분한다.", food), ["감자는 껍질을 벗겨요.", "감자는 4등분해요."]);
  assert.deepEqual(clausesOf("냄비에 기름을 달구고 고구마순을 넣어 살짝 볶은 뒤, 육수를 부어 끓인다.", food), ["냄비에 기름을 달궈요.", "고구마순을 넣어 살짝 볶아요.", "육수를 부어 끓여요."]);
  // 꾸미는 말 · 상태 · 하지 말라는 말은 끊지 않는다
  assert.equal(clausesOf("소금을 넣고 삶은 물에 면을 담근다.", food).length, 1);
  assert.equal(clausesOf("겉은 바삭하고 속은 촉촉하게 굽는다.", food).length, 1);
  assert.equal(clausesOf("뒤집지 말고 그대로 굽는다.", food).length, 1);
  assert.deepEqual(sentencesOf("1.5컵을 붓는다. 끓인다(약 3분. 중불)."), ["1.5컵을 붓는다.", "끓인다(약 3분. 중불)."]);
});

test("분량을 g · ml 로도 알려 준다", () => {
  assert.equal(cookAmount({ name: "간장", household: "2큰술", grams: 33 }).exact, "약 30ml · 33g");
  assert.equal(cookAmount({ name: "설탕", household: "2큰술", grams: 25.5 }).exact, "약 26g · 30ml");
  assert.equal(cookAmount({ name: "물", household: "6컵", grams: 1200 }).exact, "약 1.2L");
  assert.equal(cookAmount({ name: "간장", household: "4g", grams: 4 }).exact, "약 3/4작은술"); // 저울이 없어도 되게
  assert.equal(cookAmount({ name: "우유", household: "2컵(480ml)", grams: 480 }).exact, undefined); // 적힌 값을 다시 셈하지 않는다
  assert.match(cookAmount({ name: "소금", household: "약간" }).how!, /0\.5g/);
  assert.equal(cookAmount({ name: "양파", household: "1개", grams: 200 }, 2).main, "2개");
  assert.equal(cookAmount({ name: "양파", household: "1개", grams: 200 }, 2).exact, "약 400g");
});

test("재료 재기 → 손질 → 양념 → 조리 순서로 만든다", () => {
  const r = recipe([["돼지갈비", "1.2kg", 1200], ["양파", "1개", 200], ["간장", "3큰술", 50], ["설탕", "1큰술", 13], ["식용유", "1큰술", 14]],
    [step("양파는 껍질을 벗기고 채 썬다.", { safety: ["KNIFE"] }), step("팬에 식용유를 두르고 돼지갈비를 넣어 중불에서 20분 굽는다. 양념을 넣고 10분 조린다.", { safety: ["FIRE"], timerSeconds: 1200 })]);
  const p = cookPlan(r);
  assert.deepEqual(p.map((c) => c.kind), ["GATHER", "PREP", "SEASON", "SEASON", "STEP", "STEP", "STEP", "STEP", "STEP", "STEP"]);
  assert.equal(p[0].items.length, 5);
  const sauce = p.find((c) => c.mix)!;
  assert.deepEqual(sauce.items.map((x) => x.food.name), ["간장", "설탕"]);
  const steps = p.filter((c) => c.kind === "STEP");
  assert.deepEqual(steps[4].foods.map((f) => f.name), ["간장", "설탕"]); // "양념을 넣고"
  assert.deepEqual(steps.map((c) => c.step.timerSeconds), [undefined, undefined, undefined, 1200, undefined, 600]);
  assert.ok(steps[0].step.safety.includes("KNIFE") && !steps[5].step.safety.includes("KNIFE"));
  assert.ok(steps.every((c) => c.lines.length));
  assert.equal(new Set(p.map((c) => c.id)).size, p.length);
});

test("나누어도 안전 표시 · 타이머 · 사진은 사라지지 않는다", () => {
  const p = cookPlan(recipe([["콩", "1컵"]], [step("콩을 씻고 그릇에 담는다.", { safety: ["RAW_MEAT", "KNIFE", "HOT"], timerSeconds: 300, imageUrl: "a.jpg" })])).filter((c) => c.kind === "STEP");
  for (const tag of ["RAW_MEAT", "KNIFE", "HOT"]) assert.ok(p.some((c) => c.step.safety.includes(tag as any)), tag);
  assert.equal(p.filter((c) => c.step.timerSeconds === 300).length, 1);
  assert.equal(p.filter((c) => c.step.imageUrl).length, 1);
});

test("앞 단계를 가리키는 숫자를 풀어 쓴다", () => {
  assert.deepEqual(resolveRefs("2를 넣고 볶는다.", 4), { text: "2단계에서 만든 것을 넣고 볶는다.", steps: [2] });
  assert.deepEqual(resolveRefs("②와 ③의 재료를 넣는다.", 4).steps, [2, 3]);
  assert.equal(resolveRefs("소금 2를 넣고 9를 붓는다.", 1).text, "소금 2를 넣고 9를 붓는다."); // 아직 없는 단계
  assert.deepEqual(resolveRefs("1.5를 넣는다.", 6).steps, []);
});

test("번역 화면은 문장 수가 같을 때만 나누고, 저장한 자리를 찾는다", () => {
  const r = recipe([["콩", "1컵"]], [step("콩을 씻는다. 콩을 삶는다."), step("담는다.")]);
  const two = cookPlan(r, { sentenceCounts: [2, 1] }).filter((c) => c.kind === "STEP");
  assert.deepEqual(two.map((c) => cardText(c, c.stepIndex ? "Serve." : "Wash the beans. Boil them.")), ["Wash the beans.", "Boil them.", "Serve."]);
  assert.equal(cookPlan(r, { sentenceCounts: [1, 1] }).filter((c) => c.kind === "STEP").length, 2);
  const all = cookPlan(r);
  assert.equal(all[cookPlace(all, { step: 1, total: 2 }, 2)].stepIndex, 1); // 예전 저장(단계 번호)
  assert.equal(cookPlace(all, { step: 2, total: all.length }, 2), 2);
  assert.equal(cookPlan(r, { stepsOnly: true })[0].kind, "STEP");
});

test("글과 어긋나는 안내를 하지 않는다", () => {
  const cards = (ings: [string, string, number?][], ...texts: string[]) => cookPlan(recipe(ings, texts.map((x) => step(x)))).filter((c) => c.kind === "STEP");
  const keys = (c: any) => c.lines.map((l: any) => l.key).join(" ");
  // 글에 적힌 불이 먼저
  const mid = cards([["물", "1컵"]], "중불에 올려 뭉근히 끓여요.")[0];
  assert.equal(mid.scene!.heat, 2);
  assert.ok(!/약한 불/.test(keys(mid)));
  // 냄비에서 이어 익히면 냄비
  assert.deepEqual(cards([["소고기", "200g"]], "냄비에 소고기와 물을 넣어요.", "20분 익혀요.").at(-1)!.tools, ["냄비"]);
  assert.deepEqual(cards([["돼지고기", "200g"]], "팬에 돼지고기를 구워요. 잘 섞어요.").at(-1)!.tools, ["프라이팬", "주걱"]);
  assert.ok(cards([["밀가루", "1컵"]], "냄비에 물을 끓여요.", "볼에 밀가루를 담아요.", "잘 섞어요.").at(-1)!.tools.includes("큰 그릇"));
  // 씻으려고 주무르는 것은 반죽이 아니다
  assert.ok(!/치대요/.test(keys(cards([["낙지", "2마리"]], "낙지를 밀가루로 주물러 씻어요.")[0])));
  // 절구 · 강판은 믹서가 아니다
  assert.deepEqual(cards([["깨", "1큰술"]], "깨를 절구에 갈아요.")[0].tools, ["절구"]);
  assert.deepEqual(cards([["무", "100g"]], "무를 강판에 갈아요.")[0].tools, ["강판"]);
  // 육수를 내는 것은 상에 내는 것이 아니다
  assert.ok(!cards([["다시마", "1장"]], "머리와 뼈로 육수 2컵을 내요.")[0].tools.includes("담을 그릇"));
  assert.ok(cards([["밥", "1공기"]], "밥과 함께 내요.")[0].tools.includes("담을 그릇"));
});

test("육수용 양파에 양념용 다진양파 분량을 붙이지 않는다", () => {
  const c = cookPlan(recipe([["다진양파", "2큰술", 30], ["다진마늘", "1큰술", 15], ["갈비", "1kg"]], [step("냄비에 양파, 통마늘을 넣고 끓여요."), step("갈비에 다진양파와 다진마늘을 넣어 버무려요.")])).filter((x) => x.kind === "STEP");
  assert.deepEqual(c[0].foods.map((f) => f.name), []);
  assert.deepEqual(c.at(-1)!.foods.map((f) => f.name).sort(), ["갈비", "다진마늘", "다진양파"]);
  const d = cookPlan(recipe([["다진양파", "2큰술", 30]], [step("냄비에 찬물, 양파, 통마늘을 넣고 끓여요."), step("양념을 넣어요.")])).filter((x) => x.kind === "STEP");
  assert.ok(!d[0].foods.length);
  const e = cookPlan(recipe([["다진 양파", "2큰술", 30]], [step("팬에 양파를 볶아요.")])).filter((x) => x.kind === "STEP");
  assert.equal(e[0].foods.length, 1); // 달리 부르는 곳이 없으면 그대로 잇는다
});

test("실물 레시피는 적힌 단계 그대로: 나누지 않고 만든 것을 붙이지 않는다", () => {
  const texts = ["양파는 껍질을 벗기고 채 썬다. 물에 담근다.", "1을 넣고 팬에 10분 볶는다."];
  const r = recipe([["양파", "1개", 200], ["간장", "1큰술", 15], ["설탕", "1큰술", 13]],
    [step(texts[0], { imageUrl: "a.webp", safety: ["KNIFE"] }), step(texts[1], { imageUrl: "b.png#ai", loopVideoUrl: "c.mp4#ai", timerSeconds: 600 })]);
  const p = cookPlan(r, { asWritten: true, sentenceCounts: [2, 1] });
  assert.deepEqual(p.map((c) => c.kind), ["GATHER", "STEP", "STEP"]);
  assert.equal(p[0].items.length, 3);
  assert.deepEqual(p.slice(1).map((c) => c.step.text), texts);
  assert.ok(p.every((c) => !c.scene && !c.lines.length && !c.tools.length));
  assert.deepEqual(p.slice(1).map((c) => c.step.imageUrl), ["a.webp", undefined]);
  assert.equal(p[2].step.loopVideoUrl, undefined);
  assert.equal(p[2].step.timerSeconds, 600);
  assert.ok(p[1].step.safety.includes("KNIFE"));
  assert.equal(p[1].foods[0].name, "양파");
  assert.equal(cardText(p[1], "Peel. Soak."), "Peel. Soak.");
  assert.equal(cookPlan(r, { asWritten: true, stepsOnly: true })[0].kind, "STEP");
  assert.deepEqual([{ kind: "PUBLIC_DATA" }, { kind: "OPEN_LICENSE" }, { kind: "SOTDAM" }, undefined].map((source) => isRealRecipe({ source } as any)), [true, true, false, false]);
});

test("적힌 그대로 보여 주는 레시피: 실물 레시피 또는 사람이 단계 사진을 올린 레시피", () => {
  const show = (kind: string | undefined, ...imgs: (string | undefined)[]) => showsAsWritten({ source: kind ? { kind } : undefined, steps: imgs.map((imageUrl) => ({ imageUrl })) } as any);
  assert.equal(show(undefined, undefined, "/uploads/a.jpg"), true);
  assert.equal(show("SOTDAM", "/uploads/a.jpg"), true);
  assert.equal(show(undefined, "/files/a.png#ai", undefined), false);
  assert.equal(show(undefined, undefined), false);
  assert.equal(show("PUBLIC_DATA", undefined), true);
});

test("라이선스마다 맞는 주소로 잇는다", () => {
  assert.equal(licenseLink("CC BY-SA 4.0 — 솥담이 옮긴 이 레시피도"), "https://creativecommons.org/licenses/by-sa/4.0/deed.ko");
  assert.equal(licenseLink("CC BY 3.0 — 출처를 밝히면"), "https://creativecommons.org/licenses/by/3.0/deed.ko");
  assert.match(licenseLink("Open Government Licence v3.0")!, /nationalarchives/);
  assert.equal(licenseLink("공공데이터 이용허락범위 제한 없음(출처 표시)"), undefined);
});
