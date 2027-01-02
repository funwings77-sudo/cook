import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { api } from "@/lib/api";
import { serverFirst } from "@/lib/serverFirst";
import { BookClient } from "./BookClient";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ code: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return localeMeta({ title: tk("요리책 시간 여행"), alternates: { canonical: `/time-travel/${(await params).code}` } });
}

export default async function Page({ params }: Props) {
  const { code } = await params;
  return <BookClient code={code} initial={await serverFirst(`old-book:${code}`, () => api.oldBooks.book(code))} />;
}
