import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ProductClient } from "./ProductClient";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("상품"), description: tk("마켓 상품 정보와 리뷰") });
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  return <ProductClient id={Number(id)} />;
}
