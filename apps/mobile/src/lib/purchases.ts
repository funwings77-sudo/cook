import { Platform } from "react-native";
import Purchases, {
  PURCHASES_ERROR_CODE,
  type PurchasesOffering,
  type PurchasesPackage,
  type PurchasesStoreProduct,
} from "react-native-purchases";
import type { BillingPeriod, PlanCode } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { RC_KEY } from "./config";

/**
 * 앱 안 디지털 구독·단품은 스토어 인앱결제(RevenueCat)로만 판다. 웹 결제로 보내지 않는다.
 * 키가 없으면 결제 기능 전체가 '준비 중' 상태가 된다.
 */
let configured = false;
export const storeReady = () => !!RC_KEY;

export function initPurchases() {
  if (!RC_KEY || configured) return;
  try {
    Purchases.configure({ apiKey: RC_KEY });
    configured = true;
  } catch {
    configured = false;
  }
}

/** 서버 사용자 id를 RevenueCat appUserID로 써서 웹훅이 계정과 이어지게 한다. */
export function purchasesLogIn(userId: string) {
  if (!configured) return;
  Purchases.logIn(userId).catch(() => undefined);
}
export function purchasesLogOut() {
  if (!configured) return;
  Purchases.logOut().catch(() => undefined);
}

export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  if (!configured) return null;
  const o = await Purchases.getOfferings();
  return o.current ?? Object.values(o.all)[0] ?? null;
}

/**
 * 오퍼링 패키지 → 플랜 코드·기간 매핑.
 * 규칙: 패키지 id 또는 상품 id에 플랜 코드(plus/family/master)와 기간(month·monthly / year·annual·yearly)이 들어 있어야 한다.
 * 예) 상품 id "sotdam_plus_monthly", "sotdam_master_yearly".
 */
export function findPackage(offering: PurchasesOffering | null, plan: PlanCode, period: BillingPeriod): PurchasesPackage | undefined {
  if (!offering) return undefined;
  const p = plan.toLowerCase();
  const isPeriod = (s: string) => (period === "MONTHLY" ? /month/.test(s) : /(year|annual)/.test(s));
  return offering.availablePackages.find((pkg) => {
    const ids = `${pkg.identifier} ${pkg.product.identifier}`.toLowerCase();
    const typeMatch = period === "MONTHLY" ? pkg.packageType === "MONTHLY" : pkg.packageType === "ANNUAL";
    return ids.includes(p) && (isPeriod(ids) || typeMatch);
  });
}

export type BuyResult = "ok" | "cancelled";

function isCancel(e: unknown) {
  const err = e as { userCancelled?: boolean | null; code?: string };
  return !!err?.userCancelled || err?.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR;
}

export async function buyPackage(pkg: PurchasesPackage): Promise<BuyResult> {
  try {
    await Purchases.purchasePackage(pkg);
    return "ok";
  } catch (e) {
    if (isCancel(e)) return "cancelled";
    throw e;
  }
}

/**
 * 단품(레시피·클래스)·응원은 가격 단계 상품: sotdam_{recipe|class|tip}_{원} (GET /billing/store-products).
 */
export async function getOneTimeProduct(id: string): Promise<PurchasesStoreProduct | undefined> {
  if (!configured) return undefined;
  const list = await Purchases.getProducts([id], "NON_SUBSCRIPTION" as never);
  return list[0];
}

export type OneTimeResult = { status: "cancelled" } | { status: "ok"; productId: string; transactionId: string };

/** 단품 구매. 서버 확인용 스토어 거래 ID를 함께 돌려준다. */
export async function buyProduct(product: PurchasesStoreProduct): Promise<OneTimeResult> {
  try {
    const res = await Purchases.purchaseStoreProduct(product);
    let transactionId = res.transaction?.transactionIdentifier;
    if (!transactionId) {
      // 일부 플랫폼은 transaction이 비어 올 수 있어 CustomerInfo의 가장 최근 거래로 보완
      const txs = res.customerInfo.nonSubscriptionTransactions
        .filter((tx) => tx.productIdentifier === product.identifier)
        .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
      transactionId = txs[0]?.transactionIdentifier;
    }
    if (!transactionId) throw new Error(t("스토어 거래 번호를 받지 못했어요"));
    return { status: "ok", productId: product.identifier, transactionId };
  } catch (e) {
    if (isCancel(e)) return { status: "cancelled" };
    throw e;
  }
}

export async function restore(): Promise<boolean> {
  if (!configured) return false;
  const info = await Purchases.restorePurchases();
  return Object.keys(info.entitlements.active).length > 0;
}

export async function managementUrl(): Promise<string | null> {
  if (!configured) return null;
  try {
    return (await Purchases.getCustomerInfo()).managementURL;
  } catch {
    return null;
  }
}

export const storeChannel: "APPLE" | "GOOGLE" = Platform.OS === "ios" ? "APPLE" : "GOOGLE";
