import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { MagazineClient } from "./MagazineClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("매거진"), description: tk("솥담이 매달 엮는 레시피·발효 이야기") });
}

export default function MagazinePage() {
  return <MagazineClient />;
}
