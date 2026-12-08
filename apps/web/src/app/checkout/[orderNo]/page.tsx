import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { CheckoutClient } from "./CheckoutClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("결제하기"), robots: { index: false } });
}

export default async function CheckoutPage({ params }: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await params;
  return <Suspense><CheckoutClient orderNo={decodeURIComponent(orderNo)} /></Suspense>;
}
