import type { Metadata } from "next";
import { ExperienceDetail } from "./ExperienceDetail";

export const metadata: Metadata = { title: "체험 예약" };

export default async function ExperiencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExperienceDetail id={Number(id)} />;
}
