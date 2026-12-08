import type { Product } from "@sotdam/shared";
import { tk } from "@sotdam/shared";
import { createPersistedStore, useStore } from "./store";

/** 판매자 정보가 없을 때 쓰는 이름(저장은 한국어, 화면에서 t()) */
export const MARKET_SELLER = tk("솥담 마켓");

/** 장바구니(실물 상품). 기기에 저장되고, 주문 때 마지막으로 담은 레시피를 기여 레시피로 보낸다. */
export type CartItem = {
  productId: number;
  title: string;
  imageUrl: string;
  priceKrw: number;
  seller: string;
  qty: number;
  stock: number;
  recipeId?: number;
  addedAt: string;
};

export const cartStore = createPersistedStore<CartItem[]>("sotdam.cart.v1", []);
export const useCart = () => useStore(cartStore, (s) => s);
export const useCartCount = () => useStore(cartStore, (s) => s.reduce((n, i) => n + i.qty, 0));
export const hydrateCart = () => cartStore.hydrate();

export function addToCart(p: Product, recipeId?: number) {
  cartStore.set((l) => {
    const i = l.findIndex((x) => x.productId === p.id);
    if (i >= 0) {
      const next = [...l];
      next[i] = { ...next[i], qty: Math.min(next[i].qty + 1, Math.max(1, p.stock)), recipeId: recipeId ?? next[i].recipeId, addedAt: new Date().toISOString() };
      return next;
    }
    return [
      ...l,
      { productId: p.id, title: p.title, imageUrl: p.imageUrl, priceKrw: p.priceKrw, seller: p.seller.displayName, qty: 1, stock: p.stock, recipeId, addedAt: new Date().toISOString() },
    ];
  });
}
export const setQty = (productId: number, qty: number) =>
  cartStore.set((l) => l.map((x) => (x.productId === productId ? { ...x, qty: Math.max(1, Math.min(qty, Math.max(1, x.stock))) } : x)));
export const removeFromCart = (productId: number) => cartStore.set((l) => l.filter((x) => x.productId !== productId));
export const restoreCartItem = (item: CartItem) => cartStore.set((l) => [...l.filter((x) => x.productId !== item.productId), item]);
export const clearCart = () => cartStore.set([]);
export const cartTotal = (l: CartItem[]) => l.reduce((n, i) => n + i.priceKrw * i.qty, 0);
export function attributionRecipeId(l: CartItem[]): number | undefined {
  return [...l].filter((i) => i.recipeId).sort((a, b) => b.addedAt.localeCompare(a.addedAt))[0]?.recipeId;
}

/** 장보기에 연결된 마켓 상품을 한꺼번에 담는다(상품 정보가 일부만 있을 때). */
export function addCartLines(lines: { productId: number; title: string; priceKrw: number; qty: number; imageUrl?: string; seller?: string }[]) {
  cartStore.set((l) => {
    const next = [...l];
    for (const x of lines) {
      const i = next.findIndex((c) => c.productId === x.productId);
      if (i >= 0) next[i] = { ...next[i], qty: Math.max(next[i].qty, x.qty), addedAt: new Date().toISOString() };
      else next.push({ productId: x.productId, title: x.title, imageUrl: x.imageUrl ?? "", priceKrw: x.priceKrw, seller: x.seller ?? MARKET_SELLER, qty: Math.max(1, x.qty), stock: 99, addedAt: new Date().toISOString() });
    }
    return next;
  });
}
