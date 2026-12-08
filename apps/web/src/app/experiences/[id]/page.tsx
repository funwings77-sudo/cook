import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ExperienceDetail } from "./ExperienceDetail";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("체험 예약") });
}

export default async function ExperiencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExperienceDetail id={Number(id)} />;
}
