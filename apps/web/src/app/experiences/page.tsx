import type { Metadata } from "next";
import { ExperiencesClient } from "./ExperiencesClient";

export const metadata: Metadata = { title: "체험", description: "양조장과 쿠킹 스튜디오에서 직접 만들어 보는 체험." };

export default function ExperiencesPage() {
  return <ExperiencesClient />;
}
