import { guestStreak, type PuzzleStreak } from "@sotdam/shared";
import { readJson, writeJson } from "./storage";

/** 비회원 구분용 임의 열쇠(개인정보 없음). 로그인하면 서버가 이 기기 기록을 계정으로 옮긴다 */
export function guestKey(): string {
  let k = readJson<string>("play.guest", "");
  if (!k) {
    k = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    writeJson("play.guest", k);
  }
  return k;
}
const DAYS = "play.days";
export function rememberPlayed(date: string) {
  const days = readJson<string[]>(DAYS, []);
  if (!days.includes(date)) writeJson(DAYS, [...days, date].slice(-400));
}
export const localStreak = (today: string): PuzzleStreak => guestStreak(readJson<string[]>(DAYS, []), today);
