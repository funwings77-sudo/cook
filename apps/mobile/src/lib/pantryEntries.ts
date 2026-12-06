import { useEffect, useState } from "react";
import { COMMON_SEASONINGS, type Allergen, type CookingMethod, type Course, type Diet, type PantryEntry, type PantryZone } from "@sotdam/shared";
import { localized, tk } from "@sotdam/shared";
import { api } from "./api";
import { pantryStore } from "./offline";
import { sessionStore } from "./session";
import { createPersistedStore, useStore } from "./store";

/**
 * v5 내 냉장고(두는 곳·양·기한까지). 기기에 먼저 저장하고, 로그인이면 잠시 뒤 서버에 보낸다.
 * 예전 이름 목록(pantryStore)과 늘 같은 이름을 갖도록 맞춘다(검색 "가진 재료로"·AI 추천이 그걸 쓴다).
 */
export const pantryEntriesStore = createPersistedStore<PantryEntry[]>("sotdam.pantry.entries.v5", []);

export type CookNowOptions = {
  servings?: number;
  maxMinutes?: number;
  allowSubstitutes: boolean;
  maxMissing: number;
  exclude: string[];
  diets: Diet[];
  allergenFree: Allergen[];
  includeInventory: boolean;
  assumeBasics: boolean;
  course?: Course; // v6 음식 종류
  cookingMethod?: CookingMethod; // v6 조리법
};
export const DEFAULT_COOKNOW_OPTIONS: CookNowOptions = {
  allowSubstitutes: true,
  maxMissing: 2,
  exclude: [],
  diets: [],
  allergenFree: [],
  includeInventory: true,
  assumeBasics: true,
};
export const cookNowOptionsStore = createPersistedStore<CookNowOptions>("sotdam.cooknow.options.v5", DEFAULT_COOKNOW_OPTIONS);

export const ZONES: { key: PantryZone; label: string; icon: "snow-outline" | "cube-outline" | "home-outline" | "flask-outline" }[] = [
  { key: "FRIDGE", label: tk("냉장고"), icon: "cube-outline" },
  { key: "FREEZER", label: tk("냉동실"), icon: "snow-outline" },
  { key: "ROOM", label: tk("실온"), icon: "home-outline" },
  { key: "SEASONING", label: tk("양념"), icon: "flask-outline" },
];
export const zoneLabel: Record<PantryZone, string> = localized({ FRIDGE: "냉장고", FREEZER: "냉동실", ROOM: "실온", SEASONING: "양념" });

const SEASONING_SET = new Set<string>(COMMON_SEASONINGS);
const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
export const guessZone = (name: string, fallback: PantryZone = "FRIDGE"): PantryZone => (SEASONING_SET.has(name.trim()) ? "SEASONING" : fallback);

export const useEntries = () => useStore(pantryEntriesStore, (s) => s);
export const useCookNowOptions = () => useStore(cookNowOptionsStore, (s) => s);

/** 이름 목록(예전 방식)도 같이 맞춘다. */
function syncLegacy(list: PantryEntry[]) {
  const names = Array.from(new Set(list.map((e) => e.name)));
  const prev = pantryStore.get();
  if (prev.length !== names.length || prev.some((n, i) => n !== names[i])) pantryStore.set(names);
}

export function setEntries(next: PantryEntry[] | ((prev: PantryEntry[]) => PantryEntry[])) {
  pantryEntriesStore.set(next);
  syncLegacy(pantryEntriesStore.get());
  scheduleSave();
}

export const hasEntry = (name: string) => pantryEntriesStore.get().some((e) => norm(e.name) === norm(name));

/** 더하기(같은 이름이 있으면 그대로 두고 false). */
export function addEntry(e: PantryEntry): boolean {
  const name = e.name.trim();
  if (!name || hasEntry(name)) return false;
  setEntries((l) => [...l, { ...e, name }]);
  return true;
}
export const removeEntry = (name: string) => setEntries((l) => l.filter((e) => norm(e.name) !== norm(name)));
export const updateEntry = (name: string, patch: Partial<PantryEntry>) =>
  setEntries((l) => l.map((e) => (norm(e.name) === norm(name) ? { ...e, ...patch } : e)));
