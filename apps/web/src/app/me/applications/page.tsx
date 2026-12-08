import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ApplicationsClient } from "./ApplicationsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 지원 내역"), robots: { index: false } });
}

export default function ApplicationsPage() {
  return <ApplicationsClient />;
}
