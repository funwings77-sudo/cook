import type { Metadata } from "next";
import { CollectionsClient } from "./CollectionsClient";

export const metadata: Metadata = { title: "레시피 박스", robots: { index: false } };

export default function CollectionsPage() {
  return <CollectionsClient />;
}
