import type { Metadata } from "next";
import { DrinkClient } from "./DrinkClient";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "음료 페어링" };

export default async function DrinkPage({ params }: Props) {
  const { slug } = await params;
  return <DrinkClient slug={decodeURIComponent(slug)} />;
}
