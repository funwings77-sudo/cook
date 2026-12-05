import type { Metadata } from "next";
import { MagazineClient } from "./MagazineClient";

export const metadata: Metadata = { title: "매거진", description: "솥담이 매달 엮는 레시피·발효 이야기" };

export default function MagazinePage() {
  return <MagazineClient />;
}
