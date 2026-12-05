import type { Metadata } from "next";
import { ApplicationsClient } from "./ApplicationsClient";

export const metadata: Metadata = { title: "내 지원 내역", robots: { index: false } };

export default function ApplicationsPage() {
  return <ApplicationsClient />;
}
