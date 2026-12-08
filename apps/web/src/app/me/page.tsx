import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { MeClient } from "./MeClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("나"), robots: { index: false } });
}

export default function MePage() {
  return <MeClient />;
}
