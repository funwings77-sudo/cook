import type { Metadata } from "next";
import { MeClient } from "./MeClient";

export const metadata: Metadata = { title: "나", robots: { index: false } };

export default function MePage() {
  return <MeClient />;
}
