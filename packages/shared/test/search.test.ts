import { test } from "node:test";
import assert from "node:assert/strict";
import { addRecentSearch, parseRecentSearches, removeRecentSearch, searchMatchRange, splitSearchMatch, toJamo, cleanSearchTerm } from "../src/search.ts";

test("최근 검색어: 같은 말은 앞으로, 15개까지", () => {
  let l = addRecentSearch([], "김치찌개", 1);
  l = addRecentSearch(l, "된장", 2);
  l = addRecentSearch(l, "김치 찌개", 3);
  assert.deepEqual(l.map((x) => x.q), ["김치 찌개", "된장"]);
  for (let i = 0; i < 30; i++) l = addRecentSearch(l, "말" + i, i);
  assert.equal(l.length, 15);
  assert.equal(addRecentSearch(l, "   ").length, 15);
  assert.deepEqual(removeRecentSearch([{ q: "Tofu", at: 1 }], "tofu"), []);
  assert.deepEqual(parseRecentSearches(["a", { q: "b", at: 2 }, 3, null, "A"]).map((x) => x.q), ["a", "b"]);
  assert.deepEqual(parseRecentSearches("broken"), []);
  assert.equal(cleanSearchTerm("  김치\n\t찌개 "), "김치 찌개");
});

test("검색어 자리: 그대로 · 띄어쓰기 · 초성 · 입력 중인 글자 · 영어", () => {
  assert.equal(toJamo("닭"), "ㄷㅏㄹㄱ");
  assert.deepEqual(searchMatchRange("돼지 김치찌개", "김치"), [3, 5]);
  assert.deepEqual(searchMatchRange("김치 찌개", "치찌"), [1, 4]);
  assert.deepEqual(searchMatchRange("김치볶음밥", "ㅂㅇㅂ"), [2, 5]);
  assert.deepEqual(searchMatchRange("김치볶음밥", "김ㅊ"), [0, 2]);
  assert.deepEqual(searchMatchRange("닭갈비", "달"), [0, 1]);
  assert.deepEqual(searchMatchRange("Kimchi Fried Rice", "fried r"), [7, 14]);
  assert.equal(searchMatchRange("된장국", "김"), null);
  assert.deepEqual(splitSearchMatch("Tofu stew", "TOFU"), ["", "Tofu", " stew"]);
});
