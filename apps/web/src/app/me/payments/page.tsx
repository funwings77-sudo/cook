import type { Metadata } from "next";
import { PaymentsClient } from "./PaymentsClient";

export const metadata: Metadata = { title: "내 결제 내역", robots: { index: false } };

export default function MyPaymentsPage() {
  return <PaymentsClient />;
}
