import type { Metadata } from "next";
import { ClassesClient } from "./ClassesClient";

export const metadata: Metadata = { title: "클래스", description: "셰프와 장인에게 차근차근 배우는 요리·베이킹·발효 클래스." };

export default function ClassesPage() {
  return <ClassesClient />;
}
