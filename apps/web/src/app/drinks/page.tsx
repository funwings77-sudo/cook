import type { Metadata } from "next";
import { DrinksClient } from "./DrinksClient";

export const metadata: Metadata = { title: "음료 페어링", description: "음식 맛에 어울리는 음료와 전통 음료" };

export default function DrinksPage() {
  return <DrinksClient />;
}
