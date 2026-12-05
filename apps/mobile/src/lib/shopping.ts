import { useEffect } from "react";
import { ApiClientError, type Aisle, type RecipeDetail, type ShoppingItem, type ShoppingList } from "@sotdam/shared";
import { api, errorKind } from "./api";
import { useOnline } from "./network";
import { pantryStore, shoppingStore as legacyStore } from "./offline";
import { isLoggedIn, sessionStore, useUser } from "./session";
import { createPersistedStore, useStore } from "./store";

/**
 * 장보기 목록 — 오프라인 우선.
 * 화면은 기기에 저장한 목록을 바로 바꾸고(낙관적 반영), 바꾼 일은 대기열(pending)에 쌓아 두었다가
 * 로그인 + 온라인일 때 순서대로 서버에 보낸다. 서버 응답(ShoppingList)이 오면 그걸로 덮어쓴다.
 * 아직 서버 id가 없는 항목은 음수 임시 id를 쓰고, 보낼 때 이름으로 실제 id를 찾는다.
 */
type Op =
  | { t: "add"; tmpId: number; name: string; amount?: string }
  | { t: "fromRecipe"; recipeId: number; servings?: number; skipPantry: boolean }
  | { t: "update"; id: number; name: string; checked: boolean }
  | { t: "remove"; id: number; name: string }
  | { t: "clearChecked" }
  | { t: "checkedToPantry" };

type State = { list: ShoppingList; pending: Op[]; syncedAt?: string; ownerId?: number | null };
const EMPTY: ShoppingList = { items: [], estTotalKrw: 0, updatedAt: new Date(0).toISOString() };

export const shoppingV3 = createPersistedStore<State>("sotdam.shopping.v3", { list: EMPTY, pending: [], ownerId: null });

export const useShoppingState = () => useStore(shoppingV3, (s) => s);
export const useShoppingCount = () => useStore(shoppingV3, (s) => s.list.items.filter((i) => !i.checked).length);

let tmpSeq = -1;
const nextTmp = () => {
  const min = Math.min(0, ...shoppingV3.get().list.items.map((i) => i.id));
  tmpSeq = Math.min(tmpSeq, min) - 1;
  return tmpSeq;
};
const total = (items: ShoppingItem[]) => items.reduce((n, i) => n + (i.checked ? 0 : i.estPriceKrw ?? 0), 0);

function apply(mutate: (items: ShoppingItem[]) => ShoppingItem[], op: Op) {
  shoppingV3.set((s) => {
    const items = mutate(s.list.items);
    return { ...s, list: { ...s.list, items, estTotalKrw: total(items), updatedAt: new Date().toISOString() }, pending: [...s.pending, op] };
  });
  void flushShopping();
}

const norm = (s: string) => s.replace(/\s/g, "");

export function addShoppingItem(name: string, amount?: string, aisle: Aisle = "ETC") {
  const n = name.trim();
  if (!n) return;
  const tmpId = nextTmp();
  apply(
    (items) => [...items, { id: tmpId, name: n, amount: amount?.trim() || undefined, aisle, checked: false, recipes: [] }],
    { t: "add", tmpId, name: n, amount: amount?.trim() || undefined },
  );
}

/** 레시피 재료를 넣는다(같은 재료는 합치고, 냉장고에 있는 건 뺀다). */
export function addRecipeToShopping(r: RecipeDetail, servings: number, amountOf: (i: RecipeDetail["ingredients"][number]) => string) {
  const pantry = pantryStore.get();
  const missing = r.ingredients.filter((i) => !pantry.some((x) => i.name.includes(x)));
  apply(
    (items) => {
      const next = [...items];
      for (const ing of missing) {
        const at = next.findIndex((x) => norm(x.name) === norm(ing.name) && !x.checked);
        const ref = { id: r.id, title: r.title };
        if (at >= 0) {
          const cur = next[at];
          next[at] = { ...cur, recipes: cur.recipes.some((x) => x.id === r.id) ? cur.recipes : [...cur.recipes, ref] };
        } else {
          next.push({ id: nextTmp(), name: ing.name, amount: amountOf(ing), aisle: "ETC", checked: false, recipes: [ref] });
        }
      }
      return next;
    },
    { t: "fromRecipe", recipeId: r.id, servings, skipPantry: true },
  );
  return missing.length;
}

export function toggleShoppingItem(id: number) {
  const it = shoppingV3.get().list.items.find((i) => i.id === id);
  if (!it) return;
  apply((items) => items.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)), { t: "update", id, name: it.name, checked: !it.checked });
}

export function removeShoppingItem(id: number): ShoppingItem | undefined {
  const it = shoppingV3.get().list.items.find((i) => i.id === id);
  if (!it) return undefined;
  apply((items) => items.filter((i) => i.id !== id), { t: "remove", id, name: it.name });
  return it;
}

