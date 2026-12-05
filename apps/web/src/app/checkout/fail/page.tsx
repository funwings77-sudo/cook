import type { Metadata } from "next";
import { Suspense } from "react";
import { FailClient } from "./FailClient";

export const metadata: Metadata = { title: "결제 결과", robots: { index: false } };

export default function CheckoutFailPage() {
  return <Suspense><FailClient /></Suspense>;
}
