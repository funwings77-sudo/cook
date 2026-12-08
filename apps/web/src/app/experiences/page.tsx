import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ExperiencesClient } from "./ExperiencesClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("체험"), description: tk("양조장과 쿠킹 스튜디오에서 직접 만들어 보는 체험.") });
}

export default function ExperiencesPage() {
  return <ExperiencesClient />;
}
