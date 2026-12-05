import type { Metadata } from "next";
import { ProductClient } from "./ProductClient";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "상품", description: "마켓 상품 정보와 리뷰" };

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  return <ProductClient id={Number(id)} />;
}
