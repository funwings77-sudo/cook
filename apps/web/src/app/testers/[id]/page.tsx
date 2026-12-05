import type { Metadata } from "next";
import { TesterDetail } from "./TesterDetail";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "체험단 모집" };

export default async function TesterPage({ params }: Props) {
  const { id } = await params;
  return <TesterDetail id={Number(id)} />;
}