export const toggleEntry = (name: string, zone: PantryZone) => (hasEntry(name) ? (removeEntry(name), false) : addEntry({ name, zone }));

/** 예전 이름 목록에만 있는 재료(바코드·주방 격자·다른 기기)를 v5 목록으로 옮기고, 빠진 건 지운다. */
export function reconcileWithLegacy() {
  const names = pantryStore.get();
  const set = new Set(names.map(norm));
  const cur = pantryEntriesStore.get();
  const kept = cur.filter((e) => set.has(norm(e.name)));
  const have = new Set(kept.map((e) => norm(e.name)));
  const added = names.filter((n) => !have.has(norm(n))).map((n) => ({ name: n, zone: guessZone(n) }) as PantryEntry);
  if (added.length || kept.length !== cur.length) pantryEntriesStore.set([...kept, ...added]);
}

// ── 서버 저장(로그인일 때만, 잠시 모아서)
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let serverLoaded = false;
function scheduleSave() {
  if (!sessionStore.get().user || !serverLoaded) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const items = pantryEntriesStore.get();
    api.pantry.saveEntries(items).catch(() => {
      // 새 저장 길이 아직 없으면 이름 목록만이라도
      api.pantry.set(Array.from(new Set(items.map((e) => e.name)))).catch(() => undefined);
    });
  }, 800);
}

/** 로그인이면 서버 냉장고를 불러와 기기 목록과 합친다(같은 이름은 서버 것). */
async function loadFromServer() {
  try {
    const server = await api.pantry.entries();
    const byName = new Set(server.map((e) => norm(e.name)));
    const localOnly = pantryEntriesStore.get().filter((e) => !byName.has(norm(e.name)));
    pantryEntriesStore.set([...server, ...localOnly]);
    syncLegacy(pantryEntriesStore.get());
    serverLoaded = true;
    if (localOnly.length) scheduleSave();
  } catch {
    // 새 길이 없거나 끊김: 이름 목록으로라도 합친다
    try {
      const names = await api.pantry.get();
      const merged = Array.from(new Set([...pantryStore.get(), ...names]));
      pantryStore.set(merged);
      reconcileWithLegacy();
    } catch {
      // 오프라인: 기기 목록 그대로
    }
    serverLoaded = true;
  }
}

/** 화면에서 한 번 부른다: 기기 목록 불러오기 → 예전 목록과 맞추기 → (로그인) 서버와 합치기. */
export function usePantryEntriesReady(): boolean {
  const user = useStore(sessionStore, (s) => s.user?.id ?? null);
  const [ready, setReady] = useState(pantryEntriesStore.isHydrated() && cookNowOptionsStore.isHydrated());
  useEffect(() => {
    let alive = true;
    Promise.all([pantryEntriesStore.hydrate(), cookNowOptionsStore.hydrate(), pantryStore.hydrate()]).then(() => {
      reconcileWithLegacy();
      if (alive) setReady(true);
      if (user) void loadFromServer();
      else serverLoaded = false;
    });
    return () => {
      alive = false;
    };
  }, [user]);
  return ready;
}

/** 기한까지 남은 날(오늘=0). 형식이 틀리면 undefined. */
export function daysLeft(bestBefore?: string): number | undefined {
  if (!bestBefore || !/^\d{4}-\d{2}-\d{2}$/.test(bestBefore)) return undefined;
  const [y, m, d] = bestBefore.split("-").map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const n = Math.round((target - today) / 86_400_000);
  return Number.isFinite(n) ? n : undefined;
}

export function ymd(date: Date): string {
  const p2 = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p2(date.getMonth() + 1)}-${p2(date.getDate())}`;
}
export function addDays(base: string | undefined, n: number): string {
  const left = daysLeft(base);
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + (left ?? 0) + n);
  return ymd(d);
}
