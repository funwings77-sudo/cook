import type { Metadata } from "next";
import { MyCertificatesClient } from "./MyCertificatesClient";

export const metadata: Metadata = { title: "수료 확인서", robots: { index: false } };

export default function MyCertificatesPage() {
  return <MyCertificatesClient />;
}
