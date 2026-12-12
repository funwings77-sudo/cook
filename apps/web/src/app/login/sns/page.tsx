import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { SnsCallback } from "./SnsCallback";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("로그인"), robots: { index: false } });
}

export default function SnsCallbackPage() {
  return <SnsCallback />;
}
