import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { serverI18n } from "@/lib/serverLocale";
import { CertificateClient } from "./CertificateClient";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const { st } = await serverI18n();
  return { title: `${st(tk("수료 확인서"))} ${decodeURIComponent(code)}`, robots: { index: false } };
}

export default async function CertificatePage({ params }: Props) {
  const { code } = await params;
  return <CertificateClient code={decodeURIComponent(code)} />;
}
