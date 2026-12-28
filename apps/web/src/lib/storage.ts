/** localStorage 도우미. 서버에서 불려도 터지지 않는다. */
const PREFIX = "sotdam.";

function safeGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(PREFIX + key); } catch { return null; }
}
function safeSet(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(PREFIX + key);
    else window.localStorage.setItem(PREFIX + key, value);
    window.dispatchEvent(new CustomEvent("sotdam-storage", { detail: key }));
  } catch { /* 저장 공간 없음 */ }
}
export function readJson<T>(key: string, fallback: T): T {
  const raw = safeGet(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}
export function writeJson(key: string, value: unknown) { safeSet(key, JSON.stringify(value)); }
export function removeKey(key: string) { safeSet(key, null); }

// ───────── 로그인 토큰 ─────────
export const readToken = () => safeGet("token");
export const writeToken = (t: string | null) => safeSet("token", t);

// ───────── 요리 진행(이어서 하기) ─────────
export interface CookProgress {
  slug: string; recipeId: number; title: string; coverUrl?: string;
  step: number; total: number; updatedAt: number; done?: boolean;
}
export function saveCookProgress(p: CookProgress) {
  const all = readJson<Record<string, CookProgress>>("cook", {});
  all[p.slug] = p;
  writeJson("cook", all);
}
export function readCookProgress(slug: string): CookProgress | null {
  return readJson<Record<string, CookProgress>>("cook", {})[slug] ?? null;
}
export function clearCookProgress(slug: string) {
  const all = readJson<Record<string, CookProgress>>("cook", {});
  delete all[slug];
  writeJson("cook", all);
}
export function latestCookProgress(): CookProgress | null {
  // 1단계에서 나간 기록(열어 보기만 한 것)은 홈 '이어서 하기'에 띄우지 않는다
  const list = Object.values(readJson<Record<string, CookProgress>>("cook", {})).filter((p) => !p.done && p.step > 0);
  list.sort((a, b) => b.updatedAt - a.updatedAt);
  return list[0] ?? null;
}

// ───────── 장볼 목록 ─────────
export interface ShopItem { id: string; name: string; amount?: string; from?: string; checked: boolean }
export const readShopping = () => readJson<ShopItem[]>("shopping", []);
export const writeShopping = (items: ShopItem[]) => writeJson("shopping", items);
export function addToShopping(entries: { name: string; amount?: string; from?: string }[]): number {
  const list = readShopping();
  let added = 0;
  for (const e of entries) {
    if (list.some((x) => x.name === e.name && !x.checked)) continue;
    list.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, checked: false, ...e });
    added++;
  }
  writeShopping(list);
  return added;
}

// ───────── 설정 ─────────
export interface LocalSettings { guardian: boolean; textScale: number }
export const readSettings = (): LocalSettings => ({ guardian: false, textScale: 1, ...readJson<Partial<LocalSettings>>("settings", {}) });
export const writeSettings = (s: LocalSettings) => writeJson("settings", s);

// 레시피 응답에 "저장 여부" 필드가 없어서 찜한 번호를 기기에 둔다. 로그인하면 서버 목록에 맞춘다(lib/saved.ts).
export const readSavedIds = () => readJson<number[]>("savedIds", []);
export const writeSavedIds = (ids: number[]) => writeJson("savedIds", ids);

// ───────── 장바구니(상품 주문) ─────────
export interface CartLine { productId: number; qty: number; title: string; priceKrw: number; imageUrl?: string; stock?: number }
export const readCart = () => readJson<CartLine[]>("cart", []);
export const writeCart = (lines: CartLine[]) => writeJson("cart", lines.filter((l) => l.qty > 0));
export const clearCart = () => removeKey("cart");
