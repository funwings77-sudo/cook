import type { PantryEntry, PantryZone } from "@sotdam/shared";
import { COMMON_SEASONINGS, localized, tk } from "@sotdam/shared";
import { api } from "./api";
import { readJson, writeJson } from "./storage";
import { groupOf } from "@/app/kitchen/ingredients";

/** v5 냉장고(두는 곳·양·기한) 도우미 — 화면 두 곳(내 주방, 지금 만들 수 있는 요리)이 같이 쓴다. */
export const ZONES: PantryZone[] = ["FRIDGE", "FREEZER", "ROOM", "SEASONING"];
export const zoneLabel: Record<PantryZone, string> = localized({ FRIDGE: "냉장고", FREEZER: "냉동실", ROOM: "실온", SEASONING: "양념" });
export const zoneEmoji: Record<PantryZone, string> = { FRIDGE: "🧊", FREEZER: "❄️", ROOM: "🧺", SEASONING: "🧂" };
export const UNITS: NonNullable<PantryEntry["unit"]>[] = [tk("개"), "g", "kg", "ml", "L", tk("큰술"), tk("작은술"), tk("컵"), tk("줌"), tk("모"), tk("대"), tk("쪽")];

/** 이름만 알 때 두는 곳 어림(사용자가 바꿀 수 있음) */
export function guessZone(name: string): PantryZone {
  if ((COMMON_SEASONINGS as readonly string[]).includes(name)) return "SEASONING";
  const g = groupOf(name);
  if (g === "양념") return "SEASONING";
  if (g === "곡물·면·빵" && name !== "밥" && name !== "떡") return "ROOM";
  return "FRIDGE";
}

/** 서버에 보낼 모양만 남긴다(빈 값은 뺀다). */
export function cleanEntry(e: PantryEntry): PantryEntry {
  const out: PantryEntry = { name: e.name, zone: e.zone };
  if (e.slug) out.slug = e.slug;
  if (e.qty !== undefined && e.qty !== null && !Number.isNaN(e.qty) && e.qty > 0) { out.qty = e.qty; if (e.unit) out.unit = e.unit; }
  if (e.bestBefore) out.bestBefore = e.bestBefore;
  return out;
}

/**
 * 내 냉장고 불러오기: v5 entries가 아직 안 되면 예전 이름 목록(pantry.get)으로 대신한다.
 */
export async function loadPantryEntries(): Promise<{ entries: PantryEntry[]; legacy: boolean }> {
  try {
    return { entries: await api.pantry.entries(), legacy: false };
  } catch (e) {
    const names = await api.pantry.get().catch(() => { throw e; });
    return { entries: names.map((name) => ({ name, zone: guessZone(name) })), legacy: true };
  }
}

/** 저장: entries가 안 되면 이름 목록으로라도 저장한다(예전 화면과 같은 데이터). */
export async function savePantryEntries(items: PantryEntry[]): Promise<PantryEntry[]> {
  const clean = items.map(cleanEntry);
  try {
    return await api.pantry.saveEntries(clean);
  } catch (e) {
    const names = [...new Set(clean.map((x) => x.name))];
    await api.pantry.set(names).catch(() => { throw e; });
    return clean;
  }
}

/** 받침이 있으면 a(을·이·과), 없으면 b(를·가·와) */
export function josa(word: string, a: string, b: string): string {
  const ch = word.trim().slice(-1);
  const c = ch.charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return `${a}(${b})`;
  return c % 28 ? a : b;
}

/** 오늘부터 며칠 남았는지(YYYY-MM-DD) */
export function daysLeft(date?: string): number | null {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 86400000);
}

/** 로그인하지 않았을 때 이 기기에 적어 둔 냉장고(냉장고털기 화면이 쓴다) */
const LOCAL_PANTRY_KEY = "cookNowItems";
export const loadLocalPantry = (): PantryEntry[] => readJson<PantryEntry[]>(LOCAL_PANTRY_KEY, []).map(cleanEntry);
export const saveLocalPantry = (items: PantryEntry[]) => writeJson(LOCAL_PANTRY_KEY, items.map(cleanEntry));
