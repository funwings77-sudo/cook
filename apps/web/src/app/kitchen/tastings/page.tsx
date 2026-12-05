import type { Metadata } from "next";
import { TastingsClient } from "./TastingsClient";

export const metadata: Metadata = { title: "시음 기록" };

export default function TastingsPage() {
  return <TastingsClient />;
}
