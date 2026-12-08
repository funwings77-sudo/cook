import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { FeedClient } from "./FeedClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("팔로우 피드"), robots: { index: false } });
}

export default function FeedPage() {
  return <FeedClient />;
}
