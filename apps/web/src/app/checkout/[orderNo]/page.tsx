import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutClient } from "./CheckoutClient";

export const metadata: Metadata = { title: "결제하기", robots: { index: false } };

export default async function CheckoutPage({ params }: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await params;
  return <Suspense><CheckoutClient orderNo={decodeURIComponent(orderNo)} /></Suspense>;
}
