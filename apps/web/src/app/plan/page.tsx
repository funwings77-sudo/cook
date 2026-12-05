import type { Metadata } from "next";
import { PlanClient } from "./PlanClient";

export const metadata: Metadata = { title: "주간 식단", robots: { index: false } };

export default function PlanPage() {
  return <PlanClient />;
}
