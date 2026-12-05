import type { Metadata } from "next";
import { InventoryClient } from "./InventoryClient";

export const metadata: Metadata = { title: "재료 재고" };

export default function InventoryPage() {
  return <InventoryClient />;
}
