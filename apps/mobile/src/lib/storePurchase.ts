import { ApiClientError, tk, type StoreProducts } from "@sotdam/shared";
import { api } from "./api";
import { buyProduct, getOneTimeProduct, storeChannel, storeReady } from "./purchases";
import { useAsync } from "./useAsync";

/** 가격 단계는 자주 바뀌지 않으니 앱 실행 중 한 번만 받는다. */
let tiersPromise: Promise<StoreProducts> | null = null;
export function loadStoreProducts(): Promise<StoreProducts> {
  if (!tiersPromise) {
    tiersPromise = api.billing.storeProducts().catch((e) => {
      tiersPromise = null;
      throw e;
    });
  }
  return tiersPromise;
}
export function useStoreProducts() {
  return useAsync(() => loadStoreProducts(), []);
}
export const isTier = (sp: StoreProducts | undefined, krw: number | undefined) => !!sp && !!krw && sp.priceTiers.includes(krw);

export type OneTimeKind = "RECIPE" | "CLASS" | "TIP";
/** ok=반영 끝 · pending=스토어 결제는 됐고 서버 확인만 남음(곧 자동 반영) · cancelled · unavailable=스토어 준비 안 됨 */
export type OneTimeOutcome = "ok" | "pending" | "cancelled" | "unavailable";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isPending = (e: unknown) => e instanceof ApiClientError && e.status === 409 && e.body?.code === "PENDING_VERIFICATION";

/**
 * 인앱결제 단품: 스토어 결제 → POST /purchases(productId·storeTransactionId)로 서버 확인.
 * 서버가 아직 거래를 못 봤으면(409 PENDING_VERIFICATION) 2·4·8초 뒤 다시 보낸다.
 */
export async function buyOneTime(kind: OneTimeKind, targetId: number, priceKrw: number): Promise<OneTimeOutcome> {
  if (!storeReady()) return "unavailable";
  const productId = `sotdam_${kind.toLowerCase()}_${priceKrw}`;
  const product = await getOneTimeProduct(productId);
  if (!product) return "unavailable";
  const res = await buyProduct(product);
  if (res.status === "cancelled") return "cancelled";
  const body = {
    kind,
    targetId,
    amountKrw: kind === "TIP" ? priceKrw : undefined,
    channel: storeChannel,
    productId: res.productId,
    storeTransactionId: res.transactionId,
  };
  for (const wait of [0, 2000, 4000, 8000]) {
    if (wait) await sleep(wait);
    try {
      await api.billing.purchase(body);
      return "ok";
    } catch (e) {
      if (!isPending(e)) throw e;
    }
  }
  return "pending";
}

export const PENDING_TEXT = tk("결제는 끝났어요. 확인이 조금 늦어지고 있어요 — 잠시 뒤 자동으로 반영돼요.");
export const UNAVAILABLE_TEXT = tk("스토어 결제 준비 중이에요.");
