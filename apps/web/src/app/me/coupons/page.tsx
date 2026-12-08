import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { CouponsClient } from "./CouponsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 쿠폰") });
}

export default function CouponsPage() {
  return <CouponsClient />;
}
