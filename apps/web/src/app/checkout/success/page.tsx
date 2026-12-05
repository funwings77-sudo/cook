import type { Metadata } from "next";
import { Suspense } from "react";
import { SuccessClient } from "./SuccessClient";

export const metadata: Metadata = { title: "결제 결과", robots: { index: false } };

export default function CheckoutSuccessPage() {
  return <Suspense><SuccessClient /></Suspense>;
}
