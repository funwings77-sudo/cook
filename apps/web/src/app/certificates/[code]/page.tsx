import type { Metadata } from "next";
import { CertificateClient } from "./CertificateClient";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return { title: `수료 확인서 ${decodeURIComponent(code)}`, robots: { index: false } };
}

export default async function CertificatePage({ params }: Props) {
  const { code } = await params;
  return <CertificateClient code={decodeURIComponent(code)} />;
}
