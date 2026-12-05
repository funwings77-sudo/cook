import type { Metadata } from "next";
import { CouponsClient } from "./CouponsClient";

export const metadata: Metadata = { title: "내 쿠폰" };

export default function CouponsPage() {
  return <CouponsClient />;
}
