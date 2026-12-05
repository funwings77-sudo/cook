import type { Metadata } from "next";
import { KitchenClient } from "./KitchenClient";

export const metadata: Metadata = { title: "내 주방", robots: { index: false } };

export default function KitchenPage() {
  return <KitchenClient />;
}