/** 지우기 되돌리기: 같은 이름·분량으로 다시 넣는다. */
export function restoreShoppingItems(items: ShoppingItem[]) {
  for (const it of items) {
    const tmpId = nextTmp();
    apply((l) => [...l, { ...it, id: tmpId, checked: false }], { t: "add", tmpId, name: it.name, amount: it.amount });
  }
}

export function clearCheckedShopping(): ShoppingItem[] {
  const done = shoppingV3.get().list.items.filter((i) => i.checked);
  if (done.length) apply((items) => items.filter((i) => !i.checked), { t: "clearChecked" });
  return done;
}

/** 산 것 → 냉장고 재료. 기기 냉장고에도 바로 넣는다. */
export function checkedToPantry(): number {
  const done = shoppingV3.get().list.items.filter((i) => i.checked);
  if (!done.length) return 0;
  pantryStore.set((l) => Array.from(new Set([...l, ...done.map((i) => i.name)])));
  apply((items) => items.filter((i) => !i.checked), { t: "checkedToPantry" });
  return done.length;
}

// ───────── 동기화 ─────────
let flushing: Promise<void> | null = null;

function resolveId(op: { id: number; name: string }, list: ShoppingList | null): number | null {
  if (op.id > 0) return op.id;
  const cand = (list ?? shoppingV3.get().list).items.filter((i) => i.id > 0 && norm(i.name) === norm(op.name));
  return cand.length ? cand[cand.length - 1].id : null;
}

async function send(op: Op, last: ShoppingList | null): Promise<ShoppingList | null> {
  switch (op.t) {
    case "add":
      return api.shopping.add({ name: op.name, amount: op.amount });
    case "fromRecipe":
      return api.shopping.fromRecipe({ recipeId: op.recipeId, servings: op.servings, skipPantry: op.skipPantry });
    case "update": {
      const id = resolveId(op, last);
      return id ? api.shopping.update(id, { checked: op.checked }) : last;
    }
    case "remove": {
      const id = resolveId(op, last);
      return id ? api.shopping.remove(id) : last;
    }
    case "clearChecked":
      return api.shopping.clearChecked();
    case "checkedToPantry":
      return api.shopping.checkedToPantry();
  }
}

/** 대기열을 서버에 보내고 최신 목록으로 맞춘다. 로그인·온라인이 아니면 아무것도 안 한다. */
export function flushShopping(): Promise<void> {
  if (!isLoggedIn()) return Promise.resolve();
  if (flushing) return flushing;
  flushing = (async () => {
    let last: ShoppingList | null = null;
    let hadPantryMove = false;
    try {
      while (shoppingV3.get().pending.length) {
        const op = shoppingV3.get().pending[0];
        try {
          last = await send(op, last);
          if (op.t === "checkedToPantry") hadPantryMove = true;
        } catch (e) {
          // 연결 문제면 멈추고 다음 기회에. 서버가 거절한 일(4xx)은 버리고 계속.
          if (errorKind(e) === "offline" || errorKind(e) === "auth" || (e instanceof ApiClientError && e.status >= 500)) throw e;
        }
        shoppingV3.set((s) => ({ ...s, pending: s.pending.slice(1) }));
      }
      const fresh = last && shoppingV3.get().pending.length === 0 ? last : await api.shopping.get();
      if (shoppingV3.get().pending.length === 0) {
        shoppingV3.set((s) => ({ ...s, list: fresh, syncedAt: new Date().toISOString(), ownerId: sessionStore.get().user?.id ?? null }));
      }
      if (hadPantryMove) {
        api.pantry
          .get()
          .then((server) => pantryStore.set(Array.from(new Set([...server, ...pantryStore.get()]))))
          .catch(() => undefined);
      }
    } catch {
      // 다음 온라인 때 다시
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/** 앱 시작 시: 예전(v1) 기기 목록이 있으면 대기열로 옮긴다. */
export async function hydrateShopping() {
  await shoppingV3.hydrate();
  await legacyStore.hydrate();
  const old = legacyStore.get();
  if (old.length && shoppingV3.get().list.items.length === 0) {
    for (const o of old) addShoppingItem(o.name, o.amount);
    legacyStore.set([]);
  }
}

/**
 * 루트에서 한 번: 온라인이 되거나 계정이 바뀌면 동기화.
 * 로그아웃해도 목록은 기기에 남기고(주인 표시만 지움), 다른 계정으로 바로 바뀐 경우에만 비운다.
 */
export function useShoppingSync() {
  const online = useOnline();
  const user = useUser();
  useEffect(() => {
    const s = shoppingV3.get();
    if (user && s.ownerId && s.ownerId !== user.id) shoppingV3.set({ list: EMPTY, pending: [], ownerId: user.id });
    if (!user && s.ownerId) shoppingV3.set((x) => ({ ...x, ownerId: null }));
    if (user && online) void flushShopping();
  }, [online, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const isTmpId = (id: number) => id < 0;
