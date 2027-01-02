import * as Crypto from "expo-crypto";
import { guestStreak, type PuzzleStreak } from "@sotdam/shared";
import { keys, readJson, writeJson } from "./storage";

/** 비회원 구분용 임의 열쇠(개인정보 없음). 로그인하면 서버가 이 기기 기록을 계정으로 옮긴다 */
let making: Promise<string> | null = null;
export function guestKey(): Promise<string> {
  making ??= (async () => {
    let k = await readJson<string>(keys.playGuest, "");
    if (!k) {
      k = Crypto.randomUUID();
      await writeJson(keys.playGuest, k);
    }
    return k;
  })();
  return making;
}

/** 끝까지 푼 날(비회원 연속 기록용) */
export async function rememberPlayed(date: string) {
  const days = await readJson<string[]>(keys.playDays, []);
  if (!days.includes(date)) await writeJson(keys.playDays, [...days, date].slice(-400));
}
export const localStreak = async (today: string): Promise<PuzzleStreak> => guestStreak(await readJson<string[]>(keys.playDays, []), today);
