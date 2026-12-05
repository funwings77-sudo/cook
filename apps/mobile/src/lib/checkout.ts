import * as WebBrowser from "expo-web-browser";
import type { CheckoutRequest, PaymentIntent } from "@sotdam/shared";
import { api } from "./api";

export const APP_RETURN_URL = "sotdam://checkout-result";

type PhysicalCheckout = Extract<CheckoutRequest, { kind: "ORDER" } | { kind: "BOOKING" }>;
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * 실물 상품(ORDER)·체험(BOOKING)만 웹 결제(토스)로 결제한다. 디지털 상품은 절대 이 길로 보내지 않는다.
 * INSTANT 개발 모드면 바로 DONE이 돌아오므로 브라우저를 열지 않는다.
 */
export async function runCheckout(req: DistOmit<PhysicalCheckout, "returnTo">): Promise<PaymentIntent> {
  const intent = await api.payments.checkout({ ...req, returnTo: "app" } as CheckoutRequest);
  if (intent.status === "DONE") return intent;

  const res = await WebBrowser.openAuthSessionAsync(intent.checkoutUrl, APP_RETURN_URL);
  let orderNo = intent.orderNo;
  if (res.type === "success" && res.url) {
    const q = new URLSearchParams(res.url.split("?")[1] ?? "");
    orderNo = q.get("orderNo") || orderNo;
  }
  // 창을 그냥 닫았어도 결제가 끝났을 수 있으니 서버에서 다시 확인한다.
  try {
    return await api.payments.get(orderNo, intent.checkoutToken);
  } catch {
    return intent;
  }
}
