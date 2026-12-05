import type { Metadata } from "next";
import { NotificationsClient } from "./NotificationsClient";

export const metadata: Metadata = { title: "알림", robots: { index: false } };

export default function NotificationsPage() {
  return <NotificationsClient />;
}
