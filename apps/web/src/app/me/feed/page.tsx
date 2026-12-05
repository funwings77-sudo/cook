import type { Metadata } from "next";
import { FeedClient } from "./FeedClient";

export const metadata: Metadata = { title: "팔로우 피드", robots: { index: false } };

export default function FeedPage() {
  return <FeedClient />;
}
