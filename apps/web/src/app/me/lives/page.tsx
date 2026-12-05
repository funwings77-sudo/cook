import type { Metadata } from "next";
import { MyLivesClient } from "./MyLivesClient";

export const metadata: Metadata = { title: "내 라이브" };

export default function MyLivesPage() {
  return <MyLivesClient />;
}
