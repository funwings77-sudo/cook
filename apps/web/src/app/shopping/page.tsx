import type { Metadata } from "next";
import { ShoppingClient } from "./ShoppingClient";

export const metadata: Metadata = { title: "장보기", robots: { index: false } };

export default function ShoppingPage() {
  return <ShoppingClient />;
}
