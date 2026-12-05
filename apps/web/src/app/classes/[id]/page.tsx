import type { Metadata } from "next";
import { ClassDetail } from "./ClassDetail";

export const metadata: Metadata = { title: "클래스" };

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClassDetail id={Number(id)} />;
}
