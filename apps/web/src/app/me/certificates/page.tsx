import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { MyCertificatesClient } from "./MyCertificatesClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("수료 확인서"), robots: { index: false } });
}

export default function MyCertificatesPage() {
  return <MyCertificatesClient />;
}
