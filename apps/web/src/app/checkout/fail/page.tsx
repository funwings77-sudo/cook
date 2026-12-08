import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { FailClient } from "./FailClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("결제 결과"), robots: { index: false } });
}

export default function CheckoutFailPage() {
  return <Suspense><FailClient /></Suspense>;
}
