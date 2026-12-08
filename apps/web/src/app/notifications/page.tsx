import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { NotificationsClient } from "./NotificationsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("알림"), robots: { index: false } });
}

export default function NotificationsPage() {
  return <NotificationsClient />;
}
