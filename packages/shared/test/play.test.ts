import assert from "node:assert/strict";
import { test } from "node:test";
import { cluesSeen, guestStreak, puzzleShareText, type PuzzleState } from "../src/play.ts";

test("비회원 연속 기록은 서버 규칙과 같다", () => {
  const t = "2027-01-20";
  assert.equal(guestStreak(["2027-01-18", "2027-01-19", t], t).current, 3);
  assert.equal(guestStreak(["2027-01-18", "2027-01-19"], t).current, 2);
  assert.deepEqual(guestStreak(["2027-01-17", "2027-01-18", t], t), { current: 3, best: 3, played: 3, shieldUsed: true });
  assert.equal(guestStreak(["2027-01-14", "2027-01-16", "2027-01-17", "2027-01-19", t], t).current, 2);
  assert.equal(guestStreak(["2027-01-17"], t).current, 0);
  assert.equal(guestStreak([], t).played, 0);
});

test("공유문에는 정답이 없다", () => {
  const s: PuzzleState = { date: "2027-01-02", state: "WON", clues: [], total: 6, options: ["팟타이"], wrong: ["반미"], hints: 1, score: 65, triesLeft: 2, answer: { name: "팟타이", country: "TH", story: "" } };
  assert.equal(cluesSeen(s), 3);
  const x = puzzleShareText(s, { title: "솥담 오늘의 한 솥", result: "65점" }, "https://sotdam.vercel.app/");
  assert.equal(x, "솥담 오늘의 한 솥\n65점\n●●●○○○\nhttps://sotdam.vercel.app/");
  assert.ok(!x.includes("팟타이"));
});
