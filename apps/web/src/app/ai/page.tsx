import type { Metadata } from "next";
import { AiChat } from "./AiChat";

export const metadata: Metadata = { title: "솥담 AI", robots: { index: false } };

export default function AiPage() {
  return <AiChat />;
}
