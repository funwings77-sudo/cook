import type { RecipeCard, RecipeDetail } from "@sotdam/shared";
import { keys } from "./storage";
import { createPersistedStore, useStore } from "./store";

/** 오프라인에서도 보이는 것: 저장한 레시피(상세 통째로), 요리 진행, 장볼 목록, 가진 재료, 만든 요리 기록. */
export type SavedEntry = { detail: RecipeDetail; savedAt: string };
export type CookProgress = {
  recipeId: number;
  title: string;
  coverUrl: string;
  step: number; // 0부터
  total: number;
  servings?: number;
  updatedAt: string;
};
export type ShoppingItem = {
  id: string;
  name: string;
  amount: string;
  recipeId?: number;
  group: string; // 레시피 이름(묶음)
  checked: boolean;
};
export type CookedEntry = { recipeId: number; title: string; at: string; photoUri?: string; rating?: number };

export const savedStore = createPersistedStore<Record<string, SavedEntry>>(keys.savedRecipes, {});
/** 서버의 찜 목록 번호(기기에 상세가 아직 없는 것도 하트를 채우려고) */
export const savedIdsStore = createPersistedStore<number[]>(keys.savedIds, []);
export const progressStore = createPersistedStore<Record<string, CookProgress>>(keys.cookProgress, {});
export const shoppingStore = createPersistedStore<ShoppingItem[]>(keys.shopping, []);
export const pantryStore = createPersistedStore<string[]>(keys.pantry, []);
export const cookedStore = createPersistedStore<CookedEntry[]>(keys.cookedLog, []);

export const hydrateOffline = () =>
  Promise.all([savedStore.hydrate(), savedIdsStore.hydrate(), progressStore.hydrate(), shoppingStore.hydrate(), pantryStore.hydrate(), cookedStore.hydrate()]);

// ── 저장한 레시피
export function useIsSaved(id: number) {
  const local = useStore(savedStore, (s) => !!s[String(id)]);
  const server = useStore(savedIdsStore, (s) => s.includes(id));
  return local || server;
}
export const useSavedMap = () => useStore(savedStore, (s) => s);
export const savedCards = (m: Record<string, SavedEntry>): RecipeCard[] =>
  Object.values(m)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .map((e) => e.detail);
export const saveOffline = (detail: RecipeDetail) =>
  savedStore.set((s) => ({ ...s, [String(detail.id)]: { detail, savedAt: new Date().toISOString() } }));
export function unsaveOffline(id: number) {
  savedIdsStore.set((l) => l.filter((x) => x !== id));
  savedStore.set((s) => {
    const next = { ...s };
    delete next[String(id)];
    return next;
  });
}
export const getSavedDetail = (id: string | number) => savedStore.get()[String(id)]?.detail;

// ── 요리 진행(이어서 하기)
export const useLatestProgress = () =>
  useStore(progressStore, (s) => {
    let latest: CookProgress | undefined;
    for (const p of Object.values(s)) if (!latest || p.updatedAt > latest.updatedAt) latest = p;
    return latest;
  });
export const saveProgress = (p: Omit<CookProgress, "updatedAt">) =>
  progressStore.set((s) => ({ ...s, [String(p.recipeId)]: { ...p, updatedAt: new Date().toISOString() } }));
export const clearProgress = (recipeId: number) =>
  progressStore.set((s) => {
    const next = { ...s };
    delete next[String(recipeId)];
    return next;
  });

// ── 장볼 목록
export const useShopping = () => useStore(shoppingStore, (s) => s);
export function addToShopping(items: Omit<ShoppingItem, "id" | "checked">[]) {
  shoppingStore.set((list) => {
    const exists = new Set(list.map((i) => `${i.group}|${i.name}`));
    const added = items
      .filter((i) => !exists.has(`${i.group}|${i.name}`))
      .map((i) => ({ ...i, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, checked: false }));
    return [...list, ...added];
  });
}
export const toggleShopping = (id: string) =>
  shoppingStore.set((l) => l.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)));
export const removeShopping = (ids: string[]) => shoppingStore.set((l) => l.filter((i) => !ids.includes(i.id)));
export const restoreShopping = (items: ShoppingItem[]) => shoppingStore.set((l) => [...l, ...items]);

// ── 가진 재료
export const usePantry = () => useStore(pantryStore, (s) => s);

// ── 만든 요리 기록
export const addCooked = (e: CookedEntry) => cookedStore.set((l) => [e, ...l].slice(0, 200));
export const updateLastCooked = (recipeId: number, patch: Partial<CookedEntry>) =>
  cookedStore.set((l) => {
    const i = l.findIndex((x) => x.recipeId === recipeId);
    if (i < 0) return l;
    const next = [...l];
    next[i] = { ...next[i], ...patch };
    return next;
  });

/** 레시피 상세: 서버에서 받고, 저장해 둔 레시피면 캐시도 새로 고친다. 실패하면 저장본으로. */
export async function loadRecipe(id: string, fetcher: (id: string) => Promise<RecipeDetail>): Promise<{ detail: RecipeDetail; fromCache: boolean }> {
  try {
    const detail = await fetcher(id);
    if (savedStore.get()[String(detail.id)]) saveOffline(detail);
    return { detail, fromCache: false };
  } catch (e) {
    const cached = getSavedDetail(id) ?? Object.values(savedStore.get()).find((x) => x.detail.slug === id)?.detail;
    if (cached) return { detail: cached, fromCache: true };
    throw e;
  }
}

/**
 * 서버에 저장한 레시피 중 기기에 상세가 없는 것을 받아 둔다(오프라인 읽기용).
 * 잠긴 레시피는 받은 만큼(앞 2단계)만 저장된다. 한 번에 최대 limit개, 실패는 조용히 넘긴다.
 */
export async function cacheSavedDetails(cards: RecipeCard[], fetcher: (id: number) => Promise<RecipeDetail>, limit = 12) {
  const have = savedStore.get();
  const todo = cards.filter((c) => !have[String(c.id)]).slice(0, limit);
  for (const c of todo) {
    try {
      const d = await fetcher(c.id);
      if (!savedIdsStore.get().includes(d.id)) continue; // 받는 동안 찜을 풀었으면 되살리지 않는다
      savedStore.set((s) => (s[String(d.id)] ? s : { ...s, [String(d.id)]: { detail: d, savedAt: new Date().toISOString() } }));
    } catch {
      // 다음에
    }
  }
}
