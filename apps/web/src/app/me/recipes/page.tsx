import type { Metadata } from "next";
import { MyRecipesClient } from "./MyRecipesClient";

export const metadata: Metadata = { title: "내 레시피", robots: { index: false } };

export default function MyRecipesPage() {
  return <MyRecipesClient />;
}
