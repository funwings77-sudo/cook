import type { Metadata } from "next";
import { ImportClient } from "./ImportClient";

export const metadata: Metadata = { title: "레시피 가져오기", robots: { index: false } };

export default function NewRecipePage() {
  return <ImportClient />;
}
