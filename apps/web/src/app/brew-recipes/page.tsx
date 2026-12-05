import type { Metadata } from "next";
import { BrewRecipesClient } from "./BrewRecipesClient";

export const metadata: Metadata = { title: "양조 레시피", description: "다른 사람이 공유한 발효·양조 레시피를 찾아 내 배치로 복사해요." };

export default function BrewRecipesPage() {
  return <BrewRecipesClient />;
}
