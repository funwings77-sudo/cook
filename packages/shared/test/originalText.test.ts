import assert from "node:assert/strict";
import { test } from "node:test";
import { originalText } from "../src/v6.ts";

const base = { slug: "pub-wb-pancake", steps: [1, 2], original: { language: "en", title: "Pancake", ingredients: [], steps: ["1. **Mix** the [batter](/b).<br>", "Fry <7 minutes."] } };

test("짝이 맞는 자료의 원문은 표시를 떼고 단계 글로 쓴다", () => {
  const x = originalText(base, "en");
  assert.equal(x?.source, "ORIGINAL");
  assert.deepEqual(x?.steps.map((s) => s.text), ["Mix the batter.", "Fry <7 minutes."]);
});

test("말 · 단계 수가 다르거나, 잠겼거나, 짝을 확인하지 않은 자료면 쓰지 않는다", () => {
  assert.equal(originalText(base, "it"), undefined);
  assert.equal(originalText({ ...base, steps: [1] }, "en"), undefined);
  assert.equal(originalText({ ...base, locked: true }, "en"), undefined);
  assert.equal(originalText({ ...base, slug: "pub-us-usda-cornmeal-pancakes" }, "en"), undefined);
  assert.equal(originalText({ ...base, slug: "pub-wd-based-apple-chicken" }, "en"), undefined);
  assert.equal(originalText({ ...base, original: undefined }, "en"), undefined);
});
