"use client";
import type { CheckoutRequest, PaymentIntent } from "@sotdam/shared";
import { api } from "./api";

/**
 * 사업자(B2B) 결제 시작: 결제 의도를 만들고 웹 결제 페이지(checkoutUrl)로 보낸다.
 * 개발용 즉시 승인(INSTANT)이면 이미 DONE으로 오므로 이동하지 않고 그대로 돌려준다.
 * (설정 화면의 PARTNER_PRO 결제와 같은 흐름)
 */
export async function startCheckout(req: CheckoutRequest): Promise<PaymentIntent> {
  const intent = await api.payments.checkout(req);
  if (intent.status !== "DONE" && intent.checkoutUrl) window.location.href = intent.checkoutUrl;
  return intent;
}
