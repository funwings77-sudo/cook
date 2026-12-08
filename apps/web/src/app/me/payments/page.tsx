import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { PaymentsClient } from "./PaymentsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 결제 내역"), robots: { index: false } });
}

export default function MyPaymentsPage() {
  return <PaymentsClient />;
}
